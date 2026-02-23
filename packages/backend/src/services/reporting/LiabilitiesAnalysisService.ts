// FILE: packages/backend/src/services/reporting/LiabilitiesAnalysisService.ts
// Liabilities Analysis Service (Group-Only, Consolidated COA)
// Generates liabilities analysis reports using the consolidated chart of accounts.
// Aggregates balances across all member companies by accountCode, matching the
// consolidated trial balance approach with FX translation.

import prisma from "../../config/database";
import { GlobalExchangeRate, Company } from "@prisma/client";

// ============================================================
// Request/Response Interfaces
// ============================================================

export interface LiabilityAccountsRequest {
  consolidationGroupId: string;
}

export interface LiabilityAccountOption {
  accountCode: string;
  accountName: string;
  balanceSheetCategory: string | null;
}

export interface LiabilitiesAnalysisRequest {
  consolidationGroupId: string;
  periodEnd: string; // Format: YYYY-MM, YYYY-QN, YYYY, or YYYY-MM:YYYY-MM
  selectedAccountCodes: string[];
}

export interface LiabilityAccountBalance {
  accountCode: string;
  accountName: string;
  openingBalance: number;
  closingBalance: number;
}

export interface LiabilityCompanyBreakdown {
  companyId: string;
  companyName: string;
  originalCurrency: string;
  openingBalance: number;
  totalAdditions: number;
  totalPayments: number;
  netMovement: number;
  closingBalance: number;
  exchangeRate: number;
  translatedOpening: number;
  translatedAdditions: number;
  translatedPayments: number;
  translatedNetMovement: number;
  translatedClosing: number;
}

export interface LiabilitiesAnalysisResult {
  consolidationGroupId: string;
  periodEnd: string;
  periodLabel: string;
  consolidationCurrency: string;
  generatedAt: string;

  // Section 1: Opening balances per consolidated account
  accountBalances: LiabilityAccountBalance[];
  totalOpeningBalance: number;

  // Section 2: Movement summary
  totalAdditions: number;
  totalPayments: number;
  netMovement: number;
  fxEffects: number;
  totalClosingBalance: number;

  // Company breakdown
  companyBreakdown: LiabilityCompanyBreakdown[];

  validation: {
    errors: string[];
    warnings: string[];
  };
}

// ============================================================
// Service Class
// ============================================================

export class LiabilitiesAnalysisService {
  /**
   * Get all available liability accounts from the consolidated chart of accounts
   */
  async getLiabilityAccounts(
    request: LiabilityAccountsRequest
  ): Promise<LiabilityAccountOption[]> {
    if (!request.consolidationGroupId) {
      throw new Error("consolidationGroupId is required");
    }

    const accounts = await prisma.consolidatedChartOfAccounts.findMany({
      where: {
        consolidationGroupId: request.consolidationGroupId,
        accountType: { contains: "liabilit", mode: "insensitive" },
        isActive: true,
        eliminateIntercompany: false,
      },
      orderBy: [{ accountCode: "asc" }],
    });

    return accounts.map((a) => ({
      accountCode: a.accountCode,
      accountName: a.accountName,
      balanceSheetCategory: a.balanceSheetCategory,
    }));
  }

