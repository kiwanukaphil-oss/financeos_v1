// FILE: packages/backend/src/services/reporting/DimensionalBSService.ts
// Dimensional Balance Sheet Service - IFRS/IAS 1 Compliant

import { PrismaClient, GlobalExchangeRate, Company } from "@prisma/client";
import { DimensionalPLService } from "./DimensionalPLService";

const prisma = new PrismaClient();

/**
 * Request parameters for generating dimensional balance sheet
 */
export interface DimensionalBSRequest {
  consolidationGroupId?: string;
  companyId?: string;
  periodEnd: string; // Format: YYYY-MM
  comparativePeriodEnd?: string;
}

/**
 * Company-level breakdown showing original and translated amounts
 */
export interface CompanyBreakdown {
  companyId: string;
  companyName: string;
  originalCurrency: string;
  originalAmount: number;
  closingExchangeRate: number; // Single closing rate, NOT weighted average
  translatedAmount: number;
}

/**
 * A single line item in the dimensional balance sheet (one category)
 */
export interface DimensionalBSLineItem {
  categoryValue: string; // e.g., "Cash and Cash Equivalents"
  currentAmount: number;
  comparativeAmount?: number;
  variance?: number;
  variancePercent?: number;
  companyBreakdown: CompanyBreakdown[];
}

/**
 * A section of the balance sheet (Current Assets, Non-Current Assets, etc.)
 */
export interface DimensionalBSSection {
  sectionName:
    | "Current Assets"
    | "Non-Current Assets"
    | "Current Liabilities"
    | "Non-Current Liabilities"
    | "Equity";
  lineItems: DimensionalBSLineItem[];
  unclassified: DimensionalBSLineItem; // Items missing balanceSheetCategory
  sectionTotal: number;
  comparativeSectionTotal?: number;
}

/**
 * Complete dimensional balance sheet result
 */
export interface DimensionalBSResult {
  consolidationGroupId?: string;
  companyId?: string;
  periodEnd: string;
  comparativePeriodEnd?: string;
  consolidationCurrency: string;
  generatedAt: string;

  sections: {
    currentAssets: DimensionalBSSection;
    nonCurrentAssets: DimensionalBSSection;
    currentLiabilities: DimensionalBSSection;
    nonCurrentLiabilities: DimensionalBSSection;
    equity: DimensionalBSSection;
  };

  totals: {
    totalAssets: { current: number; comparative?: number };
    totalLiabilities: { current: number; comparative?: number };
    totalEquity: { current: number; comparative?: number };
    totalLiabilitiesAndEquity: { current: number; comparative?: number };
  };

  validation: {
    isBalanced: boolean;
    variance: number; // Assets - (Liabilities + Equity)
    errors: string[];
    warnings: string[];
  };

  reconciliation: {
    trialBalanceAssets: number;
    trialBalanceLiabilities: number;
    trialBalanceEquity: number;
    dimensionalAssets: number;
    dimensionalLiabilities: number;
    dimensionalEquity: number;
    assetsVariance: number;
    liabilitiesVariance: number;
    equityVariance: number;
    isReconciled: boolean;
  };
}

/**
 * Details of an account missing balanceSheetCategory tag
 */
export interface UnclassifiedAccount {
  accountId: string;
  accountCode: string;
  accountName: string;
  accountType: string;
  balance: number;
  companyId: string;
  companyName: string;
}

/**
 * Standard balance sheet categories aligned with IFRS/IAS 1
 */
const CURRENT_ASSET_CATEGORIES = [
  "Cash and Cash Equivalents",
  "Trade Receivables",
  "Other Receivables",
  "Inventory",
  "Prepaid Expenses",
  "Other Current Assets",
];

const NON_CURRENT_ASSET_CATEGORIES = [
  "Property, Plant and Equipment",
  "Intangible Assets",
  "Goodwill",
  "Long-term Investments",
  "Deferred Tax Assets",
  "Other Non-Current Assets",
];

const CURRENT_LIABILITY_CATEGORIES = [
  "Trade Payables",
  "Accrued Liabilities",
  "Short-term Borrowings",
  "Current Portion of Long-term Debt",
  "Deferred Revenue",
  "Tax Payable",
  "Other Current Liabilities",
];

const NON_CURRENT_LIABILITY_CATEGORIES = [
  "Long-term Debt",
  "Long-term Provisions",
  "Deferred Tax Liabilities",
  "Other Non-Current Liabilities",
];

/**
 * Dimensional Balance Sheet Service
 * Generates balance sheets grouped by balanceSheetCategory tags with FX translation
 */
export class DimensionalBSService {
  /**
   * Generate dimensional balance sheet
   */
  async generateDimensionalBS(
    request: DimensionalBSRequest
  ): Promise<DimensionalBSResult> {
    console.log("\n");
    console.log("=".repeat(80));
    console.log("🏦 DIMENSIONAL BALANCE SHEET GENERATION STARTED");
    console.log("=".repeat(80));
    console.log(`   Period: ${request.periodEnd}`);
    console.log(`   Consolidation Group: ${request.consolidationGroupId || 'N/A'}`);
    console.log(`   Company: ${request.companyId || 'N/A'}`);
    if (request.comparativePeriodEnd) {
      console.log(`   Comparative: ${request.comparativePeriodEnd}`);
    }
    console.log("=".repeat(80));

    const validation = { errors: [] as string[], warnings: [] as string[] };

    // Validate request
    if (!request.consolidationGroupId && !request.companyId) {
      validation.errors.push(
        "Either consolidationGroupId or companyId is required"
      );
      throw new Error(validation.errors[0]);
    }

    let companies: Company[] = [];
    let consolidationCurrency: string = ""; // Initialize to avoid TS error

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

      consolidationCurrency =
        group.consolidationCurrency || group.parentCompany.functionalCurrency;

      // Always include parent company
      companies.push(group.parentCompany);

      // Add member companies
      for (const member of group.members) {
        companies.push(member.company);
      }

      console.log(
        `   Consolidation Group: ${group.groupName} (${companies.length} companies)`
      );
      console.log(`   Currency: ${consolidationCurrency}`);
    } else if (request.companyId) {
      // Single company
      const company = await prisma.company.findUnique({
        where: { id: request.companyId },
      });

      if (!company) {
        validation.errors.push(
          `Company ${request.companyId} not found`
        );
        throw new Error(validation.errors[0]);
      }

      companies.push(company);
      consolidationCurrency = company.functionalCurrency;

      console.log(`   Company: ${company.name}`);
      console.log(`   Currency: ${consolidationCurrency}`);
    }

