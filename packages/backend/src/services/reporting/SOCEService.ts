/**
 * SOCEService
 *
 * Responsible for: Generating IFRS-compliant Statement of Changes in Equity showing movements across fiscal years
 * NOT responsible for: Trial balance or P&L computation — delegates to ConsolidatedTrialBalanceService, DimensionalPLService, and ledger services
 *
 * Key functions:
 *   - generateSOCE: Produces a two-year SOCE with equity instruments, accumulated deficit, OCI, and total equity columns
 *
 * Dependencies: GroupRELedgerService, GroupCTALedgerService, ConsolidatedTrialBalanceService, DimensionalPLService, MonthlyFXTranslator, config/database (Prisma client)
 *
 * Notes: Net P&L is sourced from DimensionalPLService to ensure exact consistency with the P&L report.
 *        Closing balances are computed as Opening + Movements (not fetched independently) to guarantee the
 *        statement ties out. CTA data uses GroupCTALedgerService for consolidated groups.
 */
import prisma from "../../config/database";
import { loggers } from '../../utils/logger';

const log = loggers.service;
import { GlobalExchangeRate, Company, CashFlowTag } from "@prisma/client";
import { GroupRELedgerService } from "../GroupRELedgerService";
import { GroupCTALedgerService } from "../GroupCTALedgerService";
import { ConsolidatedTrialBalanceService } from "../ConsolidatedTrialBalanceService";
import { DimensionalPLService } from "./DimensionalPLService";
import {
  translateBalanceMonthly,
  getYTDPeriods,
  MonthlyBalance,
} from "./MonthlyFXTranslator";

/**
 * Request parameters for SOCE generation
 */
export interface SOCERequest {
  consolidationGroupId?: string;
  companyId?: string;
  fiscalYearEnd: string; // Format: YYYY-MM (e.g., "2024-12")
}

/**
 * A movement row in the SOCE
 */
export interface SOCEMovement {
  movementCode: string;
  movementName: string;
  equityInstruments: number;
  accumulatedDeficit: number;
  otherComprehensive: number;
  totalEquity: number;
}

/**
 * A fiscal year section in the SOCE
 */
export interface SOCEYear {
  fiscalYear: number;
  openingPeriodLabel: string; // e.g., "Balance, January 1, 2023"
  closingPeriodLabel: string; // e.g., "Balance, December 31, 2023"
  movements: SOCEMovement[];
  openingBalance: {
    equityInstruments: number;
    accumulatedDeficit: number;
    otherComprehensive: number;
    totalEquity: number;
  };
  closingBalance: {
    equityInstruments: number;
    accumulatedDeficit: number;
    otherComprehensive: number;
    totalEquity: number;
  };
}

/**
 * Complete SOCE result
 */
export interface SOCEResult {
  consolidationGroupId?: string;
  companyId?: string;
  consolidationCurrency: string;
  generatedAt: string;
  years: SOCEYear[];
  validation: {
    errors: string[];
    warnings: string[];
  };
}

/**
 * Month names for labels
 */
const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

/**
 * Statement of Changes in Equity Service
 * Generates SOCE using data from RE Ledger, CTA Ledger, and Trial Balance
 */
export class SOCEService {
  private reLedgerService: GroupRELedgerService;
  private ctaLedgerService: GroupCTALedgerService;
  private tbService: ConsolidatedTrialBalanceService;
  private plService: DimensionalPLService;

  constructor() {
    this.reLedgerService = new GroupRELedgerService();
    this.ctaLedgerService = new GroupCTALedgerService();
    this.tbService = new ConsolidatedTrialBalanceService();
    this.plService = new DimensionalPLService();
  }

