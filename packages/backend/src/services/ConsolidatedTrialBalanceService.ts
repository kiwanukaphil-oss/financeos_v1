/**
 * ConsolidatedTrialBalanceService
 *
 * Responsible for: Generating the consolidated trial balance for a multi-company group with FX translation.
 * NOT responsible for: Running the full consolidation pipeline (orchestrated by consolidationEngine)
 *                      or posting RE/CTA ledger entries (handled by GroupRELedgerService / GroupCTALedgerService).
 *
 * Key functions:
 *   - generateConsolidatedTB: Builds a consolidated TB across all group companies for a period.
 *   - getCompanyAccountBalance: Retrieves translated account balances for a single company.
 *   - applyMonthlyFXTranslation: Applies month-by-month FX translation using closing/average rates.
 *   - getExchangeRates: Fetches exchange rate records for a given period and base currency.
 *
 * Dependencies: config/database (Prisma), reporting/FinancialReportingService, reporting/MonthlyFXTranslator
 *
 * Notes: Intercompany accounts are eliminated (zeroed). Retained earnings uses a dedicated consolidated row
 *        derived from the RE ledger rather than summing individual company RE accounts. Share capital is
 *        taken from the parent company only.
 */
import prisma from "../config/database";
import { loggers } from "../utils/logger";
import { FinancialReportingService } from "./reporting/FinancialReportingService";
import {
  translateBalanceMonthly,
  getYTDPeriods,
  type MonthlyBalance,
  type TranslatedBalance,
} from "./reporting/MonthlyFXTranslator";

const log = loggers.consolidation;

export interface ConsolidatedTBEntry {
  accountCode: string;
  accountName: string;
  accountType: string;
  debitBalance: number;
  creditBalance: number;
  netBalance: number;
  companyBreakdown: CompanyAccountBalance[];
  isEliminated: boolean;
  eliminationReason?: string;
}

export interface CompanyAccountBalance {
  companyId: string;
  companyName: string;
  originalCurrency: string;
  originalDebit: number;
  originalCredit: number;
  exchangeRate: number;
  rateType: string; // "closing" or "average"
  translatedDebit: number;
  translatedCredit: number;
}

export interface ConsolidatedTBResult {
  consolidationGroupId: string;
  period: string;
  consolidationCurrency: string;
  trialBalance: ConsolidatedTBEntry[];
  summary: {
    totalDebits: number;
    totalCredits: number;
    outOfBalance: number;
    isBalanced: boolean;
    totalAccounts: number;
    eliminatedAccounts: number;
    companiesConsolidated: number;
    zeroBalanceAccounts: number;
  };
  validation: {
    isBalanced: boolean;
    variance: number;
    errors: string[];
    warnings: string[];
  };
}

export class ConsolidatedTrialBalanceService {
  private reportingService: FinancialReportingService;

  constructor() {
    this.reportingService = new FinancialReportingService();
  }