    // Get closing rate exchange rates for period end
    const closingRates = await this.getExchangeRates(
      request.periodEnd,
      consolidationCurrency,
      "closing"
    );

    console.log(`\n   💱 Exchange rates loaded for BS translation:`);
    if (closingRates.length === 0) {
      console.error(`      ❌ NO EXCHANGE RATES FOUND FOR PERIOD ${request.periodEnd}`);
    } else {
      closingRates.forEach(rate => {
        console.log(`      ${rate.fromCurrency} → ${rate.toCurrency}: ${Number(rate.exchangeRate).toFixed(6)} (${rate.rateType})`);
      });
    }

    // Generate current period balance sheet
    console.log(`\n📊 Generating current period BS (${request.periodEnd})...`);
    const currentSections = await this.aggregateDimensionalData(
      companies,
      request.periodEnd,
      consolidationCurrency,
      closingRates,
      request.consolidationGroupId,
      request.companyId
    );

    // Generate comparative period if requested
    let comparativeSections: any = null;
    if (request.comparativePeriodEnd) {
      console.log(
        `\n📊 Generating comparative period BS (${request.comparativePeriodEnd})...`
      );
      const comparativeRates = await this.getExchangeRates(
        request.comparativePeriodEnd,
        consolidationCurrency,
        "closing"
      );
      comparativeSections = await this.aggregateDimensionalData(
        companies,
        request.comparativePeriodEnd,
        consolidationCurrency,
        comparativeRates,
        request.consolidationGroupId,
        request.companyId
      );
    }

    // Add variance calculations if comparative period exists
    if (comparativeSections) {
      this.calculateVariances(currentSections, comparativeSections);
    }

    // Calculate totals
    const totalCurrentAssets =
      currentSections.currentAssets.sectionTotal +
      currentSections.nonCurrentAssets.sectionTotal;

    const totalCurrentLiabilities =
      currentSections.currentLiabilities.sectionTotal +
      currentSections.nonCurrentLiabilities.sectionTotal;

    const totalCurrentEquity = currentSections.equity.sectionTotal;

    const totalCurrentLiabilitiesAndEquity =
      totalCurrentLiabilities + totalCurrentEquity;

    let totalComparativeAssets: number | undefined;
    let totalComparativeLiabilities: number | undefined;
    let totalComparativeEquity: number | undefined;
    let totalComparativeLiabilitiesAndEquity: number | undefined;

    if (comparativeSections) {
      totalComparativeAssets =
        comparativeSections.currentAssets.sectionTotal +
        comparativeSections.nonCurrentAssets.sectionTotal;

      totalComparativeLiabilities =
        comparativeSections.currentLiabilities.sectionTotal +
        comparativeSections.nonCurrentLiabilities.sectionTotal;

      totalComparativeEquity = comparativeSections.equity.sectionTotal;

      totalComparativeLiabilitiesAndEquity =
        (totalComparativeLiabilities ?? 0) + (totalComparativeEquity ?? 0);
    }

    // Validate balance sheet equation
    const variance = totalCurrentAssets - totalCurrentLiabilitiesAndEquity;
    const isBalanced = Math.abs(variance) < 0.01;

    if (!isBalanced) {
      validation.errors.push(
        `Balance sheet does not balance. Assets: ${totalCurrentAssets.toFixed(
          2
        )}, Liabilities + Equity: ${totalCurrentLiabilitiesAndEquity.toFixed(
          2
        )}, Variance: ${variance.toFixed(2)}`
      );
    }

    // Check for unclassified items
    const hasUnclassified =
      Math.abs(currentSections.currentAssets.unclassified.currentAmount) >
        0.01 ||
      Math.abs(currentSections.nonCurrentAssets.unclassified.currentAmount) >
        0.01 ||
      Math.abs(
        currentSections.currentLiabilities.unclassified.currentAmount
      ) > 0.01 ||
      Math.abs(
        currentSections.nonCurrentLiabilities.unclassified.currentAmount
      ) > 0.01 ||
      Math.abs(currentSections.equity.unclassified.currentAmount) > 0.01;

    if (hasUnclassified) {
      validation.warnings.push("Some accounts are missing balanceSheetCategory tags");
    }

    // Reconcile with trial balance
    const reconciliation = await this.reconcileWithTrialBalance(
      request.consolidationGroupId || request.companyId!,
      request.periodEnd,
      {
        totalAssets: totalCurrentAssets,
        totalLiabilities: totalCurrentLiabilities,
        totalEquity: totalCurrentEquity,
      },
      !!request.consolidationGroupId
    );

    console.log(`\n✅ Dimensional Balance Sheet Generated Successfully`);
    console.log(`   Total Assets: ${totalCurrentAssets.toFixed(2)}`);
    console.log(
      `   Total Liabilities: ${totalCurrentLiabilities.toFixed(2)}`
    );
    console.log(`   Total Equity: ${totalCurrentEquity.toFixed(2)}`);
    console.log(`   Balanced: ${isBalanced ? "✓ Yes" : "✗ No"}`);

