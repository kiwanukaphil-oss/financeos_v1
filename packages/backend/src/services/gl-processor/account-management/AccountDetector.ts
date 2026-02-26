/**
 * AccountDetector
 *
 * Responsible for: Detecting new accounts in GL uploads that do not exist in the chart of accounts, suggesting classifications, and creating approved accounts.
 * NOT responsible for: Parsing or validating transaction data (delegates to FileParser and ValidationEngine) or managing upload batch state (delegates to UploadBatchManager).
 *
 * Key functions:
 *   - detectNewAccounts: Compares transaction account codes against the existing chart of accounts and returns info about missing accounts.
 *   - createApprovedAccounts: Bulk-creates new accounts in the database after user approval.
 *   - suggestAccountClassification: Applies classification rules and first-digit heuristics to suggest account type and normal balance.
 *
 * Dependencies: types/interfaces, utils/logger
 *
 * Notes: Classification uses database-driven AccountClassificationRule records first (ordered by priority), then falls back to first-digit heuristics (1=Assets, 2=Liabilities, etc.). Account types are normalized to plural forms (e.g., "Asset" -> "Assets").
 */
import { PrismaClient } from "@prisma/client";
import { GLTransactionRow, NewAccountInfo } from "../types/interfaces";
import { loggers } from '../../../utils/logger';

const log = loggers.gl;

export class AccountDetector {
  constructor(private prisma: PrismaClient) {}

  /**
   * Detect new accounts that don't exist in chart of accounts
   */
  async detectNewAccounts(
    transactions: GLTransactionRow[],
    companyId: string
  ): Promise<NewAccountInfo[]> {
    log.info({ companyId, transactionCount: transactions.length }, 'Detecting new accounts');

    // Get unique account codes from transactions
    const accountCodes = [...new Set(transactions.map((t) => t.accountCode))];
    log.info({ uniqueCount: accountCodes.length, sample: accountCodes.slice(0, 5) }, 'Unique account codes in file');

    // Check which ones exist in database
    const existingAccounts = await this.prisma.account.findMany({
      where: {
        companyId,
        accountCode: { in: accountCodes },
      },
      select: { accountCode: true },
    });
    log.info({ existingCount: existingAccounts.length }, 'Existing accounts found in database');

    const existingCodes = new Set(existingAccounts.map((a) => a.accountCode));
    const newAccountCodes = accountCodes.filter(
      (code) => !existingCodes.has(code)
    );
    log.info({ newCount: newAccountCodes.length, newAccountCodes }, 'New accounts to create');

    // Generate new account information
    const newAccountsInfo: NewAccountInfo[] = [];

    for (const accountCode of newAccountCodes) {
      const accountTransactions = transactions.filter(
        (t) => t.accountCode === accountCode
      );
      const accountName = accountTransactions[0]?.accountName || "";

      // Calculate totals for this account
      const totalDebits = accountTransactions.reduce(
        (sum, t) => sum + (t.debitAmount || 0),
        0
      );
      const totalCredits = accountTransactions.reduce(
        (sum, t) => sum + (t.creditAmount || 0),
        0
      );
      const totalAmount = totalDebits + totalCredits;

      // Suggest account type and classification based on our rules
      const suggestion = await this.suggestAccountClassification(
        accountCode,
        accountName
      );

      newAccountsInfo.push({
        accountCode,
        accountName,
        suggestedType: suggestion.accountType,
        suggestedFunction: suggestion.defaultExpenseFunction,
        suggestedNormalBalance: suggestion.normalBalance,
        transactionCount: accountTransactions.length,
        totalAmount,
      });
    }

    log.info({ newAccountCount: newAccountsInfo.length }, 'New account detection complete');
    return newAccountsInfo;
  }

  /**
   * Normalize account type to the standard plural forms used across the system.
   * Handles singular forms (e.g., "Asset" -> "Assets", "Liability" -> "Liabilities")
   * that may come from classification rules or external data.
   */
  private normalizeAccountType(accountType: string): string {
    const normalizeMap: Record<string, string> = {
      "Asset": "Assets",
      "asset": "Assets",
      "Liability": "Liabilities",
      "liability": "Liabilities",
      "equity": "Equity",
      "revenue": "Revenue",
      "expense": "Expense",
      "cogs": "COGS",
      "Cost of Revenue": "COGS",
    };
    return normalizeMap[accountType] || accountType;
  }

  /**
   * Suggest classification for new account based on our rules
   */
  private async suggestAccountClassification(
    accountCode: string,
    accountName: string
  ): Promise<{
    accountType: string;
    normalBalance: string;
    defaultExpenseFunction?: string;
  }> {
    // Fetch all active classification rules, ordered by priority
    const rules = await this.prisma.accountClassificationRule.findMany({
      where: { isActive: true },
      orderBy: { priority: "desc" },
    });

    const lowerAccountCode = accountCode.toLowerCase();
    const lowerAccountName = accountName.toLowerCase();

    for (const rule of rules) {
      let matches = true;

      // Check account code pattern
      if (rule.accountCodePattern) {
        const codeRegex = new RegExp(rule.accountCodePattern, "i");
        matches = matches && codeRegex.test(lowerAccountCode);
      }

      // Check account name pattern
      if (rule.accountNamePattern && matches) {
        const nameRegex = new RegExp(rule.accountNamePattern, "i");
        matches = matches && nameRegex.test(lowerAccountName);
      }

      if (matches) {
        return {
          accountType: this.normalizeAccountType(rule.accountType || "Other"),
          normalBalance: rule.normalBalance || "debit",
          defaultExpenseFunction: rule.defaultExpenseFunction || undefined,
        };
      }
    }

    // Default classification if no rules match
    const firstDigit = accountCode.charAt(0);
    switch (firstDigit) {
      case "1":
        return { accountType: "Assets", normalBalance: "debit" };
      case "2":
        return { accountType: "Liabilities", normalBalance: "credit" };
      case "3":
        return { accountType: "Equity", normalBalance: "credit" };
      case "4":
        return { accountType: "Revenue", normalBalance: "credit" };
      case "5":
      case "6":
      case "7":
        return {
          accountType: "Expense",
          normalBalance: "debit",
          defaultExpenseFunction: "G&A",
        };
      default:
        return { accountType: "Other", normalBalance: "debit" };
    }
  }

  /**
   * Creates new accounts after they have been approved by the user.
   */
  async createApprovedAccounts(
    newAccountsInfo: NewAccountInfo[],
    companyId: string,
    createdFromUploadId: string
  ) {
    log.info({ count: newAccountsInfo.length, companyId }, 'Creating approved accounts');
    const newAccountData = newAccountsInfo.map((account) => ({
      companyId,
      accountCode: account.accountCode,
      accountName: account.accountName,
      accountType: account.suggestedType,
      normalBalance: account.suggestedNormalBalance,
      defaultExpenseFunction: account.suggestedFunction,
      approvalStatus: "approved",
      createdFromUploadId: createdFromUploadId,
    }));

    await this.prisma.account.createMany({
      data: newAccountData,
      skipDuplicates: true,
    });
    log.info({ count: newAccountsInfo.length, companyId }, 'Accounts created successfully');
  }
}