  /**
   * Generate consolidated trial balance for a group
   */
  async generateConsolidatedTB(
    consolidationGroupId: string,
    period: string
  ): Promise<ConsolidatedTBResult> {
    try {
      log.info({ consolidationGroupId, period }, 'Generating Consolidated TB');

      // 1. Get consolidation group details
      const group = await this.getConsolidationGroup(consolidationGroupId);
      const consolidationCurrency = group.consolidationCurrency;

      // 2. Get all active companies in group
      const companies = await this.getGroupCompanies(consolidationGroupId);
      log.info({ count: companies.length }, 'Found companies in group');

      // 3. Identify parent company
      const parentCompany = companies.find(
        (c) => c.id === group.parentCompanyId
      );
      if (!parentCompany) {
        throw new Error("Parent company not found in group");
      }

      // 4. Get all unique account codes across all companies
      const allAccountCodes = await this.getAllAccountCodes(
        companies.map((c) => c.id)
      );
      log.info({ count: allAccountCodes.length }, 'Found unique account codes across all companies');

      // 5. Get exchange rates for the period
      const exchangeRates = await this.getExchangeRates(
        period,
        consolidationCurrency
      );

      // Derive date range for this period (align with company TB logic)
      const { startDate: periodStartDate, endDate: periodEndDate } = this.parsePeriodToDates(period);

      // 6. Build consolidated trial balance
      const consolidatedTB: ConsolidatedTBEntry[] = [];
      let eliminatedCount = 0;

      for (const accountCode of allAccountCodes) {
        // Get account details from first company that has it
        const accountInfo = await this.getAccountInfo(accountCode, companies);

        if (!accountInfo) {
          log.warn({ accountCode }, 'Account not found in any company');
          continue;
        }

        // RULE 1: Check if account is marked as intercompany
        if (accountInfo.isIntercompany) {
          log.info({ accountCode, accountName: accountInfo.accountName }, 'Eliminated intercompany account');
          const icCategory = this.normalizeAccountCategory(
            (accountInfo as any).accountType,
            (accountInfo as any).financialStatementCategory
          );
          consolidatedTB.push({
            accountCode,
            accountName: accountInfo.accountName,
            accountType: this.normalizeAccountTypeForDisplay(icCategory),
            debitBalance: 0,
            creditBalance: 0,
            netBalance: 0,
            companyBreakdown: [],
            isEliminated: true,
            eliminationReason: "Intercompany account",
          });
          eliminatedCount++;
          continue;
        }

        // RULE 2a: Retained Earnings handled separately (skip here)
        if (this.isRetainedEarningsAccount(accountInfo)) {
          // We will inject a single consolidated Retained Earnings row later
          continue;
        }

        // RULE 2b: Share Capital - only parent company
        if (this.isShareCapitalAccount(accountInfo)) {
          log.info({ accountCode }, 'Share Capital - using parent only');

          const parentBalance = await this.getCompanyAccountBalance(
            parentCompany.id,
            accountCode,
            {
              periodStart: periodStartDate,
              periodEnd: periodEndDate,
            }
          );

          const translatedBalance = this.translateBalance(
            parentBalance,
            parentCompany.functionalCurrency,
            consolidationCurrency,
            accountInfo.accountType,
            exchangeRates,
            period
          );

          // Present single-sided based on normal balance (equity -> credit)
          const scCategory = this.normalizeAccountCategory(
            (accountInfo as any).accountType,
            (accountInfo as any).financialStatementCategory
          );
          const scNormal = this.getAccountNormalBalance(scCategory);
          const scNet = translatedBalance.debit - translatedBalance.credit;
          const scPresented = this.presentBalance(scNormal, scNet);

          consolidatedTB.push({
            accountCode,
            accountName: accountInfo.accountName,
            accountType: this.normalizeAccountTypeForDisplay(scCategory),
            debitBalance: scPresented.debit,
            creditBalance: scPresented.credit,
            netBalance: scNet,
            companyBreakdown: [
              {
                companyId: parentCompany.id,
                companyName: parentCompany.name,
                originalCurrency: parentCompany.functionalCurrency,
                originalDebit: parentBalance.debit,
                originalCredit: parentBalance.credit,
                exchangeRate: translatedBalance.exchangeRate,
                rateType: translatedBalance.rateType,
                translatedDebit: translatedBalance.debit,
                translatedCredit: translatedBalance.credit,
              },
            ],
            isEliminated: false,
          });
          continue;
        }

        // RULE 3: All other accounts - aggregate across all companies
        // Determine if this is a P&L account (requires monthly translation per IFRS)
        const accountCategory = this.normalizeAccountCategory(
          accountInfo.accountType,
          accountInfo.financialStatementCategory
        );
        const isPLAccount = ['revenue', 'expenses'].includes(accountCategory);

        let totalDebit = 0;
        let totalCredit = 0;
        const companyBreakdown: CompanyAccountBalance[] = [];

        for (const company of companies) {
          // For P&L accounts, use monthly translation (IFRS/IAS 21 compliant)
          if (isPLAccount && company.functionalCurrency !== consolidationCurrency) {
            const monthlyBalance = await this.getCompanyAccountBalanceMonthly(
              company.id,
              accountCode,
              {
                periodStart: periodStartDate,
                periodEnd: periodEndDate,
              }
            );

            // Skip if company doesn't have this account
            if (!monthlyBalance.accountExists) {
              continue;
            }

            // Skip if no activity in any month
            const hasActivity = monthlyBalance.monthlyBalances.some(
              m => m.debit !== 0 || m.credit !== 0
            );
            if (!hasActivity) {
              continue;
            }

            // Translate using month-by-month rates
            const translated = translateBalanceMonthly(
              monthlyBalance.monthlyBalances,
              company.functionalCurrency,
              consolidationCurrency,
              exchangeRates,
              company.name
            );

            // Calculate original totals for breakdown
            const originalDebit = monthlyBalance.monthlyBalances.reduce((sum, m) => sum + m.debit, 0);
            const originalCredit = monthlyBalance.monthlyBalances.reduce((sum, m) => sum + m.credit, 0);

            totalDebit += translated.debit;
            totalCredit += translated.credit;

            companyBreakdown.push({
              companyId: company.id,
              companyName: company.name,
              originalCurrency: company.functionalCurrency,
              originalDebit,
              originalCredit,
              exchangeRate: translated.exchangeRate,
              rateType: translated.rateType,
              translatedDebit: translated.debit,
              translatedCredit: translated.credit,
            });

            log.debug({ accountCode, companyName: company.name, months: translated.monthlyDetails.length, effectiveRate: translated.exchangeRate.toFixed(6) }, 'Monthly P&L translation applied');
          } else {
            // For BS accounts or same-currency P&L, use existing single-rate translation
            const balance = await this.getCompanyAccountBalance(
              company.id,
              accountCode,
              {
                periodStart: periodStartDate,
                periodEnd: periodEndDate,
              }
            );

            // Skip if company doesn't have this account or balance is zero
            if (
              balance.debit === 0 &&
              balance.credit === 0 &&
              !balance.accountExists
            ) {
              continue;
            }

            // Translate to consolidation currency
            const translated = this.translateBalance(
              balance,
              company.functionalCurrency,
              consolidationCurrency,
              accountInfo.accountType,
              exchangeRates,
              period
            );

            totalDebit += translated.debit;
            totalCredit += translated.credit;

            companyBreakdown.push({
              companyId: company.id,
              companyName: company.name,
              originalCurrency: company.functionalCurrency,
              originalDebit: balance.debit,
              originalCredit: balance.credit,
              exchangeRate: translated.exchangeRate,
              rateType: translated.rateType,
              translatedDebit: translated.debit,
              translatedCredit: translated.credit,
            });
          }
        }

        const agCategory = this.normalizeAccountCategory(
          (accountInfo as any).accountType,
          (accountInfo as any).financialStatementCategory
        );
        const agNormal = this.getAccountNormalBalance(agCategory);
        const agNet = totalDebit - totalCredit;
        const agPresented = this.presentBalance(agNormal, agNet);

        consolidatedTB.push({
          accountCode,
          accountName: accountInfo.accountName,
          accountType: this.normalizeAccountTypeForDisplay(agCategory),
          debitBalance: agPresented.debit,
          creditBalance: agPresented.credit,
          netBalance: agNet,
          companyBreakdown,
          isEliminated: false,
        });
      }

      // STEP 7: DO NOT auto-post P&L to RE ledger monthly
      // RE should remain constant throughout the year showing opening balance
      // Only year-end close process should post annual P&L to RE ledger
      // This prevents double-counting since Revenue/Expenses are already on the TB

      // STEP 8: Get Opening Retained Earnings from ledger (NOT monthly accumulated)
      log.info('Getting Retained Earnings from ledger');
      const reEntry = await this.getRetainedEarningsFromLedger(
        consolidationGroupId,
        period,
        consolidationCurrency
      );
      if (reEntry) {
        consolidatedTB.push(reEntry);
        log.info({ accountCode: reEntry.accountCode, accountName: reEntry.accountName, balance: reEntry.netBalance.toFixed(2) }, 'RE added to TB');
      } else {
        log.warn('RE entry is NULL - this should never happen');
      }

      // Add calculated Deferred Revenue from credit balance on A/R (10050)
      // This also zeros out the A/R credit balance (double-entry adjustment)
      const deferredRevenueEntry = this.computeDeferredRevenueFromAR(consolidatedTB);
      if (deferredRevenueEntry) {
        consolidatedTB.push(deferredRevenueEntry);
        log.info({ creditBalance: deferredRevenueEntry.creditBalance.toFixed(2) }, 'Added Deferred Revenue, A/R adjusted to reflect only debit balance');
      }

      // 7. Filter out zero balance accounts (optional - keep for now but filter in frontend)
      // Note: We keep all accounts here for accurate totals calculation
      const allAccounts = consolidatedTB;

      // Separate zero balance and non-zero balance accounts for reporting
      const nonZeroAccounts = consolidatedTB.filter(
        (entry) =>
          entry.isEliminated || // Always include eliminated accounts
          Math.abs(entry.debitBalance) > 0.01 ||
          Math.abs(entry.creditBalance) > 0.01 ||
          Math.abs(entry.netBalance) > 0.01
      );

      const zeroBalanceCount = allAccounts.length - nonZeroAccounts.length;

      log.info({ totalAccounts: allAccounts.length, zeroBalance: zeroBalanceCount, nonZero: nonZeroAccounts.length }, 'Account summary');

      // 8. Calculate totals and validate BEFORE adding CTA
      const summary = this.calculateSummary(consolidatedTB, companies.length, eliminatedCount);
      const validation = this.validateTrialBalance(consolidatedTB);
      const imbalance = summary.totalDebits - summary.totalCredits;

      log.info({ imbalance: imbalance.toFixed(2), consolidationCurrency }, 'Pre-CTA imbalance');

      // 9. Get CTA as 2 entries: opening (equity) + movement (OCI)
      const ctaEntries = await this.getCTAFromLedger(
        consolidationGroupId,
        period,
        consolidationCurrency,
        imbalance
      );

      // ALWAYS add both CTA entries (opening + movement, keeps TB balanced)
      consolidatedTB.push(...ctaEntries);
      const totalCTA = ctaEntries.reduce((sum, e) => sum + e.netBalance, 0);
      log.info({ opening: ctaEntries[0].netBalance.toFixed(2), movement: ctaEntries[1].netBalance.toFixed(2), total: totalCTA.toFixed(2), consolidationCurrency }, 'Added CTA entries');

      // 10. Recalculate summary and validation after adding CTA (should now be balanced)
      const finalSummary = this.calculateSummary(consolidatedTB, companies.length, eliminatedCount);
      const finalValidation = this.validateTrialBalance(consolidatedTB);

      return {
        consolidationGroupId,
        period,
        consolidationCurrency,
        trialBalance: consolidatedTB,
        summary: {
          ...finalSummary,
          zeroBalanceAccounts: zeroBalanceCount,
        },
        validation: finalValidation,
      };
    } catch (error) {
      log.error({ error }, 'Consolidated TB generation failed');
      throw error;
    }
  }