  /**
   * Generate Statement of Changes in Equity
   */
  async generateSOCE(request: SOCERequest): Promise<SOCEResult> {
    log.info({ fiscalYearEnd: request.fiscalYearEnd, consolidationGroupId: request.consolidationGroupId, companyId: request.companyId }, 'SOCE generation started');

    const validation = { errors: [] as string[], warnings: [] as string[] };

    // Validate request
    if (!request.consolidationGroupId && !request.companyId) {
      validation.errors.push("Either consolidationGroupId or companyId is required");
      throw new Error(validation.errors[0]);
    }

    if (!request.fiscalYearEnd) {
      validation.errors.push("fiscalYearEnd is required (format: YYYY-MM)");
      throw new Error(validation.errors[0]);
    }

    // Parse fiscal year end
    const [fyEndYear, fyEndMonth] = request.fiscalYearEnd.split("-").map(Number);

    // Calculate fiscal years (current and prior)
    const currentFiscalYear = fyEndYear;
    const priorFiscalYear = fyEndYear - 1;

    // Get entity details
    let companies: Company[] = [];
    let consolidationCurrency: string;
    let parentCompanyId: string;
    let consolidationGroupId: string | undefined;

    if (request.consolidationGroupId) {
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

      consolidationCurrency = group.consolidationCurrency || group.parentCompany.functionalCurrency;
      parentCompanyId = group.parentCompanyId;
      consolidationGroupId = group.id;
      companies.push(group.parentCompany);
      for (const member of group.members) {
        companies.push(member.company);
      }
    } else if (request.companyId) {
      const company = await prisma.company.findUnique({
        where: { id: request.companyId },
      });

      if (!company) {
        throw new Error(`Company ${request.companyId} not found`);
      }

      consolidationCurrency = company.functionalCurrency;
      parentCompanyId = company.id;
      companies.push(company);
    } else {
      throw new Error("Either consolidationGroupId or companyId is required");
    }

    log.debug({ companyCount: companies.length, currency: consolidationCurrency }, 'SOCE entity details');

    // Generate both fiscal years in parallel for better performance
    const priorValidation = { errors: [] as string[], warnings: [] as string[] };
    const currentValidation = { errors: [] as string[], warnings: [] as string[] };

    // Intercompany accounts should only be excluded for consolidated reports
    const isConsolidated = !!request.consolidationGroupId;

    const [priorYearData, currentYearData] = await Promise.all([
      this.generateFiscalYearData(
        priorFiscalYear,
        fyEndMonth,
        companies,
        parentCompanyId,
        consolidationGroupId,
        consolidationCurrency,
        priorValidation,
        isConsolidated
      ),
      this.generateFiscalYearData(
        currentFiscalYear,
        fyEndMonth,
        companies,
        parentCompanyId,
        consolidationGroupId,
        consolidationCurrency,
        currentValidation,
        isConsolidated
      ),
    ]);

    // Merge validation results
    validation.errors.push(...priorValidation.errors, ...currentValidation.errors);
    validation.warnings.push(...priorValidation.warnings, ...currentValidation.warnings);

    const years: SOCEYear[] = [priorYearData, currentYearData];

    log.info('SOCE generation complete');

    return {
      consolidationGroupId: request.consolidationGroupId,
      companyId: request.companyId,
      consolidationCurrency,
      generatedAt: new Date().toISOString(),
      years,
      validation,
    };
  }

