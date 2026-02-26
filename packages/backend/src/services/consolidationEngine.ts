/**
 * ConsolidationEngine
 *
 * Responsible for: Orchestrating the full multi-company consolidation pipeline for a group and period.
 * NOT responsible for: Generating the Consolidated Trial Balance (delegated to ConsolidatedTrialBalanceService)
 *                      or managing ledger postings (delegated to GroupRELedgerService / GroupCTALedgerService).
 *
 * Key functions:
 *   - consolidateGroup: Runs the end-to-end consolidation (TB, FX translation, ownership, eliminations).
 *   - validateExchangeRates: Checks that all required closing and average FX rates exist before consolidation.
 *   - applyCurrencyTranslation: Translates subsidiary financials using IFRS-compliant rate selection.
 *   - applyOwnershipPercentages: Scales financials by each subsidiary's consolidation percentage.
 *   - createEliminationEntries: Identifies and creates inter-company elimination journal entries.
 *
 * Dependencies: config/database (Prisma), reporting/DimensionalBSService, gl-processor/utils/DateUtils
 *
 * Notes: P&L items use average rates and BS items use closing rates per IFRS.
 *        Dimensional BS generation is non-blocking; failure does not abort the consolidation.
 */
import prisma from "../config/database";
import { loggers } from "../utils/logger";
import { DateUtils } from "./gl-processor/utils/DateUtils";
import { DimensionalBSService } from "./reporting/DimensionalBSService";

const log = loggers.consolidation;

export interface ConsolidationResult {
  success: boolean;
  consolidationGroupId: string;
  groupId: string; // Alias for frontend compatibility
  period: string;
  consolidatedFinancials: {
    totalRevenue: number;
    totalExpenses: number;
    netIncome: number;
    totalAssets: number;
    totalLiabilities: number;
    totalEquity: number;
  };
  companyBreakdown: CompanyFinancials[];
  eliminationEntries: EliminationEntry[];
  exchangeRateUsed: ExchangeRateInfo[];
  dimensionalBS?: any; // Dimensional Balance Sheet data
  summary: {
    companiesConsolidated: number;
    eliminationsCount: number;
    consolidationCurrency: string;
    processingTime: number;
  };
}

export interface CompanyFinancials {
  companyId: string;
  companyName: string;
  functionalCurrency: string;
  ownershipPercentage: number;
  financials: {
    revenue: number;
    expenses: number;
    netIncome: number;
    assets: number;
    liabilities: number;
    equity: number;
  };
  originalCurrency: {
    revenue: number;
    expenses: number;
    netIncome: number;
  };
  exchangeRate: number;
}

export interface EliminationEntry {
  id: string;
  eliminationType: string;
  companyA: string;
  companyB: string;
  description: string;
  amount: number;
  currency: string;
}

export interface ExchangeRateInfo {
  fromCurrency: string;
  toCurrency: string;
  rate: number;
  period: string;
  source: string;
}

export class ConsolidationEngine {
  /**
   * Validate exchange rate completeness before consolidation
   * Returns list of missing exchange rates
   */
  async validateExchangeRates(
    consolidationGroupId: string,
    period: string
  ): Promise<{ valid: boolean; missingRates: string[]; message: string }> {
    try {
      // Get consolidation group details
      const consolidationGroup = await this.getConsolidationGroup(consolidationGroupId);

      // Get all companies in the group
      const groupCompanies = await this.getGroupCompanies(consolidationGroupId);

      // Get exchange rates for the period
      const exchangeRates = await this.getExchangeRates(
        period,
        consolidationGroup.consolidationCurrency
      );

      const baseCurrency = consolidationGroup.consolidationCurrency;
      const missingRates: string[] = [];

      // Check each company
      for (const company of groupCompanies) {
        if (company.functionalCurrency === baseCurrency) {
          continue; // No rate needed
        }

        const pair = `${company.functionalCurrency}/${baseCurrency}`;

        // Check closing rate
        const hasClosing = exchangeRates.some(
          (r) =>
            r.rateType === 'closing' &&
            ((r.fromCurrency === company.functionalCurrency && r.toCurrency === baseCurrency) ||
              (r.fromCurrency === baseCurrency && r.toCurrency === company.functionalCurrency))
        );

        // Check average rate
        const hasAverage = exchangeRates.some(
          (r) =>
            r.rateType === 'average' &&
            ((r.fromCurrency === company.functionalCurrency && r.toCurrency === baseCurrency) ||
              (r.fromCurrency === baseCurrency && r.toCurrency === company.functionalCurrency))
        );

        if (!hasClosing) {
          missingRates.push(`${pair} (closing) for ${company.name} - Period: ${period}`);
        }
        if (!hasAverage) {
          missingRates.push(`${pair} (average) for ${company.name} - Period: ${period}`);
        }
      }

      if (missingRates.length > 0) {
        return {
          valid: false,
          missingRates,
          message: `Missing ${missingRates.length} exchange rate(s) required for consolidation. Please add them before proceeding.`
        };
      }

      return {
        valid: true,
        missingRates: [],
        message: 'All required exchange rates are available for consolidation.'
      };
    } catch (error) {
      return {
        valid: false,
        missingRates: [],
        message: `Validation error: ${error instanceof Error ? error.message : 'Unknown error'}`
      };
    }
  }