  /**
   * Compute Deferred Revenue from any credit balance on Accounts Receivable (10050)
   * When A/R has a credit balance, it represents customer prepayments (unearned revenue)
   * This should be reclassified as Deferred Revenue (a liability)
   *
   * DOUBLE-ENTRY LOGIC:
   * - Extracts the credit balance from A/R and creates a Deferred Revenue liability
   * - Adjusts A/R to remove the credit balance, showing only the debit portion
   */
  private computeDeferredRevenueFromAR(
    trialBalance: ConsolidatedTBEntry[]
  ): ConsolidatedTBEntry | null {
    // Find A/R account (10050)
    const arAccount = trialBalance.find(
      (entry) => entry.accountCode === '10050'
    );

    if (!arAccount) {
      log.debug('Account 10050 (A/R) not found, skipping Deferred Revenue calculation');
      return null;
    }

    // Check if A/R has a credit balance (negative net balance for an asset)
    // A/R is an asset with debit normal balance, so negative netBalance = credit balance
    const arCreditBalance = arAccount.netBalance < 0 ? Math.abs(arAccount.netBalance) : 0;

    if (arCreditBalance < 0.01) {
      log.debug('No credit balance on A/R (10050), no Deferred Revenue to recognize');
      return null;
    }

    log.info({ arCreditBalance: arCreditBalance.toFixed(2) }, 'Found credit balance on A/R (10050)');
    log.debug({ debit: arAccount.debitBalance.toFixed(2), credit: arAccount.creditBalance.toFixed(2), net: arAccount.netBalance.toFixed(2) }, 'Original A/R balances');

    // STEP 1: Adjust A/R to remove the credit balance (zero it out)
    // The original A/R has creditBalance > debitBalance (resulting in negative net)
    // We want to remove the credit balance, leaving only debit balance if any exists
    const originalArDebit = arAccount.debitBalance;
    const originalArCredit = arAccount.creditBalance;

    // After adjustment, A/R should only show the debit portion
    // If there's any debit remaining after netting, show it; otherwise zero
    const adjustedArDebit = originalArDebit > 0 ? originalArDebit : 0;
    const adjustedArCredit = 0; // Remove all credit
    const adjustedArNet = adjustedArDebit - adjustedArCredit;

    // Update the A/R account in place
    arAccount.debitBalance = adjustedArDebit;
    arAccount.creditBalance = adjustedArCredit;
    arAccount.netBalance = adjustedArNet;

    log.debug({ debit: adjustedArDebit.toFixed(2), credit: adjustedArCredit.toFixed(2), net: adjustedArNet.toFixed(2) }, 'Adjusted A/R balances');

    // STEP 2: Create Deferred Revenue liability entry
    // Deferred Revenue is a liability with credit normal balance
    return {
      accountCode: '2050',
      accountName: 'Deferred Revenue (from A/R credit balance)',
      accountType: 'Liabilities',
      debitBalance: 0,
      creditBalance: arCreditBalance,
      netBalance: -arCreditBalance, // Negative for liability (credit balance)
      companyBreakdown: [
        {
          companyId: 'CALCULATED',
          companyName: 'Reclassified from A/R credit balance',
          originalCurrency: 'Consolidated',
          originalDebit: 0,
          originalCredit: arCreditBalance,
          exchangeRate: 1.0,
          rateType: 'calculated',
          translatedDebit: 0,
          translatedCredit: arCreditBalance,
        },
      ],
      isEliminated: false,
    };
  }

  /**
   * Get consolidation group details
   */
  private async getConsolidationGroup(groupId: string) {
    const group = await prisma.consolidationGroup.findUnique({
      where: { id: groupId },
    });

    if (!group) {
      throw new Error(`Consolidation group ${groupId} not found`);
    }

    return group;
  }

  /**
   * Get all active companies in group
   * IMPORTANT: Always includes parent company + all member companies
   */
  private async getGroupCompanies(groupId: string) {
    // Get the consolidation group to access parent company
    const group = await prisma.consolidationGroup.findUnique({
      where: { id: groupId },
      include: {
        parentCompany: true,
      },
    });

    if (!group) {
      throw new Error(`Consolidation group ${groupId} not found`);
    }

    // Get all member companies
    const members = await prisma.consolidationGroupMember.findMany({
      where: {
        consolidationGroupId: groupId,
        memberStatus: "active",
      },
      include: {
        company: true,
      },
    });

    const memberCompanies = members.map((m: any) => m.company);

    // Check if parent is already in members
    const parentAlreadyMember = memberCompanies.some(
      (c) => c.id === group.parentCompanyId
    );

    // Always include parent company
    if (parentAlreadyMember) {
      return memberCompanies;
    } else {
      return [group.parentCompany, ...memberCompanies];
    }
  }

  /**
   * Get all unique account codes across all companies
   */
  private async getAllAccountCodes(companyIds: string[]): Promise<string[]> {
    const accounts = await prisma.account.findMany({
      where: {
        companyId: { in: companyIds },
        isActive: true,
      },
      select: {
        accountCode: true,
      },
      distinct: ["accountCode"],
    });

    return accounts.map((a) => a.accountCode);
  }

  /**
   * Get account information (from first company that has it)
   */
  private async getAccountInfo(
    accountCode: string,
    companies: any[]
  ): Promise<any> {
    for (const company of companies) {
      const account = await prisma.account.findFirst({
        where: {
          companyId: company.id,
          accountCode: accountCode,
          isActive: true,
        },
      });

      if (account) {
        return account;
      }
    }

    return null;
  }

  /**
   * Check if account is share capital
   */
  private isShareCapitalAccount(account: any): boolean {
    // Share capital typically starts with "3000" or has "Equity" type
    return (
      account.accountType?.toLowerCase() === "equity" &&
      (account.accountCode.startsWith("3000") ||
        account.accountCode.startsWith("30") ||
        account.accountName.toLowerCase().includes("share capital") ||
        account.accountName.toLowerCase().includes("common stock"))
    );
  }

  /**
   * Get company account balance for a period
   */
  private async getCompanyAccountBalance(
    companyId: string,
    accountCode: string,
    options: { periodStart: Date; periodEnd: Date; fallbackCategory?: string }
  ): Promise<{
    debit: number;
    credit: number;
    accountExists: boolean;
  }> {
    // Check if account exists
    const account = await prisma.account.findFirst({
      where: {
        companyId,
        accountCode,
        isActive: true,
      },
    });

    if (!account) {
      return { debit: 0, credit: 0, accountExists: false };
    }

    // Determine category and whether cumulative (BS) or period-only (P&L)
    const category = this.normalizeAccountCategory(
      (account as any).accountType,
      (account as any).financialStatementCategory
    );
    const isBalanceSheet = ["assets", "liabilities", "equity"].includes(category);

    // Convert Date objects to ISO strings for transactionDate query
    const periodStartStr = options.periodStart.toISOString().split('T')[0];
    const periodEndStr = options.periodEnd.toISOString().split('T')[0];

    // Build date-based filter using transactionDate (stored as string YYYY-MM-DD)
    const dateFilter = isBalanceSheet
      ? { lte: periodEndStr }
      : { gte: periodStartStr, lte: periodEndStr };

    // Get all transactions for this account in this date range
    const transactionLines = await prisma.transactionLine.findMany({
      where: {
        accountId: account.id,
        transaction: {
          transactionDate: dateFilter as any,
          isPosted: true,
          status: 'POSTED',
        },
      },
    });

    let debit = 0;
    let credit = 0;

    for (const line of transactionLines) {
      debit += Number(line.debitAmountFunctional || 0);
      credit += Number(line.creditAmountFunctional || 0);
    }

    return { debit, credit, accountExists: true };
  }