  /**
   * Generate data for a single fiscal year
   */
  private async generateFiscalYearData(
    fiscalYear: number,
    fiscalYearEndMonth: number,
    companies: Company[],
    parentCompanyId: string,
    consolidationGroupId: string | undefined,
    consolidationCurrency: string,
    validation: { errors: string[]; warnings: string[] },
    isConsolidated: boolean = true
  ): Promise<SOCEYear> {
    log.debug({ fiscalYear }, 'Generating SOCE for fiscal year');

    // Calculate period boundaries
    const fiscalYearStartMonth = (fiscalYearEndMonth % 12) + 1;
    const fiscalYearStartYear = fiscalYearEndMonth === 12 ? fiscalYear : fiscalYear - 1;

    const openingPeriod = `${fiscalYearStartYear}-${String(fiscalYearStartMonth).padStart(2, "0")}`;
    const closingPeriod = `${fiscalYear}-${String(fiscalYearEndMonth).padStart(2, "0")}`;

    // Prior period (end of prior fiscal year) for opening balances
    const priorFiscalYearEnd = fiscalYearEndMonth === 12
      ? `${fiscalYear - 1}-12`
      : `${fiscalYear - 1}-${String(fiscalYearEndMonth).padStart(2, "0")}`;

    log.debug({ openingPeriod, closingPeriod, priorFiscalYearEnd }, 'SOCE fiscal year periods');

    // Get exchange rates
    const closingRates = await this.getExchangeRates(closingPeriod);
    const openingRates = await this.getExchangeRates(priorFiscalYearEnd);

    // 1. Get Share Capital data (opening, movement, closing)
    const shareCapitalData = await this.getShareCapitalData(
      companies,
      parentCompanyId,
      priorFiscalYearEnd,
      closingPeriod,
      consolidationCurrency,
      openingRates,
      closingRates,
      isConsolidated
    );
    log.debug({ opening: shareCapitalData.opening, movement: shareCapitalData.movement, closing: shareCapitalData.closing }, 'Share Capital data');

    // 2. Get Retained Earnings data from RE Ledger (or calculate for standalone company)
    const reData = await this.getRetainedEarningsData(
      consolidationGroupId,
      companies,
      priorFiscalYearEnd,
      openingPeriod,
      closingPeriod,
      consolidationCurrency,
      closingRates
    );
    log.debug({ opening: reData.opening, netIncome: reData.netIncome }, 'Retained Earnings data');

    // 3. Get Dividends Paid (from DIVIDEND_PAID tagged transactions)
    const dividendsPaid = await this.getDividendsPaid(
      companies,
      openingPeriod,
      closingPeriod,
      consolidationCurrency,
      closingRates,
      isConsolidated
    );
    log.debug({ dividendsPaid }, 'Dividends Paid');

    // 4. Get CTA data from CTA Ledger (or calculate for standalone company)
    const ctaData = await this.getCTAData(
      consolidationGroupId,
      companies,
      priorFiscalYearEnd,
      closingPeriod,
      consolidationCurrency
    );
    log.debug({ opening: ctaData.opening, movement: ctaData.movement, closing: ctaData.closing }, 'CTA data');

    // Build opening balance
    const openingBalance = {
      equityInstruments: shareCapitalData.opening,
      accumulatedDeficit: reData.opening,
      otherComprehensive: ctaData.opening,
      totalEquity: shareCapitalData.opening + reData.opening + ctaData.opening,
    };

    // Build movements and track totals for closing balance computation
    const movements: SOCEMovement[] = [];
    let totalEquityMovement = 0;
    let totalAccumulatedDeficitMovement = 0;
    let totalOCIMovement = 0;
    let totalEquityInstrumentsMovement = 0;

    // Issuance of equity (Share Capital movement)
    if (shareCapitalData.movement !== 0) {
      movements.push({
        movementCode: "EQUITY_ISSUANCE",
        movementName: "Issuance of equity instruments",
        equityInstruments: shareCapitalData.movement,
        accumulatedDeficit: 0,
        otherComprehensive: 0,
        totalEquity: shareCapitalData.movement,
      });
      totalEquityInstrumentsMovement += shareCapitalData.movement;
      totalEquityMovement += shareCapitalData.movement;
    }

    // Net P&L for the period (always show this row)
    const netPLLabel = reData.netIncome >= 0 ? "Net profit for the period" : "Net loss for the period";
    movements.push({
      movementCode: "NET_PL",
      movementName: netPLLabel,
      equityInstruments: 0,
      accumulatedDeficit: reData.netIncome,
      otherComprehensive: 0,
      totalEquity: reData.netIncome,
    });
    totalAccumulatedDeficitMovement += reData.netIncome;
    totalEquityMovement += reData.netIncome;

    // Dividends declared
    if (dividendsPaid !== 0) {
      const dividendAmount = -Math.abs(dividendsPaid); // Dividends reduce RE
      movements.push({
        movementCode: "DIVIDENDS_DECLARED",
        movementName: "Dividends declared",
        equityInstruments: 0,
        accumulatedDeficit: dividendAmount,
        otherComprehensive: 0,
        totalEquity: dividendAmount,
      });
      totalAccumulatedDeficitMovement += dividendAmount;
      totalEquityMovement += dividendAmount;
    }

    // Other comprehensive income/loss
    if (ctaData.movement !== 0) {
      const movementName = ctaData.movement >= 0
        ? "Other comprehensive income"
        : "Other comprehensive loss";
      movements.push({
        movementCode: "OCI",
        movementName,
        equityInstruments: 0,
        accumulatedDeficit: 0,
        otherComprehensive: ctaData.movement,
        totalEquity: ctaData.movement,
      });
      totalOCIMovement += ctaData.movement;
      totalEquityMovement += ctaData.movement;
    }

    // CRITICAL: Calculate closing balance from Opening + Movements (ensures table integrity)
    // This guarantees the statement ties out and any calculation errors are visible
    const closingBalance = {
      equityInstruments: openingBalance.equityInstruments + totalEquityInstrumentsMovement,
      accumulatedDeficit: openingBalance.accumulatedDeficit + totalAccumulatedDeficitMovement,
      otherComprehensive: openingBalance.otherComprehensive + totalOCIMovement,
      totalEquity: openingBalance.totalEquity + totalEquityMovement,
    };

    // Build period labels
    const openingMonthName = MONTH_NAMES[fiscalYearStartMonth - 1];
    const closingMonthName = MONTH_NAMES[fiscalYearEndMonth - 1];

    return {
      fiscalYear,
      openingPeriodLabel: `Balance, ${openingMonthName} 1, ${fiscalYearStartYear}`,
      closingPeriodLabel: `Balance, ${closingMonthName} ${this.getLastDayOfMonthNum(fiscalYear, fiscalYearEndMonth)}, ${fiscalYear}`,
      movements,
      openingBalance,
      closingBalance,
    };
  }