  /**
   * Main consolidation method - consolidates all companies in a group for a specific period
   */
  async consolidateGroup(
    consolidationGroupId: string,
    period: string
  ): Promise<ConsolidationResult> {
    const startTime = Date.now();

    try {
      log.info({ consolidationGroupId, period }, "Starting consolidation");

      // 1. Get consolidation group details
      const consolidationGroup = await this.getConsolidationGroup(
        consolidationGroupId
      );

      // 2. Get all companies in the group
      const groupCompanies = await this.getGroupCompanies(consolidationGroupId);

      // 3. Get exchange rates for the period
      const exchangeRates = await this.getExchangeRates(
        period,
        consolidationGroup.consolidationCurrency
      );

      // 4. Get financial data for each company
      const companyFinancials = await this.getCompanyFinancials(
        groupCompanies,
        period
      );

      // 5. Apply currency translation
      const translatedFinancials = this.applyCurrencyTranslation(
        companyFinancials,
        exchangeRates,
        consolidationGroup.consolidationCurrency
      );

      // 6. Apply ownership percentages
      const proportionateFinancials =
        this.applyOwnershipPercentages(translatedFinancials);

      // 7. Identify and create elimination entries
      const eliminationEntries = await this.createEliminationEntries(
        groupCompanies,
        period
      );

      // 8. Calculate consolidated totals
      const consolidatedTotals = this.calculateConsolidatedTotals(
        proportionateFinancials,
        eliminationEntries
      );

      // 9. Create consolidation period record
      await this.createConsolidationPeriodRecord(
        consolidationGroupId,
        period,
        consolidatedTotals
      );

      // 10. Generate Dimensional Balance Sheet
      log.info({ consolidationGroupId, period }, 'Generating Dimensional Balance Sheet');

      let dimensionalBS;
      try {
        log.debug('Instantiating DimensionalBSService');
        const dimensionalBSService = new DimensionalBSService();

        const bsResult = await dimensionalBSService.generateDimensionalBS({
          consolidationGroupId,
          periodEnd: period,
        });

        dimensionalBS = bsResult;
        log.info({ consolidationGroupId, period }, 'Dimensional BS generated successfully');
      } catch (error) {
        log.error({ error, consolidationGroupId, period, errorMessage: error instanceof Error ? error.message : String(error) }, 'Failed to generate Dimensional BS');
        // Don't fail the entire consolidation if BS generation fails
        dimensionalBS = undefined;
      }

      const processingTime = Date.now() - startTime;

      return {
        success: true,
        consolidationGroupId,
        groupId: consolidationGroupId, // Alias for frontend compatibility
        period,
        consolidatedFinancials: consolidatedTotals,
        companyBreakdown: translatedFinancials,
        eliminationEntries,
        exchangeRateUsed: exchangeRates,
        dimensionalBS,
        summary: {
          companiesConsolidated: groupCompanies.length,
          eliminationsCount: eliminationEntries.length,
          consolidationCurrency: consolidationGroup.consolidationCurrency,
          processingTime,
        },
      };
    } catch (error) {
      log.error({ error, consolidationGroupId, period }, "Consolidation failed");
      throw new Error(
        `Consolidation failed: ${
          error instanceof Error ? error.message : "Unknown error"
        }`
      );
    }
  }

