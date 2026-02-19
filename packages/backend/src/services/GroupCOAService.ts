import prisma from "../config/database";
import { CashFlowCategory, ExpenseSubCategory } from "@prisma/client";

export interface GroupCOAAccount {
  id: string;
  consolidationGroupId: string;
  accountCode: string;
  accountName: string;
  accountType: string;
  normalBalance: string;
  financialStatementCategory?: string;
  balanceSheetCategory?: string;
  cashFlowCategory?: string;
  cashFlowLineItem?: string;
  expenseSubCategory?: string;
  reportingLineItem?: string;
  parentAccountCode?: string;
  accountLevel: number;
  isControlAccount: boolean;
  isActive: boolean;
  sortOrder?: number;
  description?: string;
  eliminateIntercompany: boolean;
  parentOnlyAccount: boolean;
  createdAt: Date;
  updatedAt: Date;
  createdBy?: string;
}

export interface SyncCOAResult {
  success: boolean;
  accountsSynced: number;
  newAccounts: number;
  updatedAccounts: number;
  errors: string[];
}

export interface PropagationResult {
  totalAccounts: number;
  totalCompanies: number;
  accountsUpdated: number;
  accountsSkipped: number;
  errors: Array<{
    accountCode: string;
    companyId: string;
    companyName: string;
    error: string;
  }>;
}