  /**
   * Get Equity Instruments data (opening, movement, closing)
   * Includes all Equity accounts EXCEPT Retained Earnings and CTA/OCI
   * Only uses parent company accounts for consolidation
   */
  private async getShareCapitalData(
    companies: Company[],
    parentCompanyId: string,
    priorPeriodEnd: string,
    currentPeriodEnd: string,
    consolidationCurrency: string,
    openingRates: GlobalExchangeRate[],
    closingRates: GlobalExchangeRate[],
    isConsolidated: boolean = true
  ): Promise<{ opening: number; movement: number; closing: number }> {
    // For Equity Instruments, only use parent company (consolidation rule)
    const parentCompany = companies.find(c => c.id === parentCompanyId);
    if (!parentCompany) {
      return { opening: 0, movement: 0, closing: 0 };
    }

    // Get both opening and closing balances in a single query
    const { opening: openingBalance, closing: closingBalance } =
      await this.getEquityInstrumentsBalancePair(
        parentCompany.id,
        priorPeriodEnd,
        currentPeriodEnd,
        isConsolidated
      );

    // Build rate map for O(1) lookups
    const rateMap = this.buildExchangeRateMap(closingRates);

    // Translate to consolidation currency (use closing rate for equity)
    const openingTranslated = this.translateAmountWithMap(
      openingBalance,
      parentCompany.functionalCurrency,
      consolidationCurrency,
      rateMap
    );

    const closingTranslated = this.translateAmountWithMap(
      closingBalance,
      parentCompany.functionalCurrency,
      consolidationCurrency,
      rateMap
    );

    const movement = closingTranslated - openingTranslated;

    return {
      opening: openingTranslated,
      movement,
      closing: closingTranslated,
    };
  }

  /**
   * Get Equity Instruments balance for both opening and closing periods in one query
   * Includes all Equity accounts EXCEPT Retained Earnings and CTA/OCI
   */
  private async getEquityInstrumentsBalancePair(
    companyId: string,
    priorPeriodEnd: string,
    currentPeriodEnd: string,
    isConsolidated: boolean = true
  ): Promise<{ opening: number; closing: number }> {
    const priorEndDate = this.getLastDayOfMonth(priorPeriodEnd);
    const currentEndDate = this.getLastDayOfMonth(currentPeriodEnd);

    // Intercompany filter only applies to consolidated reports — single-entity
    // reports include all accounts regardless of intercompany flag
    const intercompanyFilter = isConsolidated ? `AND a."isIntercompany" = false` : '';

    // Single query returning both opening and closing balances using CTE
    const result: Array<{ period: string; balance: string }> = await prisma.$queryRawUnsafe(`
      WITH equity_txns AS (
        SELECT
          ft."transactionDate",
          COALESCE(tl."creditAmountFunctional", 0) - COALESCE(tl."debitAmountFunctional", 0) as net
        FROM transaction_lines tl
        JOIN financial_transactions ft ON tl."transactionId" = ft.id
        JOIN accounts a ON tl."accountId" = a.id
        WHERE ft."companyId" = '${companyId}'
          AND ft."isPosted" = true
          AND ft."status" = 'POSTED'
          AND a."accountType" = 'Equity'
          ${intercompanyFilter}
          AND COALESCE(a."balanceSheetCategory", '') !~* '(retained|deficit|translation|comprehensive|oci|cta)'
      )
      SELECT 'opening' as period, COALESCE(SUM(net), 0)::TEXT as balance
      FROM equity_txns WHERE "transactionDate" <= '${priorEndDate}'
      UNION ALL
      SELECT 'closing' as period, COALESCE(SUM(net), 0)::TEXT as balance
      FROM equity_txns WHERE "transactionDate" <= '${currentEndDate}'
    `);

    const opening = parseFloat(result.find(r => r.period === 'opening')?.balance || "0");
    const closing = parseFloat(result.find(r => r.period === 'closing')?.balance || "0");
    return { opening, closing };
  }