  /**
   * Get consolidation group details
   */
  private async getConsolidationGroup(consolidationGroupId: string) {
    const group = await prisma.consolidationGroup.findUnique({
      where: { id: consolidationGroupId },
      include: {
        parentCompany: true,
      },
    });

    if (!group) {
      throw new Error(`Consolidation group ${consolidationGroupId} not found`);
    }

    return group;
  }

  /**
   * Get all companies in the consolidation group
   * IMPORTANT: Always includes parent company + all member companies
   */
  private async getGroupCompanies(consolidationGroupId: string) {
    // Get the consolidation group to access parent company
    const group = await prisma.consolidationGroup.findUnique({
      where: { id: consolidationGroupId },
      include: {
        parentCompany: {
          include: {
            parentRelationships: true,
            subsidiaryRelationships: true,
          },
        },
      },
    });

    if (!group) {
      throw new Error(`Consolidation group ${consolidationGroupId} not found`);
    }

    // Get all member companies
    const members = await prisma.consolidationGroupMember.findMany({
      where: {
        consolidationGroupId,
        memberStatus: "active",
      },
      include: {
        company: {
          include: {
            parentRelationships: true,
            subsidiaryRelationships: true,
          },
        },
      },
    });

    const memberCompanies = members.map((member: any) => ({
      ...member.company,
      consolidationPercentage: member.consolidationPercentage,
      inclusionDate: member.inclusionDate,
    }));

    // Check if parent is already in members
    const parentAlreadyMember = memberCompanies.some(
      (c: any) => c.id === group.parentCompanyId
    );

    // Always include parent company (with 100% consolidation)
    if (parentAlreadyMember) {
      return memberCompanies;
    } else {
      return [
        {
          ...group.parentCompany,
          consolidationPercentage: 100.0,
          inclusionDate: group.createdAt,
        },
        ...memberCompanies,
      ];
    }
  }

  /**
   * Get exchange rates for the period
   */
  private async getExchangeRates(
    period: string,
    baseCurrency: string
  ): Promise<(ExchangeRateInfo & { rateType: string })[]> {
    // Build period filter
    const periodFilter = this.buildPeriodFilter(period);

    const rates = await prisma.globalExchangeRate.findMany({
      where: {
        ...periodFilter,
        isActive: true,
      },
    });

    return rates.map((rate: any) => ({
      fromCurrency: rate.fromCurrency,
      toCurrency: rate.toCurrency,
      rate: Number(rate.exchangeRate),
      period: rate.period,
      source: rate.rateSource,
      rateType: rate.rateType,
    }));
  }

