/**
 * NotesToFinancialsService
 *
 * Responsible for: Generating detailed supporting note schedules for each balance sheet category (IFRS disclosure notes)
 * NOT responsible for: Balance sheet totals or section structure — delegates to DimensionalBSService for BS data
 *
 * Key functions:
 *   - generateNotesToFinancials: Produces numbered note sections with account breakdowns, PPE schedules, and narratives
 *
 * Dependencies: DimensionalBSService, config/database (Prisma client)
 *
 * Notes: Note numbering is assigned dynamically based on the categories present in the data. PPE movement
 *        schedules include cost/depreciation roll-forwards. Each note includes an auto-generated narrative.
 */
import prisma from "../../config/database";
import { loggers } from '../../utils/logger';

const log = loggers.service;
import { DimensionalBSService } from "./DimensionalBSService";

/**
 * Account detail within a note
 */
interface NoteAccountDetail {
  accountCode: string;
  accountName: string;
  currentBalance: number;
  comparativeBalance?: number;
  variance?: number;
}

/**
 * PPE sub-category (e.g., Computers, Furniture)
 */
interface PPESubCategory {
  name: string;
  costOpening: number;
  costAdditions: number;
  costClosing: number;
  depOpening: number;
  depCharge: number;
  depClosing: number;
  nbvCurrent: number;
  nbvComparative: number;
}

/**
 * PPE Movement Schedule
 */
export interface PPEMovementSchedule {
  subCategories: PPESubCategory[];
  totalCostOpening: number;
  totalCostAdditions: number;
  totalCostClosing: number;
  totalDepOpening: number;
  totalDepCharge: number;
  totalDepClosing: number;
  totalNbvCurrent: number;
  totalNbvComparative: number;
  depreciationNarrative: string;
}

/**
 * A single note section
 */
interface NoteSection {
  noteNumber: number;
  title: string;
  sectionType: "Assets" | "Liabilities" | "Equity";
  subsection?: "Current" | "Non-Current";
  narrative: string;
  accounts: NoteAccountDetail[];
  currentTotal: number;
  comparativeTotal?: number;
  variance?: number;
  noteType?: "standard" | "movement-schedule";
  movementSchedule?: PPEMovementSchedule;
}

/**
 * Complete notes report
 */
export interface NotesToFinancialsReport {
  reportTitle: string;
  asAtDate: string;
  comparativeDate?: string;
  currency: string;
  consolidationGroupName?: string;
  companyName?: string;
  notes: NoteSection[];
  generatedAt: string;
}

/**
 * Note definition with category mapping
 */
interface NoteDefinition {
  title: string;
  sectionType: "Assets" | "Liabilities" | "Equity";
  subsection?: "Current" | "Non-Current";
  accountType?: "Assets" | "Liabilities" | "Equity";
  balanceSheetCategory?: string;
  narrative: string;
  isComputed?: boolean; // For computed equity items like RE, Net Income, CTA
  isPPE?: boolean; // For PPE movement schedule note
}

/**
 * Standard note definitions aligned with IFRS/IAS 1
 */
