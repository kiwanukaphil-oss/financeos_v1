// FILE: packages/backend/src/services/financial-statements/FSGeneratorService.ts
// Service for generating rendered financial statements from templates

import prisma from "../../config/database";
import { Decimal } from "@prisma/client/runtime/library";

// ============================================================================
// Types
// ============================================================================

export interface GenerationOptions {
  periodEnd: string; // e.g., "2024-12"
  comparativePeriod?: string; // e.g., "2023-12"
  includeMovement?: boolean;
  includeVariance?: boolean;
  varianceType?: "ABSOLUTE" | "PERCENTAGE" | "BOTH";
  suppressZeroLines?: boolean;
  currency?: string;
}

export interface RenderedLineItem {
  id: string;
  code: string;
  label: string;
  lineItemType: string;
  indentLevel: number;
  isBold: boolean;
  isItalic: boolean;
  topBorder?: string;
  bottomBorder?: string;
  amounts: {
    current: number;
    comparative?: number;
    movement?: number;
    varianceAbsolute?: number;
    variancePercentage?: number;
  };
  isHidden: boolean;
  mappedAccountCodes: string[];
}

export interface RenderedSection {
  id: string;
  name: string;
  code: string;
  level: number;
  showHeader: boolean;
  headerBold: boolean;
  lineItems: RenderedLineItem[];
  sectionTotal?: number;
}

export interface RenderedStatement {
  templateId: string;
  templateName: string;
  templateType: string;
  scope: string;
  targetId: string; // companyId or groupId
  targetName: string;
  periodEnd: string;
  comparativePeriod?: string;
  currency: string;
  generatedAt: string;
  sections: RenderedSection[];
  validation: {
    totalAssets?: number;
    totalLiabilities?: number;
    totalEquity?: number;
    isBalanced: boolean;
    balanceVariance: number;
  };
}

// ============================================================================
// FSGeneratorService
// ============================================================================

export class FSGeneratorService {
  /**
   * Generate a company-level financial statement
   */
  async generateCompanyStatement(
    templateId: string,
    companyId: string,
    options: GenerationOptions
  ): Promise<RenderedStatement> {
    console.log(`Generating company statement for ${companyId}, period ${options.periodEnd}`);

    // Get template with full structure
    const template = await prisma.fSTemplate.findUnique({
      where: { id: templateId },
      include: {
        sections: {
          orderBy: { sortOrder: "asc" },
          include: {
            lineItems: {
              orderBy: { sortOrder: "asc" },
              include: {
                accountMappings: true,
              },
            },
          },
        },
      },
    });

    if (!template) {
      throw new Error(`Template ${templateId} not found`);
    }

    if (template.scope !== "COMPANY") {
      throw new Error("Template scope must be COMPANY for company statements");
    }

    // Get company info
    const company = await prisma.company.findUnique({
      where: { id: companyId },
    });

    if (!company) {
      throw new Error(`Company ${companyId} not found`);
    }

    // Fetch account balances for the period
    const balances = await this.getCompanyAccountBalances(companyId, options.periodEnd);
    const comparativeBalances = options.comparativePeriod
      ? await this.getCompanyAccountBalances(companyId, options.comparativePeriod)
      : null;

    // Render sections
    const renderedSections = await this.renderSections(
      template.sections,
      balances,
      comparativeBalances,
      options,
      "COMPANY"
    );

    // Calculate validation (for SOFP)
    const validation = this.calculateValidation(
      template.templateType,
      renderedSections
    );

    return {
      templateId: template.id,
      templateName: template.name,
      templateType: template.templateType,
      scope: template.scope,
      targetId: companyId,
      targetName: company.name,
      periodEnd: options.periodEnd,
      comparativePeriod: options.comparativePeriod,
      currency: options.currency || company.currency,
      generatedAt: new Date().toISOString(),
      sections: renderedSections,
      validation,
    };
  }