  /**
   * Get financial data for companies in the period
   */
  private async getCompanyFinancials(
    companies: any[],
    period: string
  ): Promise<CompanyFinancials[]> {
    const financials: CompanyFinancials[] = [];

    for (const company of companies) {
      // Build date range for correct BS cumulative vs P&L period-only logic
      const { startDate, endDate } = this.parsePeriodDates(period);
      // Convert endDate to ISO string for the where clause (transactionDate is now stored as string)
      const endDateStr = `${endDate.getUTCFullYear()}-${String(endDate.getUTCMonth() + 1).padStart(2, "0")}-${String(endDate.getUTCDate()).padStart(2, "0")}`;

      // Get transactions up to period end (we'll filter P&L inside)
      const transactions = await prisma.financialTransaction.findMany({
        where: {
          companyId: company.id,
          transactionDate: { lte: endDateStr },
        },
        include: {
          lines: {
            include: {
              account: true,
            },
          },
        },
      });

      // Calculate financial totals
      const companyFinancials = this.calculateCompanyTotals(
        company,
        transactions,
        startDate,
        endDate
      );
      financials.push(companyFinancials);
    }

    return financials;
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

    // Quarterly format: "2023-Q1" - match months from Jan through end of that quarter (YTD)
    if (/^\d{4}-Q[1-4]$/.test(period)) {
      const [year, quarter] = period.split("-");
      const q = parseInt(quarter.substring(1), 10);
      const startMonth = 1; // YTD from January
      const endMonth = q * 3; // Q1=3, Q2=6, Q3=9, Q4=12

      // Match periods from January up to the end of the quarter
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

    // Monthly format: "2023-01" - match months from Jan..MM (YTD)
    if (/^\d{4}-\d{2}$/.test(period)) {
      const [year, monthStr] = period.split("-");
      const endMonth = parseInt(monthStr, 10);
      const monthPatterns = [];
      for (let m = 1; m <= endMonth; m++) {
        monthPatterns.push(`${year}-${m.toString().padStart(2, "0")}`);
      }
      return {
        period: {
          in: monthPatterns,
        },
      };
    }

    // Default: exact match
    return { period };
  }

  /**
   * Calculate totals for a single company
   */
  private calculateCompanyTotals(
    company: any,
    transactions: any[],
    periodStart: Date,
    periodEnd: Date
  ): CompanyFinancials {
    let revenue = 0,
      expenses = 0,
      assets = 0,
      liabilities = 0,
      equity = 0;

    transactions.forEach((transaction) => {
      transaction.lines.forEach((line: any) => {
        const debit = Number(line.debitAmountFunctional);
        const credit = Number(line.creditAmountFunctional);
        const netAmount = debit - credit;
        const tDate = DateUtils.toDate(transaction.transactionDate);

        // Normalize category
        const rawType = (line.account.accountType || '').toLowerCase();
        const fsc = (line.account.financialStatementCategory || '').toLowerCase();
        const category = fsc || rawType;

        if (category.includes('revenue') || rawType.includes('revenue') || rawType.includes('income')) {
          if (tDate >= periodStart && tDate <= periodEnd) {
            revenue += credit - debit; // credits increase revenue
          }
          return;
        }
        if (category.includes('expense') || rawType.includes('expense') || rawType.includes('cost') || rawType.includes('cogs')) {
          if (tDate >= periodStart && tDate <= periodEnd) {
            expenses += debit - credit; // debits increase expenses
          }
          return;
        }
        if (category.includes('asset')) {
          // BS cumulative up to period end
          assets += netAmount;
          return;
        }
        if (category.includes('liabilit')) {
          liabilities += credit - debit;
          return;
        }
        if (category.includes('equity') || rawType === 'retained earnings') {
          equity += credit - debit;
          return;
        }
      });
    });

    return {
      companyId: company.id,
      companyName: company.name,
      functionalCurrency: company.functionalCurrency,
      ownershipPercentage: company.consolidationPercentage || 100,
      financials: {
        revenue,
        expenses,
        netIncome: revenue - expenses,
        assets,
        liabilities,
        equity,
      },
      originalCurrency: {
        revenue,
        expenses,
        netIncome: revenue - expenses,
      },
      exchangeRate: 1.0, // Will be updated in currency translation
    };
  }

  /**
   * Apply currency translation
   * CRITICAL: Validates that required exchange rates exist before proceeding
   */
  private applyCurrencyTranslation(
    companyFinancials: CompanyFinancials[],
    exchangeRates: (ExchangeRateInfo & { rateType: string })[],
    baseCurrency: string
  ): CompanyFinancials[] {
    // STEP 1: Validate all required exchange rates exist
    const missingRates: string[] = [];

    for (const company of companyFinancials) {
      if (company.functionalCurrency === baseCurrency) {
        continue; // No translation needed
      }

      const pair = `${company.functionalCurrency}/${baseCurrency}`;

      // Check for closing rate
      const hasClosing = exchangeRates.some(
        (r) =>
          r.rateType === 'closing' &&
          ((r.fromCurrency === company.functionalCurrency && r.toCurrency === baseCurrency) ||
            (r.fromCurrency === baseCurrency && r.toCurrency === company.functionalCurrency))
      );

      // Check for average rate
      const hasAverage = exchangeRates.some(
        (r) =>
          r.rateType === 'average' &&
          ((r.fromCurrency === company.functionalCurrency && r.toCurrency === baseCurrency) ||
            (r.fromCurrency === baseCurrency && r.toCurrency === company.functionalCurrency))
      );

      if (!hasClosing) {
        missingRates.push(`${pair} (closing rate) for ${company.companyName}`);
      }
      if (!hasAverage) {
        missingRates.push(`${pair} (average rate) for ${company.companyName}`);
      }
    }

    // STEP 2: Throw error if any rates are missing
    if (missingRates.length > 0) {
      throw new Error(
        `Cannot consolidate: Missing exchange rates for consolidation:\n` +
        missingRates.map(r => `  - ${r}`).join('\n') +
        `\n\nPlease add these exchange rates via the Currency Management page before running consolidation.`
      );
    }

    // STEP 3: Apply translation (only if validation passed)
    return companyFinancials.map((company) => {
      if (company.functionalCurrency === baseCurrency) {
        return company; // No translation needed
      }

      // Find closing and average rates for this currency pair
      const closing = exchangeRates.find(
        (r) =>
          r.rateType === 'closing' &&
          ((r.fromCurrency === company.functionalCurrency && r.toCurrency === baseCurrency) ||
            (r.fromCurrency === baseCurrency && r.toCurrency === company.functionalCurrency))
      );
      const average = exchangeRates.find(
        (r) =>
          r.rateType === 'average' &&
          ((r.fromCurrency === company.functionalCurrency && r.toCurrency === baseCurrency) ||
            (r.fromCurrency === baseCurrency && r.toCurrency === company.functionalCurrency))
      );

      // Resolve rate (we know these exist because of validation above)
      const resolveRate = (rec: any | undefined) => {
        if (!rec) {
          throw new Error(`Exchange rate not found (should not happen after validation)`);
        }
        return rec.fromCurrency === company.functionalCurrency
          ? Number(rec.rate)
          : 1 / Number(rec.rate);
      };

      const closingRate = resolveRate(closing);
      const averageRate = resolveRate(average);

      return {
        ...company,
        exchangeRate: closingRate,
        financials: {
          // P&L by average rate, BS by closing rate (IFRS compliant)
          revenue: company.financials.revenue * averageRate,
          expenses: company.financials.expenses * averageRate,
          netIncome: company.financials.netIncome * averageRate,
          assets: company.financials.assets * closingRate,
          liabilities: company.financials.liabilities * closingRate,
          equity: company.financials.equity * closingRate,
        },
      };
    });
  }

  

  /**
   * Apply ownership percentages for partial ownership
   */
  private applyOwnershipPercentages(
    companyFinancials: CompanyFinancials[]
  ): CompanyFinancials[] {
    return companyFinancials.map((company) => ({
      ...company,
      financials: {
        revenue:
          company.financials.revenue * (company.ownershipPercentage / 100),
        expenses:
          company.financials.expenses * (company.ownershipPercentage / 100),
        netIncome:
          company.financials.netIncome * (company.ownershipPercentage / 100),
        assets: company.financials.assets * (company.ownershipPercentage / 100),
        liabilities:
          company.financials.liabilities * (company.ownershipPercentage / 100),
        equity: company.financials.equity * (company.ownershipPercentage / 100),
      },
    }));
  }

  /**
   * Create elimination entries for inter-company transactions
   */
  private async createEliminationEntries(
    companies: any[],
    period: string
  ): Promise<EliminationEntry[]> {
    const eliminations: EliminationEntry[] = [];

    // Build period filter
    const periodFilter = this.buildPeriodFilter(period);

    // Find inter-company transactions
    const intercompanyTransactions =
      await prisma.intercompanyTransaction.findMany({
        where: {
          ...periodFilter,
          eliminationRequired: true,
          eliminationStatus: "pending",
        },
        include: {
          companyA: true,
          companyB: true,
        },
      });

    intercompanyTransactions.forEach((transaction: any) => {
      eliminations.push({
        id: transaction.id,
        eliminationType: transaction.transactionType || "inter_company",
        companyA: transaction.companyA.name,
        companyB: transaction.companyB.name,
        description: `Elimination: ${transaction.companyA.name} <-> ${transaction.companyB.name}`,
        amount: Number(transaction.eliminationAmount) || 0,
        currency: transaction.eliminationCurrency || "USD",
      });
    });

    return eliminations;
  }

  /**
   * Calculate consolidated totals
   */
  private calculateConsolidatedTotals(
    companyFinancials: CompanyFinancials[],
    eliminationEntries: EliminationEntry[]
  ) {
    const totals = companyFinancials.reduce(
      (acc, company) => ({
        totalRevenue: acc.totalRevenue + company.financials.revenue,
        totalExpenses: acc.totalExpenses + company.financials.expenses,
        netIncome: acc.netIncome + company.financials.netIncome,
        totalAssets: acc.totalAssets + company.financials.assets,
        totalLiabilities: acc.totalLiabilities + company.financials.liabilities,
        totalEquity: acc.totalEquity + company.financials.equity,
      }),
      {
        totalRevenue: 0,
        totalExpenses: 0,
        netIncome: 0,
        totalAssets: 0,
        totalLiabilities: 0,
        totalEquity: 0,
      }
    );

    // Apply eliminations
    const totalEliminations = eliminationEntries.reduce(
      (sum, entry) => sum + entry.amount,
      0
    );

    return {
      ...totals,
      totalRevenue: totals.totalRevenue - totalEliminations,
      netIncome: totals.netIncome - totalEliminations,
    };
  }

  /**
   * Create or update consolidation period record
   */
  private async createConsolidationPeriodRecord(
    consolidationGroupId: string,
    period: string,
    consolidatedTotals: any
  ) {
    // Parse period to get start and end dates
    const { startDate, endDate } = this.parsePeriodDates(period);

    // Try to update existing record first
    const existingPeriod = await prisma.consolidationPeriod.findUnique({
      where: {
        consolidationGroupId_period: {
          consolidationGroupId,
          period,
        },
      },
    });

    if (existingPeriod) {
      // Update existing record
      return await prisma.consolidationPeriod.update({
        where: {
          consolidationGroupId_period: {
            consolidationGroupId,
            period,
          },
        },
        data: {
          periodStartDate: startDate,
          periodEndDate: endDate,
          consolidationStatus: "completed",
          totalCompanies: 1,
          companiesConsolidated: 1,
          consolidationCompletedAt: new Date(),
        },
      });
    } else {
      // Create new record
      return await prisma.consolidationPeriod.create({
        data: {
          consolidationGroupId,
          period,
          periodStartDate: startDate,
          periodEndDate: endDate,
          consolidationStatus: "completed",
          totalCompanies: 1,
          companiesConsolidated: 1,
          consolidationCompletedAt: new Date(),
        },
      });
    }
  }

  /**
   * Parse period string to get start and end dates
   * Supports formats: "2025-01" (monthly), "2025-Q1" (quarterly), "2025" (yearly)
   *
   * IMPORTANT: Returns the actual period dates, not YTD
   * - Monthly: First day to last day of the month
   * - Quarterly: First day to last day of the quarter
   * - Yearly: January 1 to December 31
   *
   * CRITICAL: Uses UTC dates to ensure strict year/month boundaries
   * regardless of server timezone. This prevents Dec 31 of previous year
   * from being included when selecting a new year.
   *
   * This enables proper period-based P&L reporting (e.g., Q2 only, not YTD)
   * Balance sheet accounts use cumulative logic separately (lte: endDate)
   */
  private parsePeriodDates(period: string): {
    startDate: Date;
    endDate: Date;
  } {
    // Yearly format: "2025" - STRICT year boundaries
    if (/^\d{4}$/.test(period)) {
      const year = parseInt(period, 10);
      return {
        startDate: new Date(Date.UTC(year, 0, 1)), // January 1st UTC
        endDate: new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999)), // December 31st 23:59:59.999 UTC
      };
    }