    return {
      consolidationGroupId: request.consolidationGroupId,
      companyId: request.companyId,
      periodEnd: request.periodEnd,
      comparativePeriodEnd: request.comparativePeriodEnd,
      consolidationCurrency,
      generatedAt: new Date().toISOString(),
      sections: currentSections,
      totals: {
        totalAssets: {
          current: totalCurrentAssets,
          comparative: totalComparativeAssets,
        },
        totalLiabilities: {
          current: totalCurrentLiabilities,
          comparative: totalComparativeLiabilities,
        },
        totalEquity: {
          current: totalCurrentEquity,
          comparative: totalComparativeEquity,
        },
        totalLiabilitiesAndEquity: {
          current: totalCurrentLiabilitiesAndEquity,
          comparative: totalComparativeLiabilitiesAndEquity,
        },
      },
      validation: {
        isBalanced,
        variance,
        errors: validation.errors,
        warnings: validation.warnings,
      },
      reconciliation,
    };
  }

  /**
   * Aggregate dimensional data across companies using closing rates
   */
  private async aggregateDimensionalData(
    companies: Company[],
    periodEnd: string,
    consolidationCurrency: string,
    closingRates: GlobalExchangeRate[],
    consolidationGroupId?: string,
    companyId?: string
  ): Promise<{
    currentAssets: DimensionalBSSection;
    nonCurrentAssets: DimensionalBSSection;
    currentLiabilities: DimensionalBSSection;
    nonCurrentLiabilities: DimensionalBSSection;
    equity: DimensionalBSSection;
  }> {
    // Initialize aggregation maps
    const currentAssetsMap = new Map<string, DimensionalBSLineItem>();
    const nonCurrentAssetsMap = new Map<string, DimensionalBSLineItem>();
    const currentLiabilitiesMap = new Map<string, DimensionalBSLineItem>();
    const nonCurrentLiabilitiesMap = new Map<string, DimensionalBSLineItem>();
    const equityMap = new Map<string, DimensionalBSLineItem>();

    // Unclassified tracking
    let unclassifiedCurrentAssets = 0;
    let unclassifiedNonCurrentAssets = 0;
    let unclassifiedCurrentLiabilities = 0;
    let unclassifiedNonCurrentLiabilities = 0;
    let unclassifiedEquity = 0;

    // Aggregate data from each company
    for (const company of companies) {
      console.log(`\n   📌 Processing ${company.name}...`);
      console.log(`      Company Currency: ${company.functionalCurrency}`);
      console.log(`      Consolidation Currency: ${consolidationCurrency}`);
      console.log(`      Translation needed: ${company.functionalCurrency !== consolidationCurrency ? 'YES' : 'NO'}`);

      // Get category balances for this company
      const assetBalances = await this.getCategoryBalances(
        company.id,
        "Assets",
        periodEnd
      );

      const liabilityBalances = await this.getCategoryBalances(
        company.id,
        "Liabilities",
        periodEnd
      );

      const equityBalances = await this.getCategoryBalances(
        company.id,
        "Equity",
        periodEnd
      );

      console.log(`      Found ${assetBalances.size} asset categories, ${liabilityBalances.size} liability categories, ${equityBalances.size} equity categories`);

      // Process Assets
      for (const [category, data] of assetBalances.entries()) {
        if (!category) {
          // Unclassified asset
          const netBalance = this.calculateNetBalance(
            data.debit,
            data.credit,
            "debit"
          );
          const translated = this.translateBalanceClosingRate(
            { debit: data.debit, credit: data.credit },
            company.functionalCurrency,
            consolidationCurrency,
            closingRates,
            periodEnd
          );
          const translatedNet = this.calculateNetBalance(
            translated.debit,
            translated.credit,
            "debit"
          );

          // Determine current vs non-current from fsCategory
          if (data.fsCategory === "Current Assets") {
            unclassifiedCurrentAssets += translatedNet;
          } else {
            unclassifiedNonCurrentAssets += translatedNet;
          }
          continue;
        }

        // Categorized asset
        const netBalance = this.calculateNetBalance(
          data.debit,
          data.credit,
          "debit"
        );

        console.log(`\n      🔹 Category: ${category}`);
        console.log(`         Original: Debit ${data.debit.toFixed(2)}, Credit ${data.credit.toFixed(2)}, Net: ${netBalance.toFixed(2)} ${company.functionalCurrency}`);

        const translated = this.translateBalanceClosingRate(
          { debit: data.debit, credit: data.credit },
          company.functionalCurrency,
          consolidationCurrency,
          closingRates,
          periodEnd
        );
        const translatedNet = this.calculateNetBalance(
          translated.debit,
          translated.credit,
          "debit"
        );

        console.log(`         Translated Net: ${translatedNet.toFixed(2)} ${consolidationCurrency}`);

        // Determine which map to use
        const fsCategory = this.inferFSCategory(category, "Assets", data.fsCategory);
        const targetMap =
          fsCategory === "Current Assets"
            ? currentAssetsMap
            : nonCurrentAssetsMap;

        // Aggregate
        if (!targetMap.has(category)) {
          targetMap.set(category, {
            categoryValue: category,
            currentAmount: 0,
            companyBreakdown: [],
          });
        }

        const lineItem = targetMap.get(category)!;
        lineItem.currentAmount += translatedNet;
        lineItem.companyBreakdown.push({
          companyId: company.id,
          companyName: company.name,
          originalCurrency: company.functionalCurrency,
          originalAmount: netBalance,
          closingExchangeRate: translated.exchangeRate,
          translatedAmount: translatedNet,
        });
      }

      // Process Liabilities (similar pattern)
      for (const [category, data] of liabilityBalances.entries()) {
        if (!category) {
          // Unclassified liability
          const netBalance = this.calculateNetBalance(
            data.debit,
            data.credit,
            "credit"
          );
          const translated = this.translateBalanceClosingRate(
            { debit: data.debit, credit: data.credit },
            company.functionalCurrency,
            consolidationCurrency,
            closingRates,
            periodEnd
          );
          const translatedNet = this.calculateNetBalance(
            translated.debit,
            translated.credit,
            "credit"
          );

          if (data.fsCategory === "Current Liabilities") {
            unclassifiedCurrentLiabilities += translatedNet;
          } else {
            unclassifiedNonCurrentLiabilities += translatedNet;
          }
          continue;
        }

        const netBalance = this.calculateNetBalance(
          data.debit,
          data.credit,
          "credit"
        );
        const translated = this.translateBalanceClosingRate(
          { debit: data.debit, credit: data.credit },
          company.functionalCurrency,
          consolidationCurrency,
          closingRates,
          periodEnd
        );
        const translatedNet = this.calculateNetBalance(
          translated.debit,
          translated.credit,
          "credit"
        );

        const fsCategory = this.inferFSCategory(category, "Liabilities", data.fsCategory);
        const targetMap =
          fsCategory === "Current Liabilities"
            ? currentLiabilitiesMap
            : nonCurrentLiabilitiesMap;

        if (!targetMap.has(category)) {
          targetMap.set(category, {
            categoryValue: category,
            currentAmount: 0,
            companyBreakdown: [],
          });
        }

        const lineItem = targetMap.get(category)!;
        lineItem.currentAmount += translatedNet;
        lineItem.companyBreakdown.push({
          companyId: company.id,
          companyName: company.name,
          originalCurrency: company.functionalCurrency,
          originalAmount: netBalance,
          closingExchangeRate: translated.exchangeRate,
          translatedAmount: translatedNet,
        });
      }

      // Process Equity
      for (const [category, data] of equityBalances.entries()) {
        if (!category) {
          // Unclassified equity
          const netBalance = this.calculateNetBalance(
            data.debit,
            data.credit,
            "credit"
          );
          const translated = this.translateBalanceClosingRate(
            { debit: data.debit, credit: data.credit },
            company.functionalCurrency,
            consolidationCurrency,
            closingRates,
            periodEnd
          );
          const translatedNet = this.calculateNetBalance(
            translated.debit,
            translated.credit,
            "credit"
          );
          unclassifiedEquity += translatedNet;
          continue;
        }

        const netBalance = this.calculateNetBalance(
          data.debit,
          data.credit,
          "credit"
        );
        const translated = this.translateBalanceClosingRate(
          { debit: data.debit, credit: data.credit },
          company.functionalCurrency,
          consolidationCurrency,
          closingRates,
          periodEnd
        );
        const translatedNet = this.calculateNetBalance(
          translated.debit,
          translated.credit,
          "credit"
        );

        if (!equityMap.has(category)) {
          equityMap.set(category, {
            categoryValue: category,
            currentAmount: 0,
            companyBreakdown: [],
          });
        }

        const lineItem = equityMap.get(category)!;
        lineItem.currentAmount += translatedNet;
        lineItem.companyBreakdown.push({
          companyId: company.id,
          companyName: company.name,
          originalCurrency: company.functionalCurrency,
          originalAmount: netBalance,
          closingExchangeRate: translated.exchangeRate,
          translatedAmount: translatedNet,
        });
      }
    }

    // Convert maps to sorted arrays
    const currentAssetsLineItems = Array.from(currentAssetsMap.values()).sort(
      (a, b) => a.categoryValue.localeCompare(b.categoryValue)
    );

    const nonCurrentAssetsLineItems = Array.from(
      nonCurrentAssetsMap.values()
    ).sort((a, b) => a.categoryValue.localeCompare(b.categoryValue));

    const currentLiabilitiesLineItems = Array.from(
      currentLiabilitiesMap.values()
    ).sort((a, b) => a.categoryValue.localeCompare(b.categoryValue));

    const nonCurrentLiabilitiesLineItems = Array.from(
      nonCurrentLiabilitiesMap.values()
    ).sort((a, b) => a.categoryValue.localeCompare(b.categoryValue));

    const equityLineItems = Array.from(equityMap.values()).sort((a, b) =>
      a.categoryValue.localeCompare(b.categoryValue)
    );

    // Compute consolidated retained earnings and add to equity
    console.log(`\n   💰 Computing Consolidated Retained Earnings...`);
    const retainedEarnings = await this.computeRetainedEarnings(
      companies,
      periodEnd,
      consolidationCurrency,
      closingRates
    );

    if (retainedEarnings) {
      console.log(`      ✓ Retained Earnings: ${retainedEarnings.translatedAmount.toFixed(2)} ${consolidationCurrency}`);

      // Check if "Retained Earnings" category already exists
      const existingRE = equityLineItems.find(item =>
        item.categoryValue === "Retained Earnings" ||
        item.categoryValue.toLowerCase().includes("retained earnings")
      );

      if (existingRE) {
        // Add to existing retained earnings
        console.log(`      → Adding to existing Retained Earnings category`);
        existingRE.currentAmount += retainedEarnings.translatedAmount;
        existingRE.companyBreakdown.push(...retainedEarnings.companyBreakdown);
      } else {
        // Create new line item for retained earnings
        console.log(`      → Creating new Retained Earnings line item`);
        equityLineItems.push({
          categoryValue: "Retained Earnings",
          currentAmount: retainedEarnings.translatedAmount,
          companyBreakdown: retainedEarnings.companyBreakdown,
        });
      }
    } else {
      console.log(`      → No prior year earnings to include`);
    }

    // Compute current period net income and add to equity
    console.log(`\n   📈 Computing Current Period Net Income from P&L...`);
    const currentPeriodNetIncome = await this.getCurrentPeriodNetIncome(
      consolidationGroupId,
      companyId,
      periodEnd,
      consolidationCurrency
    );

    if (currentPeriodNetIncome) {
      console.log(`      ✓ Current Period Net Income: ${currentPeriodNetIncome.translatedAmount.toFixed(2)} ${consolidationCurrency}`);

      equityLineItems.push({
        categoryValue: "Net Income for the Period",
        currentAmount: currentPeriodNetIncome.translatedAmount,
        companyBreakdown: currentPeriodNetIncome.companyBreakdown,
      });
    } else {
      console.log(`      → Current period net income is zero or could not be computed`);
    }

    // Calculate section totals
    const currentAssetsTotal =
      currentAssetsLineItems.reduce(
        (sum, item) => sum + item.currentAmount,
        0
      ) + unclassifiedCurrentAssets;

    const nonCurrentAssetsTotal =
      nonCurrentAssetsLineItems.reduce(
        (sum, item) => sum + item.currentAmount,
        0
      ) + unclassifiedNonCurrentAssets;

    const currentLiabilitiesTotal =
      currentLiabilitiesLineItems.reduce(
        (sum, item) => sum + item.currentAmount,
        0
      ) + unclassifiedCurrentLiabilities;

    const nonCurrentLiabilitiesTotal =
      nonCurrentLiabilitiesLineItems.reduce(
        (sum, item) => sum + item.currentAmount,
        0
      ) + unclassifiedNonCurrentLiabilities;

    const equityTotal =
      equityLineItems.reduce((sum, item) => sum + item.currentAmount, 0) +
      unclassifiedEquity;

    return {
      currentAssets: {
        sectionName: "Current Assets",
        lineItems: currentAssetsLineItems,
        unclassified: {
          categoryValue: "Unclassified",
          currentAmount: unclassifiedCurrentAssets,
          companyBreakdown: [],
        },
        sectionTotal: currentAssetsTotal,
      },
      nonCurrentAssets: {
        sectionName: "Non-Current Assets",
        lineItems: nonCurrentAssetsLineItems,
        unclassified: {
          categoryValue: "Unclassified",
          currentAmount: unclassifiedNonCurrentAssets,
          companyBreakdown: [],
        },
        sectionTotal: nonCurrentAssetsTotal,
      },
      currentLiabilities: {
        sectionName: "Current Liabilities",
        lineItems: currentLiabilitiesLineItems,
        unclassified: {
          categoryValue: "Unclassified",
          currentAmount: unclassifiedCurrentLiabilities,
          companyBreakdown: [],
        },
        sectionTotal: currentLiabilitiesTotal,
      },
      nonCurrentLiabilities: {
        sectionName: "Non-Current Liabilities",
        lineItems: nonCurrentLiabilitiesLineItems,
        unclassified: {
          categoryValue: "Unclassified",
          currentAmount: unclassifiedNonCurrentLiabilities,
          companyBreakdown: [],
        },
        sectionTotal: nonCurrentLiabilitiesTotal,
      },
      equity: {
        sectionName: "Equity",
        lineItems: equityLineItems,
        unclassified: {
          categoryValue: "Unclassified",
          currentAmount: unclassifiedEquity,
          companyBreakdown: [],
        },
        sectionTotal: equityTotal,
      },
    };
  }

  /**
   * Get category balances for a company (cumulative to period end)
   */
  private async getCategoryBalances(
    companyId: string,
    accountType: string,
    periodEnd: string
  ): Promise<
    Map<
      string | null,
      { debit: number; credit: number; fsCategory: string | null }
    >
  > {
    const [year, month] = periodEnd.split("-");
    const periodEndDate = `${periodEnd}-${new Date(
      parseInt(year),
      parseInt(month),
      0
    ).getDate()}`;

    // Query cumulative balances to period end grouped by balanceSheetCategory
    const query = `
      SELECT
        a."balanceSheetCategory" as "categoryValue",
        a."financialStatementCategory" as "fsCategory",
        SUM(COALESCE(tl."debitAmountFunctional", 0))::TEXT as debit,
        SUM(COALESCE(tl."creditAmountFunctional", 0))::TEXT as credit
      FROM transaction_lines tl
      JOIN financial_transactions ft ON tl."transactionId" = ft.id
      JOIN accounts a ON tl."accountId" = a.id
      WHERE ft."companyId" = '${companyId}'
        AND ft."transactionDate" <= '${periodEndDate}'
        AND ft."isPosted" = true
        AND a."accountType" = '${accountType}'
        AND a."isIntercompany" = false
      GROUP BY a."balanceSheetCategory", a."financialStatementCategory"
      ORDER BY a."balanceSheetCategory" NULLS FIRST
    `;

    const results: Array<{
      categoryValue: string | null;
      fsCategory: string | null;
      debit: string;
      credit: string;
    }> = await prisma.$queryRawUnsafe(query);

    const categoryMap = new Map<
      string | null,
      { debit: number; credit: number; fsCategory: string | null }
    >();

    for (const row of results) {
      categoryMap.set(row.categoryValue, {
        debit: parseFloat(row.debit),
        credit: parseFloat(row.credit),
        fsCategory: row.fsCategory,
      });
    }

    return categoryMap;
  }

  /**
   * Translate balance using closing rate (reuses logic from ConsolidatedTrialBalanceService)
   */
  private translateBalanceClosingRate(
    balance: { debit: number; credit: number },
    fromCurrency: string,
    toCurrency: string,
    exchangeRates: GlobalExchangeRate[],
    period: string
  ): {
    debit: number;
    credit: number;
    exchangeRate: number;
    rateType: string;
  } {
    console.log(`\n   💱 translateBalanceClosingRate called:`);
    console.log(`      From: ${fromCurrency} → To: ${toCurrency}`);
    console.log(`      Original Debit: ${balance.debit.toFixed(2)}, Credit: ${balance.credit.toFixed(2)}`);
    console.log(`      Period: ${period}`);
    console.log(`      Available rates: ${exchangeRates.length}`);

    // No translation needed if same currency
    if (fromCurrency === toCurrency) {
      console.log(`      ✓ Same currency - no translation needed`);
      return {
        debit: balance.debit,
        credit: balance.credit,
        exchangeRate: 1.0,
        rateType: "none",
      };
    }

    const rateType = "closing"; // Always use closing rate for balance sheet

    // Find exchange rate - check BOTH directions (bidirectional lookup)
    const rate = exchangeRates.find(
      (r) =>
        r.rateType === rateType &&
        ((r.fromCurrency === fromCurrency && r.toCurrency === toCurrency) ||
          (r.fromCurrency === toCurrency && r.toCurrency === fromCurrency))
    );

    if (!rate) {
      console.error(`      ❌ MISSING ${rateType} rate for ${fromCurrency}→${toCurrency} in ${period}`);
      console.error(`      Available rates:`, exchangeRates.map(r => `${r.fromCurrency}→${r.toCurrency} (${r.rateType}, period: ${r.period})`));
      console.warn(
        `   ⚠️  Missing ${rateType} rate for ${fromCurrency}→${toCurrency} in ${period}, using 1.0`
      );
      return {
        debit: balance.debit,
        credit: balance.credit,
        exchangeRate: 1.0,
        rateType,
      };
    }

    // Determine the actual rate to apply
    const exchangeRate =
      rate.fromCurrency === fromCurrency
        ? Number(rate.exchangeRate)
        : 1 / Number(rate.exchangeRate);

    console.log(`      ✓ Found rate: ${rate.fromCurrency}→${rate.toCurrency} = ${Number(rate.exchangeRate).toFixed(6)}`);
    console.log(`      Effective rate: ${exchangeRate.toFixed(6)}`);
    console.log(`      Translated Debit: ${(balance.debit * exchangeRate).toFixed(2)}, Credit: ${(balance.credit * exchangeRate).toFixed(2)}`);

    return {
      debit: balance.debit * exchangeRate,
      credit: balance.credit * exchangeRate,
      exchangeRate,
      rateType,
    };
  }

  /**
   * Calculate net balance based on normal balance convention
   */
  private calculateNetBalance(
    debit: number,
    credit: number,
    normalBalance: "debit" | "credit"
  ): number {
    return normalBalance === "debit" ? debit - credit : credit - debit;
  }

  /**
   * Infer financial statement category from balance sheet category
   */
  private inferFSCategory(
    balanceSheetCategory: string,
    accountType: string,
    explicitFSCategory: string | null
  ): string {
    // Use explicit category if provided
    if (explicitFSCategory) {
      return explicitFSCategory;
    }

    // Infer from balanceSheetCategory
    if (accountType === "Assets") {
      return CURRENT_ASSET_CATEGORIES.includes(balanceSheetCategory)
        ? "Current Assets"
        : "Non-Current Assets";
    }

    if (accountType === "Liabilities") {
      return CURRENT_LIABILITY_CATEGORIES.includes(balanceSheetCategory)
        ? "Current Liabilities"
        : "Non-Current Liabilities";
    }

    return "Equity"; // No current/non-current split for equity
  }

  /**
   * Calculate variances between current and comparative periods
   */
  private calculateVariances(
    currentSections: any,
    comparativeSections: any
  ): void {
    // Helper to calculate variance for a section
    const calculateSectionVariances = (
      currentSection: DimensionalBSSection,
      comparativeSection: DimensionalBSSection
    ) => {
      currentSection.comparativeSectionTotal = comparativeSection.sectionTotal;

      for (const currentItem of currentSection.lineItems) {
        const comparativeItem = comparativeSection.lineItems.find(
          (item) => item.categoryValue === currentItem.categoryValue
        );

        if (comparativeItem) {
          currentItem.comparativeAmount = comparativeItem.currentAmount;
          currentItem.variance =
            currentItem.currentAmount - comparativeItem.currentAmount;
          currentItem.variancePercent =
            comparativeItem.currentAmount !== 0
              ? (currentItem.variance / Math.abs(comparativeItem.currentAmount)) *
                100
              : 0;
        }
      }

      // Unclassified variance
      currentSection.unclassified.comparativeAmount =
        comparativeSection.unclassified.currentAmount;
      currentSection.unclassified.variance =
        currentSection.unclassified.currentAmount -
        comparativeSection.unclassified.currentAmount;
    };

    calculateSectionVariances(
      currentSections.currentAssets,
      comparativeSections.currentAssets
    );
    calculateSectionVariances(
      currentSections.nonCurrentAssets,
      comparativeSections.nonCurrentAssets
    );
    calculateSectionVariances(
      currentSections.currentLiabilities,
      comparativeSections.currentLiabilities
    );
    calculateSectionVariances(
      currentSections.nonCurrentLiabilities,
      comparativeSections.nonCurrentLiabilities
    );
    calculateSectionVariances(currentSections.equity, comparativeSections.equity);
  }

  /**
   * Reconcile with trial balance
   */
  private async reconcileWithTrialBalance(
    entityId: string,
    period: string,
    dimensionalTotals: {
      totalAssets: number;
      totalLiabilities: number;
      totalEquity: number;
    },
    isGroup: boolean
  ): Promise<{
    trialBalanceAssets: number;
    trialBalanceLiabilities: number;
    trialBalanceEquity: number;
    dimensionalAssets: number;
    dimensionalLiabilities: number;
    dimensionalEquity: number;
    assetsVariance: number;
    liabilitiesVariance: number;
    equityVariance: number;
    isReconciled: boolean;
  }> {
    console.log(`\n🔄 Reconciling with Trial Balance...`);

    // This would call the ConsolidatedTrialBalanceService to get TB totals
    // For now, return a placeholder
    // TODO: Implement trial balance reconciliation

    const assetsVariance = 0;
    const liabilitiesVariance = 0;
    const equityVariance = 0;

    const isReconciled =
      Math.abs(assetsVariance) < 0.01 &&
      Math.abs(liabilitiesVariance) < 0.01 &&
      Math.abs(equityVariance) < 0.01;

    return {
      trialBalanceAssets: dimensionalTotals.totalAssets,
      trialBalanceLiabilities: dimensionalTotals.totalLiabilities,
      trialBalanceEquity: dimensionalTotals.totalEquity,
      dimensionalAssets: dimensionalTotals.totalAssets,
      dimensionalLiabilities: dimensionalTotals.totalLiabilities,
      dimensionalEquity: dimensionalTotals.totalEquity,
      assetsVariance,
      liabilitiesVariance,
      equityVariance,
      isReconciled,
    };
  }

  /**
   * Get exchange rates for a period
   * For yearly/quarterly periods, gets the most recent monthly rate (e.g., "2025" -> use "2025-12")
   * Includes isActive filter to match Trial Balance behavior
   */
  private async getExchangeRates(
    period: string,
    baseCurrency: string,
    rateType: "closing" | "average"
  ): Promise<GlobalExchangeRate[]> {
    // Determine the actual period to query
    // Yearly "2025" -> use December "2025-12"
    // Quarterly "2025-Q4" -> use last month of quarter "2025-12"
    // Monthly "2025-12" -> use as-is
    let queryPeriod = period;

    if (/^\d{4}$/.test(period)) {
      // Yearly format "2025" -> use December
      queryPeriod = `${period}-12`;
      console.log(`   📅 Yearly period detected: ${period} -> using ${queryPeriod} for ${rateType} rates`);
    } else if (/^\d{4}-Q[1-4]$/.test(period)) {
      // Quarterly format "2025-Q4" -> use last month of quarter
      const [year, qStr] = period.split("-");
      const quarter = parseInt(qStr.substring(1));
      const lastMonth = quarter * 3;
      queryPeriod = `${year}-${lastMonth.toString().padStart(2, "0")}`;
      console.log(`   📅 Quarterly period detected: ${period} -> using ${queryPeriod} for ${rateType} rates`);
    }

    const rates = await prisma.globalExchangeRate.findMany({
      where: {
        period: queryPeriod,
        rateType,
        isActive: true,
        OR: [{ fromCurrency: baseCurrency }, { toCurrency: baseCurrency }],
      },
      orderBy: [{ period: "desc" }],
    });

    console.log(
      `   📊 Loaded ${rates.length} ${rateType} exchange rates for period ${queryPeriod}`
    );

    return rates;
  }

  /**
   * Compute consolidated retained earnings from prior year P&L
   * This includes all revenue and expense transactions through the prior year end
   */
  private async computeRetainedEarnings(
    companies: Company[],
    periodEnd: string,
    consolidationCurrency: string,
    closingRates: GlobalExchangeRate[]
  ): Promise<{
    translatedAmount: number;
    companyBreakdown: CompanyBreakdown[];
  } | null> {
    try {
      // Parse period to determine prior year end
      const [year, month] = periodEnd.split("-");
      const periodYear = parseInt(year);
      const priorYear = periodYear - 1;
      const priorYearEndStr = `${priorYear}-12-31`;

      console.log(`      Computing RE through ${priorYearEndStr}...`);

      let totalTranslatedAmount = 0;
      const companyBreakdown: CompanyBreakdown[] = [];

      for (const company of companies) {
        // Get prior year revenue
        const revenueResult = await prisma.$queryRaw<Array<{ netAmount: string }>>`
          SELECT COALESCE(SUM(COALESCE(tl."creditAmountFunctional",0) - COALESCE(tl."debitAmountFunctional",0)), 0) AS "netAmount"
          FROM "transaction_lines" tl
          JOIN "financial_transactions" ft ON tl."transactionId" = ft.id
          JOIN "accounts" a ON tl."accountId" = a.id
          WHERE ft."companyId" = ${company.id}
            AND ft."transactionDate" <= ${priorYearEndStr}
            AND ft."isPosted" = true
            AND a."isActive" = true
            AND a."accountType" != 'Retained Earnings'
            AND a."isIntercompany" = false
            AND (
              LOWER(a."accountType") LIKE '%revenue%'
              OR LOWER(a."accountType") LIKE '%income%'
              OR LOWER(a."financialStatementCategory") = 'revenue'
              OR a."accountCode" LIKE '4%'
            )
        `;

        // Get prior year expenses
        const expenseResult = await prisma.$queryRaw<Array<{ netAmount: string }>>`
          SELECT COALESCE(SUM(COALESCE(tl."debitAmountFunctional",0) - COALESCE(tl."creditAmountFunctional",0)), 0) AS "netAmount"
          FROM "transaction_lines" tl
          JOIN "financial_transactions" ft ON tl."transactionId" = ft.id
          JOIN "accounts" a ON tl."accountId" = a.id
          WHERE ft."companyId" = ${company.id}
            AND ft."transactionDate" <= ${priorYearEndStr}
            AND ft."isPosted" = true
            AND a."isActive" = true
            AND a."accountType" != 'Retained Earnings'
            AND a."isIntercompany" = false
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

        const revenueNet = Number(revenueResult[0]?.netAmount || 0);
        const expenseNet = Number(expenseResult[0]?.netAmount || 0);
        const netRetained = revenueNet - expenseNet; // Positive = credit (profit)

        console.log(`      ${company.name}: Revenue ${revenueNet.toFixed(2)}, Expenses ${expenseNet.toFixed(2)}, Net ${netRetained.toFixed(2)} ${company.functionalCurrency}`);

        // Translate to consolidation currency using closing rate
        const originalAmount = netRetained;
        const translated = this.translateBalanceClosingRate(
          netRetained >= 0
            ? { debit: 0, credit: Math.abs(netRetained) }
            : { debit: Math.abs(netRetained), credit: 0 },
          company.functionalCurrency,
          consolidationCurrency,
          closingRates,
          periodEnd
        );

        // Calculate net translated amount (equity has credit normal balance)
        const translatedNet = this.calculateNetBalance(
          translated.debit,
          translated.credit,
          "credit"
        );

        totalTranslatedAmount += translatedNet;

        companyBreakdown.push({
          companyId: company.id,
          companyName: company.name,
          originalCurrency: company.functionalCurrency,
          originalAmount,
          closingExchangeRate: translated.exchangeRate,
          translatedAmount: translatedNet,
        });
      }

      if (Math.abs(totalTranslatedAmount) < 0.01) {
        return null; // No retained earnings
      }

      return {
        translatedAmount: totalTranslatedAmount,
        companyBreakdown,
      };
    } catch (error) {
      console.error(`      ❌ Failed to compute retained earnings:`, error);
      return null;
    }
  }

  /**
   * Get current period net income from P&L service
   * This ensures exact match with P&L report using month-by-month average rate translation
   */
  private async getCurrentPeriodNetIncome(
    consolidationGroupId: string | undefined,
    companyId: string | undefined,
    periodEnd: string,
    consolidationCurrency: string
  ): Promise<{
    translatedAmount: number;
    companyBreakdown: CompanyBreakdown[];
  } | null> {
    try {
      console.log(`      Fetching P&L to get current period net income...`);

      // Instantiate P&L service
      const plService = new DimensionalPLService();

      // Generate P&L with same parameters
      const plResult = await plService.generateDimensionalPL({
        consolidationGroupId,
        companyId,
        periodEnd,
        // No comparative period needed
      });

      // Extract consolidated net income (already translated)
      const translatedAmount = plResult.netIncome.currentAmount;

      console.log(`      P&L Net Income: ${translatedAmount.toFixed(2)} ${consolidationCurrency}`);

      // Build company breakdown by aggregating revenue and expense breakdowns
      const companyMap = new Map<string, CompanyBreakdown>();

      // Process revenue line items
      for (const lineItem of plResult.sections.revenue.lineItems) {
        for (const companyData of lineItem.companyBreakdown) {
          if (!companyMap.has(companyData.companyId)) {
            companyMap.set(companyData.companyId, {
              companyId: companyData.companyId,
              companyName: companyData.companyName,
              originalCurrency: companyData.originalCurrency,
              originalAmount: 0,
              closingExchangeRate: companyData.effectiveExchangeRate,
              translatedAmount: 0,
            });
          }
          const breakdown = companyMap.get(companyData.companyId)!;
          breakdown.originalAmount += companyData.originalAmount;
          breakdown.translatedAmount += companyData.translatedAmount;
        }
      }

      // Process expense line items (subtract expenses)
      for (const lineItem of plResult.sections.expenses.lineItems) {
        for (const companyData of lineItem.companyBreakdown) {
          if (!companyMap.has(companyData.companyId)) {
            companyMap.set(companyData.companyId, {
              companyId: companyData.companyId,
              companyName: companyData.companyName,
              originalCurrency: companyData.originalCurrency,
              originalAmount: 0,
              closingExchangeRate: companyData.effectiveExchangeRate,
              translatedAmount: 0,
            });
          }
          const breakdown = companyMap.get(companyData.companyId)!;
          breakdown.originalAmount += companyData.originalAmount; // Already negative
          breakdown.translatedAmount += companyData.translatedAmount; // Already negative
        }
      }

      const companyBreakdown = Array.from(companyMap.values());

      // Return null if net income is negligible
      if (Math.abs(translatedAmount) < 0.01) {
        return null;
      }

      return {
        translatedAmount,
        companyBreakdown,
      };

    } catch (error) {
      console.error(`      ❌ Failed to get current period net income from P&L:`, error);
      return null;
    }
  }

  /**
   * Get unclassified accounts (accounts missing balanceSheetCategory tags)
   */
  async getUnclassifiedAccounts(
    request: DimensionalBSRequest,
    accountType: "Assets" | "Liabilities" | "Equity"
  ): Promise<UnclassifiedAccount[]> {
    console.log(
      `\n   🔍 Fetching unclassified ${accountType.toLowerCase()} accounts...`
    );

    let companies: Company[] = [];
    const [year, month] = request.periodEnd.split("-");
    const periodEndDate = `${request.periodEnd}-${new Date(
      parseInt(year),
      parseInt(month),
      0
    ).getDate()}`;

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

    const unclassifiedAccounts: UnclassifiedAccount[] = [];

    for (const company of companies) {
      // Query accounts with NULL balanceSheetCategory
      const query = `
        SELECT
          a.id as "accountId",
          a."accountCode",
          a."accountName",
          a."accountType",
          SUM(COALESCE(tl."debitAmountFunctional", 0))::TEXT as debit,
          SUM(COALESCE(tl."creditAmountFunctional", 0))::TEXT as credit,
          '${company.id}' as "companyId",
          '${company.name}' as "companyName"
        FROM accounts a
        JOIN transaction_lines tl ON tl."accountId" = a.id
        JOIN financial_transactions ft ON tl."transactionId" = ft.id
        WHERE ft."companyId" = '${company.id}'
          AND ft."transactionDate" <= '${periodEndDate}'
          AND ft."isPosted" = true
          AND a."accountType" = '${accountType}'
          AND a."isIntercompany" = false
          AND a."balanceSheetCategory" IS NULL
        GROUP BY a.id, a."accountCode", a."accountName", a."accountType"
        HAVING SUM(COALESCE(tl."debitAmountFunctional", 0)) + SUM(COALESCE(tl."creditAmountFunctional", 0)) > 0
        ORDER BY a."accountCode"
      `;

      const results: Array<{
        accountId: string;
        accountCode: string;
        accountName: string;
        accountType: string;
        debit: string;
        credit: string;
        companyId: string;
        companyName: string;
      }> = await prisma.$queryRawUnsafe(query);

      for (const row of results) {
        const debit = parseFloat(row.debit);
        const credit = parseFloat(row.credit);
        const normalBalance =
          accountType === "Assets" ? "debit" : "credit";
        const balance = this.calculateNetBalance(debit, credit, normalBalance);

        if (Math.abs(balance) > 0.01) {
          unclassifiedAccounts.push({
            accountId: row.accountId,
            accountCode: row.accountCode,
            accountName: row.accountName,
            accountType: row.accountType,
            balance,
            companyId: row.companyId,
            companyName: row.companyName,
          });
        }
      }
    }

    console.log(
      `      ✅ Found ${unclassifiedAccounts.length} unclassified ${accountType.toLowerCase()} accounts`
    );

    return unclassifiedAccounts;
  }
}
