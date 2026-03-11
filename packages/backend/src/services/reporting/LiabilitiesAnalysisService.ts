/**
 * LiabilitiesAnalysisService
 *
 * Responsible for: Generating liabilities analysis reports with opening/closing balances, movements, and FX effects across selected accounts
 * NOT responsible for: Balance sheet presentation or account classification — uses Consolidated COA for account selection
 *
 * Key functions:
 *   - getLiabilityAccounts: Returns available liability accounts from the consolidated chart of accounts
 *   - generateLiabilitiesAnalysis: Produces a multi-period month-on-month analysis with company breakdowns and FX effects
 *
 * Dependencies: config/database (Prisma client)
 *
 * Notes: Group-only service (requires consolidationGroupId). Expands quarter/year/range periods into
 *        individual months for month-on-month columns. Uses closing exchange rates for balance translation.
 *        FX effects are derived as the residual between translated closing and (translated opening + translated movement).
 */
import prisma from "../../config/database";
import { loggers } from '../../utils/logger';

const log = loggers.service;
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
  isConsolidated?: boolean; // Defaults to true; set false for single-entity reports to include intercompany accounts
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

export interface PeriodColumnData {
  period: string;       // "2025-07"
  periodLabel: string;  // "31-Jul-25"
  accountBalances: LiabilityAccountBalance[];
  totalOpeningBalance: number;
  totalAdditions: number;
  totalPayments: number;
  netMovement: number;
  fxEffects: number;
  totalClosingBalance: number;
  companyBreakdown: LiabilityCompanyBreakdown[];
}

export interface LiabilitiesAnalysisResult {
  consolidationGroupId: string;
  periodEnd: string;
  periodLabel: string;
  consolidationCurrency: string;
  generatedAt: string;

  // Overall range totals (first month opening → last month closing)
  accountBalances: LiabilityAccountBalance[];
  totalOpeningBalance: number;
  totalAdditions: number;
  totalPayments: number;
  netMovement: number;
  fxEffects: number;
  totalClosingBalance: number;
  companyBreakdown: LiabilityCompanyBreakdown[];