  /**
   * Generate liabilities analysis report
   * Aggregates across all member companies by accountCode (matching consolidated TB pattern)
   */
  async generateLiabilitiesAnalysis(
    request: LiabilitiesAnalysisRequest
  ): Promise<LiabilitiesAnalysisResult> {
    console.log("\n");
    console.log("=".repeat(80));
    console.log("📋 LIABILITIES ANALYSIS GENERATION STARTED");
    console.log("=".repeat(80));
    console.log(`   Period: ${request.periodEnd}`);
    console.log(`   Selected account codes: ${request.selectedAccountCodes.length}`);

    const validation = { errors: [] as string[], warnings: [] as string[] };

    // Validate request
    if (!request.consolidationGroupId) {
      throw new Error("consolidationGroupId is required");
    }
    if (!request.periodEnd) {
      throw new Error("periodEnd is required");
    }
    if (!request.selectedAccountCodes || request.selectedAccountCodes.length === 0) {
      throw new Error("At least one account must be selected");
    }

    // Get group details
    const group = await prisma.consolidationGroup.findUnique({
      where: { id: request.consolidationGroupId },
      include: {
        parentCompany: true,
        members: {
          where: { memberStatus: "active" },
          include: { company: true },
        },
      },
    });

    if (!group) {
      throw new Error(`Consolidation group ${request.consolidationGroupId} not found`);
    }

    const consolidationCurrency = group.consolidationCurrency || group.parentCompany.functionalCurrency;
    const companies: Company[] = [group.parentCompany];
    for (const member of group.members) {
      companies.push(member.company);
    }

    console.log(`   📊 Consolidating ${companies.length} companies → ${consolidationCurrency}`);

    // Resolve periods
    const resolvedPeriodEnd = this.resolveToEndMonth(request.periodEnd);
    const priorPeriod = this.getBalancePriorPeriod(request.periodEnd);
    const periodStartDate = `${this.resolveToStartMonth(request.periodEnd)}-01`;
    const periodEndDate = this.getLastDayOfMonth(resolvedPeriodEnd);
    const priorPeriodEndDate = this.getLastDayOfMonth(priorPeriod);

    console.log(`   Prior period end: ${priorPeriodEndDate}`);
    console.log(`   Period range: ${periodStartDate} to ${periodEndDate}`);

    // Get exchange rates for both periods
    const currentRates = await this.getExchangeRates(resolvedPeriodEnd, consolidationCurrency);
    const priorRates = await this.getExchangeRates(priorPeriod, consolidationCurrency);

    // Get Group COA account names for the selected codes
    const groupCOAAccounts = await prisma.consolidatedChartOfAccounts.findMany({
      where: {
        consolidationGroupId: request.consolidationGroupId,
        accountCode: { in: request.selectedAccountCodes },
      },
    });
    const accountNameMap = new Map(groupCOAAccounts.map((a) => [a.accountCode, a.accountName]));

    // ================================================================
    // Aggregate balances across all companies by accountCode
    // ================================================================
    console.log("\n   📊 Calculating consolidated account balances...");

    // Initialize per-account accumulators
    const accountBalanceMap = new Map<string, LiabilityAccountBalance>();
    for (const code of request.selectedAccountCodes) {
      accountBalanceMap.set(code, {
        accountCode: code,
        accountName: accountNameMap.get(code) || code,
        openingBalance: 0,
        closingBalance: 0,
      });
    }

    let totalOpeningBalance = 0;
    let totalClosingBalance = 0;
    let totalAdditions = 0;
    let totalPayments = 0;
    const companyBreakdowns: LiabilityCompanyBreakdown[] = [];

    for (const company of companies) {
      // Find company accounts matching the selected codes
      const companyAccounts = await prisma.account.findMany({
        where: {
          companyId: company.id,
          accountCode: { in: request.selectedAccountCodes },
          isActive: true,
          isIntercompany: false,
        },
        select: { id: true, accountCode: true },
      });

      if (companyAccounts.length === 0) continue;

      const companyAccountIds = companyAccounts.map((a) => a.id);
      const codeToIdMap = new Map(companyAccounts.map((a) => [a.accountCode, a.id]));

      // Get opening balances per account (cumulative to prior period end)
      const openingBalances = await this.getAccountBalances(
        company.id,
        companyAccountIds,
        priorPeriodEndDate
      );

      // Get closing balances per account (cumulative to current period end)
      const closingBalances = await this.getAccountBalances(
        company.id,
        companyAccountIds,
        periodEndDate
      );

      // Get period movements (total credits and debits)
      const movements = await this.getPeriodMovements(
        company.id,
        companyAccountIds,
        periodStartDate,
        periodEndDate
      );

      // Build opening/closing maps by accountCode
      const openingMap = new Map<string, number>();
      const closingMap = new Map<string, number>();

      for (const ob of openingBalances) {
        openingMap.set(ob.accountCode, ob.balance);
      }
      for (const cb of closingBalances) {
        closingMap.set(cb.accountCode, cb.balance);
      }

      // Accumulate per-account balances (translated)
      let companyOpening = 0;
      let companyClosing = 0;

      for (const code of request.selectedAccountCodes) {
        if (!codeToIdMap.has(code)) continue;

        const opening = openingMap.get(code) || 0;
        const closing = closingMap.get(code) || 0;

        const translatedOpening = this.translateAmount(
          opening, company.functionalCurrency, consolidationCurrency, priorRates
        );
        const translatedClosing = this.translateAmount(
          closing, company.functionalCurrency, consolidationCurrency, currentRates
        );

        const entry = accountBalanceMap.get(code)!;
        entry.openingBalance += translatedOpening;
        entry.closingBalance += translatedClosing;

        companyOpening += opening;
        companyClosing += closing;
      }

      // Translate company-level movements
      const translatedCompanyOpening = this.translateAmount(
        companyOpening, company.functionalCurrency, consolidationCurrency, priorRates
      );
      const translatedCompanyClosing = this.translateAmount(
        companyClosing, company.functionalCurrency, consolidationCurrency, currentRates
      );
      const translatedAdditions = this.translateAmount(
        movements.totalCredits, company.functionalCurrency, consolidationCurrency, currentRates
      );
      const translatedPayments = this.translateAmount(
        movements.totalDebits, company.functionalCurrency, consolidationCurrency, currentRates
      );
      const translatedNetMovement = translatedAdditions - translatedPayments;

      totalOpeningBalance += translatedCompanyOpening;
      totalClosingBalance += translatedCompanyClosing;
      totalAdditions += translatedAdditions;
      totalPayments += translatedPayments;

      // Determine effective exchange rate for display
      const rate = companyOpening !== 0
        ? translatedCompanyOpening / companyOpening
        : companyClosing !== 0
        ? translatedCompanyClosing / companyClosing
        : 1;

      // Only include companies that have relevant accounts
      if (companyOpening !== 0 || companyClosing !== 0 || movements.totalCredits !== 0 || movements.totalDebits !== 0) {
        companyBreakdowns.push({
          companyId: company.id,
          companyName: company.name,
          originalCurrency: company.functionalCurrency,
          openingBalance: companyOpening,
          totalAdditions: movements.totalCredits,
          totalPayments: movements.totalDebits,
          netMovement: movements.totalCredits - movements.totalDebits,
          closingBalance: companyClosing,
          exchangeRate: rate,
          translatedOpening: translatedCompanyOpening,
          translatedAdditions,
          translatedPayments,
          translatedNetMovement,
          translatedClosing: translatedCompanyClosing,
        });
      }
    }

    // Convert accountBalanceMap to sorted array
    const accountBalances = Array.from(accountBalanceMap.values())
      .sort((a, b) => a.accountCode.localeCompare(b.accountCode));

    // Calculate net movement and FX effects (balancing figure)
    const netMovement = totalAdditions - totalPayments;
    const fxEffects = totalClosingBalance - (totalOpeningBalance + netMovement);

    // Generate period label
    const periodLabel = this.formatPeriodLabel(resolvedPeriodEnd);

    console.log(`\n   Opening Balance: ${totalOpeningBalance.toFixed(2)}`);
    console.log(`   Total Additions: ${totalAdditions.toFixed(2)}`);
    console.log(`   Total Payments: ${totalPayments.toFixed(2)}`);
    console.log(`   Net Movement: ${netMovement.toFixed(2)}`);
    console.log(`   FX Effects: ${fxEffects.toFixed(2)}`);
    console.log(`   Closing Balance: ${totalClosingBalance.toFixed(2)}`);
    console.log("\n   ✅ Liabilities Analysis generation complete");
    console.log("=".repeat(80));

    return {
      consolidationGroupId: request.consolidationGroupId,
      periodEnd: request.periodEnd,
      periodLabel,
      consolidationCurrency,
      generatedAt: new Date().toISOString(),
      accountBalances,
      totalOpeningBalance,
      totalAdditions,
      totalPayments,
      netMovement,
      fxEffects,
      totalClosingBalance,
      companyBreakdown: companyBreakdowns,
      validation,
    };
  }