  /**
   * Build period filter for transaction queries
   * Supports exact match (monthly) or startsWith pattern (yearly/quarterly)
   */
  private buildPeriodFilter(period: string): any {
    // Yearly format: "2023" - match all periods starting with "2023"
    if (/^\d{4}$/.test(period)) {
      return {
        period: {
          startsWith: period,
        },
      };
    }

    // Quarterly format: "2023-Q1" - match all months in that quarter
    if (/^\d{4}-Q[1-4]$/.test(period)) {
      const [year, quarter] = period.split("-");
      const q = parseInt(quarter.substring(1), 10);
      const startMonth = (q - 1) * 3 + 1; // Q1=1, Q2=4, Q3=7, Q4=10
      const endMonth = startMonth + 2; // Q1=3, Q2=6, Q3=9, Q4=12

      // Match periods like "2023-01", "2023-02", "2023-03" for Q1
      const monthPatterns = [];
      for (let m = startMonth; m <= endMonth; m++) {
        monthPatterns.push(`${year}-${m.toString().padStart(2, "0")}`);
      }

      return {
        period: {
          in: monthPatterns,
        },
      };
    }

    // Monthly format: "2023-01" - exact match
    return {
      period: period,
    };
  }

  /**
   * Determine if account is retained earnings
   */
  private isRetainedEarningsAccount(account: any): boolean {
    if (!account) return false;
    const type = (account.accountType || "").toString();
    return type === "Retained Earnings" || type.toLowerCase() === "retained earnings";
  }

  /**
   * Normalize account category similar to company TB
   */
  private normalizeAccountCategory(
    accountType: string | null | undefined,
    financialStatementCategory?: string | null
  ): string {
    const category = (
      (financialStatementCategory || accountType || "") as string
    ).toLowerCase();

    if (category.includes("asset")) return "assets";
    if (category.includes("liabilit")) return "liabilities";
    if (category.includes("equity") || category.includes("capital")) return "equity";
    if (
      category.includes("revenue") ||
      category.includes("income") ||
      category.includes("sales")
    )
      return "revenue";
    if (category.includes("expense") || category.includes("cost")) return "expenses";

    if (accountType) {
      const t = accountType.toLowerCase();
      if (t === "assets") return "assets";
      if (t === "liabilities") return "liabilities";
      if (t === "equity") return "equity";
      if (t === "revenue") return "revenue";
      if (t === "expense") return "expenses";
    }
    return "assets";
  }

  /**
   * Normalize account type for consistent display in TB
   * Converts normalized categories to proper display names
   */
  private normalizeAccountTypeForDisplay(category: string): string {
    switch (category.toLowerCase()) {
      case "assets":
        return "Assets";
      case "liabilities":
        return "Liabilities";
      case "equity":
        return "Equity";
      case "revenue":
        return "Revenue";
      case "expenses":
        return "Expenses";
      default:
        return "Assets";
    }
  }

  /**
   * Parse input period (YYYY, YYYY-Qn, YYYY-MM) to start/end dates (UTC)
   *
   * IMPORTANT: For Trial Balance, P&L accounts need YTD treatment to ensure
   * the TB balances. The startDate is always January 1 of the period's year.
   * This works because:
   * - BS accounts use cumulative logic (lte: endDate) - ignores startDate
   * - P&L accounts use period logic (gte: startDate, lte: endDate) - uses YTD
   * - RE is computed through prior year end
   * - YTD P&L + Prior Year RE = Total equity for the TB to balance
   */
  private parsePeriodToDates(period: string): { startDate: Date; endDate: Date } {
    if (/^\d{4}$/.test(period)) {
      const year = parseInt(period, 10);
      return {
        startDate: new Date(Date.UTC(year, 0, 1)),
        endDate: new Date(Date.UTC(year, 11, 31)),
      };
    }
    if (/^\d{4}-Q[1-4]$/.test(period)) {
      const [y, qStr] = period.split("-");
      const year = parseInt(y, 10);
      const q = parseInt(qStr.substring(1), 10);
      const endMonth = q * 3 - 1; // Q1=2(Mar), Q2=5(Jun), Q3=8(Sep), Q4=11(Dec)
      const endDate = new Date(Date.UTC(year, endMonth + 1, 0));
      // YTD: startDate is January 1 of the year
      return { startDate: new Date(Date.UTC(year, 0, 1)), endDate };
    }
    if (/^\d{4}-\d{2}$/.test(period)) {
      const [y, m] = period.split("-");
      const year = parseInt(y, 10);
      const month = parseInt(m, 10) - 1;
      const endDate = new Date(Date.UTC(year, month + 1, 0));
      // YTD: startDate is January 1 of the year
      return { startDate: new Date(Date.UTC(year, 0, 1)), endDate };
    }
    const now = new Date();
    return { startDate: now, endDate: now };
  }

  /**
   * Compute consolidated retained earnings through prior year-end and push single consolidated row
   */
  private async computeConsolidatedRetainedEarnings(
    companies: any[],
    periodEndDate: Date,
    exchangeRates: any[],
    consolidationCurrency: string,
    parentCompany: any,
    period: string
  ): Promise<ConsolidatedTBEntry | null> {
    try {
      const priorYear = periodEndDate.getUTCFullYear() - 1;
      // Convert to ISO string format for transactionDate comparison (stored as String)
      const priorYearEndStr = `${priorYear}-12-31`;

      let totalTranslatedDebit = 0;
      let totalTranslatedCredit = 0;
      const companyBreakdown: CompanyAccountBalance[] = [];

      for (const company of companies) {
        const reRevenueNetResult = await prisma.$queryRaw<Array<{ netAmount: string }>>`
          SELECT COALESCE(SUM(COALESCE(tl."creditAmountFunctional",0) - COALESCE(tl."debitAmountFunctional",0)), 0) AS "netAmount"
          FROM "transaction_lines" tl
          JOIN "financial_transactions" ft ON tl."transactionId" = ft.id
          JOIN "accounts" a ON tl."accountId" = a.id
          WHERE ft."companyId" = ${company.id}
            AND ft."transactionDate" <= ${priorYearEndStr}
            AND ft."isPosted" = true
            AND ft."status" = 'POSTED'
            AND a."isActive" = true
            AND a."accountType" != 'Retained Earnings'
            AND (
              LOWER(a."accountType") LIKE '%revenue%'
              OR LOWER(a."accountType") LIKE '%income%'
              OR LOWER(a."financialStatementCategory") = 'revenue'
              OR a."accountCode" LIKE '4%'
            )
        `;

        const reExpenseNetResult = await prisma.$queryRaw<Array<{ netAmount: string }>>`
          SELECT COALESCE(SUM(COALESCE(tl."debitAmountFunctional",0) - COALESCE(tl."creditAmountFunctional",0)), 0) AS "netAmount"
          FROM "transaction_lines" tl
          JOIN "financial_transactions" ft ON tl."transactionId" = ft.id
          JOIN "accounts" a ON tl."accountId" = a.id
          WHERE ft."companyId" = ${company.id}
            AND ft."transactionDate" <= ${priorYearEndStr}
            AND ft."isPosted" = true
            AND ft."status" = 'POSTED'
            AND a."isActive" = true
            AND a."accountType" != 'Retained Earnings'
            AND (
              LOWER(a."accountType") LIKE '%expense%'
              OR LOWER(a."accountType") LIKE '%cost%'
              OR LOWER(a."accountType") LIKE '%cogs%'
              OR LOWER(a."financialStatementCategory") = 'expenses'
              OR a."accountCode" LIKE '5%'
              OR a."accountCode" LIKE '6%'
              OR a."accountCode" LIKE '7%'
            )
        `;

        const revenueNet = Number(reRevenueNetResult[0]?.netAmount || 0);
        const expenseNet = Number(reExpenseNetResult[0]?.netAmount || 0);
        const netRetained = revenueNet - expenseNet; // credit-positive

        const balanceForTranslate =
          netRetained >= 0
            ? { debit: 0, credit: Math.abs(netRetained) }
            : { debit: Math.abs(netRetained), credit: 0 };

        const translated = this.translateBalance(
          balanceForTranslate,
          company.functionalCurrency,
          consolidationCurrency,
          "equity",
          exchangeRates,
          period
        );

        totalTranslatedDebit += translated.debit;
        totalTranslatedCredit += translated.credit;

        companyBreakdown.push({
          companyId: company.id,
          companyName: company.name,
          originalCurrency: company.functionalCurrency,
          originalDebit: balanceForTranslate.debit,
          originalCredit: balanceForTranslate.credit,
          exchangeRate: translated.exchangeRate,
          rateType: translated.rateType,
          translatedDebit: translated.debit,
          translatedCredit: translated.credit,
        });
      }

      const parentRE = await prisma.account.findFirst({
        where: { companyId: parentCompany.id, isActive: true, accountType: 'Retained Earnings' },
      });

      const accountCode = parentRE?.accountCode || 'RE';
      const accountName = parentRE?.accountName || 'Retained Earnings';

      const reNet = totalTranslatedDebit - totalTranslatedCredit;
      const rePresented = this.presentBalance('credit', reNet); // RE is equity (credit normal)

      return {
        accountCode,
        accountName,
        accountType: 'Equity',
        debitBalance: rePresented.debit,
        creditBalance: rePresented.credit,
        netBalance: reNet,
        companyBreakdown,
        isEliminated: false,
      };
    } catch (e) {
      log.warn({ error: e }, 'Failed to compute consolidated retained earnings');
      return null;
    }
  }

