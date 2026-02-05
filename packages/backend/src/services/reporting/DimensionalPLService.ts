// FILE: packages/backend/src/services/reporting/DimensionalPLService.ts
// Service for generating Consolidated Dimensional P&L reports
// Aggregates P&L accounts by dimension tags (expenseFunction and revenueType)
// with multi-currency consolidation using month-by-month FX translation

import prisma from "../../config/database";
import { GlobalExchangeRate } from "@prisma/client";
import {
  translateBalanceMonthly,
  getYTDPeriods,
  type MonthlyBalance,
  type TranslatedBalance,
} from "./MonthlyFXTranslator";

/**
 * Request parameters for dimensional P&L generation
 */
export interface DimensionalPLRequest {
  consolidationGroupId?: string;
  companyId?: string;
  periodEnd: string; // Format: YYYY-MM (month), YYYY-QN (quarter), YYYY (annual), or YYYY-MM:YYYY-MM (range)
  comparativePeriodEnd?: string; // Format: YYYY-MM (month), YYYY-QN (quarter), YYYY (annual), or YYYY-MM:YYYY-MM (range)
}

/**
 * Company-level breakdown for a dimension line item
 */
export interface CompanyBreakdown {
  companyId: string;
  companyName: string;
  originalCurrency: string;
  originalAmount: number;
  effectiveExchangeRate: number;
  translatedAmount: number;
  monthlyDetails?: Array<{
    month: string;
    rate: number;
    amount: number;
  }>;
}

/**
 * Details of a transaction missing dimension tags
 */
export interface UnclassifiedTransaction {
  transactionId: string;
  transactionDate: string;
  accountCode: string;
  accountName: string;
  description: string;
  debit: number;
  credit: number;
  netAmount: number;
  companyId: string;
  companyName: string;
}

/**
 * A single line item in the dimensional P&L (one dimension value)
 */
export interface DimensionalPLLineItem {
  dimensionValue: string; // e.g., "Product Sales" or "COGS"
  currentAmount: number; // Translated to consolidation currency
  comparativeAmount?: number;
  variance?: number;
  variancePercent?: number;
  companyBreakdown: CompanyBreakdown[];
}

/**
 * A section of the dimensional P&L (Revenue or Expenses)
 */
export interface DimensionalPLSection {
  sectionName: "Revenue" | "Expenses";
  lineItems: DimensionalPLLineItem[];
  unclassified: DimensionalPLLineItem; // Items with NULL dimension tags
  sectionTotal: number;
  comparativeSectionTotal?: number;
}

/**
 * Calculated line item (e.g., Gross Profit, EBIT)
 */
export interface CalculatedLineItem {
  label: string;
  currentAmount: number;
  comparativeAmount?: number;
  variance?: number;
  variancePercent?: number;
  currentMargin?: number; // As percentage of revenue
  comparativeMargin?: number;
}

/**
 * Reconciliation result comparing dimensional P&L to trial balance
 */
export interface ReconciliationResult {
  trialBalanceRevenue: number;
  trialBalanceExpenses: number;
  dimensionalRevenue: number;
  dimensionalExpenses: number;
  revenueVariance: number;
  expenseVariance: number;
  isReconciled: boolean; // true if all variances < 0.01
}

/**
 * Complete dimensional P&L report result
 */
export interface DimensionalPLResult {
  consolidationGroupId?: string;
  companyId?: string;
  periodEnd: string;
  comparativePeriodEnd?: string;
  consolidationCurrency: string;
  generatedAt: string;

  // Revenue section
  revenue: DimensionalPLSection;

  // COGS section
  costOfRevenue: DimensionalPLSection;

  // Calculated: Gross Profit
  grossProfit: CalculatedLineItem;

  // Operating Expenses section
  operatingExpenses: DimensionalPLSection;

  // Calculated: EBIT (Operating Income)
  ebit: CalculatedLineItem;

  // Non-Operating Items section
  nonOperatingItems: DimensionalPLSection;

  // Calculated: EBT (Earnings Before Tax)
  ebt: CalculatedLineItem;

  // Tax line (if separate)
  incomeTax?: DimensionalPLLineItem;

  // Calculated: Net Income
  netIncome: CalculatedLineItem;

  // Legacy sections for backwards compatibility
  sections: {
    revenue: DimensionalPLSection;
    expenses: DimensionalPLSection;
  };

  reconciliation: ReconciliationResult;

  validation: {
    errors: string[];
    warnings: string[];
  };
}

/**
 * Internal data structure for monthly dimensional balances
 */
interface DimensionalMonthlyData {
  dimensionValue: string | null;
  monthlyBalances: MonthlyBalance[];
}

/**
 * Helper function to format a Date to YYYY-MM-DD string without timezone conversion
 * This prevents issues where toISOString() shifts dates due to UTC conversion
 */