export class GroupCOAService {
  /** Normalize singular account types to their canonical plural form */
  private normalizeAccountType(type: string): string {
    const map: Record<string, string> = {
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
    return map[type] || type;
  }

  /**
   * Get all accounts for a consolidation group's COA
   */
  async getGroupCOA(consolidationGroupId: string): Promise<GroupCOAAccount[]> {
    try {
      const accounts = await prisma.consolidatedChartOfAccounts.findMany({
        where: {
          consolidationGroupId,
          isActive: true,
        },
        orderBy: [{ accountCode: "asc" }],
      });

      return accounts.map((account) => ({
        id: account.id,
        consolidationGroupId: account.consolidationGroupId,
        accountCode: account.accountCode,
        accountName: account.accountName,
        accountType: account.accountType,
        normalBalance: account.normalBalance,
        financialStatementCategory: account.financialStatementCategory || undefined,
        balanceSheetCategory: account.balanceSheetCategory || undefined,
        cashFlowCategory: account.cashFlowCategory || undefined,
        cashFlowLineItem: account.cashFlowLineItem || undefined,
        expenseSubCategory: account.expenseSubCategory || undefined,
        reportingLineItem: account.reportingLineItem || undefined,
        parentAccountCode: account.parentAccountCode || undefined,
        accountLevel: account.accountLevel,
        isControlAccount: account.isControlAccount,
        isActive: account.isActive,
        sortOrder: account.sortOrder || undefined,
        description: account.description || undefined,
        eliminateIntercompany: account.eliminateIntercompany,
        parentOnlyAccount: account.parentOnlyAccount,
        createdAt: account.createdAt,
        updatedAt: account.updatedAt,
        createdBy: account.createdBy || undefined,
      }));
    } catch (error) {
      console.error("❌ Error fetching Group COA:", error);
      throw error;
    }
  }

  /**
   * Sync Group COA from member company accounts
   * This discovers and adds new accounts from company COAs to the group COA
   */
  async syncGroupCOAFromMembers(
    consolidationGroupId: string
  ): Promise<SyncCOAResult> {
    try {
      console.log(`📊 Syncing Group COA for group ${consolidationGroupId}`);

      // Get the consolidation group to access parent company
      const group = await prisma.consolidationGroup.findUnique({
        where: { id: consolidationGroupId },
        include: {
          parentCompany: true,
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
          company: true,
        },
      });

      // Build list of company IDs: ALWAYS include parent company + all members
      const memberCompanyIds = members.map((m) => m.companyId);
      const companyIds = [group.parentCompanyId, ...memberCompanyIds];

      // Remove duplicates (in case parent is also explicitly a member)
      const uniqueCompanyIds = [...new Set(companyIds)];

      console.log(`   Found ${members.length} explicit members + 1 parent = ${uniqueCompanyIds.length} total companies`);

      // Get ALL accounts across member companies (not distinct - we need to aggregate isIntercompany)
      const allCompanyAccounts = await prisma.account.findMany({
        where: {
          companyId: { in: uniqueCompanyIds },
          isActive: true,
        },
        orderBy: { accountCode: "asc" },
      });

      // Group accounts by accountCode and aggregate isIntercompany
      // If ANY company has isIntercompany=true for an account code, it should be eliminated
      const accountCodeMap = new Map<string, {
        account: typeof allCompanyAccounts[0];
        isIntercompanyAny: boolean;
      }>();

      for (const account of allCompanyAccounts) {
        const existing = accountCodeMap.get(account.accountCode);
        if (existing) {
          // If any company has this account marked as intercompany, set the flag
          if (account.isIntercompany) {
            existing.isIntercompanyAny = true;
          }
        } else {
          accountCodeMap.set(account.accountCode, {
            account,
            isIntercompanyAny: account.isIntercompany || false,
          });
        }
      }

      const companyAccounts = Array.from(accountCodeMap.values());

      console.log(
        `   Found ${companyAccounts.length} unique account codes across companies (from ${allCompanyAccounts.length} total accounts)`
      );

      // Log intercompany accounts found
      const icAccounts = companyAccounts.filter(a => a.isIntercompanyAny);
      if (icAccounts.length > 0) {
        console.log(`   📌 Found ${icAccounts.length} accounts marked as intercompany: ${icAccounts.map(a => a.account.accountCode).join(', ')}`);
      }

      // Get existing Group COA accounts
      const existingGroupAccounts =
        await prisma.consolidatedChartOfAccounts.findMany({
          where: {
            consolidationGroupId,
          },
        });

      const existingCodes = new Set(
        existingGroupAccounts.map((a) => a.accountCode)
      );

      let newAccounts = 0;
      let updatedAccounts = 0;
      const errors: string[] = [];

      // For each unique account code, ensure it exists in Group COA
      for (const { account: companyAccount, isIntercompanyAny } of companyAccounts) {
        try {
          if (!existingCodes.has(companyAccount.accountCode)) {
            // New account - add to Group COA
            // Set eliminateIntercompany based on aggregated isIntercompany flag across all companies
            await prisma.consolidatedChartOfAccounts.create({
              data: {
                consolidationGroupId,
                accountCode: companyAccount.accountCode,
                accountName: companyAccount.accountName,
                accountType: this.normalizeAccountType(companyAccount.accountType),
                normalBalance: companyAccount.normalBalance,
                financialStatementCategory:
                  companyAccount.financialStatementCategory,
                balanceSheetCategory: companyAccount.balanceSheetCategory,
                cashFlowCategory: companyAccount.cashFlowCategory as CashFlowCategory | null,
                cashFlowLineItem: companyAccount.cashFlowLineItem,
                expenseSubCategory: companyAccount.expenseSubCategory as ExpenseSubCategory | null,
                parentAccountCode: companyAccount.parentAccountId,
                accountLevel: companyAccount.accountLevel,
                isControlAccount: companyAccount.isControlAccount,
                description: `Synced from company accounts`,
                eliminateIntercompany: isIntercompanyAny,
                parentOnlyAccount: this.isShareCapitalAccount(companyAccount),
                isActive: true,
              },
            });
            newAccounts++;
            console.log(
              `   ✅ Added new account: ${companyAccount.accountCode} - ${companyAccount.accountName}${isIntercompanyAny ? ' [INTERCOMPANY]' : ''}`
            );
          } else {
            // Existing account - update if name or intercompany status changed
            const existingAccount = existingGroupAccounts.find(
              (a) => a.accountCode === companyAccount.accountCode
            );

            if (existingAccount) {
              const normalizedType = this.normalizeAccountType(companyAccount.accountType);
              const nameChanged = existingAccount.accountName !== companyAccount.accountName;
              const intercompanyChanged = existingAccount.eliminateIntercompany !== isIntercompanyAny;
              const typeChanged = existingAccount.accountType !== normalizedType;

              if (nameChanged || intercompanyChanged || typeChanged) {
                await prisma.consolidatedChartOfAccounts.update({
                  where: { id: existingAccount.id },
                  data: {
                    accountName: companyAccount.accountName,
                    accountType: normalizedType,
                    eliminateIntercompany: isIntercompanyAny,
                  },
                });
                updatedAccounts++;
                console.log(
                  `   🔄 Updated account: ${companyAccount.accountCode}${intercompanyChanged ? ' [INTERCOMPANY STATUS CHANGED]' : ''}`
                );
              }
            }
          }
        } catch (error) {
          const errorMsg = `Failed to sync account ${companyAccount.accountCode}: ${
            error instanceof Error ? error.message : "Unknown error"
          }`;
          errors.push(errorMsg);
          console.error(`   ❌ ${errorMsg}`);
        }
      }

      console.log(`   ✅ Sync complete: ${newAccounts} new, ${updatedAccounts} updated`);

      return {
        success: errors.length === 0,
        accountsSynced: companyAccounts.length,  // Unique account codes
        newAccounts,
        updatedAccounts,
        errors,
      };
    } catch (error) {
      console.error("❌ Group COA sync failed:", error);
      throw error;
    }
  }

  /**
   * Create a new account in the Group COA
   */
  async createGroupCOAAccount(
    consolidationGroupId: string,
    accountData: {
      accountCode: string;
      accountName: string;
      accountType: string;
      normalBalance: string;
      financialStatementCategory?: string;
      reportingLineItem?: string;
      parentAccountCode?: string;
      accountLevel?: number;
      description?: string;
      eliminateIntercompany?: boolean;
      parentOnlyAccount?: boolean;
    }
  ): Promise<GroupCOAAccount> {
    try {
      const account = await prisma.consolidatedChartOfAccounts.create({
        data: {
          consolidationGroupId,
          accountCode: accountData.accountCode,
          accountName: accountData.accountName,
          accountType: accountData.accountType,
          normalBalance: accountData.normalBalance,
          financialStatementCategory: accountData.financialStatementCategory,
          reportingLineItem: accountData.reportingLineItem,
          parentAccountCode: accountData.parentAccountCode,
          accountLevel: accountData.accountLevel || 0,
          description: accountData.description,
          eliminateIntercompany: accountData.eliminateIntercompany || false,
          parentOnlyAccount: accountData.parentOnlyAccount || false,
          isActive: true,
        },
      });

      return this.mapToGroupCOAAccount(account);
    } catch (error) {
      console.error("❌ Error creating Group COA account:", error);
      throw error;
    }
  }

  /**
   * Update an existing Group COA account
   */
  async updateGroupCOAAccount(
    accountId: string,
    updateData: {
      accountName?: string;
      accountType?: string;
      normalBalance?: string;
      financialStatementCategory?: string;
      balanceSheetCategory?: string;
      cashFlowCategory?: string | null;
      cashFlowLineItem?: string;
      expenseSubCategory?: string | null;
      reportingLineItem?: string;
      description?: string;
      eliminateIntercompany?: boolean;
      parentOnlyAccount?: boolean;
      isActive?: boolean;
    }
  ): Promise<GroupCOAAccount> {
    try {
      // Build the update data, casting enum fields if provided
      const prismaData: any = { ...updateData };

      // Handle cashFlowCategory enum conversion
      if (updateData.cashFlowCategory !== undefined) {
        prismaData.cashFlowCategory = updateData.cashFlowCategory
          ? (updateData.cashFlowCategory as CashFlowCategory)
          : null;
      }

      // Handle expenseSubCategory enum conversion
      if (updateData.expenseSubCategory !== undefined) {
        prismaData.expenseSubCategory = updateData.expenseSubCategory
          ? (updateData.expenseSubCategory as ExpenseSubCategory)
          : null;
      }

      const account = await prisma.consolidatedChartOfAccounts.update({
        where: { id: accountId },
        data: prismaData,
      });

      return this.mapToGroupCOAAccount(account);
    } catch (error) {
      console.error("❌ Error updating Group COA account:", error);
      throw error;
    }
  }

  /**
   * Delete (deactivate) a Group COA account
   */
  async deleteGroupCOAAccount(accountId: string): Promise<void> {
    try {
      await prisma.consolidatedChartOfAccounts.update({
        where: { id: accountId },
        data: { isActive: false },
      });
    } catch (error) {
      console.error("❌ Error deleting Group COA account:", error);
      throw error;
    }
  }

  /**
   * Get Group COA statistics
   */
  async getGroupCOAStats(consolidationGroupId: string) {
    try {
      const [
        totalAccounts,
        accountsByType,
        intercompanyAccounts,
        parentOnlyAccounts,
      ] = await Promise.all([
        // Total active accounts
        prisma.consolidatedChartOfAccounts.count({
          where: {
            consolidationGroupId,
            isActive: true,
          },
        }),

        // Accounts by type
        prisma.consolidatedChartOfAccounts.groupBy({
          by: ["accountType"],
          where: {
            consolidationGroupId,
            isActive: true,
          },
          _count: true,
        }),

        // Intercompany elimination accounts
        prisma.consolidatedChartOfAccounts.count({
          where: {
            consolidationGroupId,
            isActive: true,
            eliminateIntercompany: true,
          },
        }),

        // Parent-only accounts
        prisma.consolidatedChartOfAccounts.count({
          where: {
            consolidationGroupId,
            isActive: true,
            parentOnlyAccount: true,
          },
        }),
      ]);

      return {
        totalAccounts,
        accountsByType: accountsByType.reduce(
          (acc, item) => {
            acc[item.accountType] = item._count;
            return acc;
          },
          {} as Record<string, number>
        ),
        intercompanyAccounts,
        parentOnlyAccounts,
      };
    } catch (error) {
      console.error("❌ Error getting Group COA stats:", error);
      throw error;
    }
  }

  /**
   * Check if an account is share capital (equity)
   */
  private isShareCapitalAccount(account: any): boolean {
    return (
      account.accountType?.toLowerCase() === "equity" &&
      (account.accountCode.startsWith("3000") ||
        account.accountCode.startsWith("30") ||
        account.accountName.toLowerCase().includes("share capital") ||
        account.accountName.toLowerCase().includes("common stock"))
    );
  }

  /**
   * Map database record to GroupCOAAccount
   */
  private mapToGroupCOAAccount(account: any): GroupCOAAccount {
    return {
      id: account.id,
      consolidationGroupId: account.consolidationGroupId,
      accountCode: account.accountCode,
      accountName: account.accountName,
      accountType: account.accountType,
      normalBalance: account.normalBalance,
      financialStatementCategory: account.financialStatementCategory || undefined,
      balanceSheetCategory: account.balanceSheetCategory || undefined,
      cashFlowCategory: account.cashFlowCategory || undefined,
      cashFlowLineItem: account.cashFlowLineItem || undefined,
      expenseSubCategory: account.expenseSubCategory || undefined,
      reportingLineItem: account.reportingLineItem || undefined,
      parentAccountCode: account.parentAccountCode || undefined,
      accountLevel: account.accountLevel,
      isControlAccount: account.isControlAccount,
      isActive: account.isActive,
      sortOrder: account.sortOrder || undefined,
      description: account.description || undefined,
      eliminateIntercompany: account.eliminateIntercompany,
      parentOnlyAccount: account.parentOnlyAccount,
      createdAt: account.createdAt,
      updatedAt: account.updatedAt,
      createdBy: account.createdBy || undefined,
    };
  }

  /**
   * Propagate balance sheet tags from Group COA to all member company accounts
   * Matches accounts by accountCode and overwrites tags
   */
  async propagateTagsToMembers(consolidationGroupId: string): Promise<PropagationResult> {
    console.log(`🔄 Propagating tags from Group COA ${consolidationGroupId} to member companies...`);

    try {
      // 1. Get the consolidation group with members
      const group = await prisma.consolidationGroup.findUnique({
        where: { id: consolidationGroupId },
        include: {
          parentCompany: true,
          members: {
            where: { memberStatus: "active" },
            include: { company: true }
          }
        }
      });

      if (!group) {
        throw new Error(`Consolidation group ${consolidationGroupId} not found`);
      }

      // 2. Build list of all companies (parent + members)
      const companies = [group.parentCompany, ...group.members.map(m => m.company)];
      console.log(`   📋 Found ${companies.length} companies (1 parent + ${group.members.length} members)`);

      // 3. Get all Group COA accounts
      const groupAccounts = await prisma.consolidatedChartOfAccounts.findMany({
        where: {
          consolidationGroupId,
          isActive: true
        }
      });
      console.log(`   📋 Found ${groupAccounts.length} Group COA accounts to propagate`);

      const results: PropagationResult = {
        totalAccounts: groupAccounts.length,
        totalCompanies: companies.length,
        accountsUpdated: 0,
        accountsSkipped: 0,
        errors: []
      };

      // 4. For each Group COA account, propagate tags to matching company accounts
      for (const groupAccount of groupAccounts) {
        for (const company of companies) {
          try {
            // Find matching company account by accountCode
            const companyAccount = await prisma.account.findFirst({
              where: {
                companyId: company.id,
                accountCode: groupAccount.accountCode
              }
            });

            if (companyAccount) {
              // Update with Group COA tags (always overwrite)
              // Cast enum types (both ConsolidatedChartOfAccounts and Account use the same enums)
              await prisma.account.update({
                where: { id: companyAccount.id },
                data: {
                  balanceSheetCategory: groupAccount.balanceSheetCategory,
                  financialStatementCategory: groupAccount.financialStatementCategory,
                  cashFlowCategory: groupAccount.cashFlowCategory as CashFlowCategory | null,
                  cashFlowLineItem: groupAccount.cashFlowLineItem,
                  expenseSubCategory: groupAccount.expenseSubCategory as ExpenseSubCategory | null,
                  updatedAt: new Date()
                }
              });
              results.accountsUpdated++;
            } else {
              results.accountsSkipped++;
            }
          } catch (error: any) {
            results.errors.push({
              accountCode: groupAccount.accountCode,
              companyId: company.id,
              companyName: company.name,
              error: error.message || "Unknown error"
            });
          }
        }
      }

      console.log(`   ✅ Propagation complete: ${results.accountsUpdated} accounts updated, ${results.accountsSkipped} skipped, ${results.errors.length} errors`);

      return results;
    } catch (error) {
      console.error("❌ Error propagating tags:", error);
      throw error;
    }
  }
}