  /**
   * Compute Foreign Exchange Translation Reserve (FX Reserve)
   *
   * PHASE 1 (Current): Simple approach - FX Reserve = Variance
   * This acts as a balancing plug to ensure TB balances
   *
   * PHASE 2 (Future): Calculate proper CTA with opening balances:
   * - Track opening net assets at prior year closing rate
   * - Retranslate opening at current year closing rate
   * - Calculate FX impact on opening balance
   * - Add current period translation differences
   *
   * @param variance The current variance (debit - credit)
   * @param currency The consolidation currency
   * @param period The consolidation period
   * @returns ConsolidatedTBEntry for FX Reserve or null if zero
   */
  private computeFXTranslationReserve(
    variance: number,
    currency: string,
    period: string
  ): ConsolidatedTBEntry | null {
    // If variance is negligible (< 1 cent), no FX reserve needed
    if (Math.abs(variance) < 0.01) {
      log.debug('No FX Translation Reserve needed (variance < 0.01)');
      return null;
    }

    log.info({ variance: variance.toFixed(2), currency, method: 'Simple plug (Phase 1)' }, 'Computing FX Translation Reserve');

    // The FX Reserve should offset the variance
    // If variance is positive (more debits), we need a credit (negative net balance)
    // If variance is negative (more credits), we need a debit (positive net balance)
    const fxReserveNetBalance = -variance;

    // Present the balance (equity accounts have credit normal balance)
    const presented = this.presentBalance('credit', fxReserveNetBalance);

    return {
      accountCode: 'FXTR',
      accountName: 'Foreign Exchange Translation Reserve',
      accountType: 'Equity',
      debitBalance: presented.debit,
      creditBalance: presented.credit,
      netBalance: fxReserveNetBalance,
      companyBreakdown: [
        {
          companyId: 'SYSTEM',
          companyName: 'FX Translation Adjustment',
          originalCurrency: currency,
          originalDebit: 0,
          originalCredit: 0,
          exchangeRate: 1.0,
          rateType: 'calculated',
          translatedDebit: presented.debit,
          translatedCredit: presented.credit,
        },
      ],
      isEliminated: false,
    };
  }

  /**
   * Get exchange rates for period
   * For YTD P&L translation, fetches all monthly rates from January to the period end
   * This enables month-by-month translation per IFRS/IAS 21
   */
  private async getExchangeRates(period: string, baseCurrency: string) {
    // Get all YTD periods (months from Jan to selected period)
    const ytdPeriods = getYTDPeriods(period);

    log.debug({ ytdPeriods }, 'Fetching exchange rates for YTD periods');

    const rates = await prisma.globalExchangeRate.findMany({
      where: {
        period: { in: ytdPeriods },
        isActive: true,
      },
      orderBy: {
        period: 'desc', // Get most recent periods first
      },
    });

    log.info({ ratesFound: rates.length, periodsCount: ytdPeriods.length }, 'Exchange rates loaded');

    return rates;
  }

  /**
   * Translate balance to consolidation currency
   */
  private translateBalance(
    balance: { debit: number; credit: number },
    fromCurrency: string,
    toCurrency: string,
    accountType: string,
    exchangeRates: any[],
    period: string
  ): {
    debit: number;
    credit: number;
    exchangeRate: number;
    rateType: string;
  } {
    // No translation needed if same currency
    if (fromCurrency === toCurrency) {
      return {
        debit: balance.debit,
        credit: balance.credit,
        exchangeRate: 1.0,
        rateType: "none",
      };
    }

    // Determine which rate to use: closing for BS, average for P&L
    const isBalanceSheet = ["assets", "liabilities", "equity"].includes(
      accountType.toLowerCase()
    );
    const rateType = isBalanceSheet ? "closing" : "average";

    // Find exchange rate - check BOTH directions (bidirectional lookup)
    // For yearly/quarterly periods, the rates are already ordered by period DESC
    // so we find the first matching rate type and currency pair, which will be
    // the most recent one
    const rate = exchangeRates.find(
      (r) =>
        r.rateType === rateType &&
        ((r.fromCurrency === fromCurrency && r.toCurrency === toCurrency) ||
         (r.fromCurrency === toCurrency && r.toCurrency === fromCurrency))
    );

    if (!rate) {
      log.warn({ rateType, fromCurrency, toCurrency, period }, 'Missing exchange rate, using 1.0');
      return {
        debit: balance.debit,
        credit: balance.credit,
        exchangeRate: 1.0,
        rateType,
      };
    }

    // Determine the actual rate to apply
    // If the rate is stored in the same direction (fromCurrency → toCurrency), use it as-is
    // If the rate is stored in reverse direction (toCurrency → fromCurrency), invert it (1/rate)
    const exchangeRate = rate.fromCurrency === fromCurrency
      ? Number(rate.exchangeRate)
      : 1 / Number(rate.exchangeRate);

    log.debug({ ratePeriod: rate.period, rateType, fromCurrency: rate.fromCurrency, toCurrency: rate.toCurrency, rate: Number(rate.exchangeRate).toFixed(4), effectiveRate: exchangeRate.toFixed(6) }, 'Using exchange rate');

    return {
      debit: balance.debit * exchangeRate,
      credit: balance.credit * exchangeRate,
      exchangeRate,
      rateType,
    };
  }

  /**
   * Determine normal balance for a category
   */
  private getAccountNormalBalance(category: string): 'debit' | 'credit' {
    switch ((category || '').toLowerCase()) {
      case 'assets':
      case 'expenses':
        return 'debit';
      case 'liabilities':
      case 'equity':
      case 'revenue':
        return 'credit';
      default:
        return 'debit';
    }
  }

