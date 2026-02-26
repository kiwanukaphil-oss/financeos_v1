/**
 * FinancialReportingService
 *
 * Responsible for: Generating IFRS-compliant Trial Balance reports with correct Retained Earnings calculation
 * NOT responsible for: Balance sheet/P&L presentation — delegates to DimensionalBSService and DimensionalPLService
 *
 * Key functions:
 *   - getTrialBalance: Generates a full trial balance with cumulative BS and period-only P&L balances
 *   - calculateRetainedEarnings: Computes retained earnings from prior-period revenue and expenses
 *   - calculateAccountBalance: Determines individual account balance per IFRS rules (cumulative vs period)
 *   - getExpenseSummaryByFunction: Groups expenses by functional classification for the period
 *
 * Dependencies: config/database (Prisma client)
 *
 * Notes: Retained Earnings uses a dedicated calculation path (not direct ledger balance) to ensure
 *        IFRS compliance. The RE account must be unique per company (accountType = 'Retained Earnings').
 */
import { Prisma } from "@prisma/client";
import { Decimal } from "@prisma/client/runtime/library";
import prisma from '../../config/database';
import { loggers } from '../../utils/logger';

const log = loggers.service;

export interface TrialBalanceRow {
  accountId: string;
  accountCode: string;
  accountName: string;
  accountType: string;
  financialStatementCategory: string;
  debitBalance: Decimal;
  creditBalance: Decimal;
  isDebitBalance: boolean;
  normalBalance: "debit" | "credit";
  isRetainedEarnings?: boolean;
  calculationMethod?: "cumulative" | "period-only" | "retained-earnings";
}

export interface TrialBalanceSummary {
  totalDebits: Decimal;
  totalCredits: Decimal;
  isBalanced: boolean;
  variance: Decimal;
  periodInfo: {
    period: string;
    periodStart: string;
    periodEnd: string;
    isYearEnd: boolean;
  };
  accountCounts: {
    assets: number;
    liabilities: number;
    equity: number;
    revenue: number;
    expenses: number;
  };
  retainedEarningsCalculation?: {
    priorPeriodRevenue: Decimal;
    priorPeriodExpenses: Decimal;
    priorPeriodNetIncome: Decimal;
    calculatedRetainedEarnings: Decimal;
  };
}

export interface TrialBalanceReport {
  rows: TrialBalanceRow[];
  summary: TrialBalanceSummary;
  companyInfo: {
    companyId: string;
    companyName: string;
    functionalCurrency: string;
  };
}