const NOTE_DEFINITIONS: NoteDefinition[] = [
  // ASSETS - Current
  {
    title: "Cash and Cash Equivalents",
    sectionType: "Assets",
    subsection: "Current",
    accountType: "Assets",
    balanceSheetCategory: "Cash and Cash Equivalents",
    narrative:
      "Cash and cash equivalents comprise cash on hand, demand deposits, and short-term highly liquid investments readily convertible to known amounts of cash and subject to insignificant risk of changes in value.",
  },
  {
    title: "Trade Receivables",
    sectionType: "Assets",
    subsection: "Current",
    accountType: "Assets",
    balanceSheetCategory: "Trade Receivables",
    narrative:
      "Trade receivables are amounts due from customers for goods sold or services performed in the ordinary course of business. They are generally due for settlement within 30 to 90 days and are therefore classified as current.",
  },
  {
    title: "Other Receivables",
    sectionType: "Assets",
    subsection: "Current",
    accountType: "Assets",
    balanceSheetCategory: "Other Receivables",
    narrative:
      "Other receivables include advances to employees, tax receivables, and other non-trade amounts due to the entity.",
  },
  {
    title: "Inventory",
    sectionType: "Assets",
    subsection: "Current",
    accountType: "Assets",
    balanceSheetCategory: "Inventory",
    narrative:
      "Inventories are stated at the lower of cost and net realizable value. Cost is determined using the weighted average method. Net realizable value is the estimated selling price in the ordinary course of business, less the estimated costs of completion and selling expenses.",
  },
  {
    title: "Prepaid Expenses",
    sectionType: "Assets",
    subsection: "Current",
    accountType: "Assets",
    balanceSheetCategory: "Prepaid Expenses",
    narrative:
      "Prepaid expenses represent payments made in advance for goods or services to be received in subsequent periods, including prepaid insurance, rent, and subscriptions.",
  },
  {
    title: "Other Current Assets",
    sectionType: "Assets",
    subsection: "Current",
    accountType: "Assets",
    balanceSheetCategory: "Other Current Assets",
    narrative:
      "Other current assets include miscellaneous assets expected to be realized within one year that do not fall into standard current asset categories.",
  },

  // ASSETS - Non-Current
  {
    title: "Property, Plant and Equipment",
    sectionType: "Assets",
    subsection: "Non-Current",
    accountType: "Assets",
    balanceSheetCategory: "Property, Plant and Equipment",
    narrative:
      "Property, plant and equipment are stated at historical cost less accumulated depreciation and any impairment losses. Historical cost includes expenditure directly attributable to the acquisition of the items. Depreciation is calculated using the straight-line method over the estimated useful lives of the assets.",
    isPPE: true,
  },
  {
    title: "Intangible Assets",
    sectionType: "Assets",
    subsection: "Non-Current",
    accountType: "Assets",
    balanceSheetCategory: "Intangible Assets",
    narrative:
      "Intangible assets include patents, trademarks, software, and other identifiable non-monetary assets without physical substance. They are stated at cost less accumulated amortization and impairment losses.",
  },
  {
    title: "Goodwill",
    sectionType: "Assets",
    subsection: "Non-Current",
    accountType: "Assets",
    balanceSheetCategory: "Goodwill",
    narrative:
      "Goodwill represents the excess of the cost of an acquisition over the fair value of the identifiable net assets acquired. Goodwill is not amortized but is tested annually for impairment.",
  },
  {
    title: "Long-term Investments",
    sectionType: "Assets",
    subsection: "Non-Current",
    accountType: "Assets",
    balanceSheetCategory: "Long-term Investments",
    narrative:
      "Long-term investments include investments in equity and debt securities that the entity intends to hold for more than one year, as well as investments in associates and joint ventures.",
  },
  {
    title: "Deferred Tax Assets",
    sectionType: "Assets",
    subsection: "Non-Current",
    accountType: "Assets",
    balanceSheetCategory: "Deferred Tax Assets",
    narrative:
      "Deferred tax assets are recognized for deductible temporary differences and unused tax losses to the extent that it is probable that taxable profit will be available against which the deductible temporary differences and tax losses can be utilized.",
  },
  {
    title: "Other Non-Current Assets",
    sectionType: "Assets",
    subsection: "Non-Current",
    accountType: "Assets",
    balanceSheetCategory: "Other Non-Current Assets",
    narrative:
      "Other non-current assets include long-term deposits, long-term prepayments, and other assets not expected to be realized within one year.",
  },

  // LIABILITIES - Current
  {
    title: "Trade Payables",
    sectionType: "Liabilities",
    subsection: "Current",
    accountType: "Liabilities",
    balanceSheetCategory: "Trade Payables",
    narrative:
      "Trade payables are obligations to pay for goods or services that have been acquired in the ordinary course of business from suppliers. They are generally due for settlement within 30 to 90 days.",
  },
  {
    title: "Accrued Liabilities",
    sectionType: "Liabilities",
    subsection: "Current",
    accountType: "Liabilities",
    balanceSheetCategory: "Accrued Liabilities",
    narrative:
      "Accrued liabilities represent expenses that have been incurred but not yet paid, including accrued wages, interest, and other operating expenses.",
  },
  {
    title: "Short-term Borrowings",
    sectionType: "Liabilities",
    subsection: "Current",
    accountType: "Liabilities",
    balanceSheetCategory: "Short-term Borrowings",
    narrative:
      "Short-term borrowings include bank overdrafts, lines of credit, and other financing arrangements that are due within one year.",
  },
  {
    title: "Current Portion of Long-term Debt",
    sectionType: "Liabilities",
    subsection: "Current",
    accountType: "Liabilities",
    balanceSheetCategory: "Current Portion of Long-term Debt",
    narrative:
      "The current portion of long-term debt represents the principal amounts of long-term borrowings that are due within one year.",
  },
  {
    title: "Deferred Revenue",
    sectionType: "Liabilities",
    subsection: "Current",
    accountType: "Liabilities",
    balanceSheetCategory: "Deferred Revenue",
    narrative:
      "Deferred revenue represents amounts received from customers for goods or services to be delivered in future periods. Where accounts receivable carry a credit balance, the amount is reclassified as deferred revenue in the statement of financial position.",
    isComputed: true,
  },
  {
    title: "Tax Payable",
    sectionType: "Liabilities",
    subsection: "Current",
    accountType: "Liabilities",
    balanceSheetCategory: "Tax Payable",
    narrative:
      "Tax payable represents income taxes and other taxes currently due to tax authorities.",
  },
  {
    title: "Other Current Liabilities",
    sectionType: "Liabilities",
    subsection: "Current",
    accountType: "Liabilities",
    balanceSheetCategory: "Other Current Liabilities",
    narrative:
      "Other current liabilities include miscellaneous obligations due within one year that do not fall into standard current liability categories.",
  },

  // LIABILITIES - Non-Current
  {
    title: "Long-term Debt",
    sectionType: "Liabilities",
    subsection: "Non-Current",
    accountType: "Liabilities",
    balanceSheetCategory: "Long-term Debt",
    narrative:
      "Long-term debt includes bank loans, bonds payable, and other financing arrangements with maturities greater than one year. These are initially recognized at fair value net of transaction costs and subsequently measured at amortized cost.",
  },
  {
    title: "Long-term Provisions",
    sectionType: "Liabilities",
    subsection: "Non-Current",
    accountType: "Liabilities",
    balanceSheetCategory: "Long-term Provisions",
    narrative:
      "Long-term provisions are recognized when there is a present obligation as a result of past events, it is probable that an outflow of resources will be required, and the amount can be reliably estimated.",
  },
  {
    title: "Deferred Tax Liabilities",
    sectionType: "Liabilities",
    subsection: "Non-Current",
    accountType: "Liabilities",
    balanceSheetCategory: "Deferred Tax Liabilities",
    narrative:
      "Deferred tax liabilities are recognized for taxable temporary differences arising from differences between the carrying amounts of assets and liabilities and their tax bases.",
  },
  {
    title: "Other Non-Current Liabilities",
    sectionType: "Liabilities",
    subsection: "Non-Current",
    accountType: "Liabilities",
    balanceSheetCategory: "Other Non-Current Liabilities",
    narrative:
      "Other non-current liabilities include long-term obligations not classified elsewhere.",
  },

  // EQUITY
  {
    title: "Share Capital",
    sectionType: "Equity",
    accountType: "Equity",
    balanceSheetCategory: "Share Capital",
    narrative:
      "Share capital represents the nominal value of shares that have been issued. The entity has one class of ordinary shares which carry no right to fixed income.",
  },
  {
    title: "Share Premium",
    sectionType: "Equity",
    accountType: "Equity",
    balanceSheetCategory: "Share Premium",
    narrative:
      "Share premium represents the excess received over the nominal value of shares issued. This amount is not distributable as dividends and forms part of shareholders' equity.",
  },
  {
    title: "Retained Earnings",
    sectionType: "Equity",
    accountType: "Equity",
    balanceSheetCategory: "Retained Earnings",
    narrative:
      "Retained earnings represent cumulative profits of the entity or group, net of dividends paid to shareholders. This includes prior year accumulated earnings carried forward.",
  },
  {
    title: "Net Income for the Period",
    sectionType: "Equity",
    accountType: "Equity",
    balanceSheetCategory: "Net Income for the Period",
    narrative:
      "Net income for the period represents the profit or loss attributable to equity holders for the current reporting period. This is computed as total revenues less total expenses.",
    isComputed: true,
  },
  {
    title: "Other Reserves",
    sectionType: "Equity",
    accountType: "Equity",
    balanceSheetCategory: "Other Reserves",
    narrative:
      "Other reserves include statutory reserves, capital reserves, and other equity components as required by law or accounting standards.",
  },
  {
    title: "Accumulated Translation Adjustment",
    sectionType: "Equity",
    accountType: "Equity",
    balanceSheetCategory: "Accumulated Translation Adjustment",
    narrative:
      "Accumulated translation adjustment (FCTA) represents cumulative exchange differences arising from translating the financial statements of foreign operations into the group's presentation currency. This reserve accumulates period-over-period translation effects.",
    isComputed: true,
  },
  {
    title: "Translation Adjustment - Current Period",
    sectionType: "Equity",
    accountType: "Equity",
    balanceSheetCategory: "Translation Adjustment - Current Period",
    narrative:
      "Translation adjustment for the current period represents the exchange differences arising from translating foreign operations during the reporting period. This movement is recognized in other comprehensive income.",
    isComputed: true,
  },
];