  /**
   * Present a net balance into TB debit/credit columns based on normal balance
   */
  private presentBalance(normal: 'debit' | 'credit', net: number): { debit: number; credit: number } {
    if (normal === 'debit') {
      // Assets/Expenses: positive -> debit, negative -> credit
      return net >= 0
        ? { debit: Math.abs(net), credit: 0 }
        : { debit: 0, credit: Math.abs(net) };
    } else {
      // Liabilities/Equity/Revenue: negative/zero -> credit, positive -> debit
      return net <= 0
        ? { debit: 0, credit: Math.abs(net) }
        : { debit: Math.abs(net), credit: 0 };
    }
  }

  /**
   * Calculate summary statistics
   */
  private calculateSummary(
    trialBalance: ConsolidatedTBEntry[],
    companyCount: number,
    eliminatedCount: number
  ) {
    const totalDebits = trialBalance.reduce(
      (sum, entry) => sum + entry.debitBalance,
      0
    );
    const totalCredits = trialBalance.reduce(
      (sum, entry) => sum + entry.creditBalance,
      0
    );
    const outOfBalance = totalDebits - totalCredits;

    return {
      totalDebits,
      totalCredits,
      outOfBalance,
      isBalanced: Math.abs(outOfBalance) < 0.01,
      totalAccounts: trialBalance.length,
      eliminatedAccounts: eliminatedCount,
      companiesConsolidated: companyCount,
    };
  }

  /**
   * Get company account balance with monthly breakdown for P&L YTD translation
   * Each month's balance can then be translated at that month's average rate (IFRS compliant)
   */
  private async getCompanyAccountBalanceMonthly(
    companyId: string,
    accountCode: string,
    options: { periodStart: Date; periodEnd: Date }
  ): Promise<{
    monthlyBalances: Array<{
      month: string; // YYYY-MM format
      debit: number;
      credit: number;
    }>;
    accountExists: boolean;
  }> {
    // Check if account exists
    const account = await prisma.account.findFirst({
      where: {
        companyId,
        accountCode,
        isActive: true,
      },
    });

    if (!account) {
      return { monthlyBalances: [], accountExists: false };
    }

    // Generate list of months from periodStart to periodEnd
    const months: string[] = [];
    const startYear = options.periodStart.getUTCFullYear();
    const startMonth = options.periodStart.getUTCMonth();
    const endYear = options.periodEnd.getUTCFullYear();
    const endMonth = options.periodEnd.getUTCMonth();

    for (let y = startYear; y <= endYear; y++) {
      const mStart = y === startYear ? startMonth : 0;
      const mEnd = y === endYear ? endMonth : 11;
      for (let m = mStart; m <= mEnd; m++) {
        months.push(`${y}-${(m + 1).toString().padStart(2, '0')}`);
      }
    }

    const monthlyBalances: Array<{ month: string; debit: number; credit: number }> = [];

    for (const month of months) {
      const [yearStr, monthStr] = month.split('-');
      const year = parseInt(yearStr, 10);
      const monthNum = parseInt(monthStr, 10) - 1;
      const monthStartDate = new Date(Date.UTC(year, monthNum, 1));
      const monthEndDate = new Date(Date.UTC(year, monthNum + 1, 0));
      // Convert to ISO strings for the where clause (transactionDate is stored as string)
      const monthStart = `${monthStartDate.getUTCFullYear()}-${String(monthStartDate.getUTCMonth() + 1).padStart(2, "0")}-${String(monthStartDate.getUTCDate()).padStart(2, "0")}`;
      const monthEnd = `${monthEndDate.getUTCFullYear()}-${String(monthEndDate.getUTCMonth() + 1).padStart(2, "0")}-${String(monthEndDate.getUTCDate()).padStart(2, "0")}`;

      const transactionLines = await prisma.transactionLine.findMany({
        where: {
          accountId: account.id,
          transaction: {
            transactionDate: {
              gte: monthStart,
              lte: monthEnd,
            },
            isPosted: true,
            status: 'POSTED',
          },
        },
      });

      let debit = 0;
      let credit = 0;

      for (const line of transactionLines) {
        debit += Number(line.debitAmountFunctional || 0);
        credit += Number(line.creditAmountFunctional || 0);
      }

      monthlyBalances.push({ month, debit, credit });
    }

    return { monthlyBalances, accountExists: true };
  }

  /**
   * Validate trial balance
   */
  private validateTrialBalance(trialBalance: ConsolidatedTBEntry[]) {
    const errors: string[] = [];
    const warnings: string[] = [];

    const totalDebits = trialBalance.reduce(
      (sum, entry) => sum + entry.debitBalance,
      0
    );
    const totalCredits = trialBalance.reduce(
      (sum, entry) => sum + entry.creditBalance,
      0
    );
    const variance = totalDebits - totalCredits;

    // Check if balanced
    if (Math.abs(variance) > 0.01) {
      errors.push(
        `Trial balance is out of balance by ${variance.toFixed(2)}`
      );
    }

    // Check for negative balances in wrong direction
    trialBalance.forEach((entry) => {
      if (entry.netBalance < 0 && entry.accountType === "Assets") {
        warnings.push(
          `${entry.accountCode} ${entry.accountName}: Asset with credit balance`
        );
      }
      if (entry.netBalance > 0 && entry.accountType === "Liabilities") {
        warnings.push(
          `${entry.accountCode} ${entry.accountName}: Liability with debit balance`
        );
      }
    });

    return {
      isBalanced: Math.abs(variance) < 0.01,
      variance,
      errors,
      warnings,
    };
  }

  /**
   * Calculate P&L (Net Income) from Trial Balance data
   * Revenue - Expenses = Net Income
   */
  private calculatePLFromTB(consolidatedTB: ConsolidatedTBEntry[]): number {
    let totalRevenue = 0;
    let totalExpenses = 0;

    for (const entry of consolidatedTB) {
      const accountType = entry.accountType.toLowerCase();

      if (accountType === 'revenue' || accountType === 'income') {
        // Revenue has credit normal balance, so netBalance is positive for credit
        totalRevenue += entry.netBalance;
      } else if (accountType === 'expense' || accountType === 'expenses') {
        // Expenses have debit normal balance, so netBalance is positive for debit
        totalExpenses += entry.netBalance;
      }
    }

    const netIncome = totalRevenue - totalExpenses;
    log.info({ revenue: totalRevenue.toFixed(2), expenses: totalExpenses.toFixed(2), netIncome: netIncome.toFixed(2) }, 'P&L calculated from TB');

    return netIncome;
  }

  /**
   * Auto-post monthly P&L and CTA to ledgers when TB runs
   * This is called automatically during TB generation
   */
  private async autoPostToLedgers(
    consolidationGroupId: string,
    period: string,
    consolidationCurrency: string,
    plAmount: number
  ): Promise<void> {
    log.info({ period }, 'Auto-posting to ledgers');

    try {
      // Import services (dynamic to avoid circular dependencies)
      const { GroupRELedgerService } = await import('./GroupRELedgerService');
      const { GroupCTALedgerService } = await import('./GroupCTALedgerService');

      const reLedger = new GroupRELedgerService();
      const ctaLedger = new GroupCTALedgerService();

      log.info({ plAmount: plAmount.toFixed(2), consolidationCurrency }, 'P&L for period');

      // Auto-post P&L to RE ledger (idempotent)
      await reLedger.postMonthlyPL({
        consolidationGroupId,
        period,
        plAmount,
        sourceReference: `TB-${period}`,
        createdBy: 'SYSTEM'
      });

      // Calculate CTA as the variance that will need to balance the TB
      // For now, we'll calculate it after getting the current variance
      // In future, this could be more sophisticated with opening balance retranslation
      const ctaAmount = 0; // Placeholder - will be calculated based on variance

      // Auto-post CTA to ledger (idempotent)
      await ctaLedger.postMonthlyCTA({
        consolidationGroupId,
        period,
        ctaAmount,
        sourceReference: `TB-${period}`,
        createdBy: 'SYSTEM'
      });

      log.info('Auto-posting complete');
    } catch (error) {
      log.error({ error }, 'Auto-posting failed');
      // Don't throw - TB can still work without ledgers in transition period
    }
  }