    // Quarterly format: "2025-Q1", "2025-Q2", etc.
    if (/^\d{4}-Q[1-4]$/.test(period)) {
      const [yearStr, quarter] = period.split("-");
      const year = parseInt(yearStr, 10);
      const q = parseInt(quarter.substring(1), 10);

      // Quarter-only: from first day of quarter to last day of quarter
      const startMonth = (q - 1) * 3; // Q1=0(Jan), Q2=3(Apr), Q3=6(Jul), Q4=9(Oct)
      const endMonth = q * 3 - 1; // Q1=2(Mar), Q2=5(Jun), Q3=8(Sep), Q4=11(Dec)
      const endDate = new Date(Date.UTC(year, endMonth + 1, 0, 23, 59, 59, 999)); // Last day of end month UTC

      return {
        startDate: new Date(Date.UTC(year, startMonth, 1)), // First day of quarter UTC
        endDate,
      };
    }

    // Monthly format: "2025-01", "2025-12", etc.
    if (/^\d{4}-\d{2}$/.test(period)) {
      const [yearStr, monthStr] = period.split("-");
      const year = parseInt(yearStr, 10);
      const month = parseInt(monthStr, 10) - 1; // 0-indexed

      // Month-only: from first day to last day of the selected month
      const endDate = new Date(Date.UTC(year, month + 1, 0, 23, 59, 59, 999)); // Last day of month UTC

      return {
        startDate: new Date(Date.UTC(year, month, 1)), // First day of month UTC
        endDate,
      };
    }

    // Default fallback (should not happen with valid input)
    log.warn({ period }, "Unknown period format, using current date");
    const now = new Date();
    return {
      startDate: now,
      endDate: now,
    };
  }
}
 