  /**
   * Get Retained Earnings data (opening, net income)
   * Uses RE Ledger for opening balance
   * Net P&L is obtained from DimensionalPLService to ensure exact consistency
   * NOTE: Closing balance is NOT returned here - it will be computed in the table as Opening + Movements
   */
  private async getRetainedEarningsData(
    consolidationGroupId: string | undefined,
    companies: Company[],
    priorPeriodEnd: string,
    fiscalYearStart: string,
    fiscalYearEnd: string,
    consolidationCurrency: string,
    closingRates: GlobalExchangeRate[]
  ): Promise<{ opening: number; netIncome: number }> {
    if (consolidationGroupId) {
      // Use RE Ledger for opening balance only
      const openingBalance = await this.reLedgerService.getRunningBalance(
        consolidationGroupId,
        priorPeriodEnd
      );

      // Use DimensionalPLService to get net income - ensures exact consistency
      // Period format: "YYYY-MM:YYYY-MM" for fiscal year range
      const plPeriod = `${fiscalYearStart}:${fiscalYearEnd}`;
      log.debug({ plPeriod }, 'Calling DimensionalPL for SOCE net income');

      const plResult = await this.plService.generateDimensionalPL({
        consolidationGroupId,
        periodEnd: plPeriod,
      });

      const netIncome = plResult.netIncome.currentAmount;
      log.debug({ netIncome, plPeriod }, 'SOCE Net P&L from DimensionalPL (group)');

      return {
        opening: openingBalance,
        netIncome,
      };
    } else {
      // For standalone company, also use DimensionalPLService for consistency
      const company = companies[0];

      // Opening RE = cumulative P&L up to prior period end
      // Pass isConsolidated=false since this is a single-entity path
      const openingBalance = await this.calculateCumulativePL(
        company.id,
        priorPeriodEnd,
        consolidationCurrency,
        closingRates,
        false
      );

      // Use DimensionalPLService for standalone company too
      const plResult = await this.plService.generateDimensionalPL({
        companyId: company.id,
        periodEnd: `${fiscalYearStart}:${fiscalYearEnd}`,
      });

      const netIncome = plResult.netIncome.currentAmount;
      log.debug({ netIncome }, 'SOCE Net P&L from DimensionalPL (company)');

      return {
        opening: openingBalance,
        netIncome,
      };
    }
  }

  /**
   * Get monthly P&L balances for a company
   * Used for month-by-month FX translation (IFRS/IAS 21 compliant)
   * Uses separate queries for Revenue and Expenses to match DimensionalPLService approach
   */
  private async getMonthlyPLBalances(
    companyId: string,
    periodStart: string,
    periodEnd: string,
    isConsolidated: boolean = true
  ): Promise<{ revenueByMonth: MonthlyBalance[]; expenseByMonth: MonthlyBalance[] }> {
    const startDate = `${periodStart}-01`;
    const endDate = this.getLastDayOfMonth(periodEnd);

    // Intercompany filter only applies to consolidated reports
    const intercompanyFilter = isConsolidated ? `AND a."isIntercompany" = false` : '';

    // Query Revenue accounts (grouped by month only)
    const revenueResults: Array<{
      month: string;
      debit: string;
      credit: string;
    }> = await prisma.$queryRawUnsafe(`
      SELECT
        TO_CHAR(TO_DATE(ft."transactionDate", 'YYYY-MM-DD'), 'YYYY-MM') as month,
        SUM(COALESCE(tl."debitAmountFunctional", 0))::TEXT as debit,
        SUM(COALESCE(tl."creditAmountFunctional", 0))::TEXT as credit
      FROM transaction_lines tl
      JOIN financial_transactions ft ON tl."transactionId" = ft.id
      JOIN accounts a ON tl."accountId" = a.id
      WHERE ft."companyId" = '${companyId}'
        AND ft."transactionDate" >= '${startDate}'
        AND ft."transactionDate" <= '${endDate}'
        AND ft."isPosted" = true
        AND ft."status" = 'POSTED'
        AND a."accountType" = 'Revenue'
        ${intercompanyFilter}
      GROUP BY month
      ORDER BY month
    `);

    // Query Expense and Cost of Revenue accounts combined (grouped by month only)
    const expenseResults: Array<{
      month: string;
      debit: string;
      credit: string;
    }> = await prisma.$queryRawUnsafe(`
      SELECT
        TO_CHAR(TO_DATE(ft."transactionDate", 'YYYY-MM-DD'), 'YYYY-MM') as month,
        SUM(COALESCE(tl."debitAmountFunctional", 0))::TEXT as debit,
        SUM(COALESCE(tl."creditAmountFunctional", 0))::TEXT as credit
      FROM transaction_lines tl
      JOIN financial_transactions ft ON tl."transactionId" = ft.id
      JOIN accounts a ON tl."accountId" = a.id
      WHERE ft."companyId" = '${companyId}'
        AND ft."transactionDate" >= '${startDate}'
        AND ft."transactionDate" <= '${endDate}'
        AND ft."isPosted" = true
        AND ft."status" = 'POSTED'
        AND (a."accountType" = 'Expense' OR a."accountType" = 'Cost of Revenue')
        ${intercompanyFilter}
      GROUP BY month
      ORDER BY month
    `);

    const revenueByMonth: MonthlyBalance[] = revenueResults.map(row => ({
      month: row.month,
      debit: parseFloat(row.debit),
      credit: parseFloat(row.credit),
    }));

    const expenseByMonth: MonthlyBalance[] = expenseResults.map(row => ({
      month: row.month,
      debit: parseFloat(row.debit),
      credit: parseFloat(row.credit),
    }));

    return { revenueByMonth, expenseByMonth };
  }

