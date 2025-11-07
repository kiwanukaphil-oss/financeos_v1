// services/reporting/FinancialReportingService.ts
import { PrismaClient } from "@prisma/client";
import { Decimal } from "@prisma/client/runtime/library";

// NEW: Define an interface for the shape of our account details
interface AccountDetail {
  id: string;
  accountCode: string;
  accountName: string;
  accountType: string;
  normalBalance: string;
}

// NEW: Define an interface for the shape of our trial balance rows
interface TrialBalanceRow {
  accountCode: string;
  accountName: string;
  accountType: string;
  debit: number;
  credit: number;
  balance: number;
}

export class FinancialReportingService {
  // FIX: Add a private prisma property
  private prisma: PrismaClient;

  // FIX: Add a constructor to initialize the prisma client
  constructor() {
    this.prisma = new PrismaClient();
  }

  public async getTrialBalance(
    companyId: string,
    period: string
  ): Promise<any> {
    // We can replace 'any' with a proper Report interface later
    const { startDate, endDate } = this.getPeriodDates(period);

    // REFACTORED: Query the new 'Journal' model
    const accountBalances = await this.prisma.journal.groupBy({
      by: ["accountId"],
      where: {
        companyId: companyId,
        journalDate: {
          gte: startDate,
          lte: endDate,
        },
      },
      _sum: {
        amount: true, // Sum the signed 'amount' field
      },
    });

    const accountDetails = await this.prisma.account.findMany({
      where: {
        id: { in: accountBalances.map((b) => b.accountId) },
      },
      select: {
        id: true,
        accountCode: true,
        accountName: true,
        accountType: true,
        normalBalance: true,
      },
    });

    // FIX: Explicitly type the Map for type safety
    const accountDetailMap = new Map<string, AccountDetail>(
      accountDetails.map((a: AccountDetail) => [a.id, a])
    );

    let totalDebits = 0;
    let totalCredits = 0;

    // FIX: Explicitly type the 'balance' parameter
    const rows = accountBalances.map(
      (balance: { accountId: string; _sum: { amount: Decimal | null } }) => {
        const account = accountDetailMap.get(balance.accountId);
        const netAmount = balance._sum.amount?.toNumber() || 0;

        let debit = 0;
        let credit = 0;

        if (netAmount > 0) {
          debit = netAmount;
          totalDebits += netAmount;
        } else {
          credit = -netAmount; // Make it positive for display
          totalCredits += -netAmount;
        }

        return {
          accountCode: account?.accountCode || "N/A",
          accountName: account?.accountName || "Unknown Account",
          accountType: account?.accountType || "N/A",
          debit,
          credit,
          balance: netAmount,
        };
      }
    );

    const variance = Math.abs(totalDebits - totalCredits);

    return {
      // FIX: Explicitly type sort parameters
      rows: rows.sort((a: TrialBalanceRow, b: TrialBalanceRow) =>
        a.accountCode.localeCompare(b.accountCode)
      ),
      summary: {
        totalDebits,
        totalCredits,
        variance,
        isBalanced: variance < 0.01,
      },
    };
  }

  public async getExpenseSummaryByFunction(
    companyId: string,
    period: string
  ): Promise<any[]> {
    const expenseEntries = await this.prisma.journal.findMany({
      where: {
        companyId: companyId,
        period: period,
        account: {
          accountType: "Expense",
        },
      },
      select: {
        amount: true,
        account: {
          select: {
            defaultExpenseFunction: true,
          },
        },
      },
    });

    const summary = new Map<string, number>();

    // FIX: Explicitly type the 'entry' parameter
    expenseEntries.forEach((entry) => {
      const func = entry.account?.defaultExpenseFunction || "Unclassified";
      const currentTotal = summary.get(func) || 0;
      summary.set(func, currentTotal + entry.amount.toNumber());
    });

    return Array.from(summary.entries()).map(
      ([expenseFunction, totalAmount]) => ({
        expenseFunction,
        totalAmount,
      })
    );
  }

  private getPeriodDates(period: string): { startDate: Date; endDate: Date } {
    const year = parseInt(period.substring(0, 4));
    const month = parseInt(period.substring(5, 7));

    const startDate = new Date(Date.UTC(year, month - 1, 1));
    const endDate = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));

    return { startDate, endDate };
  }
}
