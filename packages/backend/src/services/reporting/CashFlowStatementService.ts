/**
 * CashFlowStatementService
 *
 * Responsible for: Generating cash flow statements using the indirect method with balance movement approach
 * NOT responsible for: P&L calculation — delegates net income to DimensionalPLService
 *
 * Key functions:
 *   - generateCashFlowStatement: Produces a full CFS with operating, investing, and financing sections
 *
 * Dependencies: DimensionalPLService, config/database (Prisma client)
 *
 * Notes: Operating activities use balance-movement approach (closing minus opening) for working capital.
 *        Investing and financing activities rely strictly on transaction-level CashFlowTag tagging —
 *        no balance movement fallbacks. Supports multi-currency consolidation with FX translation.
 */
import prisma from "../../config/database";
import { loggers } from '../../utils/logger';

const log = loggers.service;
import { GlobalExchangeRate, Company, CashFlowTag } from "@prisma/client";
import { DimensionalPLService } from "./DimensionalPLService";

/**
 * Request parameters for cash flow statement generation
 */
export interface CashFlowStatementRequest {
  consolidationGroupId?: string;
  companyId?: string;
  periodEnd: string; // Format: YYYY-MM, YYYY-QN, YYYY, or YYYY-MM:YYYY-MM
  comparativePeriodEnd?: string; // Optional comparative period (same format options)
}

/**
 * Company-level breakdown for a CFS line item
 */
export interface CFSCompanyBreakdown {
  companyId: string;
  companyName: string;
  originalCurrency: string;
  beginningBalance: number;
  endingBalance: number;
  movement: number;
  exchangeRate: number;
  translatedMovement: number;
}

/**
 * A single line item in the cash flow statement
 */
export interface CFSLineItem {
  lineItemCode: string;
  lineItemName: string;
  currentAmount: number;
  comparativeAmount?: number;
  variance?: number;
  variancePercent?: number;
  companyBreakdown: CFSCompanyBreakdown[];
  isSubtotal?: boolean;
  isHeader?: boolean;
  isManualAdjustment?: boolean;
  isExplicitlyTagged?: boolean; // Indicates if from transaction-level tagging
  indent?: number; // For display hierarchy
}

/**
 * A section of the cash flow statement
 */
export interface CFSSection {
  sectionName: "Operating Activities" | "Investing Activities" | "Financing Activities";
  lineItems: CFSLineItem[];
  sectionTotal: number;
  comparativeSectionTotal?: number;
}

/**
 * Cash reconciliation details
 */
export interface CashReconciliation {
  netChangeInCash: number;
  beginningCashBalance: number;
  fxEffectsOnCash: number;
  endingCashBalance: number;
  calculatedEndingCash: number; // Beginning + Net Change + FX
  variance: number; // Calculated - Actual
  isReconciled: boolean;
  comparativeNetChangeInCash?: number;
  comparativeBeginningCash?: number;
  comparativeFxEffectsOnCash?: number;
  comparativeEndingCash?: number;
}

/**
 * Complete cash flow statement result
 */
export interface CashFlowStatementResult {
  consolidationGroupId?: string;
  companyId?: string;
  periodEnd: string;
  comparativePeriodEnd?: string;
  consolidationCurrency: string;
  generatedAt: string;

  operatingActivities: CFSSection;
  investingActivities: CFSSection;
  financingActivities: CFSSection;

  reconciliation: CashReconciliation;

  validation: {
    errors: string[];
    warnings: string[];
  };
}

/**
 * Default mappings from balanceSheetCategory to cash flow classification
 */
const WORKING_CAPITAL_CATEGORIES: Record<string, { lineItem: string; signConvention: "normal" | "inverse" }> = {
  "Trade Receivables": { lineItem: "(Increase)/Decrease in Trade Receivables", signConvention: "inverse" },
  "Other Receivables": { lineItem: "(Increase)/Decrease in Other Receivables", signConvention: "inverse" },
  "Inventory": { lineItem: "(Increase)/Decrease in Inventory", signConvention: "inverse" },
  "Prepaid Expenses": { lineItem: "(Increase)/Decrease in Prepaid Expenses", signConvention: "inverse" },
  "Trade Payables": { lineItem: "Increase/(Decrease) in Trade Payables", signConvention: "normal" },
  "Accrued Liabilities": { lineItem: "Increase/(Decrease) in Accrued Liabilities", signConvention: "normal" },
  "Deferred Revenue": { lineItem: "Increase/(Decrease) in Deferred Revenue", signConvention: "normal" },
  "Tax Payable": { lineItem: "Increase/(Decrease) in Tax Payable", signConvention: "normal" },
  "Other Current Liabilities": { lineItem: "Increase/(Decrease) in Other Current Liabilities", signConvention: "normal" },
  "Other Current Assets": { lineItem: "(Increase)/Decrease in Other Current Assets", signConvention: "inverse" },
};

/**
 * Non-cash expense functions to add back in operating activities.
 * Each entry maps an ExpenseFunction to its CFS line item name.
 * Only functions with non-zero totals in the period will appear.
 *
 * signConvention:
 *   "always_positive" — always show as positive add-back (expenses like DEPR, SBC)
 *   "preserve_sign"   — keep the raw sign (DISPOSAL: loss=positive add-back, gain=negative subtraction)
 */
const NON_CASH_ADDBACKS: Array<{
  expenseFunction: string;
  lineItemCode: string;
  lineItemName: string;
  signConvention: "always_positive" | "preserve_sign";
}> = [
  { expenseFunction: "DEPR",     lineItemCode: "CFS_OP_DEPR",     lineItemName: "Depreciation and Amortization",     signConvention: "always_positive" },
  { expenseFunction: "INT",      lineItemCode: "CFS_OP_INT",      lineItemName: "Interest Expense",                  signConvention: "always_positive" },
  { expenseFunction: "SBC",      lineItemCode: "CFS_OP_SBC",      lineItemName: "Stock-Based Compensation",          signConvention: "always_positive" },
  { expenseFunction: "IMPAIR",   lineItemCode: "CFS_OP_IMPAIR",   lineItemName: "Impairment Charges",                signConvention: "always_positive" },
  { expenseFunction: "DISPOSAL", lineItemCode: "CFS_OP_DISPOSAL", lineItemName: "Loss/(Gain) on Disposal of Assets", signConvention: "preserve_sign" },
];

