/**
 * NotesToPLService
 *
 * Responsible for: Generating detailed supporting note schedules for each P&L category with sub-category breakdowns and country summaries
 * NOT responsible for: P&L totals or dimensional aggregation — delegates to DimensionalPLService for P&L structure
 *
 * Key functions:
 *   - generateNotesToPL: Produces numbered note sections with account-level detail, sub-category breakdowns, and narratives
 *
 * Dependencies: DimensionalPLService, MonthlyFXTranslator (translateBalanceMonthly, getYTDPeriods), config/database (Prisma client)
 *
 * Notes: Notes are generated dynamically from actual dimension values (not a fixed template). Sub-category
 *        breakdown uses expenseSubCategory field (PERSONNEL, PROFESSIONAL_FEES, etc.). Includes a country-level
 *        revenue/expense summary section for multi-entity consolidations.
 */
import { DimensionalPLService, DimensionalPLResult } from "./DimensionalPLService";
import prisma from "../../config/database";
import { loggers } from '../../utils/logger';

const log = loggers.service;
import { GlobalExchangeRate } from "@prisma/client";
import {
  translateBalanceMonthly,
  getYTDPeriods,
  type MonthlyBalance,
} from "./MonthlyFXTranslator";

/**
 * Account detail within a P&L note (consolidated by account code)
 */
interface PLNoteAccountDetail {
  accountCode: string;
  accountName: string;
  currentBalance: number;
  comparativeBalance?: number;
  variance?: number;
}

/**
 * Sub-category breakdown item (for Personnel, Professional Fees, etc.)
 */
export interface SubCategoryBreakdown {
  subCategory: "PERSONNEL" | "PROFESSIONAL_FEES" | "FACILITY_OPS" | "OTHER_SM" | "OTHER_RD" | "OTHER";
  subCategoryLabel: string;
  accounts: PLNoteAccountDetail[];
  currentTotal: number;
  comparativeTotal?: number;
  variance?: number;
  isCollapsible: boolean;
}

/**
 * A single note section for P&L
 */
interface PLNoteSection {
  noteNumber: number;
  title: string;
  sectionType: "Revenue" | "COGS" | "Operating Expenses" | "Non-Operating" | "Tax";
  dimensionTag: "revenueType" | "expenseFunction";
  dimensionValue: string;
  narrative: string;
  accounts: PLNoteAccountDetail[];
  subCategoryBreakdown?: SubCategoryBreakdown[]; // For GA, SM, RD expense functions
  currentTotal: number;
  comparativeTotal?: number;
  variance?: number;
  variancePercent?: number;
}

/**
 * Category breakdown item (for revenue types or expense functions)
 */
interface CategoryBreakdownItem {
  category: string;
  amount: number;
  percentOfTotal: number;
}

/**
 * Company summary item with category breakdown
 */
interface CompanySummaryItem {
  companyId: string;
  companyName: string;
  countryCode: string | null;
  currentAmount: number;
  comparativeAmount?: number;
  variance?: number;
  percentOfTotal: number;
  categoryBreakdown: CategoryBreakdownItem[];
}

/**
 * Company summary section
 */
interface CompanySummary {
  revenueByCompany: CompanySummaryItem[];
  expensesByCompany: CompanySummaryItem[];
  netContributionByCompany: {
    companyId: string;
    companyName: string;
    countryCode: string | null;
    revenue: number;
    expenses: number;
    netContribution: number;
    margin: number;
  }[];
  totalRevenue: number;
  totalExpenses: number;
  // Category totals for header row
  revenueCategoryTotals: CategoryBreakdownItem[];
  expenseCategoryTotals: CategoryBreakdownItem[];
}

/**
 * Complete Notes to P&L report
 */
export interface NotesToPLReport {
  reportTitle: string;
  periodDescription: string;
  comparativePeriodDescription?: string;
  currency: string;
  consolidationGroupName?: string;
  companyName?: string;
  notes: PLNoteSection[];
  companySummary: CompanySummary;
  generatedAt: string;
}

/**
 * Narrative templates for common dimension values
 */
const NARRATIVE_TEMPLATES: Record<string, string> = {
  // Revenue types
  "Product Sales": "Revenue from the sale of physical goods and merchandise in the ordinary course of business. Revenue is recognized when control of the goods is transferred to the customer.",
  "Service Revenue": "Revenue from the provision of services to customers, recognized as services are rendered in accordance with IFRS 15.",
  "Subscription Revenue": "Recurring revenue from subscription-based services, recognized ratably over the subscription period.",
  "License Revenue": "Revenue from the licensing of intellectual property, recognized based on the nature of the license granted.",
  "Consulting Revenue": "Revenue from professional consulting services, recognized as services are performed.",
  "Other Revenue": "Other operating revenue not classified elsewhere.",

  // Expense functions
  "COGS": "Direct costs attributable to the production of goods sold, including materials, direct labor, and manufacturing overhead allocated to products.",
  "RD": "Expenditures on research activities and development of new products, services, or processes. Research costs are expensed as incurred; development costs are capitalized when criteria are met.",
  "SM": "Costs incurred in promoting and selling the company's products and services, including advertising, marketing campaigns, sales commissions, and promotional activities.",
  "GA": "Overhead costs for running the business including executive compensation, legal and professional fees, accounting, human resources, and other administrative expenses.",
  "DEPR": "Non-cash charges representing the systematic allocation of the cost of tangible and intangible assets over their estimated useful lives.",
  "INT": "Finance costs incurred on borrowings and other financial liabilities, including interest on loans, bonds, and lease liabilities.",
  "TAX": "Current and deferred income tax expense recognized based on taxable income for the period, calculated in accordance with applicable tax laws.",
  "OTHER": "Other operating expenses not classified in standard functional categories.",
};

/**
 * Helper function to format a Date to YYYY-MM-DD string without timezone conversion
 */