  /**
   * Calculate net income directly from P&L with month-by-month FX translation
   * This matches the approach used by DimensionalPLService for consistency
   */
  private async calculateNetIncomeDirectly(
    companies: Company[],
    fiscalYearStart: string,
    fiscalYearEnd: string,
    consolidationCurrency: string,
    exchangeRates: GlobalExchangeRate[]
  ): Promise<number> {
    let totalRevenue = 0;
    let totalExpenses = 0;

    for (const company of companies) {
      // Get monthly P&L balances
      const { revenueByMonth, expenseByMonth } = await this.getMonthlyPLBalances(
        company.id,
        fiscalYearStart,
        fiscalYearEnd
      );

      // Translate revenue using month-by-month average rates
      if (revenueByMonth.length > 0) {
        const translatedRevenue = translateBalanceMonthly(
          revenueByMonth,
          company.functionalCurrency,
          consolidationCurrency,
          exchangeRates,
          company.name || company.id
        );
        // Revenue: credit - debit (credit increases revenue)
        totalRevenue += translatedRevenue.credit - translatedRevenue.debit;
      }

      // Translate expenses using month-by-month average rates
      if (expenseByMonth.length > 0) {
        const translatedExpenses = translateBalanceMonthly(
          expenseByMonth,
          company.functionalCurrency,
          consolidationCurrency,
          exchangeRates,
          company.name || company.id
        );
        // Expenses: debit - credit (debit increases expenses)
        totalExpenses += translatedExpenses.debit - translatedExpenses.credit;
      }
    }

    // Net Income = Revenue - Expenses
    return totalRevenue - totalExpenses;
  }

  /**
   * Calculate P&L for a standalone company (no FX translation)
   */
  private async calculateCompanyPL(
    companyId: string,
    periodStart: string,
    periodEnd: string,
    isConsolidated: boolean = true
  ): Promise<number> {
    const startDate = `${periodStart}-01`;
    const endDate = this.getLastDayOfMonth(periodEnd);

    // Intercompany filter only applies to consolidated reports
    const intercompanyFilter = isConsolidated ? `AND a."isIntercompany" = false` : '';

    const result: Array<{ pl: string }> = await prisma.$queryRawUnsafe(`
      SELECT
        COALESCE(SUM(
          CASE
            WHEN a."accountType" = 'Revenue' THEN
              COALESCE(tl."creditAmountFunctional", 0) - COALESCE(tl."debitAmountFunctional", 0)
            WHEN a."accountType" IN ('Expense', 'Cost of Revenue') THEN
              -(COALESCE(tl."debitAmountFunctional", 0) - COALESCE(tl."creditAmountFunctional", 0))
            ELSE 0
          END
        ), 0)::TEXT as pl
      FROM transaction_lines tl
      JOIN financial_transactions ft ON tl."transactionId" = ft.id
      JOIN accounts a ON tl."accountId" = a.id
      WHERE ft."companyId" = '${companyId}'
        AND ft."transactionDate" >= '${startDate}'
        AND ft."transactionDate" <= '${endDate}'
        AND ft."isPosted" = true
        AND ft."status" = 'POSTED'
        AND a."accountType" IN ('Revenue', 'Expense', 'Cost of Revenue')
        ${intercompanyFilter}
    `);
    return parseFloat(result[0]?.pl || "0");
  }

