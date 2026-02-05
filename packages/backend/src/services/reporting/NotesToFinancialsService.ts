// FILE: packages/backend/src/services/reporting/NotesToFinancialsService.ts
// Notes to the Financial Statements Service
// Generates detailed supporting schedules for each balance sheet category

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
      "Deferred revenue represents amounts received from customers for goods or services to be delivered in future periods.",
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
    console.log("\n");
    console.log("=".repeat(80));
    console.log("📝 NOTES TO FINANCIAL STATEMENTS GENERATION STARTED");
    console.log("=".repeat(80));
    console.log(`   Period: ${request.periodEnd}`);
    console.log(
      `   Comparative: ${request.comparativePeriodEnd || "Not requested"}`
    );
    console.log(
      `   Consolidation Group: ${request.consolidationGroupId || "N/A"}`
    );
    console.log(`   Company: ${request.companyId || "N/A"}`);

    const notes: NoteSection[] = [];
    let noteNumber = 1;

    // Get group/company name and currency
    let entityName = "";
    let currency = "USD";

    if (request.consolidationGroupId) {
      const { PrismaClient } = await import("@prisma/client");
      const prisma = new PrismaClient();
      const group = await prisma.consolidationGroup.findUnique({
        where: { id: request.consolidationGroupId },
      });
      if (group) {
        entityName = group.groupName;
        currency = group.consolidationCurrency;
      }
      await prisma.$disconnect();
    } else if (request.companyId) {
      const { PrismaClient } = await import("@prisma/client");
      const prisma = new PrismaClient();
      const company = await prisma.company.findUnique({
        where: { id: request.companyId },
      });
      if (company) {
        entityName = company.name;
        currency = company.functionalCurrency;
      }
      await prisma.$disconnect();
    }

    // Get the full dimensional BS report for computed equity items
    console.log(`\n   📊 Generating Dimensional BS for computed equity items...`);
    const dimensionalBS = await this.dimensionalBSService.generateDimensionalBS({
      consolidationGroupId: request.consolidationGroupId,
      companyId: request.companyId,
      periodEnd: request.periodEnd,
      comparativePeriodEnd: request.comparativePeriodEnd,
    });

    // Process each note definition
    for (const noteDef of NOTE_DEFINITIONS) {
      console.log(
        `\n   📋 Processing Note ${noteNumber}: ${noteDef.title}...`
      );

      try {
        let accounts: NoteAccountDetail[] = [];
        let currentTotal = 0;
        let comparativeTotal: number | undefined;

        // For Assets and Liabilities, use the standard method
        if (noteDef.accountType === "Assets" || noteDef.accountType === "Liabilities") {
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
          console.log(`      ⏭️  Skipping - zero balances`);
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
        };

        notes.push(noteSection);
        noteNumber++;

        console.log(
          `      ✅ Added with ${accounts.length} accounts, total: ${currentTotal.toFixed(2)}`
        );
      } catch (error: any) {
        console.error(`      ❌ Error processing ${noteDef.title}: ${error.message}`);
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

    console.log("\n");
    console.log("=".repeat(80));
    console.log(`✅ NOTES GENERATION COMPLETE: ${notes.length} notes generated`);
    console.log("=".repeat(80));

    return report;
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
    const { PrismaClient } = await import("@prisma/client");
    const prisma = new PrismaClient();

    try {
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
          AND a."isIntercompany" = false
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
            AND a."isIntercompany" = false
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
    } finally {
      await prisma.$disconnect();
    }
  }
}