export class FinancialReportingService {
  /**
   * Generates an IFRS-compliant Trial Balance report with correct Retained Earnings calculation.
   *
   * IFRS Requirements:
   * - Balance Sheet items (Assets, Liabilities, Share Capital): Cumulative balances to period end
   * - Income Statement items (Revenue, Expenses): Period-only totals
   * - Retained Earnings: Sum(All Prior Period Revenue - Expenses) ONLY
   *
   * @param companyId The ID of the company
   * @param periodRange Date range in format "YYYY-MM-DD:YYYY-MM-DD" or "YYYY-MM" for month
   * @returns Complete Trial Balance report with IFRS compliance
   */
  async getTrialBalance(
    companyId: string,
    periodRange: string,
    includeZeroBalances: boolean = false
  ): Promise<TrialBalanceReport> {
    log.info({ companyId, periodRange }, 'Generating IFRS Trial Balance');

    // Parse the period range
    const { periodStart, periodEnd, isYearEnd } =
      this.parsePeriodRange(periodRange);

    // Get company information
    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: {
        id: true,
        name: true,
        functionalCurrency: true,
        fiscalYearEndMonth: true,
      },
    });

    if (!company) {
      throw new Error(`Company with ID ${companyId} not found`);
    }

    log.debug({ periodStart, periodEnd }, 'Period range parsed');

    // Get all accounts for the company with their classifications
    const accounts = await prisma.account.findMany({
      where: {
        companyId: companyId,
        isActive: true,
      },
      select: {
        id: true,
        accountCode: true,
        accountName: true,
        accountType: true,
        financialStatementCategory: true,
        normalBalance: true,
      },
      orderBy: { accountCode: "asc" },
    });

    log.debug({ accountCount: accounts.length }, 'Accounts loaded for trial balance');

    // First, calculate retained earnings as at prior year-end
    const retainedEarningsData = await this.calculateRetainedEarnings(
      companyId,
      periodEnd
    );

    // Validate Retained Earnings account presence and uniqueness
    const retainedEarningsAccounts = accounts.filter(
      (a) => a.accountType === "Retained Earnings"
    );
    if (retainedEarningsAccounts.length === 0) {
      throw new Error(
        "Missing Retained Earnings account. Please create one account with type 'Retained Earnings' before running the Trial Balance."
      );
    }
    if (retainedEarningsAccounts.length > 1) {
      throw new Error(
        "Multiple Retained Earnings accounts detected. Only one active 'Retained Earnings' account is allowed per company."
      );
    }

    // Calculate balances for each account according to IFRS rules
    const trialBalanceRows: TrialBalanceRow[] = [];

    for (const account of accounts) {
      const isRetainedEarnings = this.isRetainedEarningsAccount(account);

      let balanceData: TrialBalanceRow;

      if (isRetainedEarnings) {
        // Special handling for Retained Earnings
        balanceData = await this.createRetainedEarningsRow(
          account,
          retainedEarningsData.calculatedRetainedEarnings
        );
      } else {
        // Standard account processing
        balanceData = await this.calculateAccountBalance(
          account,
          companyId,
          periodStart,
          periodEnd,
          isYearEnd
        );
      }

      if (
        includeZeroBalances ||
        balanceData.debitBalance.gt(0) ||
        balanceData.creditBalance.gt(0)
      ) {
        trialBalanceRows.push(balanceData);
      }
    }

    // Calculate summary statistics
    const summary = this.calculateTrialBalanceSummary(
      trialBalanceRows,
      periodRange,
      periodStart,
      periodEnd,
      isYearEnd,
      retainedEarningsData
    );

    log.info({ accountCount: trialBalanceRows.length, isBalanced: summary.isBalanced }, 'Trial Balance generated');

    return {
      rows: trialBalanceRows,
      summary,
      companyInfo: {
        companyId: company.id,
        companyName: company.name,
        functionalCurrency: company.functionalCurrency,
      },
    };
  }

  /**
   * FINAL CORRECTED: Retained Earnings calculation with proper sign handling
   * Replace your calculateRetainedEarnings method with this version
   */
  private async calculateRetainedEarnings(
    companyId: string,
    periodEnd: string
  ): Promise<{
    priorPeriodRevenue: Decimal;
    priorPeriodExpenses: Decimal;
    priorPeriodNetIncome: Decimal;
    calculatedRetainedEarnings: Decimal;
  }> {
    const periodStart = periodEnd;
    log.debug({ periodStart }, 'Calculating Retained Earnings for prior periods');

    // STEP 1: Get opening balance from Retained Earnings account itself
    // Note: transactionDate is stored as TEXT in ISO format (YYYY-MM-DD), so we compare as strings
    const openingRetainedEarnings = await prisma.$queryRaw<
      Array<{
        totalDebits: string;
        totalCredits: string;
      }>
    >`
    SELECT
      COALESCE(SUM(tl."debitAmountFunctional"), 0) AS "totalDebits",
      COALESCE(SUM(tl."creditAmountFunctional"), 0) AS "totalCredits"
    FROM "transaction_lines" tl
    JOIN "financial_transactions" ft ON tl."transactionId" = ft.id
    JOIN "accounts" a ON tl."accountId" = a.id
    WHERE ft."companyId" = ${companyId}
      AND ft."transactionDate" < ${periodStart}
      AND a."accountCode" = '30400'
  `;

    const openingREDebits = new Decimal(
      openingRetainedEarnings[0]?.totalDebits || 0
    );
    const openingRECredits = new Decimal(
      openingRetainedEarnings[0]?.totalCredits || 0
    );
    const openingREBalance = openingREDebits.minus(openingRECredits); // Net debit balance

    log.debug({ openingREBalance: openingREBalance.toString() }, 'Opening Retained Earnings (Debit)');

    // STEP 2: Get Revenue (CREDITS increase revenue)
    const revenueResult = await prisma.$queryRaw<
      Array<{ totalCredits: string }>
    >`
    SELECT COALESCE(SUM(tl."creditAmountFunctional"), 0) AS "totalCredits"
    FROM "transaction_lines" tl
    JOIN "financial_transactions" ft ON tl."transactionId" = ft.id
    JOIN "accounts" a ON tl."accountId" = a.id
    WHERE ft."companyId" = ${companyId}
      AND ft."transactionDate" < ${periodStart}
      AND (
        LOWER(a."accountType") LIKE '%revenue%'
        OR LOWER(a."accountType") LIKE '%income%'
        OR LOWER(a."accountType") LIKE '%sales%'
        OR LOWER(a."financialStatementCategory") = 'revenue'
        OR a."accountCode" LIKE '4%'
      )
      AND a."accountCode" != '30400'  -- Exclude Retained Earnings account
  `;

    // STEP 3: Get Gross Expenses (DEBITS to expense accounts)
    const expenseDebitsResult = await prisma.$queryRaw<
      Array<{ totalDebits: string }>
    >`
    SELECT COALESCE(SUM(tl."debitAmountFunctional"), 0) AS "totalDebits"
    FROM "transaction_lines" tl
    JOIN "financial_transactions" ft ON tl."transactionId" = ft.id
    JOIN "accounts" a ON tl."accountId" = a.id
    WHERE ft."companyId" = ${companyId}
      AND ft."transactionDate" < ${periodStart}
      AND (
        LOWER(a."accountType") LIKE '%expense%'
        OR LOWER(a."accountType") LIKE '%cost%'
        OR LOWER(a."financialStatementCategory") = 'expenses'
        OR a."accountCode" LIKE '5%'
        OR a."accountCode" LIKE '6%'
        OR a."accountCode" LIKE '7%'
      )
      AND a."accountCode" != '30400'  -- Exclude Retained Earnings account
  `;

    // STEP 4: Get Tax Benefits (CREDITS to expense accounts - like your 395M tax benefit)
    const expenseCreditsResult = await prisma.$queryRaw<
      Array<{ totalCredits: string }>
    >`
    SELECT COALESCE(SUM(tl."creditAmountFunctional"), 0) AS "totalCredits"
    FROM "transaction_lines" tl
    JOIN "financial_transactions" ft ON tl."transactionId" = ft.id
    JOIN "accounts" a ON tl."accountId" = a.id
    WHERE ft."companyId" = ${companyId}
      AND ft."transactionDate" < ${periodStart}
      AND (
        LOWER(a."accountType") LIKE '%expense%'
        OR LOWER(a."accountType") LIKE '%cost%'
        OR LOWER(a."financialStatementCategory") = 'expenses'
        OR a."accountCode" LIKE '5%'
        OR a."accountCode" LIKE '6%'
        OR a."accountCode" LIKE '7%'
      )
      AND a."accountCode" != '30400'  -- Exclude Retained Earnings account
  `;

    const priorPeriodRevenue = new Decimal(revenueResult[0]?.totalCredits || 0);
    const grossExpenses = new Decimal(expenseDebitsResult[0]?.totalDebits || 0);
    const taxBenefits = new Decimal(expenseCreditsResult[0]?.totalCredits || 0);

    // Your formula: Revenue + Expenses - Tax Benefits
    // (0 + 47,301,316 - 395,348,111) = -348,046,795
    const netPeriodChange = priorPeriodRevenue
      .plus(grossExpenses)
      .minus(taxBenefits);

    // Retained Earnings = Opening Balance + Period Change
    // 1,320,892,351 + (-348,046,795) = 972,845,556
    const calculatedRetainedEarnings = openingREBalance.plus(netPeriodChange);

    log.debug({ priorPeriodRevenue: priorPeriodRevenue.toString(), grossExpenses: grossExpenses.toString(), taxBenefits: taxBenefits.toString(), netPeriodChange: netPeriodChange.toString(), openingREBalance: openingREBalance.toString(), calculatedRetainedEarnings: calculatedRetainedEarnings.toString() }, 'Retained Earnings calculation breakdown');

    // New postings-based RE calculation through prior year-end
    const endForRE = new Date(periodEnd);
    const rePriorYear = endForRE.getUTCFullYear() - 1;
    // Format as ISO date string for TEXT column comparison
    const rePriorYearEndStr = `${rePriorYear}-12-31`;

    const reRevenueNetResult = await prisma.$queryRaw<
      Array<{ netAmount: string }>
    >`
    SELECT COALESCE(SUM(COALESCE(tl."creditAmountFunctional",0) - COALESCE(tl."debitAmountFunctional",0)), 0) AS "netAmount"
    FROM "transaction_lines" tl
    JOIN "financial_transactions" ft ON tl."transactionId" = ft.id
    JOIN "accounts" a ON tl."accountId" = a.id
    WHERE ft."companyId" = ${companyId}
      AND ft."transactionDate" <= ${rePriorYearEndStr}
      AND a."isActive" = true
      AND a."accountType" != 'Retained Earnings'
      AND (
        LOWER(a."accountType") LIKE '%revenue%'
        OR LOWER(a."accountType") LIKE '%income%'
        OR LOWER(a."financialStatementCategory") = 'revenue'
        OR a."accountCode" LIKE '4%'
      )
    `;

    const reExpenseNetResult = await prisma.$queryRaw<
      Array<{ netAmount: string }>
    >`
    SELECT COALESCE(SUM(COALESCE(tl."debitAmountFunctional",0) - COALESCE(tl."creditAmountFunctional",0)), 0) AS "netAmount"
    FROM "transaction_lines" tl
    JOIN "financial_transactions" ft ON tl."transactionId" = ft.id
    JOIN "accounts" a ON tl."accountId" = a.id
    WHERE ft."companyId" = ${companyId}
      AND ft."transactionDate" <= ${rePriorYearEndStr}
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

    const rePriorPeriodRevenue = new Decimal(
      reRevenueNetResult[0]?.netAmount || 0
    );
    const rePriorPeriodExpenses = new Decimal(
      reExpenseNetResult[0]?.netAmount || 0
    );
    const reCalculatedRetainedEarnings = rePriorPeriodRevenue.minus(
      rePriorPeriodExpenses
    );

    return {
      priorPeriodRevenue: rePriorPeriodRevenue,
      priorPeriodExpenses: rePriorPeriodExpenses,
      priorPeriodNetIncome: reCalculatedRetainedEarnings,
      calculatedRetainedEarnings: reCalculatedRetainedEarnings,
    };
  }

  /**
   * Creates a Retained Earnings row with calculated balance
   */
  private async createRetainedEarningsRow(
    account: any,
    calculatedRetainedEarnings: Decimal
  ): Promise<TrialBalanceRow> {
    log.debug({ accountCode: account.accountCode }, 'Creating Retained Earnings row');

    const category = this.normalizeAccountCategory(
      account.accountType,
      account.financialStatementCategory
    );
    const normalBalance = "credit"; // Retained Earnings normal balance is credit

    // Present in trial balance format
    let debitBalance = new Decimal(0);
    let creditBalance = new Decimal(0);
    let isDebitBalance = false;

    if (calculatedRetainedEarnings.gte(0)) {
      // Profit: Credit balance (normal)
      creditBalance = calculatedRetainedEarnings;
      isDebitBalance = false;
    } else {
      // Loss: Debit balance (accumulated losses)
      debitBalance = calculatedRetainedEarnings.abs();
      isDebitBalance = true;
    }

    return {
      accountId: account.id,
      accountCode: account.accountCode,
      accountName: account.accountName,
      accountType: account.accountType,
      financialStatementCategory: category,
      debitBalance,
      creditBalance,
      isDebitBalance,
      normalBalance,
      isRetainedEarnings: true,
      calculationMethod: "retained-earnings",
    };
  }

  /**
   * Fixed: Determines if an account is a Retained Earnings account
   * Replace this method in your FinancialReportingService.ts
   */
  private isRetainedEarningsAccount(account: any): boolean {
    return account.accountType === "Retained Earnings";
  }

  /**
   * Calculates the balance for a single account according to IFRS rules
   * FULL METHOD WITH COMPREHENSIVE DEBUGGING
   */
  private async calculateAccountBalance(
    account: any,
    companyId: string,
    periodStart: string,
    periodEnd: string,
    isYearEnd: boolean
  ): Promise<TrialBalanceRow> {
    const category = this.normalizeAccountCategory(
      account.accountType,
      account.financialStatementCategory
    );
    const isBalanceSheetAccount = ["assets", "liabilities", "equity"].includes(
      category
    );
    const isIncomeStatementAccount = ["revenue", "expenses"].includes(category);

    let totalDebits = new Decimal(0);
    let totalCredits = new Decimal(0);

    // Debug flag for problematic accounts
    const isDebugAccount = ["10290", "10310", "10330", "30400"].includes(
      account.accountCode
    );

    if (isDebugAccount) {
      log.debug({ accountCode: account.accountCode, accountName: account.accountName, category, isBalanceSheetAccount, isIncomeStatementAccount }, 'DEBUG: Account balance calculation start');
    }

    if (isBalanceSheetAccount) {
      // IFRS: Balance Sheet accounts show CUMULATIVE balance to period end
      log.debug({ accountCode: account.accountCode, category }, 'Calculating cumulative balance');

      if (isDebugAccount) {
        log.debug({ companyId, accountId: account.id, periodEnd }, 'DEBUG: BS query parameters');
      }

      const result = await prisma.$queryRaw<
        Array<{ totalDebits: string; totalCredits: string }>
      >`
      SELECT
        COALESCE(SUM(tl."debitAmountFunctional"), 0) AS "totalDebits",
        COALESCE(SUM(tl."creditAmountFunctional"), 0) AS "totalCredits"
      FROM "transaction_lines" tl
      JOIN "financial_transactions" ft ON tl."transactionId" = ft.id
      WHERE ft."companyId" = ${companyId}
        AND tl."accountId" = ${account.id}
        AND ft."transactionDate" <= ${periodEnd}
    `;

      if (isDebugAccount) {
        log.debug({ result }, 'DEBUG: BS raw SQL results');
      }

      if (result.length > 0) {
        totalDebits = new Decimal(result[0].totalDebits || 0);
        totalCredits = new Decimal(result[0].totalCredits || 0);

        if (isDebugAccount) {
          log.debug({ totalDebits: totalDebits.toString(), totalCredits: totalCredits.toString() }, 'DEBUG: After conversion');
        }
      } else {
        if (isDebugAccount) {
          log.debug('DEBUG: No SQL results returned');
        }
      }
    } else if (isIncomeStatementAccount) {
      // IFRS: Income Statement accounts show PERIOD-ONLY activity
      log.debug({ accountCode: account.accountCode, category }, 'Calculating period activity');

      if (isDebugAccount) {
        log.debug({ periodStart, periodEnd }, 'DEBUG: P&L query parameters');
      }

      const result = await prisma.$queryRaw<
        Array<{ totalDebits: string; totalCredits: string }>
      >`
      SELECT
        COALESCE(SUM(tl."debitAmountFunctional"), 0) AS "totalDebits",
        COALESCE(SUM(tl."creditAmountFunctional"), 0) AS "totalCredits"
      FROM "transaction_lines" tl
      JOIN "financial_transactions" ft ON tl."transactionId" = ft.id
      WHERE ft."companyId" = ${companyId}
        AND tl."accountId" = ${account.id}
        AND ft."transactionDate" >= ${periodStart}
        AND ft."transactionDate" <= ${periodEnd}
    `;

      if (isDebugAccount) {
        log.debug({ result }, 'DEBUG: P&L raw results');
      }

      if (result.length > 0) {
        totalDebits = new Decimal(result[0].totalDebits || 0);
        totalCredits = new Decimal(result[0].totalCredits || 0);
      }
    }

    // Calculate net balance and determine presentation
    const netBalance = totalDebits.minus(totalCredits);
    const normalBalance = this.getAccountNormalBalance(category);

    if (isDebugAccount) {
      log.debug({ totalDebits: totalDebits.toString(), totalCredits: totalCredits.toString(), netBalance: netBalance.toString(), normalBalance }, 'DEBUG: Balance calculation');
    }

    // Present in trial balance format (separate Debit/Credit columns)
    let debitBalance = new Decimal(0);
    let creditBalance = new Decimal(0);
    let isDebitBalance = false;

    if (normalBalance === "debit") {
      // Assets, Expenses: show positive balances in Debit column
      if (netBalance.gte(0)) {
        debitBalance = netBalance;
        isDebitBalance = true;
        if (isDebugAccount) {
          log.debug({ debitBalance: debitBalance.toString() }, 'DEBUG: Positive netBalance -> debitBalance');
        }
      } else {
        creditBalance = netBalance.abs();
        isDebitBalance = false;
        if (isDebugAccount) {
          log.debug({ creditBalance: creditBalance.toString() }, 'DEBUG: Negative netBalance -> creditBalance');
        }
      }
    } else {
      // Liabilities, Equity, Revenue: show positive balances in Credit column
      if (netBalance.lte(0)) {
        creditBalance = netBalance.abs();
        isDebitBalance = false;
        if (isDebugAccount) {
          log.debug({ creditBalance: creditBalance.toString() }, 'DEBUG: Negative/Zero netBalance -> creditBalance');
        }
      } else {
        debitBalance = netBalance;
        isDebitBalance = true;
        if (isDebugAccount) {
          log.debug({ debitBalance: debitBalance.toString() }, 'DEBUG: Positive netBalance -> debitBalance');
        }
      }
    }

    if (isDebugAccount) {
      log.debug({ accountCode: account.accountCode, debitBalance: debitBalance.toString(), creditBalance: creditBalance.toString(), isDebitBalance }, 'DEBUG: Account balance calculation end');
    }

    return {
      accountId: account.id,
      accountCode: account.accountCode,
      accountName: account.accountName,
      accountType: account.accountType,
      financialStatementCategory: category,
      debitBalance,
      creditBalance,
      isDebitBalance,
      normalBalance,
    };
  }

  /**
   * Normalizes account categories to standard IFRS classifications
   */
  private normalizeAccountCategory(
    accountType: string,
    financialStatementCategory: string | null
  ): string {
    // Use financialStatementCategory if available, otherwise derive from accountType
    const category = (
      financialStatementCategory ||
      accountType ||
      ""
    ).toLowerCase();

    if (category.includes("asset")) return "assets";
    if (category.includes("liabilit")) return "liabilities";
    if (category.includes("equity") || category.includes("capital"))
      return "equity";
    if (
      category.includes("revenue") ||
      category.includes("income") ||
      category.includes("sales")
    )
      return "revenue";
    if (category.includes("expense") || category.includes("cost"))
      return "expenses";

    // Default classification based on common account code patterns
    if (accountType) {
      const type = accountType.toLowerCase();
      if (type === "assets") return "assets";
      if (type === "liabilities") return "liabilities";
      if (type === "equity") return "equity";
      if (type === "revenue") return "revenue";
      if (type === "expense") return "expenses";
    }

    log.warn({ accountType, financialStatementCategory }, 'Unknown account category, defaulting to assets');
    return "assets"; // Default fallback
  }

  /**
   * Determines the normal balance (debit or credit) for an account category
   */
  private getAccountNormalBalance(category: string): "debit" | "credit" {
    switch (category) {
      case "assets":
      case "expenses":
        return "debit";
      case "liabilities":
      case "equity":
      case "revenue":
        return "credit";
      default:
        return "debit";
    }
  }

  /**
   * Parses period range string into start and end dates
   */
  private parsePeriodRange(periodRange: string): {
    periodStart: string;
    periodEnd: string;
    isYearEnd: boolean;
  } {
    if (periodRange.includes(":")) {
      // Date range format: "YYYY-MM-DD:YYYY-MM-DD" -> Force YTD from Jan 1 of end year
      const [start, end] = periodRange.split(":");
      const endYear = end.split("-")[0];
      return {
        periodStart: `${endYear}-01-01`,
        periodEnd: end,
        isYearEnd: end.endsWith("12-31"),
      };
    } else if (periodRange.match(/^\d{4}-\d{2}$/)) {
      // Monthly format: "2024-01"
      const [year, month] = periodRange.split("-");
      const startDate = `${year}-01-01`;
      const endDate = new Date(parseInt(year), parseInt(month), 0)
        .toISOString()
        .split("T")[0];

      return {
        periodStart: startDate,
        periodEnd: endDate,
        isYearEnd: month === "12",
      };
    } else if (periodRange.match(/^\d{4}$/)) {
      // Yearly format: "2024"
      const year = periodRange;
      return {
        periodStart: `${year}-01-01`,
        periodEnd: `${year}-12-31`,
        isYearEnd: true,
      };
    } else if (periodRange.match(/^\d{4}-Q[1-4]$/)) {
      // Quarterly format: "2024-Q1", "2024-Q2", etc.
      const [year, quarter] = periodRange.split("-Q");
      const quarterNum = parseInt(quarter);
      const endMonth = (quarterNum * 3).toString().padStart(2, "0");
      const startDate = `${year}-01-01`;
      const endDate = new Date(parseInt(year), parseInt(endMonth), 0)
        .toISOString()
        .split("T")[0];

      return {
        periodStart: startDate,
        periodEnd: endDate,
        isYearEnd: quarterNum === 4,
      };
    } else {
      throw new Error(
        `Invalid period range format: ${periodRange}. Supported formats: "YYYY-MM-DD:YYYY-MM-DD" (date range), "YYYY-MM" (monthly), "YYYY" (yearly), "YYYY-Q1/Q2/Q3/Q4" (quarterly)`
      );
    }
  }

  /**
   * Calculates trial balance summary statistics
   */
  private calculateTrialBalanceSummary(
    rows: TrialBalanceRow[],
    periodRange: string,
    periodStart: string,
    periodEnd: string,
    isYearEnd: boolean,
    retainedEarningsData: any
  ): TrialBalanceSummary {
    const totalDebits = rows.reduce(
      (sum, row) => sum.plus(row.debitBalance),
      new Decimal(0)
    );
    const totalCredits = rows.reduce(
      (sum, row) => sum.plus(row.creditBalance),
      new Decimal(0)
    );
    const variance = totalDebits.minus(totalCredits);
    const isBalanced = variance.abs().lt(0.01); // Allow for minor rounding differences

    const accountCounts = {
      assets: rows.filter((r) => r.financialStatementCategory === "assets")
        .length,
      liabilities: rows.filter(
        (r) => r.financialStatementCategory === "liabilities"
      ).length,
      equity: rows.filter((r) => r.financialStatementCategory === "equity")
        .length,
      revenue: rows.filter((r) => r.financialStatementCategory === "revenue")
        .length,
      expenses: rows.filter((r) => r.financialStatementCategory === "expenses")
        .length,
    };

    return {
      totalDebits,
      totalCredits,
      isBalanced,
      variance,
      periodInfo: {
        period: periodRange,
        periodStart,
        periodEnd,
        isYearEnd,
      },
      accountCounts,
      retainedEarningsCalculation: retainedEarningsData,
    };
  }

  /**
   * Generates a summary of expenses grouped by their functional classification.
   * Maintains the existing interface for backward compatibility.
   */
  async getExpenseSummaryByFunction(companyId: string, period: string) {
    const { periodStart, periodEnd } = this.parsePeriodRange(period);

    return prisma.transactionLine.groupBy({
      by: ["expenseFunction"],
      where: {
        expenseFunction: {
          not: null,
        },
        transaction: {
          companyId: companyId,
          transactionDate: {
            gte: periodStart, // Already ISO string
            lte: periodEnd,   // Already ISO string
          },
        },
      },
      _sum: {
        debitAmountFunctional: true,
      },
      orderBy: {
        _sum: {
          debitAmountFunctional: "desc",
        },
      },
    });
  }
}