  /**
   * Get fiscal year start period from current period
   *
   * For calendar year (fiscalYearEndMonth = 12):
   *   - Period 2025-01 to 2025-12 -> FY 2025 starts at 2025-01
   *
   * For non-calendar year (e.g., fiscalYearEndMonth = 6):
   *   - Period 2025-01 to 2025-06 -> FY 2024 starts at 2024-07
   *   - Period 2025-07 to 2025-12 -> FY 2025 starts at 2025-07
   */
  private getFiscalYearStart(period: string, fiscalYearEndMonth: number = 12): string {
    const [year, month] = period.split('-').map(Number);

    let fiscalYear: number;
    let startMonth: number;

    if (fiscalYearEndMonth === 12) {
      // Calendar year fiscal year (Jan-Dec)
      // Any month in year X belongs to fiscal year X
      fiscalYear = year;
      startMonth = 1;
    } else {
      // Non-calendar fiscal year
      startMonth = fiscalYearEndMonth + 1;

      if (month >= startMonth) {
        // After fiscal year start, we're in current year's fiscal year
        fiscalYear = year;
      } else {
        // Before fiscal year start, we're in prior year's fiscal year
        fiscalYear = year - 1;
      }
    }

    return `${fiscalYear}-${String(startMonth).padStart(2, '0')}`;
  }

  /**
   * Get Opening Retained Earnings for the fiscal year from ledger
   * Returns the RE balance at the END of prior fiscal year (= opening for current year)
   * This balance stays CONSTANT throughout the fiscal year
   * IMPORTANT: This method ALWAYS returns an entry (never null) to keep TB balanced
   */
  private async getRetainedEarningsFromLedger(
    consolidationGroupId: string,
    period: string,
    consolidationCurrency: string
  ): Promise<ConsolidatedTBEntry> {
    try {
      const { GroupRELedgerService } = await import('./GroupRELedgerService');
      const reLedger = new GroupRELedgerService();

      // Get the fiscal year start period
      const fiscalYearStart = this.getFiscalYearStart(period);
      log.debug({ period, fiscalYearStart }, 'RE fiscal year context');

      // Get prior period (end of previous fiscal year) for opening balance
      const [year, month] = fiscalYearStart.split('-').map(Number);
      const priorPeriod = month === 1
        ? `${year - 1}-12`
        : `${year}-${String(month - 1).padStart(2, '0')}`;

      log.debug({ priorPeriod }, 'Looking for RE balance as of end of prior fiscal year');

      // Get debit and credit totals from ledger = totals at end of prior fiscal year
      const { totalDebit, totalCredit } = await reLedger.getDebitCreditTotals(consolidationGroupId, priorPeriod);
      const balance = totalDebit - totalCredit; // Consistent with TB convention: positive=debit, negative=credit

      log.info({ priorPeriod, debit: totalDebit.toFixed(2), credit: totalCredit.toFixed(2), net: balance.toFixed(2), consolidationCurrency }, 'Opening RE from ledger');

      return {
        accountCode: '30400',
        accountName: 'Retained Earnings',
        accountType: 'Equity',
        debitBalance: totalDebit,
        creditBalance: totalCredit,
        netBalance: balance,
        companyBreakdown: [
          {
            companyId: 'LEDGER',
            companyName: 'Group RE Ledger',
            originalCurrency: consolidationCurrency,
            originalDebit: totalDebit,
            originalCredit: totalCredit,
            exchangeRate: 1.0,
            rateType: 'ledger',
            translatedDebit: totalDebit,
            translatedCredit: totalCredit,
          },
        ],
        isEliminated: false,
      };
    } catch (error) {
      log.error({ error }, 'Failed to get RE from ledger');
      log.warn('Returning RE with 0 balance to keep TB balanced');

      // Return RE with 0 balance to keep TB balanced
      return {
        accountCode: '30400',
        accountName: 'Retained Earnings',
        accountType: 'Equity',
        debitBalance: 0,
        creditBalance: 0,
        netBalance: 0,
        companyBreakdown: [
          {
            companyId: 'LEDGER',
            companyName: 'Group RE Ledger (No entries)',
            originalCurrency: consolidationCurrency,
            originalDebit: 0,
            originalCredit: 0,
            exchangeRate: 1.0,
            rateType: 'ledger',
            translatedDebit: 0,
            translatedCredit: 0,
          },
        ],
        isEliminated: false,
      };
    }
  }