  // ============================================================
  // Private Helper Methods
  // ============================================================

  /**
   * Get cumulative balances for specific accounts as of a date
   * Returns credit-normal balance (credit - debit) for liability accounts
   */
  private async getAccountBalances(
    companyId: string,
    accountIds: string[],
    asOfDate: string
  ): Promise<Array<{ accountId: string; accountCode: string; accountName: string; balance: number }>> {
    if (accountIds.length === 0) return [];

    const result: Array<{
      accountId: string;
      accountCode: string;
      accountName: string;
      balance: string;
    }> = await prisma.$queryRaw`
      SELECT
        a.id as "accountId",
        a."accountCode",
        a."accountName",
        COALESCE(SUM(
          COALESCE(tl."creditAmountFunctional", 0) - COALESCE(tl."debitAmountFunctional", 0)
        ), 0)::TEXT as balance
      FROM accounts a
      JOIN transaction_lines tl ON tl."accountId" = a.id
      JOIN financial_transactions ft ON tl."transactionId" = ft.id
      WHERE a.id = ANY(${accountIds})
        AND a."companyId" = ${companyId}
        AND a."isIntercompany" = false
        AND ft."isPosted" = true
        AND ft."status" = 'POSTED'
        AND ft."transactionDate" <= ${asOfDate}
      GROUP BY a.id, a."accountCode", a."accountName"
    `;

    return result.map((r) => ({
      accountId: r.accountId,
      accountCode: r.accountCode,
      accountName: r.accountName,
      balance: parseFloat(r.balance || "0"),
    }));
  }