function formatDateForQuery(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Service for generating dimensional P&L reports
 */
export class DimensionalPLService {
  /**
   * Generate a dimensional P&L report
   */
  async generateDimensionalPL(
    request: DimensionalPLRequest
  ): Promise<DimensionalPLResult> {
    console.log("\n🎯 Generating Dimensional P&L...");
    console.log(`   Period: ${request.periodEnd}`);
    if (request.comparativePeriodEnd) {
      console.log(`   Comparative: ${request.comparativePeriodEnd}`);
    }

    const validation = { errors: [] as string[], warnings: [] as string[] };

    // Validate request
    if (!request.consolidationGroupId && !request.companyId) {
      validation.errors.push(
        "Either consolidationGroupId or companyId is required"
      );
      throw new Error(validation.errors[0]);
    }

    if (!request.periodEnd) {
      validation.errors.push("periodEnd is required (format: YYYY-MM)");
      throw new Error(validation.errors[0]);
    }

    // Get entity details
    let companies: any[] = [];
    let consolidationCurrency: string;

    if (request.consolidationGroupId) {
      // Get consolidation group and member companies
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
        validation.errors.push(
          `Consolidation group ${request.consolidationGroupId} not found`
        );
        throw new Error(validation.errors[0]);
      }

      consolidationCurrency = group.consolidationCurrency || group.parentCompany.functionalCurrency;

      // Always include parent company
      companies.push(group.parentCompany);

      // Add member companies
      for (const member of group.members) {
        companies.push(member.company);
      }

      console.log(
        `   📊 Consolidating ${companies.length} companies → ${consolidationCurrency}`
      );
    } else {
      // Single company report
      const company = await prisma.company.findUnique({
        where: { id: request.companyId },
      });

      if (!company) {
        validation.errors.push(`Company ${request.companyId} not found`);
        throw new Error(validation.errors[0]);
      }

      companies = [company];
      consolidationCurrency = company.functionalCurrency;
      console.log(`   📊 Company: ${company.name} (${consolidationCurrency})`);
    }

    // Get exchange rates for both periods
    const currentRates = await this.getExchangeRates(
      request.periodEnd,
      consolidationCurrency
    );
    const comparativeRates = request.comparativePeriodEnd
      ? await this.getExchangeRates(
          request.comparativePeriodEnd,
          consolidationCurrency
        )
      : [];

    // Generate dimensional P&L for current period
    console.log("\n   📅 Processing current period...");
    const currentData = await this.aggregateDimensionalData(
      companies,
      request.periodEnd,
      consolidationCurrency,
      currentRates
    );

    // Generate dimensional P&L for comparative period
    let comparativeData:
      | {
          revenueByType: Map<string | null, DimensionalPLLineItem>;
          expenseByFunction: Map<string | null, DimensionalPLLineItem>;
        }
      | undefined;

    if (request.comparativePeriodEnd) {
      console.log("\n   📅 Processing comparative period...");
      comparativeData = await this.aggregateDimensionalData(
        companies,
        request.comparativePeriodEnd,
        consolidationCurrency,
        comparativeRates
      );
    }

    // Build revenue section
    const revenueLineItems = Array.from(
      currentData.revenueByType.entries()
    ).map(([dimensionValue, lineItem]) => {
      const item = {
        ...lineItem,
        dimensionValue: dimensionValue || "Unclassified",
      };

      // Add comparative data if available
      if (comparativeData) {
        const comparativeItem = comparativeData.revenueByType.get(
          dimensionValue
        );
        if (comparativeItem) {
          item.comparativeAmount = comparativeItem.currentAmount;
          item.variance = item.currentAmount - comparativeItem.currentAmount;
          item.variancePercent =
            comparativeItem.currentAmount !== 0
              ? (item.variance / Math.abs(comparativeItem.currentAmount)) * 100
              : 0;
        }
      }

      return item;
    });

    // Separate unclassified from regular line items
    const revenueUnclassified =
      revenueLineItems.find((item) => item.dimensionValue === "Unclassified") ||
      this.createEmptyLineItem("Unclassified");
    const revenueRegular = revenueLineItems.filter(
      (item) => item.dimensionValue !== "Unclassified"
    );

    // Sort revenue line items by current amount (descending)
    revenueRegular.sort((a, b) => b.currentAmount - a.currentAmount);

    const revenueSectionTotal = revenueLineItems.reduce(
      (sum, item) => sum + item.currentAmount,
      0
    );
    const comparativeRevenueSectionTotal = revenueLineItems.reduce(
      (sum, item) => sum + (item.comparativeAmount || 0),
      0
    );

    // Build expenses section - separate into categories
    const expenseLineItems = Array.from(
      currentData.expenseByFunction.entries()
    ).map(([dimensionValue, lineItem]) => {
      const item = {
        ...lineItem,
        dimensionValue: dimensionValue || "Unclassified",
      };

      // Add comparative data if available
      if (comparativeData) {
        const comparativeItem = comparativeData.expenseByFunction.get(
          dimensionValue
        );
        if (comparativeItem) {
          item.comparativeAmount = comparativeItem.currentAmount;
          item.variance = item.currentAmount - comparativeItem.currentAmount;
          item.variancePercent =
            comparativeItem.currentAmount !== 0
              ? (item.variance / Math.abs(comparativeItem.currentAmount)) * 100
              : 0;
        }
      }

      return item;
    });

    // Separate expenses by category
    const cogsItems = expenseLineItems.filter((item) => item.dimensionValue === "COGS");
    const operatingItems = expenseLineItems.filter((item) =>
      ["RD", "SM", "GA", "DEPR"].includes(item.dimensionValue)
    );
    const nonOperatingItems = expenseLineItems.filter((item) =>
      ["INT", "TAX", "OTHER"].includes(item.dimensionValue)
    );
    const expenseUnclassified =
      expenseLineItems.find((item) => item.dimensionValue === "Unclassified") ||
      this.createEmptyLineItem("Unclassified");

    // Calculate totals for each category
    const cogsTotal = cogsItems.reduce((sum, item) => sum + item.currentAmount, 0);
    const operatingTotal = operatingItems.reduce((sum, item) => sum + item.currentAmount, 0);
    const nonOperatingTotal = nonOperatingItems.reduce((sum, item) => sum + item.currentAmount, 0);

    const comparativeCogsTotal = cogsItems.reduce(
      (sum, item) => sum + (item.comparativeAmount || 0),
      0
    );
    const comparativeOperatingTotal = operatingItems.reduce(
      (sum, item) => sum + (item.comparativeAmount || 0),
      0
    );
    const comparativeNonOperatingTotal = nonOperatingItems.reduce(
      (sum, item) => sum + (item.comparativeAmount || 0),
      0
    );

    // Legacy: All expenses combined
    const expenseRegular = expenseLineItems.filter(
      (item) => item.dimensionValue !== "Unclassified"
    );
    expenseRegular.sort(
      (a, b) => Math.abs(b.currentAmount) - Math.abs(a.currentAmount)
    );
    const expenseSectionTotal = expenseLineItems.reduce(
      (sum, item) => sum + item.currentAmount,
      0
    );
    const comparativeExpenseSectionTotal = expenseLineItems.reduce(
      (sum, item) => sum + (item.comparativeAmount || 0),
      0
    );

    // Calculate intermediate values
    // Gross Profit = Revenue - COGS
    const currentGrossProfit = revenueSectionTotal + cogsTotal; // COGS is negative
    const comparativeGrossProfit = request.comparativePeriodEnd
      ? comparativeRevenueSectionTotal + comparativeCogsTotal
      : undefined;
    const grossProfitVariance = comparativeGrossProfit !== undefined
      ? currentGrossProfit - comparativeGrossProfit
      : undefined;
    const grossProfitMargin = revenueSectionTotal !== 0
      ? (currentGrossProfit / revenueSectionTotal) * 100
      : 0;
    const comparativeGrossProfitMargin = comparativeRevenueSectionTotal !== 0
      ? ((comparativeGrossProfit || 0) / comparativeRevenueSectionTotal) * 100
      : undefined;

    // EBIT = Gross Profit - Operating Expenses
    const currentEBIT = currentGrossProfit + operatingTotal; // Operating expenses are negative
    const comparativeEBIT = comparativeGrossProfit !== undefined
      ? comparativeGrossProfit + comparativeOperatingTotal
      : undefined;
    const ebitVariance = comparativeEBIT !== undefined
      ? currentEBIT - comparativeEBIT
      : undefined;
    const ebitMargin = revenueSectionTotal !== 0
      ? (currentEBIT / revenueSectionTotal) * 100
      : 0;
    const comparativeEBITMargin = comparativeRevenueSectionTotal !== 0
      ? ((comparativeEBIT || 0) / comparativeRevenueSectionTotal) * 100
      : undefined;

    // EBT = EBIT - Non-Operating Items (excluding TAX)
    const nonOperatingExclTax = nonOperatingItems.filter(item => item.dimensionValue !== "TAX");
    const nonOperatingExclTaxTotal = nonOperatingExclTax.reduce(
      (sum, item) => sum + item.currentAmount,
      0
    );
    const comparativeNonOperatingExclTaxTotal = nonOperatingExclTax.reduce(
      (sum, item) => sum + (item.comparativeAmount || 0),
      0
    );

    const currentEBT = currentEBIT + nonOperatingExclTaxTotal;
    const comparativeEBT = comparativeEBIT !== undefined
      ? comparativeEBIT + comparativeNonOperatingExclTaxTotal
      : undefined;
    const ebtVariance = comparativeEBT !== undefined
      ? currentEBT - comparativeEBT
      : undefined;

    // Tax line
    const taxItem = nonOperatingItems.find(item => item.dimensionValue === "TAX");

    // Net Income = EBT - Tax
    const taxAmount = taxItem?.currentAmount || 0;
    const comparativeTaxAmount = taxItem?.comparativeAmount || 0;
    const currentNetIncome = currentEBT + taxAmount; // Tax is negative
    const comparativeNetIncome = comparativeEBT !== undefined
      ? comparativeEBT + comparativeTaxAmount
      : undefined;

    const netIncomeVariance =
      comparativeNetIncome !== undefined
        ? currentNetIncome - comparativeNetIncome
        : undefined;
    const netIncomeVariancePercent =
      comparativeNetIncome !== undefined && comparativeNetIncome !== 0
        ? (netIncomeVariance! / Math.abs(comparativeNetIncome)) * 100
        : undefined;
    const netIncomeMargin = revenueSectionTotal !== 0
      ? (currentNetIncome / revenueSectionTotal) * 100
      : 0;
    const comparativeNetIncomeMargin = comparativeRevenueSectionTotal !== 0
      ? ((comparativeNetIncome || 0) / comparativeRevenueSectionTotal) * 100
      : undefined;

    // Reconcile with trial balance
    console.log("\n   🔍 Reconciling with trial balance...");
    const reconciliation = await this.reconcileWithTrialBalance(
      request.consolidationGroupId || request.companyId!,
      request.periodEnd,
      revenueSectionTotal,
      Math.abs(expenseSectionTotal),
      !!request.consolidationGroupId
    );

    // Add warnings for unclassified items
    if (revenueUnclassified.currentAmount !== 0) {
      validation.warnings.push(
        `Revenue has ${Math.abs(revenueUnclassified.currentAmount).toFixed(
          2
        )} ${consolidationCurrency} in unclassified items (missing revenueType)`
      );
    }
    if (expenseUnclassified.currentAmount !== 0) {
      validation.warnings.push(
        `Expenses have ${Math.abs(expenseUnclassified.currentAmount).toFixed(
          2
        )} ${consolidationCurrency} in unclassified items (missing expenseFunction)`
      );
    }

    console.log("   ✅ Dimensional P&L generation complete\n");

    return {
      consolidationGroupId: request.consolidationGroupId,
      companyId: request.companyId,
      periodEnd: request.periodEnd,
      comparativePeriodEnd: request.comparativePeriodEnd,
      consolidationCurrency,
      generatedAt: new Date().toISOString(),

      // Revenue section
      revenue: {
        sectionName: "Revenue" as const,
        lineItems: revenueRegular,
        unclassified: revenueUnclassified,
        sectionTotal: revenueSectionTotal,
        comparativeSectionTotal: comparativeRevenueSectionTotal,
      },

      // COGS section
      costOfRevenue: {
        sectionName: "Expenses" as const,
        lineItems: cogsItems,
        unclassified: this.createEmptyLineItem("Unclassified"),
        sectionTotal: cogsTotal,
        comparativeSectionTotal: comparativeCogsTotal,
      },

      // Gross Profit (calculated)
      grossProfit: {
        label: "Gross Profit",
        currentAmount: currentGrossProfit,
        comparativeAmount: comparativeGrossProfit,
        variance: grossProfitVariance,
        variancePercent: grossProfitVariance !== undefined && comparativeGrossProfit !== undefined && comparativeGrossProfit !== 0
          ? (grossProfitVariance / Math.abs(comparativeGrossProfit)) * 100
          : undefined,
        currentMargin: grossProfitMargin,
        comparativeMargin: comparativeGrossProfitMargin,
      },

      // Operating Expenses section
      operatingExpenses: {
        sectionName: "Expenses" as const,
        lineItems: operatingItems.sort(
          (a, b) => Math.abs(b.currentAmount) - Math.abs(a.currentAmount)
        ),
        unclassified: this.createEmptyLineItem("Unclassified"),
        sectionTotal: operatingTotal,
        comparativeSectionTotal: comparativeOperatingTotal,
      },

      // EBIT (calculated)
      ebit: {
        label: "EBIT (Operating Income)",
        currentAmount: currentEBIT,
        comparativeAmount: comparativeEBIT,
        variance: ebitVariance,
        variancePercent: ebitVariance !== undefined && comparativeEBIT !== undefined && comparativeEBIT !== 0
          ? (ebitVariance / Math.abs(comparativeEBIT)) * 100
          : undefined,
        currentMargin: ebitMargin,
        comparativeMargin: comparativeEBITMargin,
      },

      // Non-Operating Items section
      nonOperatingItems: {
        sectionName: "Expenses" as const,
        lineItems: nonOperatingExclTax,
        unclassified: this.createEmptyLineItem("Unclassified"),
        sectionTotal: nonOperatingExclTaxTotal,
        comparativeSectionTotal: comparativeNonOperatingExclTaxTotal,
      },

      // EBT (calculated)
      ebt: {
        label: "Earnings Before Tax (EBT)",
        currentAmount: currentEBT,
        comparativeAmount: comparativeEBT,
        variance: ebtVariance,
        variancePercent: ebtVariance !== undefined && comparativeEBT !== undefined && comparativeEBT !== 0
          ? (ebtVariance / Math.abs(comparativeEBT)) * 100
          : undefined,
      },

      // Tax line (if exists)
      incomeTax: taxItem,

      // Net Income (calculated)
      netIncome: {
        label: "Net Income",
        currentAmount: currentNetIncome,
        comparativeAmount: comparativeNetIncome,
        variance: netIncomeVariance,
        variancePercent: netIncomeVariancePercent,
        currentMargin: netIncomeMargin,
        comparativeMargin: comparativeNetIncomeMargin,
      },

      // Legacy sections for backwards compatibility
      sections: {
        revenue: {
          sectionName: "Revenue" as const,
          lineItems: revenueRegular,
          unclassified: revenueUnclassified,
          sectionTotal: revenueSectionTotal,
          comparativeSectionTotal: comparativeRevenueSectionTotal,
        },
        expenses: {
          sectionName: "Expenses" as const,
          lineItems: expenseRegular,
          unclassified: expenseUnclassified,
          sectionTotal: expenseSectionTotal,
          comparativeSectionTotal: comparativeExpenseSectionTotal,
        },
      },

      reconciliation,
      validation,
    };
  }

  /**
   * Aggregate dimensional data for all companies
   */
  private async aggregateDimensionalData(
    companies: any[],
    periodEnd: string,
    consolidationCurrency: string,
    exchangeRates: GlobalExchangeRate[]
  ): Promise<{
    revenueByType: Map<string | null, DimensionalPLLineItem>;
    expenseByFunction: Map<string | null, DimensionalPLLineItem>;
  }> {
    const revenueByType = new Map<string | null, DimensionalPLLineItem>();
    const expenseByFunction = new Map<string | null, DimensionalPLLineItem>();

    for (const company of companies) {
      console.log(`      📌 Processing ${company.name}...`);

      // Get revenue data grouped by revenueType
      const revenueData = await this.getDimensionalBalancesForPeriod(
        company.id,
        "revenueType",
        "Revenue",
        periodEnd
      );

      // Translate and aggregate revenue
      for (const [dimensionValue, monthlyBalances] of revenueData.entries()) {
        const translated = translateBalanceMonthly(
          monthlyBalances,
          company.functionalCurrency,
          consolidationCurrency,
          exchangeRates,
          company.name
        );

        // Revenue normal balance is credit (positive)
        const amount = translated.credit - translated.debit;

        // Add to aggregated data
        if (!revenueByType.has(dimensionValue)) {
          revenueByType.set(dimensionValue, {
            dimensionValue: dimensionValue || "Unclassified",
            currentAmount: 0,
            companyBreakdown: [],
          });
        }

        const lineItem = revenueByType.get(dimensionValue)!;
        lineItem.currentAmount += amount;
        lineItem.companyBreakdown.push({
          companyId: company.id,
          companyName: company.name,
          originalCurrency: company.functionalCurrency,
          originalAmount:
            monthlyBalances.reduce((sum, m) => sum + m.credit - m.debit, 0),
          effectiveExchangeRate: translated.exchangeRate,
          translatedAmount: amount,
          monthlyDetails: translated.monthlyDetails.map((m) => ({
            month: m.month,
            rate: m.rate,
            amount: m.credit - m.debit,
          })),
        });
      }

      // Get expense data grouped by expenseFunction
      const expenseData = await this.getDimensionalBalancesForPeriod(
        company.id,
        "expenseFunction",
        "Expense",
        periodEnd
      );

      // Translate and aggregate expenses
      for (const [dimensionValue, monthlyBalances] of expenseData.entries()) {
        const translated = translateBalanceMonthly(
          monthlyBalances,
          company.functionalCurrency,
          consolidationCurrency,
          exchangeRates,
          company.name
        );

        // Expense normal balance is debit (negative in P&L)
        const amount = -(translated.debit - translated.credit);

        // Add to aggregated data
        if (!expenseByFunction.has(dimensionValue)) {
          expenseByFunction.set(dimensionValue, {
            dimensionValue: dimensionValue || "Unclassified",
            currentAmount: 0,
            companyBreakdown: [],
          });
        }

        const lineItem = expenseByFunction.get(dimensionValue)!;
        lineItem.currentAmount += amount;
        lineItem.companyBreakdown.push({
          companyId: company.id,
          companyName: company.name,
          originalCurrency: company.functionalCurrency,
          originalAmount: -(
            monthlyBalances.reduce((sum, m) => sum + m.debit - m.credit, 0)
          ),
          effectiveExchangeRate: translated.exchangeRate,
          translatedAmount: amount,
          monthlyDetails: translated.monthlyDetails.map((m) => ({
            month: m.month,
            rate: m.rate,
            amount: -(m.debit - m.credit),
          })),
        });
      }
    }

    return { revenueByType, expenseByFunction };
  }

  /**
   * Parse period string to start and end dates
   * Supports: YYYY-MM (month), YYYY-QN (quarter), YYYY (annual), YYYY-MM:YYYY-MM (range)
   */
  private parsePeriodToDateRange(period: string): {
    startDate: Date;
    endDate: Date;
    months: string[];
  } {
    // Month: 2025-03
    if (/^\d{4}-\d{2}$/.test(period)) {
      const [year, month] = period.split("-");
      const startDate = new Date(parseInt(year), parseInt(month) - 1, 1);
      const endDate = new Date(parseInt(year), parseInt(month), 0); // Last day of month
      return { startDate, endDate, months: [period] };
    }

    // Quarter: 2025-Q2
    if (/^\d{4}-Q[1-4]$/.test(period)) {
      const [year, quarter] = period.split("-");
      const q = parseInt(quarter.substring(1));
      const startMonth = (q - 1) * 3 + 1;
      const endMonth = q * 3;
      const startDate = new Date(parseInt(year), startMonth - 1, 1);
      const endDate = new Date(parseInt(year), endMonth, 0);

      const months = [];
      for (let m = startMonth; m <= endMonth; m++) {
        months.push(`${year}-${String(m).padStart(2, "0")}`);
      }
      return { startDate, endDate, months };
    }

    // Annual: 2025
    if (/^\d{4}$/.test(period)) {
      const year = parseInt(period);
      const startDate = new Date(year, 0, 1);
      const endDate = new Date(year, 11, 31);

      const months = [];
      for (let m = 1; m <= 12; m++) {
        months.push(`${period}-${String(m).padStart(2, "0")}`);
      }
      return { startDate, endDate, months };
    }

    // Range: 2025-01:2025-06
    if (/^\d{4}-\d{2}:\d{4}-\d{2}$/.test(period)) {
      const [start, end] = period.split(":");
      const [startYear, startMonth] = start.split("-").map(Number);
      const [endYear, endMonth] = end.split("-").map(Number);

      const startDate = new Date(startYear, startMonth - 1, 1);
      const endDate = new Date(endYear, endMonth, 0);

      const months = [];
      let currentYear = startYear;
      let currentMonth = startMonth;

      while (
        currentYear < endYear ||
        (currentYear === endYear && currentMonth <= endMonth)
      ) {
        months.push(
          `${currentYear}-${String(currentMonth).padStart(2, "0")}`
        );
        currentMonth++;
        if (currentMonth > 12) {
          currentMonth = 1;
          currentYear++;
        }
      }

      return { startDate, endDate, months };
    }

    throw new Error(`Invalid period format: ${period}`);
  }

  /**
   * Get dimensional balances with monthly breakdown for a company
   * Returns Map of dimension value → monthly balances
   * Now supports all period formats: YYYY-MM, YYYY-QN, YYYY, YYYY-MM:YYYY-MM
   */
  private async getDimensionalBalancesForPeriod(
    companyId: string,
    dimensionType: "expenseFunction" | "revenueType",
    accountCategory: "Revenue" | "Expense",
    period: string
  ): Promise<Map<string | null, MonthlyBalance[]>> {
    // Parse period to get actual date range
    const { startDate, endDate } = this.parsePeriodToDateRange(period);

    // Use helper function to avoid timezone issues with toISOString()
    const periodStart = formatDateForQuery(startDate);
    const periodEndDate = formatDateForQuery(endDate);

    console.log(
      `         🔍 Querying ${dimensionType} for ${accountCategory} accounts...`
    );

    // Use raw SQL for performance - group by dimension AND month
    const dimensionField =
      dimensionType === "expenseFunction"
        ? 'tl."expenseFunction"::TEXT'
        : 'tl."revenueType"';

    const accountTypeFilter =
      accountCategory === "Revenue"
        ? "a.\"accountType\" = 'Revenue'"
        : "(a.\"accountType\" = 'Expense' OR a.\"accountType\" = 'Cost of Revenue')";

    // Use $queryRawUnsafe for the entire query to properly handle dynamic SQL parts
    const query = `
      SELECT
        ${dimensionField} as "dimensionValue",
        TO_CHAR(TO_DATE(ft."transactionDate", 'YYYY-MM-DD'), 'YYYY-MM') as month,
        SUM(COALESCE(tl."debitAmountFunctional", 0))::TEXT as debit,
        SUM(COALESCE(tl."creditAmountFunctional", 0))::TEXT as credit
      FROM transaction_lines tl
      JOIN financial_transactions ft ON tl."transactionId" = ft.id
      JOIN accounts a ON tl."accountId" = a.id
      WHERE ft."companyId" = '${companyId}'
        AND ft."transactionDate" >= '${periodStart}'
        AND ft."transactionDate" <= '${periodEndDate}'
        AND ft."isPosted" = true
        AND ft."status" = 'POSTED'
        AND ${accountTypeFilter}
        AND a."isIntercompany" = false
      GROUP BY "dimensionValue", month
      ORDER BY month, "dimensionValue"
    `;

    const results: Array<{
      dimensionValue: string | null;
      month: string;
      debit: string;
      credit: string;
    }> = await prisma.$queryRawUnsafe(query);

    // Group results by dimension value
    const dimensionMap = new Map<string | null, MonthlyBalance[]>();

    for (const row of results) {
      const dimensionValue = row.dimensionValue;
      if (!dimensionMap.has(dimensionValue)) {
        dimensionMap.set(dimensionValue, []);
      }

      dimensionMap.get(dimensionValue)!.push({
        month: row.month,
        debit: parseFloat(row.debit),
        credit: parseFloat(row.credit),
      });
    }

    console.log(
      `         ✅ Found ${dimensionMap.size} distinct ${dimensionType} values`
    );

    return dimensionMap;
  }

  /**
   * Reconcile dimensional P&L with trial balance
   */
  private async reconcileWithTrialBalance(
    entityId: string,
    period: string,
    dimensionalRevenue: number,
    dimensionalExpenses: number,
    isGroup: boolean
  ): Promise<ReconciliationResult> {
    console.log("      🔍 Fetching trial balance for reconciliation...");

    let trialBalanceRevenue = 0;
    let trialBalanceExpenses = 0;

    // Parse period to get actual date range (for both group and company)
    // Use helper function to avoid timezone issues with toISOString()
    const { startDate, endDate } = this.parsePeriodToDateRange(period);
    const periodStart = formatDateForQuery(startDate);
    const periodEndDate = formatDateForQuery(endDate);

    if (isGroup) {
      // Get consolidated trial balance for the period
      // Query all companies in the group
      const group = await prisma.consolidationGroup.findUnique({
        where: { id: entityId },
        include: {
          parentCompany: true,
          members: {
            where: { memberStatus: "active" },
            include: { company: true },
          },
        },
      });

      if (!group) {
        throw new Error(`Consolidation group ${entityId} not found`);
      }

      const companies = [group.parentCompany, ...group.members.map(m => m.company)];
      const companyIds = companies.map(c => c.id);

      // Get exchange rates for translation
      const exchangeRates = await this.getExchangeRates(period, group.consolidationCurrency);

      // Query revenue for all companies in the period
      for (const company of companies) {
        const revenueQuery = `
          SELECT
            SUM(COALESCE(tl."creditAmountFunctional", 0) - COALESCE(tl."debitAmountFunctional", 0))::TEXT as sum
          FROM transaction_lines tl
          JOIN financial_transactions ft ON tl."transactionId" = ft.id
          JOIN accounts a ON tl."accountId" = a.id
          WHERE ft."companyId" = '${company.id}'
            AND ft."transactionDate" >= '${periodStart}'
            AND ft."transactionDate" <= '${periodEndDate}'
            AND ft."isPosted" = true
        AND ft."status" = 'POSTED'
            AND a."accountType" = 'Revenue'
            AND a."isIntercompany" = false
        `;

        const revenueResult: Array<{ sum: string }> = await prisma.$queryRawUnsafe(revenueQuery);
        const revenueInFunctional = parseFloat(revenueResult[0]?.sum || "0");

        // Translate to consolidation currency
        const monthlyBalances = [{ month: period, debit: 0, credit: revenueInFunctional }];
        const translated = translateBalanceMonthly(
          monthlyBalances,
          company.functionalCurrency,
          group.consolidationCurrency,
          exchangeRates,
          company.name
        );
        trialBalanceRevenue += (translated.credit - translated.debit);

        // Query expenses
        const expenseQuery = `
          SELECT
            SUM(COALESCE(tl."debitAmountFunctional", 0) - COALESCE(tl."creditAmountFunctional", 0))::TEXT as sum
          FROM transaction_lines tl
          JOIN financial_transactions ft ON tl."transactionId" = ft.id
          JOIN accounts a ON tl."accountId" = a.id
          WHERE ft."companyId" = '${company.id}'
            AND ft."transactionDate" >= '${periodStart}'
            AND ft."transactionDate" <= '${periodEndDate}'
            AND ft."isPosted" = true
        AND ft."status" = 'POSTED'
            AND (a."accountType" = 'Expense' OR a."accountType" = 'Cost of Revenue')
            AND a."isIntercompany" = false
        `;

        const expenseResult: Array<{ sum: string }> = await prisma.$queryRawUnsafe(expenseQuery);
        const expenseInFunctional = parseFloat(expenseResult[0]?.sum || "0");

        // Translate to consolidation currency
        const expenseMonthlyBalances = [{ month: period, debit: expenseInFunctional, credit: 0 }];
        const translatedExpense = translateBalanceMonthly(
          expenseMonthlyBalances,
          company.functionalCurrency,
          group.consolidationCurrency,
          exchangeRates,
          company.name
        );
        trialBalanceExpenses += (translatedExpense.debit - translatedExpense.credit);
      }
    } else {
      // Get company trial balance
      // Query transaction lines for the period

      const revenueTotal: Array<{ sum: string }> = await prisma.$queryRaw`
        SELECT
          SUM(COALESCE(tl."creditAmountFunctional", 0) - COALESCE(tl."debitAmountFunctional", 0))::TEXT as sum
        FROM transaction_lines tl
        JOIN financial_transactions ft ON tl."transactionId" = ft.id
        JOIN accounts a ON tl."accountId" = a.id
        WHERE ft."companyId" = ${entityId}
          AND ft."transactionDate" >= ${periodStart}
          AND ft."transactionDate" <= ${periodEndDate}
          AND ft."isPosted" = true
        AND ft."status" = 'POSTED'
          AND a."accountType" = 'Revenue'
      `;

      const expenseTotal: Array<{ sum: string }> = await prisma.$queryRaw`
        SELECT
          SUM(COALESCE(tl."debitAmountFunctional", 0) - COALESCE(tl."creditAmountFunctional", 0))::TEXT as sum
        FROM transaction_lines tl
        JOIN financial_transactions ft ON tl."transactionId" = ft.id
        JOIN accounts a ON tl."accountId" = a.id
        WHERE ft."companyId" = ${entityId}
          AND ft."transactionDate" >= ${periodStart}
          AND ft."transactionDate" <= ${periodEndDate}
          AND ft."isPosted" = true
        AND ft."status" = 'POSTED'
          AND (a."accountType" = 'Expense' OR a."accountType" = 'Cost of Revenue')
      `;

      trialBalanceRevenue = parseFloat(revenueTotal[0]?.sum || "0");
      trialBalanceExpenses = parseFloat(expenseTotal[0]?.sum || "0");
    }

    // Calculate variances
    const revenueVariance = Math.abs(trialBalanceRevenue - dimensionalRevenue);
    const expenseVariance = Math.abs(trialBalanceExpenses - dimensionalExpenses);

    // Consider reconciled if variance < 0.01 (1 cent)
    const isReconciled = revenueVariance < 0.01 && expenseVariance < 0.01;

    console.log(
      `         TB Revenue: ${trialBalanceRevenue.toFixed(
        2
      )} vs Dimensional: ${dimensionalRevenue.toFixed(2)} (variance: ${revenueVariance.toFixed(2)})`
    );
    console.log(
      `         TB Expenses: ${trialBalanceExpenses.toFixed(
        2
      )} vs Dimensional: ${dimensionalExpenses.toFixed(2)} (variance: ${expenseVariance.toFixed(2)})`
    );
    console.log(
      `         ${isReconciled ? "✅ Reconciled" : "⚠️ Variance detected"}`
    );

    return {
      trialBalanceRevenue,
      trialBalanceExpenses,
      dimensionalRevenue,
      dimensionalExpenses,
      revenueVariance,
      expenseVariance,
      isReconciled,
    };
  }

  /**
   * Get unclassified transactions (transactions missing dimension tags)
   */
  async getUnclassifiedTransactions(
    request: DimensionalPLRequest,
    category: "Revenue" | "Expense"
  ): Promise<UnclassifiedTransaction[]> {
    console.log(
      `\n   🔍 Fetching unclassified ${category.toLowerCase()} transactions...`
    );

    let companies: any[] = [];

    // Parse period to get actual date range
    // Use helper function to avoid timezone issues with toISOString()
    const { startDate, endDate } = this.parsePeriodToDateRange(request.periodEnd);
    const periodStart = formatDateForQuery(startDate);
    const periodEndDate = formatDateForQuery(endDate);

    // Get companies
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

      if (!group) throw new Error("Consolidation group not found");

      companies.push(group.parentCompany);
      for (const member of group.members) {
        companies.push(member.company);
      }
    } else if (request.companyId) {
      const company = await prisma.company.findUnique({
        where: { id: request.companyId },
      });
      if (!company) throw new Error("Company not found");
      companies.push(company);
    }

    const unclassifiedTransactions: UnclassifiedTransaction[] = [];

    for (const company of companies) {
      const dimensionField =
        category === "Expense" ? 'tl."expenseFunction"' : 'tl."revenueType"';
      const accountTypeFilter =
        category === "Revenue"
          ? "a.\"accountType\" = 'Revenue'"
          : "(a.\"accountType\" = 'Expense' OR a.\"accountType\" = 'Cost of Revenue')";

      // Debug: Check all dimension values and their counts
      const debugQuery = `
        SELECT
          ${dimensionField}::TEXT as "dimension",
          COUNT(*) as "count",
          SUM(COALESCE(tl."debitAmountFunctional", 0))::TEXT as "totalDebit",
          SUM(COALESCE(tl."creditAmountFunctional", 0))::TEXT as "totalCredit"
        FROM transaction_lines tl
        JOIN financial_transactions ft ON tl."transactionId" = ft.id
        JOIN accounts a ON tl."accountId" = a.id
        WHERE ft."companyId" = '${company.id}'
          AND ft."transactionDate" >= '${periodStart}'
          AND ft."transactionDate" <= '${periodEndDate}'
          AND ft."isPosted" = true
        AND ft."status" = 'POSTED'
          AND ${accountTypeFilter}
          AND a."isIntercompany" = false
        GROUP BY ${dimensionField}::TEXT
        ORDER BY "dimension" NULLS FIRST
      `;

      const debugResults: Array<{
        dimension: string | null;
        count: string;
        totalDebit: string;
        totalCredit: string;
      }> = await prisma.$queryRawUnsafe(debugQuery);

      console.log(`         🔍 Debug: Dimension values for ${company.name} (${category}):`);
      for (const row of debugResults) {
        const debit = parseFloat(row.totalDebit);
        const credit = parseFloat(row.totalCredit);
        const net = category === "Expense" ? debit - credit : credit - debit;
        console.log(`            - ${row.dimension || 'NULL'}: ${row.count} lines, Net: ${net.toFixed(2)}`);
      }

      const query = `
        SELECT
          ft.id as "transactionId",
          ft."transactionDate",
          a."accountCode",
          a."accountName",
          ft.description,
          COALESCE(tl."debitAmountFunctional", 0)::TEXT as debit,
          COALESCE(tl."creditAmountFunctional", 0)::TEXT as credit,
          '${company.id}' as "companyId",
          '${company.name}' as "companyName",
          ${dimensionField}::TEXT as "dimensionCheck"
        FROM transaction_lines tl
        JOIN financial_transactions ft ON tl."transactionId" = ft.id
        JOIN accounts a ON tl."accountId" = a.id
        WHERE ft."companyId" = '${company.id}'
          AND ft."transactionDate" >= '${periodStart}'
          AND ft."transactionDate" <= '${periodEndDate}'
          AND ft."isPosted" = true
        AND ft."status" = 'POSTED'
          AND ${accountTypeFilter}
          AND a."isIntercompany" = false
          AND ${dimensionField} IS NULL
        ORDER BY ft."transactionDate", ft.id
      `;

      console.log(`         📝 Query for ${company.name}:`, query);

      const results: Array<{
        transactionId: string;
        transactionDate: string;
        accountCode: string;
        accountName: string;
        description: string;
        debit: string;
        credit: string;
        companyId: string;
        companyName: string;
        dimensionCheck: string | null;
      }> = await prisma.$queryRawUnsafe(query);

      console.log(`         📊 Found ${results.length} rows for ${company.name}`);

      for (const row of results) {
        const debit = parseFloat(row.debit);
        const credit = parseFloat(row.credit);
        const netAmount =
          category === "Expense" ? debit - credit : credit - debit;

        unclassifiedTransactions.push({
          transactionId: row.transactionId,
          transactionDate: row.transactionDate,
          accountCode: row.accountCode,
          accountName: row.accountName,
          description: row.description || "",
          debit,
          credit,
          netAmount,
          companyId: row.companyId,
          companyName: row.companyName,
        });
      }
    }

    console.log(
      `      ✅ Found ${unclassifiedTransactions.length} unclassified ${category.toLowerCase()} transaction lines`
    );

    return unclassifiedTransactions;
  }

  /**
   * Get exchange rates for a period
   */
  private async getExchangeRates(
    period: string,
    baseCurrency: string
  ): Promise<GlobalExchangeRate[]> {
    const ytdPeriods = getYTDPeriods(period);

    console.log(
      `      💱 Fetching exchange rates for YTD periods: ${ytdPeriods.join(", ")}`
    );

    const rates = await prisma.globalExchangeRate.findMany({
      where: {
        period: { in: ytdPeriods },
        isActive: true,
      },
      orderBy: {
        period: "desc",
      },
    });

    console.log(`      ✅ Found ${rates.length} exchange rates`);

    return rates;
  }

  /**
   * Create an empty line item (for unclassified when no data exists)
   */
  private createEmptyLineItem(dimensionValue: string): DimensionalPLLineItem {
    return {
      dimensionValue,
      currentAmount: 0,
      companyBreakdown: [],
    };
  }
}