  /**
   * Generate a consolidated (group) financial statement
   */
  async generateConsolidatedStatement(
    templateId: string,
    groupId: string,
    options: GenerationOptions
  ): Promise<RenderedStatement> {
    console.log(`Generating consolidated statement for group ${groupId}, period ${options.periodEnd}`);

    // Get template with full structure
    const template = await prisma.fSTemplate.findUnique({
      where: { id: templateId },
      include: {
        sections: {
          orderBy: { sortOrder: "asc" },
          include: {
            lineItems: {
              orderBy: { sortOrder: "asc" },
              include: {
                accountMappings: true,
              },
            },
          },
        },
      },
    });

    if (!template) {
      throw new Error(`Template ${templateId} not found`);
    }

    if (template.scope !== "GROUP") {
      throw new Error("Template scope must be GROUP for consolidated statements");
    }

    // Get group info
    const group = await prisma.consolidationGroup.findUnique({
      where: { id: groupId },
    });

    if (!group) {
      throw new Error(`Consolidation group ${groupId} not found`);
    }

    // Fetch consolidated account balances
    const balances = await this.getConsolidatedAccountBalances(groupId, options.periodEnd);
    const comparativeBalances = options.comparativePeriod
      ? await this.getConsolidatedAccountBalances(groupId, options.comparativePeriod)
      : null;

    // Render sections
    const renderedSections = await this.renderSections(
      template.sections,
      balances,
      comparativeBalances,
      options,
      "GROUP"
    );

    // Calculate validation
    const validation = this.calculateValidation(
      template.templateType,
      renderedSections
    );

    return {
      templateId: template.id,
      templateName: template.name,
      templateType: template.templateType,
      scope: template.scope,
      targetId: groupId,
      targetName: group.groupName,
      periodEnd: options.periodEnd,
      comparativePeriod: options.comparativePeriod,
      currency: options.currency || group.consolidationCurrency,
      generatedAt: new Date().toISOString(),
      sections: renderedSections,
      validation,
    };
  }

  // --------------------------------------------------------------------------
  // Private Methods
  // --------------------------------------------------------------------------

  /**
   * Get account balances for a company at period end
   */
  private async getCompanyAccountBalances(
    companyId: string,
    periodEnd: string
  ): Promise<Map<string, number>> {
    // Parse period (YYYY-MM format)
    const [year, month] = periodEnd.split("-").map(Number);
    const periodDate = new Date(year, month - 1, 1);
    const periodString = periodEnd;

    // Get all account balances from TransactionLines aggregated
    const accountBalances = await prisma.transactionLine.groupBy({
      by: ["accountId"],
      where: {
        transaction: {
          companyId,
          period: {
            lte: periodString,
          },
          isPosted: true,
        },
      },
      _sum: {
        debitAmountFunctional: true,
        creditAmountFunctional: true,
      },
    });

    // Get account details for determining sign
    const accounts = await prisma.account.findMany({
      where: { companyId },
      select: {
        id: true,
        accountCode: true,
        normalBalance: true,
      },
    });

    const accountMap = new Map(accounts.map((a) => [a.id, a]));
    const balances = new Map<string, number>();

    for (const ab of accountBalances) {
      const account = accountMap.get(ab.accountId);
      if (!account) continue;

      const debits = Number(ab._sum.debitAmountFunctional || 0);
      const credits = Number(ab._sum.creditAmountFunctional || 0);

      // Calculate balance based on normal balance
      let balance: number;
      if (account.normalBalance === "debit") {
        balance = debits - credits;
      } else {
        balance = credits - debits;
      }

      balances.set(account.accountCode, balance);
    }

    return balances;
  }

  /**
   * Get consolidated account balances for a group at period end
   */
  private async getConsolidatedAccountBalances(
    groupId: string,
    periodEnd: string
  ): Promise<Map<string, number>> {
    // Use the ConsolidatedTrialBalanceService logic
    // For now, aggregate from group COA
    const coaAccounts = await prisma.consolidatedChartOfAccounts.findMany({
      where: {
        consolidationGroupId: groupId,
        isActive: true,
      },
    });

    // Get group members
    const members = await prisma.consolidationGroupMember.findMany({
      where: {
        consolidationGroupId: groupId,
        memberStatus: "active",
      },
      include: {
        company: true,
      },
    });

    // Get parent company
    const group = await prisma.consolidationGroup.findUnique({
      where: { id: groupId },
    });

    if (!group) throw new Error("Group not found");

    // Combine all company IDs
    const companyIds = [group.parentCompanyId, ...members.map((m) => m.companyId)];

    // Aggregate balances across all companies
    const balances = new Map<string, number>();

    for (const companyId of companyIds) {
      const companyBalances = await this.getCompanyAccountBalances(companyId, periodEnd);

      for (const [accountCode, balance] of companyBalances) {
        const existing = balances.get(accountCode) || 0;
        balances.set(accountCode, existing + balance);
      }
    }

    return balances;
  }