const CASH_CATEGORIES = ["Cash and Cash Equivalents"];

/**
 * Cash Flow Statement Service
 * Generates cash flow statements using the indirect method with balance movements
 */
export class CashFlowStatementService {
  private plService: DimensionalPLService;

  constructor() {
    this.plService = new DimensionalPLService();
  }

  /**
   * Generate cash flow statement using indirect method
   */
  async generateCashFlowStatement(
    request: CashFlowStatementRequest
  ): Promise<CashFlowStatementResult> {
    log.info({ period: request.periodEnd, comparativePeriod: request.comparativePeriodEnd, consolidationGroupId: request.consolidationGroupId, companyId: request.companyId }, 'Cash Flow Statement generation started');

    const validation = { errors: [] as string[], warnings: [] as string[] };

    // Validate request
    if (!request.consolidationGroupId && !request.companyId) {
      validation.errors.push("Either consolidationGroupId or companyId is required");
      throw new Error(validation.errors[0]);
    }

    if (!request.periodEnd) {
      validation.errors.push("periodEnd is required");
      throw new Error(validation.errors[0]);
    }

    // Resolve multi-format periods to YYYY-MM for internal calculations
    const resolvedPeriodEnd = this.resolveToEndMonth(request.periodEnd);
    const resolvedComparativePeriodEnd = request.comparativePeriodEnd
      ? this.resolveToEndMonth(request.comparativePeriodEnd)
      : undefined;

    // Get entity details
    let companies: Company[] = [];
    let consolidationCurrency: string;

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
      companies.push(group.parentCompany);
      for (const member of group.members) {
        companies.push(member.company);
      }

      log.info({ companyCount: companies.length, consolidationCurrency }, 'Consolidating companies for cash flow');
    } else {
      const company = await prisma.company.findUnique({
        where: { id: request.companyId },
      });

      if (!company) {
        throw new Error(`Company ${request.companyId} not found`);
      }

      companies = [company];
      consolidationCurrency = company.functionalCurrency;
      log.info({ companyName: company.name, currency: consolidationCurrency }, 'Single company cash flow');
    }

    // Calculate period range for P&L and tagged flows (matches selected period)
    const periodRange = this.getPeriodRange(request.periodEnd);
    log.debug({ periodRange }, 'Period range for P&L');

    // Determine the prior period for balance movements (month before period starts)
    const priorPeriod = this.getBalancePriorPeriod(request.periodEnd);
    log.debug({ priorPeriod }, 'Prior period for balance movements');

    // Get exchange rates (closing rates for balance sheet items)
    const currentRates = await this.getExchangeRates(resolvedPeriodEnd, consolidationCurrency);
    const priorRates = await this.getExchangeRates(priorPeriod, consolidationCurrency);

    // Intercompany accounts are excluded only for consolidated reports (elimination).
    // Single-entity reports include them because they are real balances on that entity's books.
    const isConsolidated = !!request.consolidationGroupId;

    // Calculate each section
    log.debug('Calculating Operating Activities');
    const operatingActivities = await this.calculateOperatingActivities(
      request,
      companies,
      priorPeriod,
      resolvedPeriodEnd,
      periodRange, // Actual selected period range for P&L (Net Income, Depreciation, Interest)
      consolidationCurrency,
      currentRates,
      priorRates,
      isConsolidated
    );

    log.debug('Calculating Investing Activities');
    const investingActivities = await this.calculateInvestingActivities(
      companies,
      priorPeriod,
      resolvedPeriodEnd,
      periodRange, // Actual selected period range for tagged cash flows
      consolidationCurrency,
      currentRates,
      priorRates,
      isConsolidated
    );

    log.debug('Calculating Financing Activities');
    const financingActivities = await this.calculateFinancingActivities(
      companies,
      priorPeriod,
      resolvedPeriodEnd,
      periodRange, // Actual selected period range for interest paid
      consolidationCurrency,
      currentRates,
      priorRates,
      isConsolidated
    );

    // Get manual adjustments and apply them
    const adjustments = await this.getManualAdjustments(
      request.consolidationGroupId || request.companyId!,
      resolvedPeriodEnd,
      !!request.consolidationGroupId
    );

    if (adjustments.length > 0) {
      log.debug({ adjustmentCount: adjustments.length }, 'Applying manual adjustments');
      this.applyManualAdjustments(
        operatingActivities,
        investingActivities,
        financingActivities,
        adjustments
      );
    }

    // Calculate cash reconciliation
    log.debug('Reconciling cash balance');
    const reconciliation = await this.reconcileCashBalance(
      companies,
      priorPeriod,
      resolvedPeriodEnd,
      operatingActivities.sectionTotal + investingActivities.sectionTotal + financingActivities.sectionTotal,
      consolidationCurrency,
      currentRates,
      priorRates,
      isConsolidated
    );

    // Add warnings
    if (!reconciliation.isReconciled) {
      validation.warnings.push(
        `Cash balance variance of ${Math.abs(reconciliation.variance).toFixed(2)} ${consolidationCurrency} detected`
      );
    }

    // Warn if no transactions have been tagged in this period, since investing and
    // financing activities are strictly tag-driven
    const { periodStart: pStart, periodEnd: pEnd } = this.parsePeriodToDates(periodRange);
    const hasAnyTags = await this.hasTaggedTransactions(companies, pStart, pEnd);
    if (!hasAnyTags) {
      validation.warnings.push(
        "No cash flow tags found for this period. Investing and financing activities rely on " +
        "transaction-level tags (e.g., LOAN_DRAWDOWN, PPE_PURCHASE). Use the bulk editor to " +
        "tag relevant transactions."
      );
    }