  /**
   * Calculate P&L (Net Income) from consolidated Trial Balance data
   * Revenue - Expenses = Net Income
   * This matches the logic in ConsolidatedTrialBalanceService.calculatePLFromTB
   */
  private calculatePLFromTB(consolidatedTB: any[]): number {
    let totalRevenue = 0;
    let totalExpenses = 0;

    for (const entry of consolidatedTB) {
      const accountType = entry.accountType.toLowerCase();

      if (accountType === 'revenue' || accountType === 'income') {
        // Revenue has credit normal balance, so netBalance is positive for credit
        totalRevenue += entry.netBalance;
      } else if (accountType === 'expense' || accountType === 'expenses' || accountType === 'cost of revenue') {
        // Expenses have debit normal balance, so netBalance is positive for debit
        totalExpenses += entry.netBalance;
      }
    }

    const netIncome = totalRevenue - totalExpenses;
    return netIncome;
  }

  /**
   * Calculate cumulative P&L up to a period
   */
  private async calculateCumulativePL(
    companyId: string,
    periodEnd: string,
    consolidationCurrency: string,
    exchangeRates: GlobalExchangeRate[],
    isConsolidated: boolean = true
  ): Promise<number> {
    const periodEndDate = this.getLastDayOfMonth(periodEnd);

    // Intercompany filter only applies to consolidated reports
    const intercompanyFilter = isConsolidated ? `AND a."isIntercompany" = false` : '';

    const result: Array<{ pl: string }> = await prisma.$queryRawUnsafe(`
      SELECT
        COALESCE(SUM(
          CASE
            WHEN a."accountType" = 'Revenue' THEN
              COALESCE(tl."creditAmountFunctional", 0) - COALESCE(tl."debitAmountFunctional", 0)
            WHEN a."accountType" IN ('Expense', 'Cost of Revenue') THEN
              -(COALESCE(tl."debitAmountFunctional", 0) - COALESCE(tl."creditAmountFunctional", 0))
            ELSE 0
          END
        ), 0)::TEXT as pl
      FROM transaction_lines tl
      JOIN financial_transactions ft ON tl."transactionId" = ft.id
      JOIN accounts a ON tl."accountId" = a.id
      WHERE ft."companyId" = '${companyId}'
        AND ft."transactionDate" <= '${periodEndDate}'
        AND ft."isPosted" = true
        AND ft."status" = 'POSTED'
        AND a."accountType" IN ('Revenue', 'Expense', 'Cost of Revenue')
        ${intercompanyFilter}
    `);

    // Net Income = Revenue - Expenses (CASE handles signs: revenue positive, expenses negated)
    const plInFunctional = parseFloat(result[0]?.pl || "0");

    // Get company for currency translation
    const company = await prisma.company.findUnique({ where: { id: companyId } });
    if (!company) return 0;

    return this.translateAmount(
      plInFunctional,
      company.functionalCurrency,
      consolidationCurrency,
      exchangeRates
    );
  }

  /**
   * Get dividends paid from DIVIDEND_PAID tagged transactions (batch query)
   */
  private async getDividendsPaid(
    companies: Company[],
    periodStart: string,
    periodEnd: string,
    consolidationCurrency: string,
    exchangeRates: GlobalExchangeRate[],
    isConsolidated: boolean = true
  ): Promise<number> {
    if (companies.length === 0) return 0;

    const startDate = `${periodStart}-01`;
    const endDate = this.getLastDayOfMonth(periodEnd);
    const companyIds = companies.map(c => c.id);

    // Intercompany filter only applies to consolidated reports
    const intercompanyFilter = isConsolidated ? `AND a."isIntercompany" = false` : '';

    // Format companyIds as a PostgreSQL array literal for $queryRawUnsafe
    const companyIdsLiteral = `{${companyIds.map(id => `"${id}"`).join(',')}}`;

    // Single batch query with GROUP BY instead of per-company loop
    const results: Array<{ companyId: string; amount: string }> = await prisma.$queryRawUnsafe(`
      SELECT
        ft."companyId",
        COALESCE(SUM(
          COALESCE(tl."debitAmountFunctional", 0) - COALESCE(tl."creditAmountFunctional", 0)
        ), 0)::TEXT as amount
      FROM transaction_lines tl
      JOIN financial_transactions ft ON tl."transactionId" = ft.id
      JOIN accounts a ON tl."accountId" = a.id
      WHERE ft."companyId" = ANY('${companyIdsLiteral}')
        AND ft."transactionDate" >= '${startDate}'
        AND ft."transactionDate" <= '${endDate}'
        AND ft."isPosted" = true
        AND ft."status" = 'POSTED'
        AND tl."cashFlowTag" = 'DIVIDEND_PAID'
        ${intercompanyFilter}
      GROUP BY ft."companyId"
    `);

    // Build rate map for O(1) lookups
    const rateMap = this.buildExchangeRateMap(exchangeRates);

    let totalDividends = 0;
    for (const row of results) {
      const company = companies.find(c => c.id === row.companyId);
      if (!company) continue;
      const amountInFunctional = parseFloat(row.amount || "0");
      totalDividends += this.translateAmountWithMap(
        amountInFunctional,
        company.functionalCurrency,
        consolidationCurrency,
        rateMap
      );
    }

    return totalDividends;
  }