  // Multi-period: one entry per month
  periods: PeriodColumnData[];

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
   * Generate liabilities analysis report with multi-period support.
   * Quarter/Year/Range → one column per month; single month → one column.
   */
  async generateLiabilitiesAnalysis(
    request: LiabilitiesAnalysisRequest
  ): Promise<LiabilitiesAnalysisResult> {
    log.info({ period: request.periodEnd, selectedAccountCount: request.selectedAccountCodes.length, consolidationGroupId: request.consolidationGroupId }, 'Liabilities Analysis generation started');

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

    const isConsolidated = request.isConsolidated !== false; // Default true for backward compatibility
    const consolidationCurrency = group.consolidationCurrency || group.parentCompany.functionalCurrency;
    const companies: Company[] = [group.parentCompany];
    for (const member of group.members) {
      companies.push(member.company);
    }

    log.debug({ companyCount: companies.length, consolidationCurrency }, 'Consolidating companies for liabilities analysis');

    // Get Group COA account names for the selected codes
    const groupCOAAccounts = await prisma.consolidatedChartOfAccounts.findMany({
      where: {
        consolidationGroupId: request.consolidationGroupId,
        accountCode: { in: request.selectedAccountCodes },
      },
    });
    const accountNameMap = new Map(groupCOAAccounts.map((a) => [a.accountCode, a.accountName]));

    // Pre-fetch company accounts once (reused across all months)
    const companyAccountsCache = new Map<string, Array<{ id: string; accountCode: string }>>();
    for (const company of companies) {
      const companyAccounts = await prisma.account.findMany({
        where: {
          companyId: company.id,
          accountCode: { in: request.selectedAccountCodes },
          isActive: true,
          ...(isConsolidated ? { isIntercompany: false } : {}),
        },
        select: { id: true, accountCode: true },
      });
      if (companyAccounts.length > 0) {
        companyAccountsCache.set(company.id, companyAccounts);
      }
    }

    // Expand period to individual months
    const months = this.expandPeriodToMonths(request.periodEnd);
    log.debug({ monthCount: months.length, months }, 'Period expanded to months');

    // Fetch exchange rates for all months + prior month (for first month's opening)
    const priorMonth = this.getPriorMonth(months[0]);
    const allRatePeriods = [priorMonth, ...months];
    const allRates = await prisma.globalExchangeRate.findMany({
      where: { period: { in: allRatePeriods }, isActive: true },
    });

    // Generate data for each month
    const periods: PeriodColumnData[] = [];

    for (const month of months) {
      const columnData = await this.generateForSingleMonth(
        month,
        companies,
        request.selectedAccountCodes,
        accountNameMap,
        companyAccountsCache,
        consolidationCurrency,
        allRates,
        isConsolidated
      );
      periods.push(columnData);
    }

    // Calculate overall range totals
    const firstPeriod = periods[0];
    const lastPeriod = periods[periods.length - 1];

    const overallAdditions = periods.reduce((sum, p) => sum + p.totalAdditions, 0);
    const overallPayments = periods.reduce((sum, p) => sum + p.totalPayments, 0);
    const overallNetMovement = overallAdditions - overallPayments;
    const overallFxEffects = lastPeriod.totalClosingBalance - (firstPeriod.totalOpeningBalance + overallNetMovement);

    // Overall account balances: first month opening, last month closing
    const overallAccountBalances: LiabilityAccountBalance[] = request.selectedAccountCodes.map((code) => {
      const firstAb = firstPeriod.accountBalances.find((a) => a.accountCode === code);
      const lastAb = lastPeriod.accountBalances.find((a) => a.accountCode === code);
      return {
        accountCode: code,
        accountName: accountNameMap.get(code) || code,
        openingBalance: firstAb?.openingBalance || 0,
        closingBalance: lastAb?.closingBalance || 0,
      };
    }).sort((a, b) => a.accountCode.localeCompare(b.accountCode));

    const resolvedPeriodEnd = this.resolveToEndMonth(request.periodEnd);
    const periodLabel = this.formatPeriodLabel(resolvedPeriodEnd);

    log.info({ overallOpening: firstPeriod.totalOpeningBalance, overallAdditions, overallPayments, overallNetMovement, overallFxEffects, overallClosing: lastPeriod.totalClosingBalance }, 'Liabilities Analysis generation complete');

    return {
      consolidationGroupId: request.consolidationGroupId,
      periodEnd: request.periodEnd,
      periodLabel,
      consolidationCurrency,
      generatedAt: new Date().toISOString(),
      accountBalances: overallAccountBalances,
      totalOpeningBalance: firstPeriod.totalOpeningBalance,
      totalAdditions: overallAdditions,
      totalPayments: overallPayments,
      netMovement: overallNetMovement,
      fxEffects: overallFxEffects,
      totalClosingBalance: lastPeriod.totalClosingBalance,
      companyBreakdown: lastPeriod.companyBreakdown,
      periods,
      validation,
    };
  }

  // ============================================================
  // Single-Month Calculation
  // ============================================================