function formatDateForQuery(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Notes to the Income Statement Service
 */
export class NotesToPLService {
  private dimensionalPLService: DimensionalPLService;

  constructor() {
    this.dimensionalPLService = new DimensionalPLService();
  }

  /**
   * Generate Notes to P&L report
   */
  async generateNotesToPL(request: {
    consolidationGroupId?: string;
    companyId?: string;
    periodEnd: string;
    comparativePeriodEnd?: string;
    includeZeroBalances?: boolean;
  }): Promise<NotesToPLReport> {
    log.info({ period: request.periodEnd, comparativePeriod: request.comparativePeriodEnd, consolidationGroupId: request.consolidationGroupId, companyId: request.companyId }, 'Notes to Income Statement generation started');

    // Get entity name and currency
    let entityName = "";
    let currency = "USD";
    let companies: Array<{ id: string; name: string; countryCode: string | null; functionalCurrency: string }> = [];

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
      if (group) {
        entityName = group.groupName;
        currency = group.consolidationCurrency;
        companies = [
          {
            id: group.parentCompany.id,
            name: group.parentCompany.name,
            countryCode: group.parentCompany.countryCode,
            functionalCurrency: group.parentCompany.functionalCurrency,
          },
          ...group.members.map((m) => ({
            id: m.company.id,
            name: m.company.name,
            countryCode: m.company.countryCode,
            functionalCurrency: m.company.functionalCurrency,
          })),
        ];
      }
    } else if (request.companyId) {
      const company = await prisma.company.findUnique({
        where: { id: request.companyId },
      });
      if (company) {
        entityName = company.name;
        currency = company.functionalCurrency;
        companies = [{
          id: company.id,
          name: company.name,
          countryCode: company.countryCode,
          functionalCurrency: company.functionalCurrency,
        }];
      }
    }

    // Determine if this is a consolidated report (intercompany accounts should only be excluded for consolidated reports)
    const isConsolidated = !!request.consolidationGroupId;

    // Generate the full Dimensional P&L report
    log.debug('Generating Dimensional P&L report for notes');
    const dimensionalPL = await this.dimensionalPLService.generateDimensionalPL({
      consolidationGroupId: request.consolidationGroupId,
      companyId: request.companyId,
      periodEnd: request.periodEnd,
      comparativePeriodEnd: request.comparativePeriodEnd,
    });

    // Fetch exchange rates for FX translation
    log.debug('Fetching exchange rates for FX translation');
    const currentRates = await this.getExchangeRates(request.periodEnd, currency);
    const comparativeRates = request.comparativePeriodEnd
      ? await this.getExchangeRates(request.comparativePeriodEnd, currency)
      : [];

    const notes: PLNoteSection[] = [];
    let noteNumber = 1;

    // Process REVENUE notes
    log.debug('Processing Revenue notes');
    for (const lineItem of dimensionalPL.revenue.lineItems) {
      if (!request.includeZeroBalances && Math.abs(lineItem.currentAmount) < 0.01) {
        continue;
      }

      const accounts = await this.getAccountsByDimension(
        companies,
        "revenueType",
        lineItem.dimensionValue,
        request.periodEnd,
        currency,
        currentRates,
        request.comparativePeriodEnd,
        comparativeRates,
        isConsolidated
      );

      notes.push({
        noteNumber: noteNumber++,
        title: lineItem.dimensionValue,
        sectionType: "Revenue",
        dimensionTag: "revenueType",
        dimensionValue: lineItem.dimensionValue,
        narrative: this.getNarrativeForDimension("Revenue", lineItem.dimensionValue),
        accounts,
        currentTotal: lineItem.currentAmount,
        comparativeTotal: lineItem.comparativeAmount,
        variance: lineItem.variance,
        variancePercent: lineItem.variancePercent,
      });

      log.debug({ noteNumber: noteNumber - 1, dimensionValue: lineItem.dimensionValue, accountCount: accounts.length }, 'Revenue note generated');
    }

    // Handle unclassified revenue
    if (dimensionalPL.revenue.unclassified.currentAmount !== 0 || request.includeZeroBalances) {
      const unclassifiedAccounts = await this.getAccountsByDimension(
        companies,
        "revenueType",
        null, // NULL dimension value
        request.periodEnd,
        currency,
        currentRates,
        request.comparativePeriodEnd,
        comparativeRates,
        isConsolidated
      );

      if (unclassifiedAccounts.length > 0 || request.includeZeroBalances) {
        notes.push({
          noteNumber: noteNumber++,
          title: "Unclassified Revenue",
          sectionType: "Revenue",
          dimensionTag: "revenueType",
          dimensionValue: "Unclassified",
          narrative: "Revenue transactions that have not been assigned a revenue type classification. These should be reviewed and properly categorized.",
          accounts: unclassifiedAccounts,
          currentTotal: dimensionalPL.revenue.unclassified.currentAmount,
          comparativeTotal: dimensionalPL.revenue.unclassified.comparativeAmount,
          variance: dimensionalPL.revenue.unclassified.variance,
        });
        log.warn({ noteNumber: noteNumber - 1, accountCount: unclassifiedAccounts.length }, 'Unclassified Revenue note generated');
      }
    }

    // Process COST OF REVENUE (COGS) notes
    log.debug('Processing Cost of Revenue notes');
    for (const lineItem of dimensionalPL.costOfRevenue.lineItems) {
      if (!request.includeZeroBalances && Math.abs(lineItem.currentAmount) < 0.01) {
        continue;
      }

      const accounts = await this.getAccountsByDimension(
        companies,
        "expenseFunction",
        lineItem.dimensionValue,
        request.periodEnd,
        currency,
        currentRates,
        request.comparativePeriodEnd,
        comparativeRates,
        isConsolidated
      );

      notes.push({
        noteNumber: noteNumber++,
        title: this.getExpenseFunctionTitle(lineItem.dimensionValue),
        sectionType: "COGS",
        dimensionTag: "expenseFunction",
        dimensionValue: lineItem.dimensionValue,
        narrative: this.getNarrativeForDimension("COGS", lineItem.dimensionValue),
        accounts,
        currentTotal: lineItem.currentAmount,
        comparativeTotal: lineItem.comparativeAmount,
        variance: lineItem.variance,
        variancePercent: lineItem.variancePercent,
      });

      log.debug({ noteNumber: noteNumber - 1, title: this.getExpenseFunctionTitle(lineItem.dimensionValue), accountCount: accounts.length }, 'COGS note generated');
    }

    // Process OPERATING EXPENSES notes
    log.debug('Processing Operating Expenses notes');
    // Expense functions that should have sub-category breakdown
    const subCategoryEnabledFunctions = ["GA", "SM", "RD"];

    for (const lineItem of dimensionalPL.operatingExpenses.lineItems) {
      if (!request.includeZeroBalances && Math.abs(lineItem.currentAmount) < 0.01) {
        continue;
      }

      const accounts = await this.getAccountsByDimension(
        companies,
        "expenseFunction",
        lineItem.dimensionValue,
        request.periodEnd,
        currency,
        currentRates,
        request.comparativePeriodEnd,
        comparativeRates,
        isConsolidated
      );

      // Get sub-category breakdown for GA, SM, RD expense functions
      let subCategoryBreakdown: SubCategoryBreakdown[] | undefined = undefined;
      if (subCategoryEnabledFunctions.includes(lineItem.dimensionValue)) {
        subCategoryBreakdown = await this.getAccountsByExpenseSubCategory(
          companies,
          lineItem.dimensionValue,
          request.periodEnd,
          currency,
          currentRates,
          request.comparativePeriodEnd,
          comparativeRates,
          isConsolidated
        );
        log.debug({ dimensionValue: lineItem.dimensionValue, subCategoryCount: subCategoryBreakdown.length }, 'Sub-category breakdown generated');
      }

      notes.push({
        noteNumber: noteNumber++,
        title: this.getExpenseFunctionTitle(lineItem.dimensionValue),
        sectionType: "Operating Expenses",
        dimensionTag: "expenseFunction",
        dimensionValue: lineItem.dimensionValue,
        narrative: this.getNarrativeForDimension("Operating Expenses", lineItem.dimensionValue),
        accounts,
        subCategoryBreakdown,
        currentTotal: lineItem.currentAmount,
        comparativeTotal: lineItem.comparativeAmount,
        variance: lineItem.variance,
        variancePercent: lineItem.variancePercent,
      });

      log.debug({ noteNumber: noteNumber - 1, title: this.getExpenseFunctionTitle(lineItem.dimensionValue), accountCount: accounts.length }, 'Operating Expenses note generated');
    }

    // Handle unclassified operating expenses
    if (dimensionalPL.operatingExpenses.unclassified.currentAmount !== 0 || request.includeZeroBalances) {
      const unclassifiedAccounts = await this.getAccountsByDimension(
        companies,
        "expenseFunction",
        null,
        request.periodEnd,
        currency,
        currentRates,
        request.comparativePeriodEnd,
        comparativeRates,
        isConsolidated
      );

      if (unclassifiedAccounts.length > 0 || request.includeZeroBalances) {
        notes.push({
          noteNumber: noteNumber++,
          title: "Unclassified Operating Expenses",
          sectionType: "Operating Expenses",
          dimensionTag: "expenseFunction",
          dimensionValue: "Unclassified",
          narrative: "Operating expense transactions that have not been assigned an expense function classification. These should be reviewed and properly categorized.",
          accounts: unclassifiedAccounts,
          currentTotal: dimensionalPL.operatingExpenses.unclassified.currentAmount,
          comparativeTotal: dimensionalPL.operatingExpenses.unclassified.comparativeAmount,
          variance: dimensionalPL.operatingExpenses.unclassified.variance,
        });
        log.warn({ noteNumber: noteNumber - 1, accountCount: unclassifiedAccounts.length }, 'Unclassified Operating Expenses note generated');
      }
    }

    // Process NON-OPERATING notes
    log.debug('Processing Non-Operating notes');
    for (const lineItem of dimensionalPL.nonOperatingItems.lineItems) {
      if (!request.includeZeroBalances && Math.abs(lineItem.currentAmount) < 0.01) {
        continue;
      }

      const accounts = await this.getAccountsByDimension(
        companies,
        "expenseFunction",
        lineItem.dimensionValue,
        request.periodEnd,
        currency,
        currentRates,
        request.comparativePeriodEnd,
        comparativeRates,
        isConsolidated
      );

      notes.push({
        noteNumber: noteNumber++,
        title: this.getExpenseFunctionTitle(lineItem.dimensionValue),
        sectionType: "Non-Operating",
        dimensionTag: "expenseFunction",
        dimensionValue: lineItem.dimensionValue,
        narrative: this.getNarrativeForDimension("Non-Operating", lineItem.dimensionValue),
        accounts,
        currentTotal: lineItem.currentAmount,
        comparativeTotal: lineItem.comparativeAmount,
        variance: lineItem.variance,
        variancePercent: lineItem.variancePercent,
      });

      log.debug({ noteNumber: noteNumber - 1, title: this.getExpenseFunctionTitle(lineItem.dimensionValue), accountCount: accounts.length }, 'Non-Operating note generated');
    }

    // Process TAX note
    if (dimensionalPL.incomeTax && (Math.abs(dimensionalPL.incomeTax.currentAmount) > 0.01 || request.includeZeroBalances)) {
      log.debug('Processing Tax note');
      const taxAccounts = await this.getAccountsByDimension(
        companies,
        "expenseFunction",
        "TAX",
        request.periodEnd,
        currency,
        currentRates,
        request.comparativePeriodEnd,
        comparativeRates,
        isConsolidated
      );

      notes.push({
        noteNumber: noteNumber++,
        title: "Income Tax Expense",
        sectionType: "Tax",
        dimensionTag: "expenseFunction",
        dimensionValue: "TAX",
        narrative: NARRATIVE_TEMPLATES["TAX"],
        accounts: taxAccounts,
        currentTotal: dimensionalPL.incomeTax.currentAmount,
        comparativeTotal: dimensionalPL.incomeTax.comparativeAmount,
        variance: dimensionalPL.incomeTax.variance,
        variancePercent: dimensionalPL.incomeTax.variancePercent,
      });

      log.debug({ noteNumber: noteNumber - 1, accountCount: taxAccounts.length }, 'Income Tax Expense note generated');
    }

    // Generate Company Summary
    log.debug('Generating Company Summary');
    const companySummary = this.generateCompanySummaryFromPL(dimensionalPL, companies);

    // Format period descriptions
    const periodDescription = this.formatPeriodDescription(request.periodEnd);
    const comparativePeriodDescription = request.comparativePeriodEnd
      ? this.formatPeriodDescription(request.comparativePeriodEnd)
      : undefined;

    const report: NotesToPLReport = {
      reportTitle: "NOTES TO THE INCOME STATEMENT",
      periodDescription,
      comparativePeriodDescription,
      currency,
      consolidationGroupName: request.consolidationGroupId ? entityName : undefined,
      companyName: request.companyId ? entityName : undefined,
      notes,
      companySummary,
      generatedAt: new Date().toISOString(),
    };

    log.info({ noteCount: notes.length }, 'Notes to P&L generation complete');

    return report;
  }

  /**
   * Get accounts that contributed to a specific dimension value
   * Now includes FX translation from functional currency to consolidation currency
   */
  private async getAccountsByDimension(
    companies: Array<{ id: string; name: string; functionalCurrency: string }>,
    dimensionTag: "revenueType" | "expenseFunction",
    dimensionValue: string | null,
    periodEnd: string,
    consolidationCurrency: string,
    currentRates: GlobalExchangeRate[],
    comparativePeriodEnd?: string,
    comparativeRates?: GlobalExchangeRate[],
    isConsolidated: boolean = true
  ): Promise<PLNoteAccountDetail[]> {
    if (companies.length === 0) return [];

    // Parse period to get date range
    const { startDate, endDate } = this.parsePeriodToDateRange(periodEnd);
    const periodStart = formatDateForQuery(startDate);
    const periodEndDate = formatDateForQuery(endDate);

    const companyIds = companies.map((c) => c.id);

    // Validate dimension column via allowlist (ADR-011: dynamic identifiers must be validated)
    const dimensionField = dimensionTag === "expenseFunction"
      ? 'tl."expenseFunction"::TEXT'
      : 'tl."revenueType"';

    // Build dimension filter — NULL case is structural, value case uses positional param
    const dimensionFilterClause = dimensionValue === null
      ? `${dimensionField} IS NULL`
      : `${dimensionField} = $5`;

    // Account type filter — hardcoded from dimensionTag, safe structural element
    const accountTypeFilter = dimensionTag === "revenueType"
      ? `a."accountType" = 'Revenue'`
      : `(a."accountType" = 'Expense' OR a."accountType" = 'Cost of Revenue')`;

    // Query by account AND company to enable FX translation per company.
    // Uses positional params for all data values; structural elements are
    // allowlist-validated dimension columns and hardcoded account type filters.
    const currentParams: unknown[] = [companyIds, periodStart, periodEndDate, !isConsolidated];
    if (dimensionValue !== null) currentParams.push(dimensionValue);

    const currentResults: Array<{
      accountCode: string;
      accountName: string;
      accountType: string;
      companyId: string;
      month: string;
      debit: string;
      credit: string;
    }> = await prisma.$queryRawUnsafe(`
      SELECT
        a."accountCode",
        a."accountName",
        a."accountType",
        ft."companyId",
        TO_CHAR(ft."transactionDate"::DATE, 'YYYY-MM') as month,
        SUM(COALESCE(tl."debitAmountFunctional", 0))::TEXT as debit,
        SUM(COALESCE(tl."creditAmountFunctional", 0))::TEXT as credit
      FROM transaction_lines tl
      JOIN financial_transactions ft ON tl."transactionId" = ft.id
      JOIN accounts a ON tl."accountId" = a.id
      WHERE ft."companyId" = ANY($1::text[])
        AND ft."transactionDate" >= $2
        AND ft."transactionDate" <= $3
        AND ft."isPosted" = true
        AND ft."status" = 'POSTED'
        AND ${dimensionFilterClause}
        AND ${accountTypeFilter}
        AND (a."isIntercompany" = false OR $4)
      GROUP BY a."accountCode", a."accountName", a."accountType", ft."companyId", TO_CHAR(ft."transactionDate"::DATE, 'YYYY-MM')
      ORDER BY a."accountCode"
    `, ...currentParams);

    // Build account map with translated amounts
    const accountMap = new Map<
      string,
      {
        accountCode: string;
        accountName: string;
        accountType: string;
        currentBalance: number;
        comparativeBalance?: number;
      }
    >();

    // Group results by account code, then by company for translation
    const accountCompanyData = new Map<string, Map<string, MonthlyBalance[]>>();
    const accountMeta = new Map<string, { accountName: string; accountType: string }>();

    for (const row of currentResults) {
      if (!accountCompanyData.has(row.accountCode)) {
        accountCompanyData.set(row.accountCode, new Map());
        accountMeta.set(row.accountCode, {
          accountName: row.accountName,
          accountType: row.accountType
        });
      }
      const companyMap = accountCompanyData.get(row.accountCode)!;
      if (!companyMap.has(row.companyId)) {
        companyMap.set(row.companyId, []);
      }
      companyMap.get(row.companyId)!.push({
        month: row.month,
        debit: parseFloat(row.debit) || 0,
        credit: parseFloat(row.credit) || 0,
      });
    }

    // Translate and aggregate by account code
    for (const [accountCode, companyMap] of accountCompanyData) {
      const meta = accountMeta.get(accountCode)!;
      let totalTranslated = 0;

      for (const [companyId, monthlyBalances] of companyMap) {
        const company = companies.find((c) => c.id === companyId);
        if (!company) continue;

        const translated = translateBalanceMonthly(
          monthlyBalances,
          company.functionalCurrency,
          consolidationCurrency,
          currentRates,
          company.name
        );

        // Calculate balance based on account type
        if (meta.accountType === "Revenue") {
          totalTranslated += translated.credit - translated.debit;
        } else {
          totalTranslated += translated.debit - translated.credit;
        }
      }

      accountMap.set(accountCode, {
        accountCode,
        accountName: meta.accountName,
        accountType: meta.accountType,
        currentBalance: totalTranslated,
      });
    }

    // Query comparative period if requested
    if (comparativePeriodEnd && comparativeRates) {
      const { startDate: compStartDate, endDate: compEndDate } = this.parsePeriodToDateRange(comparativePeriodEnd);
      const compPeriodStart = formatDateForQuery(compStartDate);
      const compPeriodEndDate = formatDateForQuery(compEndDate);

      const compParams: unknown[] = [companyIds, compPeriodStart, compPeriodEndDate, !isConsolidated];
      if (dimensionValue !== null) compParams.push(dimensionValue);

      const comparativeResults: Array<{
        accountCode: string;
        accountName: string;
        accountType: string;
        companyId: string;
        month: string;
        debit: string;
        credit: string;
      }> = await prisma.$queryRawUnsafe(`
        SELECT
          a."accountCode",
          a."accountName",
          a."accountType",
          ft."companyId",
          TO_CHAR(ft."transactionDate"::DATE, 'YYYY-MM') as month,
          SUM(COALESCE(tl."debitAmountFunctional", 0))::TEXT as debit,
          SUM(COALESCE(tl."creditAmountFunctional", 0))::TEXT as credit
        FROM transaction_lines tl
        JOIN financial_transactions ft ON tl."transactionId" = ft.id
        JOIN accounts a ON tl."accountId" = a.id
        WHERE ft."companyId" = ANY($1::text[])
          AND ft."transactionDate" >= $2
          AND ft."transactionDate" <= $3
          AND ft."isPosted" = true
          AND ft."status" = 'POSTED'
          AND ${dimensionFilterClause}
          AND ${accountTypeFilter}
          AND (a."isIntercompany" = false OR $4)
        GROUP BY a."accountCode", a."accountName", a."accountType", ft."companyId", TO_CHAR(ft."transactionDate"::DATE, 'YYYY-MM')
      `, ...compParams);

      // Group comparative results
      const compAccountCompanyData = new Map<string, Map<string, MonthlyBalance[]>>();
      const compAccountMeta = new Map<string, { accountName: string; accountType: string }>();

      for (const row of comparativeResults) {
        if (!compAccountCompanyData.has(row.accountCode)) {
          compAccountCompanyData.set(row.accountCode, new Map());
          compAccountMeta.set(row.accountCode, {
            accountName: row.accountName,
            accountType: row.accountType
          });
        }
        const companyMap = compAccountCompanyData.get(row.accountCode)!;
        if (!companyMap.has(row.companyId)) {
          companyMap.set(row.companyId, []);
        }
        companyMap.get(row.companyId)!.push({
          month: row.month,
          debit: parseFloat(row.debit) || 0,
          credit: parseFloat(row.credit) || 0,
        });
      }

      // Translate and update account map with comparative balances
      for (const [accountCode, companyMap] of compAccountCompanyData) {
        const meta = compAccountMeta.get(accountCode)!;
        let totalTranslated = 0;

        for (const [companyId, monthlyBalances] of companyMap) {
          const company = companies.find((c) => c.id === companyId);
          if (!company) continue;

          const translated = translateBalanceMonthly(
            monthlyBalances,
            company.functionalCurrency,
            consolidationCurrency,
            comparativeRates,
            company.name
          );

          if (meta.accountType === "Revenue") {
            totalTranslated += translated.credit - translated.debit;
          } else {
            totalTranslated += translated.debit - translated.credit;
          }
        }

        const existing = accountMap.get(accountCode);
        if (existing) {
          existing.comparativeBalance = totalTranslated;
        } else {
          accountMap.set(accountCode, {
            accountCode,
            accountName: meta.accountName,
            accountType: meta.accountType,
            currentBalance: 0,
            comparativeBalance: totalTranslated,
          });
        }
      }
    }

    // Convert to array with variance
    const accounts: PLNoteAccountDetail[] = [];
    for (const [, acc] of accountMap) {
      accounts.push({
        accountCode: acc.accountCode,
        accountName: acc.accountName,
        currentBalance: acc.currentBalance,
        comparativeBalance: acc.comparativeBalance,
        variance:
          acc.comparativeBalance !== undefined
            ? acc.currentBalance - acc.comparativeBalance
            : undefined,
      });
    }

    // Sort by account code
    accounts.sort((a, b) => a.accountCode.localeCompare(b.accountCode));

    return accounts;
  }

  /**
   * Generate company summary from dimensional P&L data with category breakdown
   */
  private generateCompanySummaryFromPL(
    dimensionalPL: DimensionalPLResult,
    companies: Array<{ id: string; name: string; countryCode: string | null; functionalCurrency: string }>
  ): CompanySummary {
    // Calculate revenue by company with category breakdown
    const revenueByCompany: CompanySummaryItem[] = [];
    let totalRevenue = 0;
    const revenueCategoryTotalsMap = new Map<string, number>();

    for (const company of companies) {
      let companyRevenue = 0;
      const categoryBreakdown: CategoryBreakdownItem[] = [];
      const companyCategoryAmounts = new Map<string, number>();

      // Sum revenue from all line items for this company
      for (const lineItem of dimensionalPL.revenue.lineItems) {
        const breakdown = lineItem.companyBreakdown.find((cb) => cb.companyId === company.id);
        if (breakdown && Math.abs(breakdown.translatedAmount) > 0.01) {
          companyCategoryAmounts.set(lineItem.dimensionValue, breakdown.translatedAmount);
          companyRevenue += breakdown.translatedAmount;
          revenueCategoryTotalsMap.set(
            lineItem.dimensionValue,
            (revenueCategoryTotalsMap.get(lineItem.dimensionValue) || 0) + breakdown.translatedAmount
          );
        }
      }

      // Add unclassified revenue
      const unclassifiedBreakdown = dimensionalPL.revenue.unclassified.companyBreakdown.find(
        (cb) => cb.companyId === company.id
      );
      if (unclassifiedBreakdown && Math.abs(unclassifiedBreakdown.translatedAmount) > 0.01) {
        companyCategoryAmounts.set("Unclassified", unclassifiedBreakdown.translatedAmount);
        companyRevenue += unclassifiedBreakdown.translatedAmount;
        revenueCategoryTotalsMap.set(
          "Unclassified",
          (revenueCategoryTotalsMap.get("Unclassified") || 0) + unclassifiedBreakdown.translatedAmount
        );
      }

      // Build category breakdown for this company
      for (const [category, amount] of companyCategoryAmounts) {
        categoryBreakdown.push({
          category,
          amount,
          percentOfTotal: 0, // Will calculate after totals
        });
      }

      totalRevenue += companyRevenue;

      revenueByCompany.push({
        companyId: company.id,
        companyName: company.name,
        countryCode: company.countryCode,
        currentAmount: companyRevenue,
        comparativeAmount: undefined,
        variance: undefined,
        percentOfTotal: 0,
        categoryBreakdown,
      });
    }

    // Calculate revenue percentages
    for (const item of revenueByCompany) {
      item.percentOfTotal = totalRevenue > 0 ? (item.currentAmount / totalRevenue) * 100 : 0;
      for (const cat of item.categoryBreakdown) {
        cat.percentOfTotal = item.currentAmount > 0 ? (cat.amount / item.currentAmount) * 100 : 0;
      }
    }

    // Sort by revenue descending
    revenueByCompany.sort((a, b) => b.currentAmount - a.currentAmount);

    // Build revenue category totals
    const revenueCategoryTotals: CategoryBreakdownItem[] = [];
    for (const [category, amount] of revenueCategoryTotalsMap) {
      revenueCategoryTotals.push({
        category,
        amount,
        percentOfTotal: totalRevenue > 0 ? (amount / totalRevenue) * 100 : 0,
      });
    }
    revenueCategoryTotals.sort((a, b) => b.amount - a.amount);

    // Calculate expenses by company with category breakdown
    const expensesSection = dimensionalPL.sections.expenses;
    const expensesByCompany: CompanySummaryItem[] = [];
    let totalExpenses = 0;
    const expenseCategoryTotalsMap = new Map<string, number>();

    for (const company of companies) {
      let companyExpenses = 0;
      const categoryBreakdown: CategoryBreakdownItem[] = [];
      const companyCategoryAmounts = new Map<string, number>();

      // Sum expenses from ALL expense line items (consolidated section)
      for (const lineItem of expensesSection.lineItems) {
        const breakdown = lineItem.companyBreakdown.find((cb) => cb.companyId === company.id);
        if (breakdown && Math.abs(breakdown.translatedAmount) > 0.01) {
          const existingAmount = companyCategoryAmounts.get(lineItem.dimensionValue) || 0;
          companyCategoryAmounts.set(lineItem.dimensionValue, existingAmount + breakdown.translatedAmount);
          companyExpenses += breakdown.translatedAmount;
          expenseCategoryTotalsMap.set(
            lineItem.dimensionValue,
            (expenseCategoryTotalsMap.get(lineItem.dimensionValue) || 0) + breakdown.translatedAmount
          );
        }
      }

      // Add unclassified expenses
      const unclassifiedBreakdown = expensesSection.unclassified.companyBreakdown.find(
        (cb) => cb.companyId === company.id
      );
      if (unclassifiedBreakdown && Math.abs(unclassifiedBreakdown.translatedAmount) > 0.01) {
        const existingAmount = companyCategoryAmounts.get("Unclassified") || 0;
        companyCategoryAmounts.set("Unclassified", existingAmount + unclassifiedBreakdown.translatedAmount);
        companyExpenses += unclassifiedBreakdown.translatedAmount;
        expenseCategoryTotalsMap.set(
          "Unclassified",
          (expenseCategoryTotalsMap.get("Unclassified") || 0) + unclassifiedBreakdown.translatedAmount
        );
      }

      // Build category breakdown for this company
      for (const [category, amount] of companyCategoryAmounts) {
        categoryBreakdown.push({
          category,
          amount,
          percentOfTotal: 0,
        });
      }

      totalExpenses += companyExpenses;

      expensesByCompany.push({
        companyId: company.id,
        companyName: company.name,
        countryCode: company.countryCode,
        currentAmount: companyExpenses,
        comparativeAmount: undefined,
        variance: undefined,
        percentOfTotal: 0,
        categoryBreakdown,
      });
    }

    // Calculate expense percentages
    for (const item of expensesByCompany) {
      item.percentOfTotal = totalExpenses > 0 ? (item.currentAmount / totalExpenses) * 100 : 0;
      for (const cat of item.categoryBreakdown) {
        cat.percentOfTotal = item.currentAmount > 0 ? (cat.amount / item.currentAmount) * 100 : 0;
      }
    }

    // Sort by expenses descending
    expensesByCompany.sort((a, b) => b.currentAmount - a.currentAmount);

    // Build expense category totals
    const expenseCategoryTotals: CategoryBreakdownItem[] = [];
    for (const [category, amount] of expenseCategoryTotalsMap) {
      expenseCategoryTotals.push({
        category,
        amount,
        percentOfTotal: totalExpenses > 0 ? (amount / totalExpenses) * 100 : 0,
      });
    }
    expenseCategoryTotals.sort((a, b) => b.amount - a.amount);

    // Calculate net contribution by company
    const netContributionByCompany: CompanySummary["netContributionByCompany"] = [];

    for (const company of companies) {
      const revenueItem = revenueByCompany.find((r) => r.companyId === company.id);
      const expenseItem = expensesByCompany.find((e) => e.companyId === company.id);

      const revenue = revenueItem?.currentAmount || 0;
      const expenses = expenseItem?.currentAmount || 0;
      const netContribution = revenue - expenses;
      const margin = revenue > 0 ? (netContribution / revenue) * 100 : 0;

      netContributionByCompany.push({
        companyId: company.id,
        companyName: company.name,
        countryCode: company.countryCode,
        revenue,
        expenses,
        netContribution,
        margin,
      });
    }

    // Sort by net contribution descending
    netContributionByCompany.sort((a, b) => b.netContribution - a.netContribution);

    return {
      revenueByCompany,
      expensesByCompany,
      netContributionByCompany,
      totalRevenue,
      totalExpenses,
      revenueCategoryTotals,
      expenseCategoryTotals,
    };
  }

  /**
   * Get narrative for a dimension value
   */
  private getNarrativeForDimension(sectionType: string, dimensionValue: string): string {
    // Check if we have a template
    if (NARRATIVE_TEMPLATES[dimensionValue]) {
      return NARRATIVE_TEMPLATES[dimensionValue];
    }

    // Auto-generate based on section type
    switch (sectionType) {
      case "Revenue":
        return `Revenue from ${dimensionValue.toLowerCase()} recognized in accordance with IFRS 15.`;
      case "COGS":
        return `Direct costs related to ${dimensionValue.toLowerCase()}.`;
      case "Operating Expenses":
        return `Operating expenses classified as ${dimensionValue.toLowerCase()}.`;
      case "Non-Operating":
        return `Non-operating items classified as ${dimensionValue.toLowerCase()}.`;
      case "Tax":
        return `Income tax expense for the period.`;
      default:
        return `${dimensionValue} for the period.`;
    }
  }

  /**
   * Get human-readable title for expense function codes
   */
  private getExpenseFunctionTitle(code: string): string {
    const titles: Record<string, string> = {
      "COGS": "Cost of Goods Sold",
      "RD": "Research & Development",
      "SM": "Sales & Marketing",
      "GA": "General & Administrative",
      "DEPR": "Depreciation & Amortization",
      "INT": "Interest Expense",
      "TAX": "Income Tax Expense",
      "OTHER": "Other Operating Expenses",
      "OTHER_NONOP": "Other Non-Operating Items",
    };
    return titles[code] || code;
  }

  /**
   * Get country name from code
   */
  private getCountryName(code: string): string {
    const countries: Record<string, string> = {
      "UG": "Uganda",
      "KE": "Kenya",
      "RW": "Rwanda",
      "TZ": "Tanzania",
      "US": "United States",
      "GB": "United Kingdom",
      "CA": "Canada",
      "AU": "Australia",
      "NG": "Nigeria",
      "ZA": "South Africa",
      "Unknown": "Unknown",
    };
    return countries[code] || code;
  }

  /**
   * Format period description for display
   */
  private formatPeriodDescription(period: string): string {
    // Handle different period formats
    if (period.match(/^\d{4}-\d{2}$/)) {
      // Month: 2025-01
      const [year, month] = period.split("-");
      const lastDay = new Date(parseInt(year), parseInt(month), 0);
      return `For the period ended ${lastDay.toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      })}`;
    } else if (period.match(/^\d{4}-Q[1-4]$/)) {
      // Quarter: 2025-Q1
      const [year, quarter] = period.split("-");
      return `For ${quarter} ${year}`;
    } else if (period.match(/^\d{4}$/)) {
      // Year: 2025
      return `For the year ended December 31, ${period}`;
    } else if (period.includes(":")) {
      // Range: 2025-01:2025-06
      const [start, end] = period.split(":");
      return `For the period ${start} to ${end}`;
    }
    return `For the period ${period}`;
  }

  /**
   * Parse period string to date range
   */
  private parsePeriodToDateRange(period: string): { startDate: Date; endDate: Date } {
    // Handle month format: YYYY-MM
    if (period.match(/^\d{4}-\d{2}$/)) {
      const [year, month] = period.split("-").map(Number);
      const startDate = new Date(year, month - 1, 1);
      const endDate = new Date(year, month, 0); // Last day of month
      return { startDate, endDate };
    }

    // Handle quarter format: YYYY-QN
    if (period.match(/^\d{4}-Q[1-4]$/)) {
      const [yearStr, quarterStr] = period.split("-");
      const year = parseInt(yearStr);
      const quarter = parseInt(quarterStr.replace("Q", ""));
      const startMonth = (quarter - 1) * 3;
      const endMonth = startMonth + 2;
      const startDate = new Date(year, startMonth, 1);
      const endDate = new Date(year, endMonth + 1, 0);
      return { startDate, endDate };
    }

    // Handle year format: YYYY
    if (period.match(/^\d{4}$/)) {
      const year = parseInt(period);
      const startDate = new Date(year, 0, 1);
      const endDate = new Date(year, 11, 31);
      return { startDate, endDate };
    }

    // Handle range format: YYYY-MM:YYYY-MM
    if (period.includes(":")) {
      const [start, end] = period.split(":");
      const [startYear, startMonth] = start.split("-").map(Number);
      const [endYear, endMonth] = end.split("-").map(Number);
      const startDate = new Date(startYear, startMonth - 1, 1);
      const endDate = new Date(endYear, endMonth, 0);
      return { startDate, endDate };
    }

    throw new Error(`Invalid period format: ${period}`);
  }

  /**
   * Sub-category labels mapping
   */
  private getSubCategoryLabel(subCategory: string): string {
    const labels: Record<string, string> = {
      "PERSONNEL": "Personnel Costs",
      "PROFESSIONAL_FEES": "Professional Fees",
      "FACILITY_OPS": "Facility & Operational Costs",
      "OTHER_SM": "Other Sales & Marketing Costs",
      "OTHER_RD": "Other Research & Development Costs",
      "OTHER": "Other Administrative Expenses",
    };
    return labels[subCategory] || subCategory;
  }

  /**
   * Get accounts grouped by expense sub-category for GA, SM, RD expense functions
   * Returns a SubCategoryBreakdown array with accounts grouped by their expenseSubCategory
   */
  private async getAccountsByExpenseSubCategory(
    companies: Array<{ id: string; name: string; functionalCurrency: string }>,
    expenseFunction: string,
    periodEnd: string,
    consolidationCurrency: string,
    currentRates: GlobalExchangeRate[],
    comparativePeriodEnd?: string,
    comparativeRates?: GlobalExchangeRate[],
    isConsolidated: boolean = true
  ): Promise<SubCategoryBreakdown[]> {
    if (companies.length === 0) return [];

    // Parse period to get date range
    const { startDate, endDate } = this.parsePeriodToDateRange(periodEnd);
    const periodStart = formatDateForQuery(startDate);
    const periodEndDate = formatDateForQuery(endDate);

    const companyIds = companies.map((c) => c.id);

    // Query with expense sub-category grouping — all data values parameterised
    const currentResults: Array<{
      expenseSubCategory: string;
      accountCode: string;
      accountName: string;
      accountType: string;
      companyId: string;
      month: string;
      debit: string;
      credit: string;
    }> = await prisma.$queryRawUnsafe(`
      SELECT
        COALESCE(a."expenseSubCategory"::TEXT, 'OTHER') as "expenseSubCategory",
        a."accountCode",
        a."accountName",
        a."accountType",
        ft."companyId",
        TO_CHAR(ft."transactionDate"::DATE, 'YYYY-MM') as month,
        SUM(COALESCE(tl."debitAmountFunctional", 0))::TEXT as debit,
        SUM(COALESCE(tl."creditAmountFunctional", 0))::TEXT as credit
      FROM transaction_lines tl
      JOIN financial_transactions ft ON tl."transactionId" = ft.id
      JOIN accounts a ON tl."accountId" = a.id
      WHERE ft."companyId" = ANY($1::text[])
        AND ft."transactionDate" >= $2
        AND ft."transactionDate" <= $3
        AND ft."isPosted" = true
        AND ft."status" = 'POSTED'
        AND tl."expenseFunction"::TEXT = $4
        AND (a."accountType" = 'Expense' OR a."accountType" = 'Cost of Revenue')
        AND (a."isIntercompany" = false OR $5)
      GROUP BY a."expenseSubCategory", a."accountCode", a."accountName", a."accountType", ft."companyId", TO_CHAR(ft."transactionDate"::DATE, 'YYYY-MM')
      ORDER BY COALESCE(a."expenseSubCategory"::TEXT, 'OTHER'), a."accountCode"
    `, companyIds, periodStart, periodEndDate, expenseFunction, !isConsolidated);

    // Build sub-category structure
    const subCategoryMap = new Map<
      string,
      Map<
        string,
        {
          accountCode: string;
          accountName: string;
          accountType: string;
          monthlyByCompany: Map<string, MonthlyBalance[]>;
        }
      >
    >();

    for (const row of currentResults) {
      const subCat = row.expenseSubCategory;
      if (!subCategoryMap.has(subCat)) {
        subCategoryMap.set(subCat, new Map());
      }
      const accountMap = subCategoryMap.get(subCat)!;

      if (!accountMap.has(row.accountCode)) {
        accountMap.set(row.accountCode, {
          accountCode: row.accountCode,
          accountName: row.accountName,
          accountType: row.accountType,
          monthlyByCompany: new Map(),
        });
      }

      const account = accountMap.get(row.accountCode)!;
      if (!account.monthlyByCompany.has(row.companyId)) {
        account.monthlyByCompany.set(row.companyId, []);
      }
      account.monthlyByCompany.get(row.companyId)!.push({
        month: row.month,
        debit: parseFloat(row.debit) || 0,
        credit: parseFloat(row.credit) || 0,
      });
    }

    // Handle comparative period if requested
    let comparativeSubCategoryMap: Map<
      string,
      Map<string, { monthlyByCompany: Map<string, MonthlyBalance[]> }>
    > | null = null;

    if (comparativePeriodEnd && comparativeRates) {
      const { startDate: compStartDate, endDate: compEndDate } =
        this.parsePeriodToDateRange(comparativePeriodEnd);
      const compPeriodStart = formatDateForQuery(compStartDate);
      const compPeriodEndDate = formatDateForQuery(compEndDate);

      const comparativeResults: typeof currentResults =
        await prisma.$queryRawUnsafe(`
        SELECT
          COALESCE(a."expenseSubCategory"::TEXT, 'OTHER') as "expenseSubCategory",
          a."accountCode",
          a."accountName",
          a."accountType",
          ft."companyId",
          TO_CHAR(ft."transactionDate"::DATE, 'YYYY-MM') as month,
          SUM(COALESCE(tl."debitAmountFunctional", 0))::TEXT as debit,
          SUM(COALESCE(tl."creditAmountFunctional", 0))::TEXT as credit
        FROM transaction_lines tl
        JOIN financial_transactions ft ON tl."transactionId" = ft.id
        JOIN accounts a ON tl."accountId" = a.id
        WHERE ft."companyId" = ANY($1::text[])
          AND ft."transactionDate" >= $2
          AND ft."transactionDate" <= $3
          AND ft."isPosted" = true
          AND ft."status" = 'POSTED'
          AND tl."expenseFunction"::TEXT = $4
          AND (a."accountType" = 'Expense' OR a."accountType" = 'Cost of Revenue')
          AND (a."isIntercompany" = false OR $5)
        GROUP BY a."expenseSubCategory", a."accountCode", a."accountName", a."accountType", ft."companyId", TO_CHAR(ft."transactionDate"::DATE, 'YYYY-MM')
        ORDER BY COALESCE(a."expenseSubCategory"::TEXT, 'OTHER'), a."accountCode"
      `, companyIds, compPeriodStart, compPeriodEndDate, expenseFunction, !isConsolidated);

      comparativeSubCategoryMap = new Map();
      for (const row of comparativeResults) {
        const subCat = row.expenseSubCategory;
        if (!comparativeSubCategoryMap.has(subCat)) {
          comparativeSubCategoryMap.set(subCat, new Map());
        }
        const accountMap = comparativeSubCategoryMap.get(subCat)!;

        if (!accountMap.has(row.accountCode)) {
          accountMap.set(row.accountCode, { monthlyByCompany: new Map() });
        }

        const account = accountMap.get(row.accountCode)!;
        if (!account.monthlyByCompany.has(row.companyId)) {
          account.monthlyByCompany.set(row.companyId, []);
        }
        account.monthlyByCompany.get(row.companyId)!.push({
          month: row.month,
          debit: parseFloat(row.debit) || 0,
          credit: parseFloat(row.credit) || 0,
        });
      }
    }

    // Build sub-category breakdown with translated amounts
    const subCategories: ("PERSONNEL" | "PROFESSIONAL_FEES" | "FACILITY_OPS" | "OTHER_SM" | "OTHER_RD" | "OTHER")[] = [
      "PERSONNEL",
      "PROFESSIONAL_FEES",
      "FACILITY_OPS",
      "OTHER_SM",
      "OTHER_RD",
      "OTHER",
    ];

    const breakdown: SubCategoryBreakdown[] = [];

    for (const subCat of subCategories) {
      const accountMap = subCategoryMap.get(subCat);
      const accounts: PLNoteAccountDetail[] = [];
      let subCatTotal = 0;
      let subCatComparative = 0;

      if (accountMap) {
        for (const [accountCode, accountData] of accountMap) {
          let currentBalance = 0;

          // Translate current period amounts
          for (const [companyId, monthlyBalances] of accountData.monthlyByCompany) {
            const company = companies.find((c) => c.id === companyId);
            if (!company) continue;

            const translated = translateBalanceMonthly(
              monthlyBalances,
              company.functionalCurrency,
              consolidationCurrency,
              currentRates,
              company.name
            );
            // Expenses: debit - credit
            currentBalance += translated.debit - translated.credit;
          }

          // Get comparative balance if available
          let comparativeBalance: number | undefined = undefined;
          if (comparativeSubCategoryMap && comparativeRates) {
            const compAccountMap = comparativeSubCategoryMap.get(subCat);
            if (compAccountMap) {
              const compAccount = compAccountMap.get(accountCode);
              if (compAccount) {
                comparativeBalance = 0;
                for (const [companyId, monthlyBalances] of compAccount.monthlyByCompany) {
                  const company = companies.find((c) => c.id === companyId);
                  if (!company) continue;

                  const translated = translateBalanceMonthly(
                    monthlyBalances,
                    company.functionalCurrency,
                    consolidationCurrency,
                    comparativeRates,
                    company.name
                  );
                  comparativeBalance += translated.debit - translated.credit;
                }
                subCatComparative += comparativeBalance;
              }
            }
          }

          const variance =
            comparativeBalance !== undefined
              ? currentBalance - comparativeBalance
              : undefined;

          accounts.push({
            accountCode,
            accountName: accountData.accountName,
            currentBalance,
            comparativeBalance,
            variance,
          });

          subCatTotal += currentBalance;
        }
      }

      // Only include sub-categories with accounts
      if (accounts.length > 0) {
        const subCatVariance =
          subCatComparative !== 0 ? subCatTotal - subCatComparative : undefined;

        breakdown.push({
          subCategory: subCat,
          subCategoryLabel: this.getSubCategoryLabel(subCat),
          accounts: accounts.sort((a, b) => a.accountCode.localeCompare(b.accountCode)),
          currentTotal: subCatTotal,
          comparativeTotal: subCatComparative !== 0 ? subCatComparative : undefined,
          variance: subCatVariance,
          isCollapsible: subCat === "OTHER", // Only "Other" is collapsible
        });
      }
    }

    return breakdown;
  }

  /**
   * Get exchange rates for a period
   */
  private async getExchangeRates(
    period: string,
    baseCurrency: string
  ): Promise<GlobalExchangeRate[]> {
    const ytdPeriods = getYTDPeriods(period);

    log.debug({ ytdPeriods }, 'Fetching exchange rates for YTD periods');

    const rates = await prisma.globalExchangeRate.findMany({
      where: {
        period: { in: ytdPeriods },
        isActive: true,
      },
      orderBy: {
        period: "desc",
      },
    });

    log.debug({ rateCount: rates.length }, 'Exchange rates loaded');

    return rates;
  }
}