  /**
   * Get period movements (total credits and debits) for selected accounts within a date range
   */
  private async getPeriodMovements(
    companyId: string,
    accountIds: string[],
    periodStartDate: string,
    periodEndDate: string
  ): Promise<{ totalCredits: number; totalDebits: number }> {
    if (accountIds.length === 0) {
      return { totalCredits: 0, totalDebits: 0 };
    }

    const result: Array<{
      totalCredits: string;
      totalDebits: string;
    }> = await prisma.$queryRaw`
      SELECT
        COALESCE(SUM(COALESCE(tl."creditAmountFunctional", 0)), 0)::TEXT as "totalCredits",
        COALESCE(SUM(COALESCE(tl."debitAmountFunctional", 0)), 0)::TEXT as "totalDebits"
      FROM transaction_lines tl
      JOIN financial_transactions ft ON tl."transactionId" = ft.id
      WHERE ft."companyId" = ${companyId}
        AND ft."transactionDate" >= ${periodStartDate}
        AND ft."transactionDate" <= ${periodEndDate}
        AND ft."isPosted" = true
        AND ft."status" = 'POSTED'
        AND tl."accountId" = ANY(${accountIds})
    `;

    return {
      totalCredits: parseFloat(result[0]?.totalCredits || "0"),
      totalDebits: parseFloat(result[0]?.totalDebits || "0"),
    };
  }

  /**
   * Format period end as display label (e.g., "31-Jan-24")
   */
  private formatPeriodLabel(periodYYYYMM: string): string {
    const [year, month] = periodYYYYMM.split("-").map(Number);
    const lastDay = new Date(year, month, 0).getDate();
    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
                        "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const shortYear = String(year).slice(-2);
    return `${lastDay}-${monthNames[month - 1]}-${shortYear}`;
  }

  /**
   * Translate amount from one currency to another using closing rate
   */
  private translateAmount(
    amount: number,
    fromCurrency: string,
    toCurrency: string,
    exchangeRates: GlobalExchangeRate[]
  ): number {
    if (fromCurrency === toCurrency || amount === 0) {
      return amount;
    }

    const rate = exchangeRates.find(
      (r) =>
        r.fromCurrency === fromCurrency &&
        r.toCurrency === toCurrency &&
        r.rateType === "closing"
    );

    if (rate) {
      return amount * parseFloat(rate.exchangeRate.toString());
    }

    const inverseRate = exchangeRates.find(
      (r) =>
        r.fromCurrency === toCurrency &&
        r.toCurrency === fromCurrency &&
        r.rateType === "closing"
    );

    if (inverseRate) {
      return amount / parseFloat(inverseRate.exchangeRate.toString());
    }

    console.warn(`      ⚠️ No exchange rate found for ${fromCurrency}→${toCurrency}`);
    return amount;
  }

  /**
   * Get exchange rates for a period
   */
  private async getExchangeRates(
    period: string,
    baseCurrency: string
  ): Promise<GlobalExchangeRate[]> {
    return prisma.globalExchangeRate.findMany({
      where: { period, isActive: true },
    });
  }

  /**
   * Get the last day of a month in YYYY-MM-DD format
   */
  private getLastDayOfMonth(period: string): string {
    const [year, month] = period.split("-").map(Number);
    const lastDay = new Date(year, month, 0).getDate();
    return `${period}-${String(lastDay).padStart(2, "0")}`;
  }

  /**
   * Resolve any period format to its ending YYYY-MM
   */
  private resolveToEndMonth(period: string): string {
    if (/^\d{4}-Q[1-4]$/.test(period)) {
      const [year, quarter] = period.split("-");
      const q = parseInt(quarter.substring(1));
      const endMonth = q * 3;
      return `${year}-${String(endMonth).padStart(2, "0")}`;
    }
    if (/^\d{4}$/.test(period)) {
      return `${period}-12`;
    }
    if (/^\d{4}-\d{2}:\d{4}-\d{2}$/.test(period)) {
      return period.split(":")[1];
    }
    return period;
  }

  /**
   * Resolve any period format to its starting YYYY-MM
   */
  private resolveToStartMonth(period: string): string {
    if (/^\d{4}-Q[1-4]$/.test(period)) {
      const [year, quarter] = period.split("-");
      const q = parseInt(quarter.substring(1));
      const startMonth = (q - 1) * 3 + 1;
      return `${year}-${String(startMonth).padStart(2, "0")}`;
    }
    if (/^\d{4}$/.test(period)) {
      return `${period}-01`;
    }
    if (/^\d{4}-\d{2}:\d{4}-\d{2}$/.test(period)) {
      return period.split(":")[0];
    }
    return period;
  }

  /**
   * Get the prior period for opening balances
   * Returns the month immediately before the period starts
   */
  private getBalancePriorPeriod(period: string): string {
    const startMonth = this.resolveToStartMonth(period);
    const [year, month] = startMonth.split("-").map(Number);
    if (month === 1) {
      return `${year - 1}-12`;
    }
    return `${year}-${String(month - 1).padStart(2, "0")}`;
  }
}