/**
 * Notes to the Financial Statements Service
 */
export class NotesToFinancialsService {
  private dimensionalBSService: DimensionalBSService;

  constructor() {
    this.dimensionalBSService = new DimensionalBSService();
  }

  /**
   * Generate Notes to Financial Statements report
   */
  async generateNotesToFinancials(request: {
    consolidationGroupId?: string;
    companyId?: string;
    periodEnd: string;
    comparativePeriodEnd?: string;
    includeZeroBalances?: boolean;
  }): Promise<NotesToFinancialsReport> {
    log.info({ period: request.periodEnd, comparativePeriod: request.comparativePeriodEnd, consolidationGroupId: request.consolidationGroupId, companyId: request.companyId }, 'Notes to Financial Statements generation started');

    const notes: NoteSection[] = [];
    let noteNumber = 1;

    // Get group/company name and currency
    let entityName = "";
    let currency = "USD";

    if (request.consolidationGroupId) {
      const group = await prisma.consolidationGroup.findUnique({
        where: { id: request.consolidationGroupId },
      });
      if (group) {
        entityName = group.groupName;
        currency = group.consolidationCurrency;
      }
    } else if (request.companyId) {
      const company = await prisma.company.findUnique({
        where: { id: request.companyId },
      });
      if (company) {
        entityName = company.name;
        currency = company.functionalCurrency;
      }
    }

    // Get the full dimensional BS report for computed equity items
    log.debug('Generating Dimensional BS for computed equity items');
    const dimensionalBS = await this.dimensionalBSService.generateDimensionalBS({
      consolidationGroupId: request.consolidationGroupId,
      companyId: request.companyId,
      periodEnd: request.periodEnd,
      comparativePeriodEnd: request.comparativePeriodEnd,
    });

    // Process each note definition
    for (const noteDef of NOTE_DEFINITIONS) {
      log.debug({ noteNumber, title: noteDef.title }, 'Processing note');

      try {
        let accounts: NoteAccountDetail[] = [];
        let currentTotal = 0;
        let comparativeTotal: number | undefined;
        let movementSchedule: PPEMovementSchedule | undefined;

        // PPE note gets special movement schedule treatment
        if (noteDef.isPPE) {
          // Generate the movement schedule
          movementSchedule = await this.generatePPEMovementSchedule(request, currency);

          // Also get standard accounts for backward compatibility
          const categoryAccounts = await this.dimensionalBSService.getAccountsByCategory(
            {
              consolidationGroupId: request.consolidationGroupId,
              companyId: request.companyId,
              periodEnd: request.periodEnd,
              comparativePeriodEnd: request.comparativePeriodEnd,
            },
            noteDef.accountType as "Assets" | "Liabilities",
            noteDef.balanceSheetCategory!
          );

          accounts = categoryAccounts.map((acc) => ({
            accountCode: acc.accountCode,
            accountName: acc.accountName,
            currentBalance: acc.currentBalance,
            comparativeBalance: acc.comparativeBalance,
            variance: acc.variance,
          }));

          // Use NBV totals from movement schedule as the note totals
          currentTotal = movementSchedule.totalNbvCurrent;
          comparativeTotal = request.comparativePeriodEnd
            ? movementSchedule.totalNbvComparative
            : undefined;
        } else if (noteDef.accountType === "Assets" || noteDef.accountType === "Liabilities") {
          if (noteDef.isComputed) {
            // For computed liability/asset notes (e.g., Deferred Revenue reclassified from A/R),
            // extract from the dimensional BS report data rather than querying DB accounts
            const sectionsToSearch = [
              dimensionalBS.sections.currentAssets,
              dimensionalBS.sections.nonCurrentAssets,
              dimensionalBS.sections.currentLiabilities,
              dimensionalBS.sections.nonCurrentLiabilities,
            ];

            for (const section of sectionsToSearch) {
              const matchingItem = section.lineItems.find(
                (item: any) => item.categoryValue === noteDef.balanceSheetCategory
              );
              if (matchingItem) {
                accounts = [{
                  accountCode: "COMPUTED",
                  accountName: noteDef.title,
                  currentBalance: matchingItem.currentAmount || 0,
                  comparativeBalance: matchingItem.comparativeAmount,
                  variance: matchingItem.comparativeAmount !== undefined
                    ? (matchingItem.currentAmount || 0) - matchingItem.comparativeAmount
                    : undefined,
                }];
                currentTotal = matchingItem.currentAmount || 0;
                comparativeTotal = matchingItem.comparativeAmount;
                break;
              }
            }
          } else {
            // For Assets and Liabilities, use the standard method
            const categoryAccounts = await this.dimensionalBSService.getAccountsByCategory(
              {
                consolidationGroupId: request.consolidationGroupId,
                companyId: request.companyId,
                periodEnd: request.periodEnd,
                comparativePeriodEnd: request.comparativePeriodEnd,
              },
              noteDef.accountType,
              noteDef.balanceSheetCategory!
            );

            accounts = categoryAccounts.map((acc) => ({
              accountCode: acc.accountCode,
              accountName: acc.accountName,
              currentBalance: acc.currentBalance,
              comparativeBalance: acc.comparativeBalance,
              variance: acc.variance,
            }));

            currentTotal = accounts.reduce((sum, acc) => sum + acc.currentBalance, 0);
            comparativeTotal = request.comparativePeriodEnd
              ? accounts.reduce((sum, acc) => sum + (acc.comparativeBalance || 0), 0)
              : undefined;
          }
        } else if (noteDef.accountType === "Equity") {
          // For computed equity items, extract from the dimensional BS report
          if (noteDef.isComputed) {
            // Find the matching line item in the equity section
            const equitySection = dimensionalBS.sections.equity;
            const matchingItem = equitySection.lineItems.find(
              (item: any) => item.categoryValue === noteDef.balanceSheetCategory
            );

            if (matchingItem) {
              // Create a single summary account entry
              accounts = [{
                accountCode: "COMPUTED",
                accountName: noteDef.title,
                currentBalance: matchingItem.currentAmount || 0,
                comparativeBalance: matchingItem.comparativeAmount,
                variance: matchingItem.comparativeAmount !== undefined
                  ? (matchingItem.currentAmount || 0) - matchingItem.comparativeAmount
                  : undefined,
              }];
              currentTotal = matchingItem.currentAmount || 0;
              comparativeTotal = matchingItem.comparativeAmount;
            }
          } else {
            // For regular equity accounts, fetch accounts directly
            accounts = await this.getEquityAccountsByCategory(
              request,
              noteDef.balanceSheetCategory!
            );

            currentTotal = accounts.reduce((sum, acc) => sum + acc.currentBalance, 0);
            comparativeTotal = request.comparativePeriodEnd
              ? accounts.reduce((sum, acc) => sum + (acc.comparativeBalance || 0), 0)
              : undefined;
          }
        }

        const variance =
          comparativeTotal !== undefined
            ? currentTotal - comparativeTotal
            : undefined;

        // Skip zero balance notes unless requested
        if (
          !request.includeZeroBalances &&
          Math.abs(currentTotal) < 0.01 &&
          (comparativeTotal === undefined || Math.abs(comparativeTotal) < 0.01)
        ) {
          log.debug({ title: noteDef.title }, 'Skipping note - zero balances');
          continue;
        }

        // Build note section
        const noteSection: NoteSection = {
          noteNumber,
          title: noteDef.title,
          sectionType: noteDef.sectionType,
          subsection: noteDef.subsection,
          narrative: noteDef.narrative,
          accounts,
          currentTotal,
          comparativeTotal,
          variance,
          noteType: noteDef.isPPE ? "movement-schedule" : "standard",
          movementSchedule,
        };

        notes.push(noteSection);
        noteNumber++;

        log.debug({ accountCount: accounts.length, currentTotal }, 'Note added');
      } catch (error: any) {
        log.error({ error: error.message, title: noteDef.title }, 'Error processing note');
      }
    }

    // Format period for display - use last day of month for balance sheet
    const formatPeriod = (period: string): string => {
      const [year, month] = period.split("-");
      // Day 0 of next month = last day of current month
      const lastDayOfMonth = new Date(parseInt(year), parseInt(month), 0);
      return lastDayOfMonth.toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      });
    };

    const report: NotesToFinancialsReport = {
      reportTitle: "NOTES TO THE FINANCIAL STATEMENTS",
      asAtDate: formatPeriod(request.periodEnd),
      comparativeDate: request.comparativePeriodEnd
        ? formatPeriod(request.comparativePeriodEnd)
        : undefined,
      currency,
      consolidationGroupName: request.consolidationGroupId
        ? entityName
        : undefined,
      companyName: request.companyId ? entityName : undefined,
      notes,
      generatedAt: new Date().toISOString(),
    };

    log.info({ noteCount: notes.length }, 'Notes to Financial Statements generation complete');

    return report;
  }

  /**
   * Generate PPE Movement Schedule
   * Splits PPE accounts into cost vs accumulated depreciation using normalBalance,
   * then calculates movements between comparative (opening) and current (closing) periods.
   * Handles FX translation for consolidation groups with multi-currency companies.
   */
  private async generatePPEMovementSchedule(
    request: {
      consolidationGroupId?: string;
      companyId?: string;
      periodEnd: string;
      comparativePeriodEnd?: string;
    },
    consolidationCurrency: string
  ): Promise<PPEMovementSchedule> {
    log.debug('Generating PPE Movement Schedule');

    // Uses shared prisma instance from config/database (ADR-002)

    // Intercompany accounts should only be excluded for consolidated reports,
    // not for single-entity reports where they represent real external balances
    const isConsolidated = !!request.consolidationGroupId;
    const intercompanyFilter = isConsolidated ? `AND a."isIntercompany" = false` : '';

    // Helper to get period end date
      const getPeriodEndDate = (period: string): string => {
        const [year, month] = period.split("-");
        return `${period}-${new Date(parseInt(year), parseInt(month), 0).getDate()}`;
      };

      const periodEndDate = getPeriodEndDate(request.periodEnd);
      const comparativePeriodEndDate = request.comparativePeriodEnd
        ? getPeriodEndDate(request.comparativePeriodEnd)
        : null;

      // Build list of companies with their functional currencies
      interface CompanyInfo {
        id: string;
        functionalCurrency: string;
      }
      const companies: CompanyInfo[] = [];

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
          companies.push({
            id: group.parentCompany.id,
            functionalCurrency: group.parentCompany.functionalCurrency,
          });
          for (const m of group.members) {
            companies.push({
              id: m.company.id,
              functionalCurrency: m.company.functionalCurrency,
            });
          }
        }
      } else if (request.companyId) {
        const company = await prisma.company.findUnique({
          where: { id: request.companyId },
        });
        if (company) {
          companies.push({
            id: company.id,
            functionalCurrency: company.functionalCurrency,
          });
        }
      }

      if (companies.length === 0) {
        return this.emptyPPESchedule();
      }

      // Get exchange rates for FX translation (closing rates for balance sheet items)
      const getExchangeRates = async (period: string) => {
        let queryPeriod = period;
        if (/^\d{4}$/.test(period)) {
          queryPeriod = `${period}-12`;
        } else if (/^\d{4}-Q[1-4]$/.test(period)) {
          const [year, qStr] = period.split("-");
          const quarter = parseInt(qStr.substring(1));
          queryPeriod = `${year}-${(quarter * 3).toString().padStart(2, "0")}`;
        }
        return prisma.globalExchangeRate.findMany({
          where: {
            period: queryPeriod,
            rateType: "closing",
            isActive: true,
            OR: [
              { fromCurrency: consolidationCurrency },
              { toCurrency: consolidationCurrency },
            ],
          },
        });
      };

      const closingRates = await getExchangeRates(request.periodEnd);
      const comparativeClosingRates = request.comparativePeriodEnd
        ? await getExchangeRates(request.comparativePeriodEnd)
        : [];

      // FX translation helper
      const translateAmount = (
        debit: number,
        credit: number,
        fromCurrency: string,
        rates: any[]
      ): { debit: number; credit: number } => {
        if (fromCurrency === consolidationCurrency) {
          return { debit, credit };
        }
        const rate = rates.find(
          (r: any) =>
            r.rateType === "closing" &&
            ((r.fromCurrency === fromCurrency && r.toCurrency === consolidationCurrency) ||
              (r.fromCurrency === consolidationCurrency && r.toCurrency === fromCurrency))
        );
        if (!rate) {
          log.warn({ fromCurrency, toCurrency: consolidationCurrency }, 'Missing closing rate, using 1.0');
          return { debit, credit };
        }
        const fx = rate.fromCurrency === fromCurrency
          ? Number(rate.exchangeRate)
          : 1 / Number(rate.exchangeRate);
        return { debit: debit * fx, credit: credit * fx };
      };

      // Accumulator: accountCode -> { normalBalance, currentDebit, currentCredit, compDebit, compCredit }
      interface PPERawAccount {
        accountCode: string;
        accountName: string;
        normalBalance: string;
        currentDebit: number;
        currentCredit: number;
        comparativeDebit: number;
        comparativeCredit: number;
      }

      const accountMap = new Map<string, PPERawAccount>();

      // Query each company and translate to consolidation currency
      for (const company of companies) {
        // Current period
        const currentQuery = `
          SELECT
            a."accountCode",
            a."accountName",
            a."normalBalance",
            SUM(COALESCE(tl."debitAmountFunctional", 0))::TEXT as total_debit,
            SUM(COALESCE(tl."creditAmountFunctional", 0))::TEXT as total_credit
          FROM accounts a
          JOIN transaction_lines tl ON tl."accountId" = a.id
          JOIN financial_transactions ft ON tl."transactionId" = ft.id
          WHERE ft."companyId" = '${company.id}'
            AND ft."transactionDate" <= '${periodEndDate}'
            AND ft."isPosted" = true
            AND ft."status" = 'POSTED'
            AND a."accountType" IN ('Assets', 'Asset')
            ${intercompanyFilter}
            AND a."balanceSheetCategory" IN ('Property, Plant and Equipment', 'Property Plant and Equipment')
          GROUP BY a."accountCode", a."accountName", a."normalBalance"
        `;

        const currentResults: Array<{
          accountCode: string;
          accountName: string;
          normalBalance: string;
          total_debit: string;
          total_credit: string;
        }> = await prisma.$queryRawUnsafe(currentQuery);

        for (const row of currentResults) {
          const rawDebit = parseFloat(row.total_debit) || 0;
          const rawCredit = parseFloat(row.total_credit) || 0;
          const translated = translateAmount(rawDebit, rawCredit, company.functionalCurrency, closingRates);

          const existing = accountMap.get(row.accountCode);
          if (existing) {
            existing.currentDebit += translated.debit;
            existing.currentCredit += translated.credit;
          } else {
            accountMap.set(row.accountCode, {
              accountCode: row.accountCode,
              accountName: row.accountName,
              normalBalance: row.normalBalance,
              currentDebit: translated.debit,
              currentCredit: translated.credit,
              comparativeDebit: 0,
              comparativeCredit: 0,
            });
          }
        }

        // Comparative period
        if (comparativePeriodEndDate) {
          const comparativeQuery = `
            SELECT
              a."accountCode",
              a."accountName",
              a."normalBalance",
              SUM(COALESCE(tl."debitAmountFunctional", 0))::TEXT as total_debit,
              SUM(COALESCE(tl."creditAmountFunctional", 0))::TEXT as total_credit
            FROM accounts a
            JOIN transaction_lines tl ON tl."accountId" = a.id
            JOIN financial_transactions ft ON tl."transactionId" = ft.id
            WHERE ft."companyId" = '${company.id}'
              AND ft."transactionDate" <= '${comparativePeriodEndDate}'
              AND ft."isPosted" = true
              AND ft."status" = 'POSTED'
              AND a."accountType" IN ('Assets', 'Asset')
              ${intercompanyFilter}
              AND a."balanceSheetCategory" IN ('Property, Plant and Equipment', 'Property Plant and Equipment')
            GROUP BY a."accountCode", a."accountName", a."normalBalance"
          `;

          const comparativeResults: Array<{
            accountCode: string;
            accountName: string;
            normalBalance: string;
            total_debit: string;
            total_credit: string;
          }> = await prisma.$queryRawUnsafe(comparativeQuery);

          for (const row of comparativeResults) {
            const rawDebit = parseFloat(row.total_debit) || 0;
            const rawCredit = parseFloat(row.total_credit) || 0;
            const translated = translateAmount(rawDebit, rawCredit, company.functionalCurrency, comparativeClosingRates);

            const existing = accountMap.get(row.accountCode);
            if (existing) {
              existing.comparativeDebit += translated.debit;
              existing.comparativeCredit += translated.credit;
            } else {
              accountMap.set(row.accountCode, {
                accountCode: row.accountCode,
                accountName: row.accountName,
                normalBalance: row.normalBalance,
                currentDebit: 0,
                currentCredit: 0,
                comparativeDebit: translated.debit,
                comparativeCredit: translated.credit,
              });
            }
          }
        }
      }

      log.debug({ accountCount: accountMap.size }, 'Total PPE accounts found (consolidated)');

      // Detect accumulated depreciation accounts by name pattern
      // (can't rely on normalBalance since DB often stores "debit" for all Asset-type accounts)
      const isAccumDepAccount = (name: string): boolean => {
        return /^accum(?:ulated)?\s*dep(?:reciation|\.?)?/i.test(name) ||
          /^a\/d\s/i.test(name) ||
          /^dep(?:reciation|\.?)?\s*[-–—:]/i.test(name) ||
          /^prov(?:ision)?\s+(?:for\s+)?dep(?:reciation|\.?)?/i.test(name);
      };

      // Calculate net balances and separate cost vs accum dep
      interface PPEAccountData {
        accountCode: string;
        accountName: string;
        normalBalance: string;
        currentBalance: number;
        comparativeBalance: number;
      }

      const costAccounts: PPEAccountData[] = [];
      const depAccounts: PPEAccountData[] = [];

      for (const [, raw] of accountMap) {
        const isDep = isAccumDepAccount(raw.accountName);

        // For accum dep accounts: balance should be positive (credit - debit),
        // regardless of what normalBalance says in DB.
        // For cost accounts: balance = debit - credit (positive for normal assets).
        let currentBalance: number;
        let comparativeBalance: number;

        if (isDep) {
          // Accum dep is a contra-asset: credits > debits, we want positive depreciation amounts
          currentBalance = raw.currentCredit - raw.currentDebit;
          comparativeBalance = raw.comparativeCredit - raw.comparativeDebit;
        } else {
          // Cost accounts: normal debit balance
          currentBalance = raw.currentDebit - raw.currentCredit;
          comparativeBalance = raw.comparativeDebit - raw.comparativeCredit;
        }

        const acc: PPEAccountData = {
          accountCode: raw.accountCode,
          accountName: raw.accountName,
          normalBalance: raw.normalBalance,
          currentBalance,
          comparativeBalance,
        };

        if (isDep) {
          depAccounts.push(acc);
        } else {
          costAccounts.push(acc);
        }
      }

      log.debug({ costAccounts: costAccounts.length, depreciationAccounts: depAccounts.length }, 'PPE account classification');

      // Strip common prefixes from accum dep account names to extract the asset type
      // Handles formats like: "Accumulated Depreciation Computers", "Accum Dep - Furniture",
      // "A/D - Office Equipment", "Depreciation - Vehicles"
      const stripDepPrefix = (name: string): string => {
        const prefixes = [
          /^accum(?:ulated)?\s*dep(?:reciation|\.?)?\s*[-–—:]?\s*/i,
          /^a\/d\s*[-–—:]?\s*/i,
          /^dep(?:reciation|\.?)?\s*[-–—:]\s*/i,
          /^prov(?:ision)?\s+(?:for\s+)?dep(?:reciation|\.?)?\s*[-–—:]?\s*/i,
        ];
        for (const prefix of prefixes) {
          const stripped = name.replace(prefix, "").trim();
          if (stripped !== name && stripped.length > 0) return stripped;
        }
        return name;
      };

      // Build sub-categories by matching cost accounts to their depreciation accounts
      const subCategories: PPESubCategory[] = [];

      // Create a lookup of stripped dep names -> dep account data (may have multiple)
      const depByStrippedName = new Map<string, PPEAccountData[]>();
      for (const dep of depAccounts) {
        const stripped = stripDepPrefix(dep.accountName).toLowerCase();
        const existing = depByStrippedName.get(stripped) || [];
        existing.push(dep);
        depByStrippedName.set(stripped, existing);
      }

      const matchedDepCodes = new Set<string>();

      for (const cost of costAccounts) {
        const costNameLower = cost.accountName.toLowerCase();

        // Try to find a matching depreciation account
        let matchedDeps: PPEAccountData[] = [];
        const depMatch = depByStrippedName.get(costNameLower);
        if (depMatch) {
          matchedDeps = depMatch;
          depMatch.forEach(d => matchedDepCodes.add(d.accountCode));
        }

        // Sum depreciation for this sub-category
        const depCurrent = matchedDeps.reduce((sum, d) => sum + d.currentBalance, 0);
        const depComparative = matchedDeps.reduce((sum, d) => sum + d.comparativeBalance, 0);

        subCategories.push({
          name: cost.accountName,
          costOpening: cost.comparativeBalance,
          costAdditions: cost.currentBalance - cost.comparativeBalance,
          costClosing: cost.currentBalance,
          depOpening: depComparative,
          depCharge: depCurrent - depComparative,
          depClosing: depCurrent,
          nbvCurrent: cost.currentBalance - depCurrent,
          nbvComparative: cost.comparativeBalance - depComparative,
        });
      }

      // Handle unmatched depreciation accounts
      const unmatchedDeps = depAccounts.filter(d => !matchedDepCodes.has(d.accountCode));
      if (unmatchedDeps.length > 0) {
        const depCurrent = unmatchedDeps.reduce((sum, d) => sum + d.currentBalance, 0);
        const depComparative = unmatchedDeps.reduce((sum, d) => sum + d.comparativeBalance, 0);

        subCategories.push({
          name: "Other",
          costOpening: 0,
          costAdditions: 0,
          costClosing: 0,
          depOpening: depComparative,
          depCharge: depCurrent - depComparative,
          depClosing: depCurrent,
          nbvCurrent: -depCurrent,
          nbvComparative: -depComparative,
        });
      }

      // Sort sub-categories by name
      subCategories.sort((a, b) => a.name.localeCompare(b.name));

      // Calculate totals
      const totalCostOpening = subCategories.reduce((s, c) => s + c.costOpening, 0);
      const totalCostAdditions = subCategories.reduce((s, c) => s + c.costAdditions, 0);
      const totalCostClosing = subCategories.reduce((s, c) => s + c.costClosing, 0);
      const totalDepOpening = subCategories.reduce((s, c) => s + c.depOpening, 0);
      const totalDepCharge = subCategories.reduce((s, c) => s + c.depCharge, 0);
      const totalDepClosing = subCategories.reduce((s, c) => s + c.depClosing, 0);
      const totalNbvCurrent = subCategories.reduce((s, c) => s + c.nbvCurrent, 0);
      const totalNbvComparative = subCategories.reduce((s, c) => s + c.nbvComparative, 0);

      // Format currency for narrative
      const formatCurr = (amount: number): string => {
        return new Intl.NumberFormat("en-US", {
          style: "currency",
          currency: consolidationCurrency,
          minimumFractionDigits: 0,
          maximumFractionDigits: 0,
        }).format(Math.abs(amount));
      };

      const depreciationNarrative = `Total depreciation of ${formatCurr(totalDepCharge)} (${request.comparativePeriodEnd ? `comparative: ${formatCurr(totalDepOpening)}` : "no comparative period"}) has been charged to the statement of profit or loss during the period.`;

      log.debug({ subCategoryCount: subCategories.length, totalNbv: totalNbvCurrent }, 'PPE Schedule generated');

      return {
        subCategories,
        totalCostOpening,
        totalCostAdditions,
        totalCostClosing,
        totalDepOpening,
        totalDepCharge,
        totalDepClosing,
        totalNbvCurrent,
        totalNbvComparative,
        depreciationNarrative,
      };
  }

  private emptyPPESchedule(): PPEMovementSchedule {
    return {
      subCategories: [],
      totalCostOpening: 0,
      totalCostAdditions: 0,
      totalCostClosing: 0,
      totalDepOpening: 0,
      totalDepCharge: 0,
      totalDepClosing: 0,
      totalNbvCurrent: 0,
      totalNbvComparative: 0,
      depreciationNarrative: "",
    };
  }

  /**
   * Get equity accounts by balance sheet category
   * Simplified direct query for equity accounts
   */
  private async getEquityAccountsByCategory(
    request: {
      consolidationGroupId?: string;
      companyId?: string;
      periodEnd: string;
      comparativePeriodEnd?: string;
    },
    balanceSheetCategory: string
  ): Promise<NoteAccountDetail[]> {
    // Uses shared prisma instance from config/database (ADR-002)

    // Helper to get period end date
      const getPeriodEndDate = (period: string): string => {
        const [year, month] = period.split("-");
        return `${period}-${new Date(parseInt(year), parseInt(month), 0).getDate()}`;
      };

      const periodEndDate = getPeriodEndDate(request.periodEnd);
      const comparativePeriodEndDate = request.comparativePeriodEnd
        ? getPeriodEndDate(request.comparativePeriodEnd)
        : null;

      // Get company IDs
      let companyIds: string[] = [];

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
          companyIds = [
            group.parentCompany.id,
            ...group.members.map((m) => m.company.id),
          ];
        }
      } else if (request.companyId) {
        companyIds = [request.companyId];
      }

      if (companyIds.length === 0) {
        return [];
      }

      // Intercompany accounts should only be excluded for consolidated reports,
      // not for single-entity reports where they represent real external balances
      const isConsolidated = !!request.consolidationGroupId;
      const intercompanyFilter = isConsolidated ? `AND a."isIntercompany" = false` : '';

      // Query equity accounts with the specified category
      const companyIdsStr = companyIds.map((id) => `'${id}'`).join(",");

      const currentQuery = `
        SELECT
          a."accountCode",
          a."accountName",
          SUM(COALESCE(tl."creditAmountFunctional", 0) - COALESCE(tl."debitAmountFunctional", 0))::TEXT as balance
        FROM accounts a
        JOIN transaction_lines tl ON tl."accountId" = a.id
        JOIN financial_transactions ft ON tl."transactionId" = ft.id
        WHERE ft."companyId" IN (${companyIdsStr})
          AND ft."transactionDate" <= '${periodEndDate}'
          AND ft."isPosted" = true
          AND ft."status" = 'POSTED'
          AND a."accountType" = 'Equity'
          ${intercompanyFilter}
          AND a."balanceSheetCategory" = '${balanceSheetCategory}'
        GROUP BY a."accountCode", a."accountName"
        ORDER BY a."accountCode"
      `;

      const currentResults: Array<{
        accountCode: string;
        accountName: string;
        balance: string;
      }> = await prisma.$queryRawUnsafe(currentQuery);

      // Build account map
      const accountMap = new Map<
        string,
        {
          accountCode: string;
          accountName: string;
          currentBalance: number;
          comparativeBalance?: number;
        }
      >();

      for (const row of currentResults) {
        accountMap.set(row.accountCode, {
          accountCode: row.accountCode,
          accountName: row.accountName,
          currentBalance: parseFloat(row.balance) || 0,
        });
      }

      // Query comparative if requested
      if (comparativePeriodEndDate) {
        const comparativeQuery = `
          SELECT
            a."accountCode",
            a."accountName",
            SUM(COALESCE(tl."creditAmountFunctional", 0) - COALESCE(tl."debitAmountFunctional", 0))::TEXT as balance
          FROM accounts a
          JOIN transaction_lines tl ON tl."accountId" = a.id
          JOIN financial_transactions ft ON tl."transactionId" = ft.id
          WHERE ft."companyId" IN (${companyIdsStr})
            AND ft."transactionDate" <= '${comparativePeriodEndDate}'
            AND ft."isPosted" = true
            AND ft."status" = 'POSTED'
            AND a."accountType" = 'Equity'
            ${intercompanyFilter}
            AND a."balanceSheetCategory" = '${balanceSheetCategory}'
          GROUP BY a."accountCode", a."accountName"
        `;

        const comparativeResults: Array<{
          accountCode: string;
          accountName: string;
          balance: string;
        }> = await prisma.$queryRawUnsafe(comparativeQuery);

        for (const row of comparativeResults) {
          const existing = accountMap.get(row.accountCode);
          if (existing) {
            existing.comparativeBalance = parseFloat(row.balance) || 0;
          } else {
            accountMap.set(row.accountCode, {
              accountCode: row.accountCode,
              accountName: row.accountName,
              currentBalance: 0,
              comparativeBalance: parseFloat(row.balance) || 0,
            });
          }
        }
      }

      // Convert to array with variance
      const accounts: NoteAccountDetail[] = [];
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
}