  /**
   * Generate data for a single month, aggregated across all companies.
   */
  private async generateForSingleMonth(
    month: string,
    companies: Company[],
    selectedAccountCodes: string[],
    accountNameMap: Map<string, string>,
    companyAccountsCache: Map<string, Array<{ id: string; accountCode: string }>>,
    consolidationCurrency: string,
    allRates: GlobalExchangeRate[],
    isConsolidated: boolean = true
  ): Promise<PeriodColumnData> {
    const priorMonth = this.getPriorMonth(month);
    const periodStartDate = `${month}-01`;
    const periodEndDate = this.getLastDayOfMonth(month);
    const priorPeriodEndDate = this.getLastDayOfMonth(priorMonth);

    // Filter rates for this month and prior month
    const currentRates = allRates.filter((r) => r.period === month);
    const priorRates = allRates.filter((r) => r.period === priorMonth);

    // Initialize per-account accumulators
    const accountBalanceMap = new Map<string, LiabilityAccountBalance>();
    for (const code of selectedAccountCodes) {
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
      const companyAccounts = companyAccountsCache.get(company.id);
      if (!companyAccounts || companyAccounts.length === 0) continue;

      const companyAccountIds = companyAccounts.map((a) => a.id);
      const codeToIdMap = new Map(companyAccounts.map((a) => [a.accountCode, a.id]));

      // Get opening balances (cumulative to prior period end)
      const openingBalances = await this.getAccountBalances(
        company.id, companyAccountIds, priorPeriodEndDate, isConsolidated
      );

      // Get closing balances (cumulative to current period end)
      const closingBalances = await this.getAccountBalances(
        company.id, companyAccountIds, periodEndDate, isConsolidated
      );

      // Get period movements
      const movements = await this.getPeriodMovements(
        company.id, companyAccountIds, periodStartDate, periodEndDate
      );

      // Build maps by accountCode
      const openingMap = new Map<string, number>();
      const closingMap = new Map<string, number>();
      for (const ob of openingBalances) openingMap.set(ob.accountCode, ob.balance);
      for (const cb of closingBalances) closingMap.set(cb.accountCode, cb.balance);

      // Accumulate per-account balances (translated)
      let companyOpening = 0;
      let companyClosing = 0;

      for (const code of selectedAccountCodes) {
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

    const accountBalances = Array.from(accountBalanceMap.values())
      .sort((a, b) => a.accountCode.localeCompare(b.accountCode));

    const netMovement = totalAdditions - totalPayments;
    const fxEffects = totalClosingBalance - (totalOpeningBalance + netMovement);

    return {
      period: month,
      periodLabel: this.formatPeriodLabel(month),
      accountBalances,
      totalOpeningBalance,
      totalAdditions,
      totalPayments,
      netMovement,
      fxEffects,
      totalClosingBalance,
      companyBreakdown: companyBreakdowns,
    };
  }

  // ============================================================
  // Private Helper Methods
  // ============================================================

  /**
   * Expand a period to its constituent months (not YTD).
   * "2025-09" → ["2025-09"]
   * "2025-Q3" → ["2025-07", "2025-08", "2025-09"]
   * "2025"    → ["2025-01", ..., "2025-12"]
   * "2025-04:2025-09" → ["2025-04", ..., "2025-09"]
   */
  private expandPeriodToMonths(period: string): string[] {
    // Range: YYYY-MM:YYYY-MM
    if (/^\d{4}-\d{2}:\d{4}-\d{2}$/.test(period)) {
      const [start, end] = period.split(":");
      return this.generateMonthRange(start, end);
    }
    // Year: YYYY
    if (/^\d{4}$/.test(period)) {
      return Array.from({ length: 12 }, (_, i) =>
        `${period}-${String(i + 1).padStart(2, "0")}`
      );
    }
    // Quarter: YYYY-QN
    if (/^\d{4}-Q[1-4]$/.test(period)) {
      const [year, qStr] = period.split("-");
      const q = parseInt(qStr.substring(1));
      const startMonth = (q - 1) * 3 + 1;
      const endMonth = q * 3;
      return Array.from({ length: endMonth - startMonth + 1 }, (_, i) =>
        `${year}-${String(startMonth + i).padStart(2, "0")}`
      );
    }
    // Single month: YYYY-MM
    return [period];
  }

  /**
   * Generate array of YYYY-MM strings from start to end (inclusive)
   */
  private generateMonthRange(start: string, end: string): string[] {
    const [startYear, startMonth] = start.split("-").map(Number);
    const [endYear, endMonth] = end.split("-").map(Number);
    const months: string[] = [];
    let y = startYear;
    let m = startMonth;
    while (y < endYear || (y === endYear && m <= endMonth)) {
      months.push(`${y}-${String(m).padStart(2, "0")}`);
      m++;
      if (m > 12) { m = 1; y++; }
    }
    return months;
  }

  /**
   * Get the month immediately before a given YYYY-MM
   */
  private getPriorMonth(period: string): string {
    const [year, month] = period.split("-").map(Number);
    if (month === 1) return `${year - 1}-12`;
    return `${year}-${String(month - 1).padStart(2, "0")}`;
  }

  /**
   * Get cumulative balances for specific accounts as of a date
   * Returns credit-normal balance (credit - debit) for liability accounts
   */
  private async getAccountBalances(
    companyId: string,
    accountIds: string[],
    asOfDate: string,
    isConsolidated: boolean = true
  ): Promise<Array<{ accountId: string; accountCode: string; accountName: string; balance: number }>> {
    if (accountIds.length === 0) return [];

    // Exclude intercompany accounts only for consolidated reports to avoid double-counting
    const intercompanyFilter = isConsolidated ? `AND a."isIntercompany" = false` : '';

    const result: Array<{
      accountId: string;
      accountCode: string;
      accountName: string;
      balance: string;
    }> = await prisma.$queryRawUnsafe(`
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
      WHERE a.id = ANY($1::text[])
        AND a."companyId" = $2
        ${intercompanyFilter}
        AND ft."isPosted" = true
        AND ft."status" = 'POSTED'
        AND ft."transactionDate" <= $3
      GROUP BY a.id, a."accountCode", a."accountName"
    `, accountIds, companyId, asOfDate);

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

    log.warn({ fromCurrency, toCurrency }, 'No exchange rate found, returning unconverted amount');
    return amount;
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
}
