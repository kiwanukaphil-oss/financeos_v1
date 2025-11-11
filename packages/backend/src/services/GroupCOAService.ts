import prisma from "../config/database";

export interface GroupCOAAccount {
  id: string;
  consolidationGroupId: string;
  accountCode: string;
  accountName: string;
  accountType: string;
  normalBalance: string;
  financialStatementCategory?: string;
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

export class GroupCOAService {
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

      // Get all unique accounts across member companies
      const companyAccounts = await prisma.account.findMany({
        where: {
          companyId: { in: uniqueCompanyIds },
          isActive: true,
        },
        distinct: ["accountCode"],
        orderBy: { accountCode: "asc" },
      });

      console.log(
        `   Found ${companyAccounts.length} unique account codes across companies`
      );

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
      for (const companyAccount of companyAccounts) {
        try {
          if (!existingCodes.has(companyAccount.accountCode)) {
            // New account - add to Group COA
            await prisma.consolidatedChartOfAccounts.create({
              data: {
                consolidationGroupId,
                accountCode: companyAccount.accountCode,
                accountName: companyAccount.accountName,
                accountType: companyAccount.accountType,
                normalBalance: companyAccount.normalBalance,
                financialStatementCategory:
                  companyAccount.financialStatementCategory,
                parentAccountCode: companyAccount.parentAccountId,
                accountLevel: companyAccount.accountLevel,
                isControlAccount: companyAccount.isControlAccount,
                description: `Synced from company accounts`,
                eliminateIntercompany: false,
                parentOnlyAccount: this.isShareCapitalAccount(companyAccount),
                isActive: true,
              },
            });
            newAccounts++;
            console.log(
              `   ✅ Added new account: ${companyAccount.accountCode} - ${companyAccount.accountName}`
            );
          } else {
            // Existing account - optionally update name if different
            const existingAccount = existingGroupAccounts.find(
              (a) => a.accountCode === companyAccount.accountCode
            );

            if (
              existingAccount &&
              existingAccount.accountName !== companyAccount.accountName
            ) {
              // Update the account name if it changed
              await prisma.consolidatedChartOfAccounts.update({
                where: { id: existingAccount.id },
                data: {
                  accountName: companyAccount.accountName,
                },
              });
              updatedAccounts++;
              console.log(
                `   🔄 Updated account name: ${companyAccount.accountCode}`
              );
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
        accountsSynced: companyAccounts.length,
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
      reportingLineItem?: string;
      description?: string;
      eliminateIntercompany?: boolean;
      parentOnlyAccount?: boolean;
      isActive?: boolean;
    }
  ): Promise<GroupCOAAccount> {
    try {
      const account = await prisma.consolidatedChartOfAccounts.update({
        where: { id: accountId },
        data: updateData,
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
}