  /**
   * Render all sections with calculated amounts
   */
  private async renderSections(
    sections: any[],
    currentBalances: Map<string, number>,
    comparativeBalances: Map<string, number> | null,
    options: GenerationOptions,
    scope: "COMPANY" | "GROUP"
  ): Promise<RenderedSection[]> {
    const renderedSections: RenderedSection[] = [];
    const lineItemValues = new Map<string, number>(); // For formula calculations

    for (const section of sections) {
      const renderedLineItems: RenderedLineItem[] = [];

      for (const lineItem of section.lineItems) {
        const rendered = await this.renderLineItem(
          lineItem,
          currentBalances,
          comparativeBalances,
          options,
          scope,
          lineItemValues
        );

        // Store value for formula reference
        lineItemValues.set(lineItem.code, rendered.amounts.current);

        if (!rendered.isHidden || !options.suppressZeroLines) {
          renderedLineItems.push(rendered);
        }
      }

      renderedSections.push({
        id: section.id,
        name: section.name,
        code: section.code,
        level: section.level,
        showHeader: section.showSectionHeader,
        headerBold: section.headerBold,
        lineItems: renderedLineItems,
        sectionTotal: renderedLineItems
          .filter((li) => li.lineItemType !== "HEADER" && li.lineItemType !== "BLANK")
          .reduce((sum, li) => sum + li.amounts.current, 0),
      });
    }

    return renderedSections;
  }

  /**
   * Render a single line item
   */
  private async renderLineItem(
    lineItem: any,
    currentBalances: Map<string, number>,
    comparativeBalances: Map<string, number> | null,
    options: GenerationOptions,
    scope: "COMPANY" | "GROUP",
    lineItemValues: Map<string, number>
  ): Promise<RenderedLineItem> {
    let currentAmount = 0;
    let comparativeAmount = 0;
    const mappedAccountCodes: string[] = [];

    // Calculate amount based on line item type
    if (lineItem.lineItemType === "DETAIL") {
      // Sum mapped accounts
      for (const mapping of lineItem.accountMappings) {
        const accountCode = scope === "COMPANY"
          ? await this.getAccountCodeById(mapping.accountId)
          : await this.getConsolidatedAccountCodeById(mapping.consolidatedAccountId);

        if (accountCode) {
          mappedAccountCodes.push(accountCode);
          const weight = Number(mapping.aggregationWeight || 1);
          currentAmount += (currentBalances.get(accountCode) || 0) * weight;
          if (comparativeBalances) {
            comparativeAmount += (comparativeBalances.get(accountCode) || 0) * weight;
          }
        }

        // Pattern matching
        if (mapping.accountCodePattern) {
          for (const [code, balance] of currentBalances) {
            if (this.matchesPattern(code, mapping.accountCodePattern)) {
              mappedAccountCodes.push(code);
              const weight = Number(mapping.aggregationWeight || 1);
              currentAmount += balance * weight;
              if (comparativeBalances) {
                comparativeAmount += (comparativeBalances.get(code) || 0) * weight;
              }
            }
          }
        }
      }

      // Apply sign convention
      if (lineItem.reverseSign) {
        currentAmount *= -1;
        comparativeAmount *= -1;
      }
    } else if (
      lineItem.lineItemType === "SUBTOTAL" ||
      lineItem.lineItemType === "TOTAL" ||
      lineItem.lineItemType === "FORMULA"
    ) {
      // Calculate from referenced line items or formula
      if (lineItem.formulaType === "SUM") {
        for (const refCode of lineItem.referencedLineItems || []) {
          currentAmount += lineItemValues.get(refCode) || 0;
        }
      } else if (lineItem.formulaType === "SUBTRACT") {
        const refs = lineItem.referencedLineItems || [];
        if (refs.length > 0) {
          currentAmount = lineItemValues.get(refs[0]) || 0;
          for (let i = 1; i < refs.length; i++) {
            currentAmount -= lineItemValues.get(refs[i]) || 0;
          }
        }
      } else if (lineItem.formulaExpression) {
        currentAmount = this.evaluateFormula(lineItem.formulaExpression, lineItemValues);
      }
    }

    // Calculate variance
    let movement: number | undefined;
    let varianceAbsolute: number | undefined;
    let variancePercentage: number | undefined;

    if (comparativeBalances) {
      movement = currentAmount - comparativeAmount;
      varianceAbsolute = movement;
      if (comparativeAmount !== 0) {
        variancePercentage = (movement / Math.abs(comparativeAmount)) * 100;
      }
    }

    // Determine if line should be hidden
    const isHidden =
      lineItem.hideIfZero &&
      Math.abs(currentAmount) < 0.01 &&
      (comparativeBalances ? Math.abs(comparativeAmount) < 0.01 : true);

    return {
      id: lineItem.id,
      code: lineItem.code,
      label: lineItem.label,
      lineItemType: lineItem.lineItemType,
      indentLevel: lineItem.indentLevel,
      isBold: lineItem.isBold,
      isItalic: lineItem.isItalic,
      topBorder: lineItem.topBorder,
      bottomBorder: lineItem.bottomBorder,
      amounts: {
        current: currentAmount,
        comparative: comparativeBalances ? comparativeAmount : undefined,
        movement: options.includeMovement ? movement : undefined,
        varianceAbsolute: options.includeVariance ? varianceAbsolute : undefined,
        variancePercentage: options.includeVariance ? variancePercentage : undefined,
      },
      isHidden,
      mappedAccountCodes,
    };
  }