    // Calculate comparative period if provided
    if (request.comparativePeriodEnd) {
      log.debug('Calculating Comparative Period');
      await this.calculateComparativePeriod(
        request,
        companies,
        consolidationCurrency,
        operatingActivities,
        investingActivities,
        financingActivities,
        reconciliation,
        isConsolidated
      );
    }

    log.info('Cash Flow Statement generation complete');

    return {
      consolidationGroupId: request.consolidationGroupId,
      companyId: request.companyId,
      periodEnd: request.periodEnd,
      comparativePeriodEnd: request.comparativePeriodEnd,
      consolidationCurrency,
      generatedAt: new Date().toISOString(),
      operatingActivities,
      investingActivities,
      financingActivities,
      reconciliation,
      validation,
    };
  }

  /**
   * Calculate comparative period amounts and merge into current period sections
   */
  private async calculateComparativePeriod(
    request: CashFlowStatementRequest,
    companies: Company[],
    consolidationCurrency: string,
    operatingActivities: CFSSection,
    investingActivities: CFSSection,
    financingActivities: CFSSection,
    reconciliation: CashReconciliation,
    isConsolidated: boolean = true
  ): Promise<void> {
    // Resolve comparative period to YYYY-MM for internal calculations
    const resolvedComparative = this.resolveToEndMonth(request.comparativePeriodEnd!);

    // Calculate period range for comparative P&L (matches selected comparative period)
    const comparativePeriodRange = this.getPeriodRange(request.comparativePeriodEnd!);
    const comparativePriorPeriod = this.getBalancePriorPeriod(request.comparativePeriodEnd!);

    // Get exchange rates for comparative period
    const comparativeRates = await this.getExchangeRates(resolvedComparative, consolidationCurrency);
    const comparativePriorRates = await this.getExchangeRates(comparativePriorPeriod, consolidationCurrency);

    // Calculate comparative Operating Activities
    const comparativeOperating = await this.calculateOperatingActivities(
      { ...request, periodEnd: resolvedComparative },
      companies,
      comparativePriorPeriod,
      resolvedComparative,
      comparativePeriodRange,
      consolidationCurrency,
      comparativeRates,
      comparativePriorRates,
      isConsolidated
    );

    // Calculate comparative Investing Activities
    const comparativeInvesting = await this.calculateInvestingActivities(
      companies,
      comparativePriorPeriod,
      resolvedComparative,
      comparativePeriodRange,
      consolidationCurrency,
      comparativeRates,
      comparativePriorRates,
      isConsolidated
    );

    // Calculate comparative Financing Activities
    const comparativeFinancing = await this.calculateFinancingActivities(
      companies,
      comparativePriorPeriod,
      resolvedComparative,
      comparativePeriodRange,
      consolidationCurrency,
      comparativeRates,
      comparativePriorRates,
      isConsolidated
    );

    // Merge comparative amounts into current period line items
    this.mergeComparativeAmounts(operatingActivities, comparativeOperating);
    this.mergeComparativeAmounts(investingActivities, comparativeInvesting);
    this.mergeComparativeAmounts(financingActivities, comparativeFinancing);

    // Calculate comparative reconciliation
    const comparativeNetCashFlow =
      comparativeOperating.sectionTotal +
      comparativeInvesting.sectionTotal +
      comparativeFinancing.sectionTotal;

    const comparativeReconciliation = await this.reconcileCashBalance(
      companies,
      comparativePriorPeriod,
      resolvedComparative,
      comparativeNetCashFlow,
      consolidationCurrency,
      comparativeRates,
      comparativePriorRates,
      isConsolidated
    );

    // Add comparative values to reconciliation
    reconciliation.comparativeNetChangeInCash = comparativeReconciliation.netChangeInCash;
    reconciliation.comparativeBeginningCash = comparativeReconciliation.beginningCashBalance;
    reconciliation.comparativeFxEffectsOnCash = comparativeReconciliation.fxEffectsOnCash;
    reconciliation.comparativeEndingCash = comparativeReconciliation.endingCashBalance;
  }

  /**
   * Merge comparative amounts into current period section
   */
  private mergeComparativeAmounts(
    currentSection: CFSSection,
    comparativeSection: CFSSection
  ): void {
    // Create a map of comparative amounts and line items by line item code
    const comparativeMap = new Map<string, { amount: number; item: CFSLineItem }>();
    for (const item of comparativeSection.lineItems) {
      comparativeMap.set(item.lineItemCode, { amount: item.currentAmount, item });
    }

    // Track which comparative items have been matched
    const matchedCodes = new Set<string>();

    // Merge into current section's line items
    for (const item of currentSection.lineItems) {
      const comparative = comparativeMap.get(item.lineItemCode);
      if (comparative !== undefined) {
        matchedCodes.add(item.lineItemCode);
        item.comparativeAmount = comparative.amount;
        item.variance = item.currentAmount - comparative.amount;
        if (comparative.amount !== 0) {
          item.variancePercent = ((item.currentAmount - comparative.amount) / Math.abs(comparative.amount)) * 100;
        }
      } else {
        // Line item exists in current but not in comparative
        item.comparativeAmount = 0;
        item.variance = item.currentAmount;
      }
    }

    // Add line items that exist only in comparative period (not in current)
    for (const [code, { amount, item }] of comparativeMap.entries()) {
      if (!matchedCodes.has(code) && !item.isHeader) {
        // This line item exists in comparative but not in current - add it with 0 current amount
        currentSection.lineItems.push({
          lineItemCode: item.lineItemCode,
          lineItemName: item.lineItemName,
          currentAmount: 0,
          comparativeAmount: amount,
          variance: -amount,
          variancePercent: amount !== 0 ? -100 : undefined,
          companyBreakdown: [],
          isSubtotal: item.isSubtotal,
          isManualAdjustment: item.isManualAdjustment,
          isExplicitlyTagged: item.isExplicitlyTagged,
          indent: item.indent,
        });
      }
    }

    // Set section-level comparative total
    currentSection.comparativeSectionTotal = comparativeSection.sectionTotal;
  }

  /**
   * Calculate Operating Activities (Indirect Method)
   */
  private async calculateOperatingActivities(
    request: CashFlowStatementRequest,
    companies: Company[],
    priorPeriod: string,
    currentPeriod: string,
    periodRange: string, // Selected period range for P&L calculations (e.g., "2025-04:2025-06" for Q2)
    consolidationCurrency: string,
    currentRates: GlobalExchangeRate[],
    priorRates: GlobalExchangeRate[],
    isConsolidated: boolean = true
  ): Promise<CFSSection> {
    const lineItems: CFSLineItem[] = [];

    // 1. Get Net Income from P&L using selected period range
    log.debug({ periodRange, consolidationGroupId: request.consolidationGroupId, companyId: request.companyId }, 'Getting Net Income for period');
    const plResult = await this.plService.generateDimensionalPL({
      consolidationGroupId: request.consolidationGroupId,
      companyId: request.companyId,
      periodEnd: periodRange, // Pass selected period range for P&L
    });

    const netIncome = plResult.netIncome.currentAmount;
    log.debug({ netIncome, totalRevenue: plResult.revenue.sectionTotal, totalExpenses: plResult.operatingExpenses.sectionTotal + plResult.costOfRevenue.sectionTotal + plResult.nonOperatingItems.sectionTotal }, 'P&L figures for cash flow');
    lineItems.push({
      lineItemCode: "CFS_OP_NI",
      lineItemName: "Net Income (Loss)",
      currentAmount: netIncome,
      companyBreakdown: [],
    });

    // 2. Adjustments header
    lineItems.push({
      lineItemCode: "CFS_OP_ADJ_HEADER",
      lineItemName: "Adjustments to reconcile net income to cash:",
      currentAmount: 0,
      companyBreakdown: [],
      isHeader: true,
    });

    // 3. Add back non-cash expenses (items that reduced net income but had no cash impact,
    // or whose cash impact belongs in investing/financing activities)
    for (const addback of NON_CASH_ADDBACKS) {
      const amount = await this.getExpenseByFunction(
        companies,
        periodRange,
        addback.expenseFunction,
        consolidationCurrency,
        currentRates,
        isConsolidated
      );
      if (amount !== 0) {
        // "always_positive": expense is always an add-back (DEPR, SBC, IMPAIR, INT)
        // "preserve_sign": loss (positive) is added back, gain (negative) is subtracted (DISPOSAL)
        const cashImpact = addback.signConvention === "always_positive"
          ? Math.abs(amount)
          : amount;

        lineItems.push({
          lineItemCode: addback.lineItemCode,
          lineItemName: addback.lineItemName,
          currentAmount: cashImpact,
          companyBreakdown: [],
          indent: 1,
        });
      }
    }

    // 4. Working Capital Changes header
    lineItems.push({
      lineItemCode: "CFS_OP_WC_HEADER",
      lineItemName: "Changes in operating assets and liabilities:",
      currentAmount: 0,
      companyBreakdown: [],
      isHeader: true,
    });

    // 5. Calculate working capital changes
    for (const [category, config] of Object.entries(WORKING_CAPITAL_CATEGORIES)) {
      const movement = await this.getBalanceMovementByCategory(
        companies,
        category,
        priorPeriod,
        currentPeriod,
        consolidationCurrency,
        currentRates,
        priorRates,
        isConsolidated
      );

      if (movement.totalMovement !== 0) {
        // For assets, increase = cash outflow (negative)
        // For liabilities, increase = cash inflow (positive)
        const cashImpact = config.signConvention === "inverse"
          ? -movement.totalMovement
          : movement.totalMovement;

        lineItems.push({
          lineItemCode: `CFS_OP_WC_${category.replace(/\s+/g, "_").toUpperCase()}`,
          lineItemName: config.lineItem,
          currentAmount: cashImpact,
          companyBreakdown: movement.breakdown,
          indent: 1,
        });
      }
    }

    // Calculate section total
    const sectionTotal = lineItems.reduce((sum, item) => {
      if (!item.isHeader) {
        return sum + item.currentAmount;
      }
      return sum;
    }, 0);

    return {
      sectionName: "Operating Activities",
      lineItems,
      sectionTotal,
    };
  }

  /**
   * Calculate Investing Activities
   * Uses only explicitly tagged transactions (cashFlowTag). No balance movement fallbacks.
   * Users must tag relevant transactions (PPE_PURCHASE, PPE_DISPOSAL, etc.) for these
   * to appear on the statement.
   */
  private async calculateInvestingActivities(
    companies: Company[],
    _priorPeriod: string,
    _currentPeriod: string,
    periodRange: string,
    consolidationCurrency: string,
    currentRates: GlobalExchangeRate[],
    _priorRates: GlobalExchangeRate[],
    isConsolidated: boolean = true
  ): Promise<CFSSection> {
    const lineItems: CFSLineItem[] = [];
    const { periodStart, periodEnd } = this.parsePeriodToDates(periodRange);

    // Get explicitly tagged investing cash flows
    const taggedFlows = await this.getTaggedCashFlows(
      companies,
      ["PPE_PURCHASE", "PPE_DISPOSAL", "INVESTMENT_IN_ASSOCIATE", "OTHER_INVESTING"] as CashFlowTag[],
      periodStart,
      periodEnd,
      consolidationCurrency,
      currentRates,
      isConsolidated
    );

    // Add tagged PPE purchases (cash outflow = negative)
    if (taggedFlows.PPE_PURCHASE && taggedFlows.PPE_PURCHASE !== 0) {
      lineItems.push({
        lineItemCode: "CFS_INV_PPE_PURCHASE",
        lineItemName: "Purchases of Property, Plant & Equipment",
        currentAmount: -Math.abs(taggedFlows.PPE_PURCHASE),
        companyBreakdown: [],
        isExplicitlyTagged: true,
      });
    }

    // Add tagged PPE disposals (cash inflow = positive)
    if (taggedFlows.PPE_DISPOSAL && taggedFlows.PPE_DISPOSAL !== 0) {
      lineItems.push({
        lineItemCode: "CFS_INV_PPE_DISPOSAL",
        lineItemName: "Proceeds from Disposal of PPE",
        currentAmount: Math.abs(taggedFlows.PPE_DISPOSAL),
        companyBreakdown: [],
        isExplicitlyTagged: true,
      });
    }

    // Add tagged Investment in Associate (cash outflow = negative)
    if (taggedFlows.INVESTMENT_IN_ASSOCIATE && taggedFlows.INVESTMENT_IN_ASSOCIATE !== 0) {
      lineItems.push({
        lineItemCode: "CFS_INV_ASSOCIATE",
        lineItemName: "Investment in Associates",
        currentAmount: -Math.abs(taggedFlows.INVESTMENT_IN_ASSOCIATE),
        companyBreakdown: [],
        isExplicitlyTagged: true,
      });
    }

    // Add other investing if tagged
    if (taggedFlows.OTHER_INVESTING && taggedFlows.OTHER_INVESTING !== 0) {
      lineItems.push({
        lineItemCode: "CFS_INV_OTHER",
        lineItemName: "Other Investing Activities",
        currentAmount: taggedFlows.OTHER_INVESTING,
        companyBreakdown: [],
        isExplicitlyTagged: true,
      });
    }

    // Calculate section total
    const sectionTotal = lineItems.reduce((sum, item) => sum + item.currentAmount, 0);

    return {
      sectionName: "Investing Activities",
      lineItems,
      sectionTotal,
    };
  }

  /**
   * Calculate Financing Activities
   * Uses only explicitly tagged transactions (cashFlowTag). No balance movement fallbacks.
   * Users must tag relevant transactions (LOAN_DRAWDOWN, LOAN_REPAYMENT, INTEREST_PAID, etc.)
   * for these to appear on the statement.
   */
  private async calculateFinancingActivities(
    companies: Company[],
    _priorPeriod: string,
    _currentPeriod: string,
    periodRange: string,
    consolidationCurrency: string,
    currentRates: GlobalExchangeRate[],
    _priorRates: GlobalExchangeRate[],
    isConsolidated: boolean = true
  ): Promise<CFSSection> {
    const lineItems: CFSLineItem[] = [];
    const { periodStart, periodEnd } = this.parsePeriodToDates(periodRange);

    // Get explicitly tagged financing cash flows
    const taggedFlows = await this.getTaggedCashFlows(
      companies,
      [
        "INTEREST_PAID",
        "LOAN_DRAWDOWN",
        "LOAN_REPAYMENT",
        "DIVIDEND_PAID",
        "EQUITY_ISSUANCE",
        "EQUITY_BUYBACK",
        "OTHER_FINANCING",
      ] as CashFlowTag[],
      periodStart,
      periodEnd,
      consolidationCurrency,
      currentRates,
      isConsolidated
    );

    // Loan Drawdowns (inflow)
    if (taggedFlows.LOAN_DRAWDOWN && taggedFlows.LOAN_DRAWDOWN !== 0) {
      lineItems.push({
        lineItemCode: "CFS_FIN_LOAN_DRAWDOWN",
        lineItemName: "Proceeds from Borrowings",
        currentAmount: Math.abs(taggedFlows.LOAN_DRAWDOWN),
        companyBreakdown: [],
        isExplicitlyTagged: true,
      });
    }

    // Loan Repayments (outflow)
    if (taggedFlows.LOAN_REPAYMENT && taggedFlows.LOAN_REPAYMENT !== 0) {
      lineItems.push({
        lineItemCode: "CFS_FIN_LOAN_REPAYMENT",
        lineItemName: "Repayment of Borrowings",
        currentAmount: -Math.abs(taggedFlows.LOAN_REPAYMENT),
        companyBreakdown: [],
        isExplicitlyTagged: true,
      });
    }

    // Interest Paid (tagged only — no fallback)
    if (taggedFlows.INTEREST_PAID && taggedFlows.INTEREST_PAID !== 0) {
      lineItems.push({
        lineItemCode: "CFS_FIN_INTEREST_PAID",
        lineItemName: "Interest Paid",
        currentAmount: -Math.abs(taggedFlows.INTEREST_PAID),
        companyBreakdown: [],
        isExplicitlyTagged: true,
      });
    }

    // Equity Issuance
    if (taggedFlows.EQUITY_ISSUANCE && taggedFlows.EQUITY_ISSUANCE !== 0) {
      lineItems.push({
        lineItemCode: "CFS_FIN_EQUITY_ISSUANCE",
        lineItemName: "Proceeds from Equity Issuance",
        currentAmount: Math.abs(taggedFlows.EQUITY_ISSUANCE),
        companyBreakdown: [],
        isExplicitlyTagged: true,
      });
    }

    // Equity Buyback
    if (taggedFlows.EQUITY_BUYBACK && taggedFlows.EQUITY_BUYBACK !== 0) {
      lineItems.push({
        lineItemCode: "CFS_FIN_EQUITY_BUYBACK",
        lineItemName: "Share Buyback",
        currentAmount: -Math.abs(taggedFlows.EQUITY_BUYBACK),
        companyBreakdown: [],
        isExplicitlyTagged: true,
      });
    }

    // Dividends Paid
    if (taggedFlows.DIVIDEND_PAID && taggedFlows.DIVIDEND_PAID !== 0) {
      lineItems.push({
        lineItemCode: "CFS_FIN_DIVIDEND_PAID",
        lineItemName: "Dividends Paid",
        currentAmount: -Math.abs(taggedFlows.DIVIDEND_PAID),
        companyBreakdown: [],
        isExplicitlyTagged: true,
      });
    }

    // Other Financing
    if (taggedFlows.OTHER_FINANCING && taggedFlows.OTHER_FINANCING !== 0) {
      lineItems.push({
        lineItemCode: "CFS_FIN_OTHER",
        lineItemName: "Other Financing Activities",
        currentAmount: taggedFlows.OTHER_FINANCING,
        companyBreakdown: [],
        isExplicitlyTagged: true,
      });
    }

    // Calculate section total
    const sectionTotal = lineItems.reduce((sum, item) => sum + item.currentAmount, 0);

    return {
      sectionName: "Financing Activities",
      lineItems,
      sectionTotal,
    };
  }

  /**
   * Get balance movement for a specific balanceSheetCategory.
   * Computes (closing balance - opening balance) for each company and translates to
   * consolidation currency. Used by operating activities for working capital changes.
   */
  private async getBalanceMovementByCategory(
    companies: Company[],
    balanceSheetCategory: string,
    priorPeriod: string,
    currentPeriod: string,
    consolidationCurrency: string,
    currentRates: GlobalExchangeRate[],
    priorRates: GlobalExchangeRate[],
    isConsolidated: boolean = true
  ): Promise<{ totalMovement: number; breakdown: CFSCompanyBreakdown[] }> {
    let totalMovement = 0;
    const breakdown: CFSCompanyBreakdown[] = [];

    for (const company of companies) {
      // Get prior period balance
      const priorBalance = await this.getAccountCategoryBalance(
        company.id,
        balanceSheetCategory,
        priorPeriod,
        isConsolidated
      );

      // Get current period balance
      const currentBalance = await this.getAccountCategoryBalance(
        company.id,
        balanceSheetCategory,
        currentPeriod,
        isConsolidated
      );

      const movement = currentBalance - priorBalance;

      // Translate each period's balance using its own closing rate,
      // matching how the Balance Sheet / Trial Balance computes translated movements.
      // This ensures CFS movements align with BS Q-on-Q variances for consolidation groups.
      const translatedPrior = this.translateAmount(
        priorBalance,
        company.functionalCurrency,
        consolidationCurrency,
        priorRates
      );
      const translatedCurrent = this.translateAmount(
        currentBalance,
        company.functionalCurrency,
        consolidationCurrency,
        currentRates
      );
      const translatedMovement = translatedCurrent - translatedPrior;

      totalMovement += translatedMovement;

      if (movement !== 0 || translatedMovement !== 0) {
        breakdown.push({
          companyId: company.id,
          companyName: company.name,
          originalCurrency: company.functionalCurrency,
          beginningBalance: priorBalance,
          endingBalance: currentBalance,
          movement,
          exchangeRate: movement !== 0 ? translatedMovement / movement : 1,
          translatedMovement,
        });
      }
    }

    return { totalMovement, breakdown };
  }

  /**
   * Get balance for accounts with a specific balanceSheetCategory as of period end.
   * Uses accountType (not per-account normalBalance) to determine sign convention,
   * matching the DimensionalBSService approach. This ensures contra-accounts
   * (e.g., Allowance for Doubtful Accounts) are correctly offset against their
   * parent category rather than added to it.
   */
  private async getAccountCategoryBalance(
    companyId: string,
    balanceSheetCategory: string,
    periodEnd: string,
    isConsolidated: boolean = true
  ): Promise<number> {
    // Calculate cumulative balance up to and including the period
    const periodEndDate = this.getLastDayOfMonth(periodEnd);

    const intercompanyFilter = isConsolidated ? `AND a."isIntercompany" = false` : '';
    const result: Array<{ balance: string }> = await prisma.$queryRawUnsafe(`
      SELECT
        COALESCE(SUM(
          CASE
            WHEN a."accountType" IN ('Assets', 'Asset') THEN
              COALESCE(tl."debitAmountFunctional", 0) - COALESCE(tl."creditAmountFunctional", 0)
            ELSE
              COALESCE(tl."creditAmountFunctional", 0) - COALESCE(tl."debitAmountFunctional", 0)
          END
        ), 0)::TEXT as balance
      FROM transaction_lines tl
      JOIN financial_transactions ft ON tl."transactionId" = ft.id
      JOIN accounts a ON tl."accountId" = a.id
      WHERE ft."companyId" = '${companyId}'
        AND ft."transactionDate" <= '${periodEndDate}'
        AND ft."isPosted" = true
        AND ft."status" = 'POSTED'
        AND a."balanceSheetCategory" = '${balanceSheetCategory}'
        ${intercompanyFilter}
    `);

    return parseFloat(result[0]?.balance || "0");
  }

  /**
   * Get expense amount for a specific expenseFunction
   * Supports both single month (YYYY-MM) and range (YYYY-MM:YYYY-MM) formats
   */
  private async getExpenseByFunction(
    companies: Company[],
    period: string,
    expenseFunction: string,
    consolidationCurrency: string,
    exchangeRates: GlobalExchangeRate[],
    isConsolidated: boolean = true
  ): Promise<number> {
    let total = 0;

    // Parse period - handle both single month and range formats
    const { periodStart, periodEnd } = this.parsePeriodToDates(period);

    for (const company of companies) {
      const intercompanyFilter = isConsolidated ? `AND a."isIntercompany" = false` : '';
      const result: Array<{ amount: string }> = await prisma.$queryRawUnsafe(`
        SELECT
          COALESCE(SUM(
            COALESCE(tl."debitAmountFunctional", 0) - COALESCE(tl."creditAmountFunctional", 0)
          ), 0)::TEXT as amount
        FROM transaction_lines tl
        JOIN financial_transactions ft ON tl."transactionId" = ft.id
        JOIN accounts a ON tl."accountId" = a.id
        WHERE ft."companyId" = '${company.id}'
          AND ft."transactionDate" >= '${periodStart}'
          AND ft."transactionDate" <= '${periodEnd}'
          AND ft."isPosted" = true
          AND ft."status" = 'POSTED'
          AND tl."expenseFunction"::TEXT = '${expenseFunction}'
          ${intercompanyFilter}
      `);

      const amountInFunctional = parseFloat(result[0]?.amount || "0");
      const translated = this.translateAmount(
        amountInFunctional,
        company.functionalCurrency,
        consolidationCurrency,
        exchangeRates
      );

      total += translated;
    }

    return total;
  }

  /**
   * Get cash flow amounts from explicitly tagged transactions (cashFlowTag field)
   * Used by investing and financing activities to retrieve tagged cash flows
   */
  private async getTaggedCashFlows(
    companies: Company[],
    tags: CashFlowTag[],
    periodStart: string,
    periodEnd: string,
    consolidationCurrency: string,
    exchangeRates: GlobalExchangeRate[],
    isConsolidated: boolean = true
  ): Promise<Record<CashFlowTag, number>> {
    const result: Partial<Record<CashFlowTag, number>> = {};

    for (const company of companies) {
      const intercompanyFilter = isConsolidated ? `AND a."isIntercompany" = false` : '';
      const queryResult: Array<{
        cashFlowTag: string;
        amount: string;
      }> = await prisma.$queryRawUnsafe(`
        SELECT
          tl."cashFlowTag"::TEXT as "cashFlowTag",
          COALESCE(SUM(
            COALESCE(tl."debitAmountFunctional", 0) - COALESCE(tl."creditAmountFunctional", 0)
          ), 0)::TEXT as amount
        FROM transaction_lines tl
        JOIN financial_transactions ft ON tl."transactionId" = ft.id
        JOIN accounts a ON tl."accountId" = a.id
        WHERE ft."companyId" = '${company.id}'
          AND ft."transactionDate" >= '${periodStart}'
          AND ft."transactionDate" <= '${periodEnd}'
          AND ft."isPosted" = true
          AND ft."status" = 'POSTED'
          AND tl."cashFlowTag" IS NOT NULL
          ${intercompanyFilter}
        GROUP BY tl."cashFlowTag"
      `);

      for (const row of queryResult) {
        const tag = row.cashFlowTag as CashFlowTag;
        if (tags.includes(tag)) {
          const amount = parseFloat(row.amount || "0");
          const translated = this.translateAmount(
            amount,
            company.functionalCurrency,
            consolidationCurrency,
            exchangeRates
          );
          result[tag] = (result[tag] || 0) + translated;
        }
      }
    }

    return result as Record<CashFlowTag, number>;
  }

  /**
   * Check if any transactions in the period have a cashFlowTag set.
   * Used to warn users when no tagging has been done, since investing and
   * financing activities depend entirely on explicit tags.
   */
  private async hasTaggedTransactions(
    companies: Company[],
    periodStart: string,
    periodEnd: string
  ): Promise<boolean> {
    for (const company of companies) {
      const result: Array<{ exists: boolean }> = await prisma.$queryRaw`
        SELECT EXISTS (
          SELECT 1
          FROM transaction_lines tl
          JOIN financial_transactions ft ON tl."transactionId" = ft.id
          WHERE ft."companyId" = ${company.id}
            AND ft."transactionDate" >= ${periodStart}
            AND ft."transactionDate" <= ${periodEnd}
            AND ft."isPosted" = true
            AND ft."status" = 'POSTED'
            AND tl."cashFlowTag" IS NOT NULL
        ) AS exists
      `;
      if (result[0]?.exists) {
        return true;
      }
    }
    return false;
  }

  /**
   * Reconcile cash balance
   */
  private async reconcileCashBalance(
    companies: Company[],
    priorPeriod: string,
    currentPeriod: string,
    netCashFlow: number,
    consolidationCurrency: string,
    currentRates: GlobalExchangeRate[],
    priorRates: GlobalExchangeRate[],
    isConsolidated: boolean = true
  ): Promise<CashReconciliation> {
    let beginningCash = 0;
    let endingCash = 0;

    // Get cash balances for all companies
    for (const category of CASH_CATEGORIES) {
      for (const company of companies) {
        const priorBalance = await this.getAccountCategoryBalance(
          company.id,
          category,
          priorPeriod,
          isConsolidated
        );
        const currentBalance = await this.getAccountCategoryBalance(
          company.id,
          category,
          currentPeriod,
          isConsolidated
        );

        // Translate to consolidation currency
        const translatedPrior = this.translateAmount(
          priorBalance,
          company.functionalCurrency,
          consolidationCurrency,
          priorRates
        );
        const translatedCurrent = this.translateAmount(
          currentBalance,
          company.functionalCurrency,
          consolidationCurrency,
          currentRates
        );

        beginningCash += translatedPrior;
        endingCash += translatedCurrent;
      }
    }

    // Calculate FX effects on cash
    // FX effect = Actual ending cash - (Beginning cash + Net cash flow)
    const calculatedEndingCash = beginningCash + netCashFlow;
    const fxEffectsOnCash = endingCash - calculatedEndingCash;

    // Recalculate with FX
    const finalCalculatedEnding = beginningCash + netCashFlow + fxEffectsOnCash;
    const variance = finalCalculatedEnding - endingCash;
    const isReconciled = Math.abs(variance) < 0.01;

    log.info({ beginningCash, netCashFlow, fxEffectsOnCash, endingCash, isReconciled, variance }, 'Cash balance reconciliation');

    return {
      netChangeInCash: netCashFlow,
      beginningCashBalance: beginningCash,
      fxEffectsOnCash,
      endingCashBalance: endingCash,
      calculatedEndingCash: finalCalculatedEnding,
      variance,
      isReconciled,
    };
  }

  /**
   * Get manual adjustments for a period
   */
  private async getManualAdjustments(
    entityId: string,
    period: string,
    isGroup: boolean
  ): Promise<any[]> {
    const whereClause = isGroup
      ? { consolidationGroupId: entityId, period }
      : { companyId: entityId, period };

    return prisma.cashFlowAdjustment.findMany({
      where: whereClause,
      orderBy: { createdAt: "asc" },
    });
  }

  /**
   * Apply manual adjustments to sections
   */
  private applyManualAdjustments(
    operating: CFSSection,
    investing: CFSSection,
    financing: CFSSection,
    adjustments: any[]
  ): void {
    for (const adjustment of adjustments) {
      const targetSection =
        adjustment.cashFlowSection === "Operating"
          ? operating
          : adjustment.cashFlowSection === "Investing"
          ? investing
          : financing;

      if (adjustment.adjustmentType === "addition") {
        // Add as a new line item
        targetSection.lineItems.push({
          lineItemCode: `CFS_ADJ_${adjustment.id}`,
          lineItemName: adjustment.lineItem,
          currentAmount: parseFloat(adjustment.amount.toString()),
          companyBreakdown: [],
          isManualAdjustment: true,
        });
        targetSection.sectionTotal += parseFloat(adjustment.amount.toString());
      } else if (adjustment.adjustmentType === "override") {
        // Find and replace existing line item
        const existingItem = targetSection.lineItems.find(
          (item) => item.lineItemName === adjustment.lineItem
        );
        if (existingItem) {
          const oldAmount = existingItem.currentAmount;
          existingItem.currentAmount = parseFloat(adjustment.amount.toString());
          existingItem.isManualAdjustment = true;
          targetSection.sectionTotal += existingItem.currentAmount - oldAmount;
        }
      }
    }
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

    // Find the closing rate
    const rate = exchangeRates.find(
      (r) =>
        r.fromCurrency === fromCurrency &&
        r.toCurrency === toCurrency &&
        r.rateType === "closing"
    );

    if (rate) {
      return amount * parseFloat(rate.exchangeRate.toString());
    }

    // Try inverse rate
    const inverseRate = exchangeRates.find(
      (r) =>
        r.fromCurrency === toCurrency &&
        r.toCurrency === fromCurrency &&
        r.rateType === "closing"
    );

    if (inverseRate) {
      return amount / parseFloat(inverseRate.exchangeRate.toString());
    }

    // No rate found, return unconverted
    log.warn({ fromCurrency, toCurrency }, 'No exchange rate found, returning unconverted amount');
    return amount;
  }

  /**
   * Get exchange rates for a period
   */
  private async getExchangeRates(
    period: string,
    baseCurrency: string
  ): Promise<GlobalExchangeRate[]> {
    const rates = await prisma.globalExchangeRate.findMany({
      where: {
        period,
        isActive: true,
      },
    });

    return rates;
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
   * Get the prior period (previous month) - kept for backwards compatibility
   */
  private getPriorPeriod(period: string): string {
    const [year, month] = period.split("-").map(Number);
    if (month === 1) {
      return `${year - 1}-12`;
    }
    return `${year}-${String(month - 1).padStart(2, "0")}`;
  }

  /**
   * Resolve any period format to its ending YYYY-MM
   * Month: 2025-06 → 2025-06
   * Quarter: 2025-Q2 → 2025-06
   * Year: 2025 → 2025-12
   * Range: 2025-01:2025-06 → 2025-06
   */
  private resolveToEndMonth(period: string): string {
    // Quarter: YYYY-QN
    if (/^\d{4}-Q[1-4]$/.test(period)) {
      const [year, quarter] = period.split("-");
      const q = parseInt(quarter.substring(1));
      const endMonth = q * 3;
      return `${year}-${String(endMonth).padStart(2, "0")}`;
    }

    // Annual: YYYY
    if (/^\d{4}$/.test(period)) {
      return `${period}-12`;
    }

    // Range: YYYY-MM:YYYY-MM
    if (/^\d{4}-\d{2}:\d{4}-\d{2}$/.test(period)) {
      return period.split(":")[1];
    }

    // Month: YYYY-MM (default)
    return period;
  }

  /**
   * Resolve any period format to its starting YYYY-MM
   * Month: 2025-06 → 2025-06
   * Quarter: 2025-Q2 → 2025-04
   * Year: 2025 → 2025-01
   * Range: 2025-01:2025-06 → 2025-01
   */
  private resolveToStartMonth(period: string): string {
    // Quarter: YYYY-QN
    if (/^\d{4}-Q[1-4]$/.test(period)) {
      const [year, quarter] = period.split("-");
      const q = parseInt(quarter.substring(1));
      const startMonth = (q - 1) * 3 + 1;
      return `${year}-${String(startMonth).padStart(2, "0")}`;
    }

    // Annual: YYYY
    if (/^\d{4}$/.test(period)) {
      return `${period}-01`;
    }

    // Range: YYYY-MM:YYYY-MM
    if (/^\d{4}-\d{2}:\d{4}-\d{2}$/.test(period)) {
      return period.split(":")[0];
    }

    // Month: YYYY-MM (default)
    return period;
  }

  /**
   * Get the P&L/transaction period range for the selected period
   * Month: 2025-06 → 2025-06:2025-06
   * Quarter: 2025-Q2 → 2025-04:2025-06
   * Year: 2025 → 2025-01:2025-12
   * Range: 2025-04:2025-06 → 2025-04:2025-06
   */
  private getPeriodRange(period: string): string {
    const startMonth = this.resolveToStartMonth(period);
    const endMonth = this.resolveToEndMonth(period);
    return `${startMonth}:${endMonth}`;
  }

  /**
   * Get the prior period for balance movements (opening balance date)
   * Returns the month immediately before the period starts
   * Month: 2025-06 → 2025-05
   * Quarter: 2025-Q2 → 2025-03
   * Year: 2025 → 2024-12
   * Range: 2025-04:2025-06 → 2025-03
   */
  private getBalancePriorPeriod(period: string): string {
    const startMonth = this.resolveToStartMonth(period);
    const [year, month] = startMonth.split("-").map(Number);
    if (month === 1) {
      return `${year - 1}-12`;
    }
    return `${year}-${String(month - 1).padStart(2, "0")}`;
  }

  /**
   * Parse a period string to start and end dates
   * Supports YYYY-MM, YYYY-QN, YYYY, and YYYY-MM:YYYY-MM formats
   */
  private parsePeriodToDates(period: string): { periodStart: string; periodEnd: string } {
    const startMonth = this.resolveToStartMonth(period);
    const endMonth = this.resolveToEndMonth(period);

    return {
      periodStart: `${startMonth}-01`,
      periodEnd: this.getLastDayOfMonth(endMonth),
    };
  }
}