  /**
   * Get CTA as TWO separate TB entries:
   * 1. Accumulated Translation Adjustment (Equity) - opening from ledger
   * 2. Translation Adjustment - Current Period (OCI/P&L) - movement to balance TB
   * IMPORTANT: This method ALWAYS returns 2 entries to keep TB balanced
   */
  private async getCTAFromLedger(
    consolidationGroupId: string,
    period: string,
    consolidationCurrency: string,
    tbImbalance: number
  ): Promise<ConsolidatedTBEntry[]> {
    try {
      const { GroupCTALedgerService } = await import('./GroupCTALedgerService');
      const ctaLedger = new GroupCTALedgerService();

      // Get fiscal year start and prior period (SAME AS RE)
      const fiscalYearStart = this.getFiscalYearStart(period);
      const [year, month] = fiscalYearStart.split('-').map(Number);
      const priorPeriod = month === 1
        ? `${year - 1}-12`
        : `${year}-${String(month - 1).padStart(2, '0')}`;

      log.debug({ period, fiscalYearStart, priorPeriod }, 'CTA fiscal year context');

      // Get opening CTA from end of prior fiscal year
      const { totalDebit, totalCredit } = await ctaLedger.getDebitCreditTotals(consolidationGroupId, priorPeriod);
      const openingCTA = totalDebit - totalCredit; // TB convention

      // Calculate CTA net balance to plug the TB imbalance
      const ctaNetBalance = -tbImbalance; // Opposite sign to balance

      // Calculate period movement
      const ctaMovement = ctaNetBalance - openingCTA;

      log.info({ opening: openingCTA.toFixed(2), movement: ctaMovement.toFixed(2), net: ctaNetBalance.toFixed(2), consolidationCurrency }, 'CTA breakdown');

      // Entry 1: Accumulated Translation Adjustment (Equity) - opening from ledger
      const openingPresented = this.presentBalance('credit', openingCTA);
      const openingEntry: ConsolidatedTBEntry = {
        accountCode: 'ACTA',
        accountName: 'Accumulated Translation Adjustment',
        accountType: 'Equity',
        debitBalance: openingPresented.debit,
        creditBalance: openingPresented.credit,
        netBalance: openingCTA,
        companyBreakdown: [
          {
            companyId: 'LEDGER',
            companyName: 'Group CTA Ledger - Opening',
            originalCurrency: consolidationCurrency,
            originalDebit: openingPresented.debit,
            originalCredit: openingPresented.credit,
            exchangeRate: 1.0,
            rateType: 'ledger',
            translatedDebit: openingPresented.debit,
            translatedCredit: openingPresented.credit,
          },
        ],
        isEliminated: false,
      };

      // Entry 2: Translation Adjustment - Current Period (OCI/P&L) - movement
      const movementPresented = this.presentBalance('credit', ctaMovement);
      const movementEntry: ConsolidatedTBEntry = {
        accountCode: 'CTAMV',
        accountName: 'Translation Adjustment - Current Period',
        accountType: 'Other Comprehensive Income',
        debitBalance: movementPresented.debit,
        creditBalance: movementPresented.credit,
        netBalance: ctaMovement,
        companyBreakdown: [
          {
            companyId: 'CALCULATED',
            companyName: 'Calculated CTA Movement',
            originalCurrency: consolidationCurrency,
            originalDebit: movementPresented.debit,
            originalCredit: movementPresented.credit,
            exchangeRate: 1.0,
            rateType: 'calculated',
            translatedDebit: movementPresented.debit,
            translatedCredit: movementPresented.credit,
          },
        ],
        isEliminated: false,
      };

      return [openingEntry, movementEntry];
    } catch (error) {
      // NEVER return null - return 2 entries with 0 opening
      log.error({ error }, 'Failed to get CTA from ledger');
      log.warn({ movement: (-tbImbalance).toFixed(2) }, 'Using 0 opening CTA');

      const openingCTA = 0;
      const ctaMovement = -tbImbalance;

      const openingPresented = this.presentBalance('credit', openingCTA);
      const movementPresented = this.presentBalance('credit', ctaMovement);

      return [
        {
          accountCode: 'ACTA',
          accountName: 'Accumulated Translation Adjustment',
          accountType: 'Equity',
          debitBalance: openingPresented.debit,
          creditBalance: openingPresented.credit,
          netBalance: openingCTA,
          companyBreakdown: [
            {
              companyId: 'LEDGER',
              companyName: 'Group CTA Ledger - Opening (No entries)',
              originalCurrency: consolidationCurrency,
              originalDebit: openingPresented.debit,
              originalCredit: openingPresented.credit,
              exchangeRate: 1.0,
              rateType: 'ledger',
              translatedDebit: openingPresented.debit,
              translatedCredit: openingPresented.credit,
            },
          ],
          isEliminated: false,
        },
        {
          accountCode: 'CTAMV',
          accountName: 'Translation Adjustment - Current Period',
          accountType: 'Other Comprehensive Income',
          debitBalance: movementPresented.debit,
          creditBalance: movementPresented.credit,
          netBalance: ctaMovement,
          companyBreakdown: [
            {
              companyId: 'CALCULATED',
              companyName: 'Calculated CTA Movement',
              originalCurrency: consolidationCurrency,
              originalDebit: movementPresented.debit,
              originalCredit: movementPresented.credit,
              exchangeRate: 1.0,
              rateType: 'calculated',
              translatedDebit: movementPresented.debit,
              translatedCredit: movementPresented.credit,
            },
          ],
          isEliminated: false,
        },
      ];
    }
  }

  /**
   * Year-End Close: Post annual P&L to RE Ledger
   * This should be called ONCE at fiscal year-end to close P&L to RE
   * @param consolidationGroupId - The group ID
   * @param fiscalYearEndPeriod - The last period of fiscal year (e.g., "2024-12" for Dec 2024)
   * @param closedBy - User who is closing the year
   */
  async closeYearEndPL(
    consolidationGroupId: string,
    fiscalYearEndPeriod: string,
    closedBy: string = 'SYSTEM'
  ): Promise<{success: boolean; message: string; plAmount?: number}> {
    try {
      log.info({ fiscalYearEndPeriod }, 'Year-End Close: Closing P&L to RE');

      // Generate TB for the year-end period to get Revenue/Expense accounts
      const tbResult = await this.generateConsolidatedTB(
        consolidationGroupId,
        fiscalYearEndPeriod
      );

      // Calculate annual P&L from TB
      const plAmount = this.calculatePLFromTB(tbResult.trialBalance);

      log.info({ plAmount: plAmount.toFixed(2) }, 'Annual P&L for fiscal year');

      // Import RE Ledger Service
      const { GroupRELedgerService } = await import('./GroupRELedgerService');
      const reLedger = new GroupRELedgerService();

      // Post to RE ledger as year-end close entry
      await reLedger.postMonthlyPL({
        consolidationGroupId,
        period: fiscalYearEndPeriod,
        plAmount,
        sourceReference: `YEAR_END_CLOSE_${fiscalYearEndPeriod}`,
        createdBy: closedBy
      });

      log.info('Year-end P&L posted to RE ledger');

      return {
        success: true,
        message: `Year-end P&L of ${plAmount.toFixed(2)} posted to RE ledger for period ${fiscalYearEndPeriod}`,
        plAmount
      };
    } catch (error: any) {
      log.error({ error }, 'Year-end close failed');
      return {
        success: false,
        message: error.message || 'Year-end close failed'
      };
    }
  }

  /**
   * Year-End Close: Post annual CTA movement to CTA Ledger
   * Works exactly like closeYearEndPL but for CTA
   * @param consolidationGroupId - The group ID
   * @param fiscalYearEndPeriod - The last period of fiscal year (e.g., "2024-12" for Dec 2024)
   * @param closedBy - User who is closing the year
   */
  async closeYearEndCTA(
    consolidationGroupId: string,
    fiscalYearEndPeriod: string,
    closedBy: string = 'SYSTEM'
  ): Promise<{success: boolean; message: string; ctaAmount?: number}> {
    try {
      log.info({ fiscalYearEndPeriod }, 'Year-End Close: Closing CTA to Ledger');

      // Generate TB for year-end period
      const tbResult = await this.generateConsolidatedTB(
        consolidationGroupId,
        fiscalYearEndPeriod
      );

      // Find the CTA movement entry in TB (Translation Adjustment - Current Period)
      const openingEntry = tbResult.trialBalance.find(e => e.accountCode === 'ACTA');
      const movementEntry = tbResult.trialBalance.find(e => e.accountCode === 'CTAMV');

      if (!movementEntry) {
        throw new Error('CTA movement entry (CTAMV) not found in TB');
      }

      // Post only the MOVEMENT to ledger - the opening is already in the ledger from prior year
      // The movement amount matches "Translation Adjustment - Current Period" in the TB
      const ctaAmount = movementEntry.netBalance;

      log.info({ opening: openingEntry?.netBalance.toFixed(2) || '0.00', movement: ctaAmount.toFixed(2) }, 'CTA year-end close amounts');

      // Import CTA Ledger Service
      const { GroupCTALedgerService } = await import('./GroupCTALedgerService');
      const ctaLedger = new GroupCTALedgerService();

      // IMPORTANT: Negate ctaAmount when posting to ledger
      // TB convention: positive = debit, negative = credit
      // Ledger: we store debits as debits, credits as credits
      // So we need to flip the sign to maintain correct balance
      const ledgerAmount = -ctaAmount;

      // Post movement to CTA ledger (adds to cumulative balance for next year's opening)
      await ctaLedger.postMonthlyCTA({
        consolidationGroupId,
        period: fiscalYearEndPeriod,
        ctaAmount: ledgerAmount,
        sourceReference: `YEAR_END_CLOSE_${fiscalYearEndPeriod}`,
        createdBy: closedBy
      });

      log.info('Year-end CTA movement posted to ledger');

      return {
        success: true,
        message: `Year-end CTA movement of ${ctaAmount.toFixed(2)} posted to CTA ledger for period ${fiscalYearEndPeriod}`,
        ctaAmount
      };
    } catch (error: any) {
      log.error({ error }, 'Year-end CTA close failed');
      return {
        success: false,
        message: error.message || 'Year-end CTA close failed'
      };
    }
  }
}