  /**
   * Get CTA data (opening, movement, closing)
   * Uses CTA Ledger for consolidated groups
   */
  private async getCTAData(
    consolidationGroupId: string | undefined,
    companies: Company[],
    priorPeriodEnd: string,
    currentPeriodEnd: string,
    consolidationCurrency: string
  ): Promise<{ opening: number; movement: number; closing: number }> {
    if (consolidationGroupId) {
      // Use CTA Ledger for consolidated groups
      const openingBalance = await this.ctaLedgerService.getRunningBalance(
        consolidationGroupId,
        priorPeriodEnd
      );

      const closingBalance = await this.ctaLedgerService.getRunningBalance(
        consolidationGroupId,
        currentPeriodEnd
      );

      const movement = closingBalance - openingBalance;

      return {
        opening: openingBalance,
        movement,
        closing: closingBalance,
      };
    } else {
      // Standalone company has no CTA (single currency)
      return {
        opening: 0,
        movement: 0,
        closing: 0,
      };
    }
  }

  /**
   * Get exchange rates for a period (closing rates only)
   */
  private async getExchangeRates(period: string): Promise<GlobalExchangeRate[]> {
    const rates = await prisma.globalExchangeRate.findMany({
      where: { period },
    });
    return rates;
  }

  /**
   * Get exchange rates for multiple periods (for month-by-month P&L translation)
   */
  private async getExchangeRatesForPeriods(periods: string[]): Promise<GlobalExchangeRate[]> {
    const rates = await prisma.globalExchangeRate.findMany({
      where: {
        period: { in: periods },
        rateType: 'average', // Use average rates for P&L translation
      },
    });
    return rates;
  }

  /**
   * Build a Map for O(1) exchange rate lookups
   */
  private buildExchangeRateMap(rates: GlobalExchangeRate[]): Map<string, number> {
    const map = new Map<string, number>();
    for (const rate of rates) {
      const key = `${rate.fromCurrency}->${rate.toCurrency}`;
      map.set(key, Number(rate.exchangeRate));
      // Also store inverse for reverse lookups
      const inverseKey = `${rate.toCurrency}->${rate.fromCurrency}`;
      if (!map.has(inverseKey) && Number(rate.exchangeRate) !== 0) {
        map.set(inverseKey, 1 / Number(rate.exchangeRate));
      }
    }
    return map;
  }

  /**
   * Translate amount using Map (O(1) lookup)
   */
  private translateAmountWithMap(
    amount: number,
    fromCurrency: string,
    toCurrency: string,
    rateMap: Map<string, number>
  ): number {
    if (fromCurrency === toCurrency || amount === 0) {
      return amount;
    }

    const key = `${fromCurrency}->${toCurrency}`;
    const rate = rateMap.get(key);

    if (rate !== undefined) {
      return amount * rate;
    }

    log.warn({ fromCurrency, toCurrency }, 'No exchange rate found, returning original amount');
    return amount;
  }

  /**
   * Translate amount from one currency to another (legacy array-based)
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

    // Find exchange rate
    const rate = exchangeRates.find(
      (r) => r.fromCurrency === fromCurrency && r.toCurrency === toCurrency
    );

    if (rate) {
      return amount * Number(rate.exchangeRate);
    }

    // Try inverse rate
    const inverseRate = exchangeRates.find(
      (r) => r.fromCurrency === toCurrency && r.toCurrency === fromCurrency
    );

    if (inverseRate && Number(inverseRate.exchangeRate) !== 0) {
      return amount / Number(inverseRate.exchangeRate);
    }

    // No rate found, return original amount
    log.warn({ fromCurrency, toCurrency }, 'No exchange rate found, returning original amount');
    return amount;
  }

  /**
   * Get last day of month as YYYY-MM-DD string
   */
  private getLastDayOfMonth(period: string): string {
    const [year, month] = period.split("-").map(Number);
    const lastDay = new Date(year, month, 0).getDate();
    return `${year}-${String(month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
  }

  /**
   * Get last day of month as number
   */
  private getLastDayOfMonthNum(year: number, month: number): number {
    return new Date(year, month, 0).getDate();
  }
}