  /**
   * Get account code by account ID
   */
  private async getAccountCodeById(accountId: string | null): Promise<string | null> {
    if (!accountId) return null;
    const account = await prisma.account.findUnique({
      where: { id: accountId },
      select: { accountCode: true },
    });
    return account?.accountCode || null;
  }

  /**
   * Get consolidated account code by ID
   */
  private async getConsolidatedAccountCodeById(accountId: string | null): Promise<string | null> {
    if (!accountId) return null;
    const account = await prisma.consolidatedChartOfAccounts.findUnique({
      where: { id: accountId },
      select: { accountCode: true },
    });
    return account?.accountCode || null;
  }

  /**
   * Check if account code matches a pattern
   */
  private matchesPattern(accountCode: string, pattern: string): boolean {
    const regexPattern = pattern.replace(/\*/g, ".*").replace(/\?/g, ".");
    const regex = new RegExp(`^${regexPattern}$`, "i");
    return regex.test(accountCode);
  }

  /**
   * Evaluate a formula expression
   */
  private evaluateFormula(
    expression: string,
    lineItemValues: Map<string, number>
  ): number {
    // Replace line item codes with their values
    let evalExpr = expression;
    for (const [code, value] of lineItemValues) {
      evalExpr = evalExpr.replace(new RegExp(`\\b${code}\\b`, "g"), String(value));
    }

    // Basic arithmetic evaluation (simple and safe)
    try {
      // Only allow numbers and basic operators
      if (!/^[\d\s+\-*/().]+$/.test(evalExpr)) {
        console.warn(`Invalid formula expression: ${evalExpr}`);
        return 0;
      }
      return Function(`"use strict"; return (${evalExpr})`)();
    } catch (error) {
      console.error(`Error evaluating formula: ${expression}`, error);
      return 0;
    }
  }

  /**
   * Calculate validation metrics (for SOFP)
   */
  private calculateValidation(
    templateType: string,
    sections: RenderedSection[]
  ): {
    totalAssets?: number;
    totalLiabilities?: number;
    totalEquity?: number;
    isBalanced: boolean;
    balanceVariance: number;
  } {
    if (templateType !== "SOFP") {
      return { isBalanced: true, balanceVariance: 0 };
    }

    let totalAssets = 0;
    let totalLiabilities = 0;
    let totalEquity = 0;

    for (const section of sections) {
      const sectionCode = section.code.toUpperCase();
      const sectionTotal = section.sectionTotal || 0;

      if (sectionCode.includes("ASSET") || sectionCode.includes("ASSETS")) {
        totalAssets += sectionTotal;
      } else if (
        sectionCode.includes("LIAB") ||
        sectionCode.includes("LIABILITY") ||
        sectionCode.includes("LIABILITIES")
      ) {
        totalLiabilities += sectionTotal;
      } else if (sectionCode.includes("EQUITY") || sectionCode.includes("CAPITAL")) {
        totalEquity += sectionTotal;
      }
    }

    // Assets = Liabilities + Equity
    const expectedBalance = totalLiabilities + totalEquity;
    const balanceVariance = Math.abs(totalAssets - expectedBalance);
    const isBalanced = balanceVariance < 0.01;

    return {
      totalAssets,
      totalLiabilities,
      totalEquity,
      isBalanced,
      balanceVariance,
    };
  }
}
