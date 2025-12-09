import prisma from "../../config/database";
import { Prisma, FSTemplateType, FSLineItemType, FSTemplateScope } from "@prisma/client";

// ============================================================================
// Types
// ============================================================================

export interface FSTemplateCreateInput {
  name: string;
  description?: string;
  templateType: FSTemplateType;
  scope: FSTemplateScope;
  companyId?: string;
  consolidationGroupId?: string;
  reportingStandard?: string;
  isDefault?: boolean;
  defaultFontFamily?: string;
  defaultFontSize?: number;
  numberFormat?: string;
  negativeFormat?: string;
  showCentsInTotals?: boolean;
  indentPixels?: number;
  createdBy?: string;
}

export interface FSTemplateUpdateInput {
  name?: string;
  description?: string;
  reportingStandard?: string;
  isDefault?: boolean;
  isActive?: boolean;
  defaultFontFamily?: string;
  defaultFontSize?: number;
  numberFormat?: string;
  negativeFormat?: string;
  showCentsInTotals?: boolean;
  indentPixels?: number;
  versionNotes?: string;
}

export interface FSSectionCreateInput {
  templateId: string;
  name: string;
  code: string;
  parentSectionId?: string;
  sortOrder?: number;
  level?: number;
  showSectionHeader?: boolean;
  collapsible?: boolean;
  headerBold?: boolean;
  headerFontSize?: number;
  headerBackgroundColor?: string;
}

export interface FSSectionUpdateInput {
  name?: string;
  code?: string;
  parentSectionId?: string | null;
  sortOrder?: number;
  level?: number;
  showSectionHeader?: boolean;
  collapsible?: boolean;
  headerBold?: boolean;
  headerFontSize?: number | null;
  headerBackgroundColor?: string | null;
}

export interface FSLineItemCreateInput {
  sectionId: string;
  lineItemType: FSLineItemType;
  code: string;
  label: string;
  description?: string;
  sortOrder?: number;
  formulaType?: string;
  formulaExpression?: string;
  referencedLineItems?: string[];
  signConvention?: string;
  reverseSign?: boolean;
  indentLevel?: number;
  isBold?: boolean;
  isItalic?: boolean;
  fontSize?: number;
  fontColor?: string;
  backgroundColor?: string;
  topBorder?: string;
  bottomBorder?: string;
  hideIfZero?: boolean;
}

export interface FSLineItemUpdateInput {
  lineItemType?: FSLineItemType;
  code?: string;
  label?: string;
  description?: string | null;
  sortOrder?: number;
  formulaType?: string | null;
  formulaExpression?: string | null;
  referencedLineItems?: string[];
  signConvention?: string;
  reverseSign?: boolean;
  indentLevel?: number;
  isBold?: boolean;
  isItalic?: boolean;
  fontSize?: number | null;
  fontColor?: string | null;
  backgroundColor?: string | null;
  topBorder?: string | null;
  bottomBorder?: string | null;
  hideIfZero?: boolean;
  isActive?: boolean;
}

export interface FSAccountMappingInput {
  lineItemId: string;
  accountId?: string;
  consolidatedAccountId?: string;
  accountCodePattern?: string;
  aggregationWeight?: number;
}

// ============================================================================
// FSTemplateService
// ============================================================================

export class FSTemplateService {
  // --------------------------------------------------------------------------
  // Template CRUD
  // --------------------------------------------------------------------------

  /**
   * Get all templates with optional filters
   */
  async getTemplates(filters?: {
    templateType?: FSTemplateType;
    scope?: FSTemplateScope;
    companyId?: string;
    consolidationGroupId?: string;
    isActive?: boolean;
  }) {
    try {
      const where: Prisma.FSTemplateWhereInput = {};

      if (filters?.templateType) where.templateType = filters.templateType;
      if (filters?.scope) where.scope = filters.scope;
      if (filters?.companyId) where.companyId = filters.companyId;
      if (filters?.consolidationGroupId) where.consolidationGroupId = filters.consolidationGroupId;
      if (filters?.isActive !== undefined) where.isActive = filters.isActive;

      const templates = await prisma.fSTemplate.findMany({
        where,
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
        orderBy: [{ isDefault: "desc" }, { name: "asc" }],
      });

      return templates;
    } catch (error) {
      console.error("Error fetching templates:", error);
      throw error;
    }
  }

  /**
   * Get a single template by ID with full structure
   */
  async getTemplateById(id: string) {
    try {
      const template = await prisma.fSTemplate.findUnique({
        where: { id },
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
              childSections: {
                orderBy: { sortOrder: "asc" },
              },
            },
          },
        },
      });

      if (!template) {
        throw new Error(`Template ${id} not found`);
      }

      return template;
    } catch (error) {
      console.error("Error fetching template:", error);
      throw error;
    }
  }

  /**
   * Create a new template
   */
  async createTemplate(data: FSTemplateCreateInput) {
    try {
      // Validate scope-specific requirements
      if (data.scope === "COMPANY" && !data.companyId) {
        throw new Error("Company ID is required for company-scoped templates");
      }
      if (data.scope === "GROUP" && !data.consolidationGroupId) {
        throw new Error("Consolidation Group ID is required for group-scoped templates");
      }

      // If setting as default, unset any existing default for same scope/type
      if (data.isDefault) {
        await this.clearDefaultTemplate(
          data.templateType,
          data.scope,
          data.companyId,
          data.consolidationGroupId
        );
      }

      const template = await prisma.fSTemplate.create({
        data: {
          name: data.name,
          description: data.description,
          templateType: data.templateType,
          scope: data.scope,
          companyId: data.companyId,
          consolidationGroupId: data.consolidationGroupId,
          reportingStandard: data.reportingStandard || "IFRS",
          isDefault: data.isDefault || false,
          defaultFontFamily: data.defaultFontFamily || "Arial",
          defaultFontSize: data.defaultFontSize || 10,
          numberFormat: data.numberFormat || "#,##0.00",
          negativeFormat: data.negativeFormat || "(#,##0.00)",
          showCentsInTotals: data.showCentsInTotals ?? true,
          indentPixels: data.indentPixels || 20,
          createdBy: data.createdBy,
        },
        include: {
          sections: true,
        },
      });

      console.log(`Created FS Template: ${template.name} (${template.id})`);
      return template;
    } catch (error) {
      console.error("Error creating template:", error);
      throw error;
    }
  }

  /**
   * Update an existing template
   */
  async updateTemplate(id: string, data: FSTemplateUpdateInput) {
    try {
      // Get existing template to check scope
      const existing = await prisma.fSTemplate.findUnique({ where: { id } });
      if (!existing) {
        throw new Error(`Template ${id} not found`);
      }

      // If setting as default, clear other defaults
      if (data.isDefault) {
        await this.clearDefaultTemplate(
          existing.templateType,
          existing.scope,
          existing.companyId || undefined,
          existing.consolidationGroupId || undefined
        );
      }

      // Increment version if making significant changes
      const shouldIncrementVersion = data.name || data.versionNotes;

      const template = await prisma.fSTemplate.update({
        where: { id },
        data: {
          ...data,
          version: shouldIncrementVersion ? { increment: 1 } : undefined,
        },
        include: {
          sections: {
            orderBy: { sortOrder: "asc" },
          },
        },
      });

      return template;
    } catch (error) {
      console.error("Error updating template:", error);
      throw error;
    }
  }

  /**
   * Delete a template (soft delete by deactivating)
   */
  async deleteTemplate(id: string) {
    try {
      await prisma.fSTemplate.update({
        where: { id },
        data: { isActive: false },
      });

      console.log(`Deactivated FS Template: ${id}`);
    } catch (error) {
      console.error("Error deleting template:", error);
      throw error;
    }
  }

  /**
   * Clone an existing template
   */
  async cloneTemplate(
    sourceId: string,
    newName: string,
    targetScope?: FSTemplateScope,
    targetCompanyId?: string,
    targetGroupId?: string
  ) {
    try {
      // Get source template with full structure
      const source = await this.getTemplateById(sourceId);

      // Create new template
      const newTemplate = await prisma.fSTemplate.create({
        data: {
          name: newName,
          description: `Cloned from ${source.name}`,
          templateType: source.templateType,
          scope: targetScope || source.scope,
          companyId: targetCompanyId || source.companyId,
          consolidationGroupId: targetGroupId || source.consolidationGroupId,
          reportingStandard: source.reportingStandard,
          isDefault: false,
          defaultFontFamily: source.defaultFontFamily,
          defaultFontSize: source.defaultFontSize,
          numberFormat: source.numberFormat,
          negativeFormat: source.negativeFormat,
          showCentsInTotals: source.showCentsInTotals,
          indentPixels: source.indentPixels,
        },
      });

      // Map old section IDs to new section IDs for parent references
      const sectionIdMap = new Map<string, string>();

      // Clone sections (top-level first)
      const topLevelSections = source.sections.filter((s) => !s.parentSectionId);
      for (const section of topLevelSections) {
        await this.cloneSectionRecursive(section, newTemplate.id, null, sectionIdMap);
      }

      // Return the full cloned template
      return this.getTemplateById(newTemplate.id);
    } catch (error) {
      console.error("Error cloning template:", error);
      throw error;
    }
  }

  /**
   * Get the default template for a given type and scope
   */
  async getDefaultTemplate(
    templateType: FSTemplateType,
    scope: FSTemplateScope,
    companyId?: string,
    consolidationGroupId?: string
  ) {
    try {
      const where: Prisma.FSTemplateWhereInput = {
        templateType,
        scope,
        isDefault: true,
        isActive: true,
      };

      if (scope === "COMPANY" && companyId) {
        where.companyId = companyId;
      }
      if (scope === "GROUP" && consolidationGroupId) {
        where.consolidationGroupId = consolidationGroupId;
      }

      const template = await prisma.fSTemplate.findFirst({
        where,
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

      return template;
    } catch (error) {
      console.error("Error fetching default template:", error);
      throw error;
    }
  }

  // --------------------------------------------------------------------------
  // Section CRUD
  // --------------------------------------------------------------------------

  /**
   * Create a section within a template
   */
  async createSection(data: FSSectionCreateInput) {
    try {
      // Get max sort order for this template
      const maxSort = await prisma.fSTemplateSection.aggregate({
        where: { templateId: data.templateId },
        _max: { sortOrder: true },
      });

      const section = await prisma.fSTemplateSection.create({
        data: {
          templateId: data.templateId,
          name: data.name,
          code: data.code,
          parentSectionId: data.parentSectionId,
          sortOrder: data.sortOrder ?? (maxSort._max.sortOrder || 0) + 1,
          level: data.level || 0,
          showSectionHeader: data.showSectionHeader ?? true,
          collapsible: data.collapsible ?? false,
          headerBold: data.headerBold ?? true,
          headerFontSize: data.headerFontSize,
          headerBackgroundColor: data.headerBackgroundColor,
        },
        include: {
          lineItems: true,
        },
      });

      return section;
    } catch (error) {
      console.error("Error creating section:", error);
      throw error;
    }
  }

  /**
   * Update a section
   */
  async updateSection(sectionId: string, data: FSSectionUpdateInput) {
    try {
      // Sanitize numeric fields - convert strings to integers
      const sanitizedData = {
        ...data,
        headerFontSize: data.headerFontSize !== undefined
          ? (typeof data.headerFontSize === 'string' ? parseInt(data.headerFontSize, 10) || null : data.headerFontSize)
          : undefined,
        sortOrder: data.sortOrder !== undefined
          ? (typeof data.sortOrder === 'string' ? parseInt(data.sortOrder, 10) : data.sortOrder)
          : undefined,
        level: data.level !== undefined
          ? (typeof data.level === 'string' ? parseInt(data.level, 10) : data.level)
          : undefined,
      };

      const section = await prisma.fSTemplateSection.update({
        where: { id: sectionId },
        data: sanitizedData,
        include: {
          lineItems: true,
        },
      });

      return section;
    } catch (error) {
      console.error("Error updating section:", error);
      throw error;
    }
  }

  /**
   * Delete a section and all its line items
   */
  async deleteSection(sectionId: string) {
    try {
      // Prisma will cascade delete line items and account mappings
      await prisma.fSTemplateSection.delete({
        where: { id: sectionId },
      });

      console.log(`Deleted section: ${sectionId}`);
    } catch (error) {
      console.error("Error deleting section:", error);
      throw error;
    }
  }

  /**
   * Reorder sections within a template
   */
  async reorderSections(templateId: string, sectionIds: string[]) {
    try {
      const updates = sectionIds.map((id, index) =>
        prisma.fSTemplateSection.update({
          where: { id },
          data: { sortOrder: index },
        })
      );

      await prisma.$transaction(updates);
    } catch (error) {
      console.error("Error reordering sections:", error);
      throw error;
    }
  }

  // --------------------------------------------------------------------------
  // Line Item CRUD
  // --------------------------------------------------------------------------

  /**
   * Create a line item within a section
   * @param data - Line item data
   * @param insertAfterLineItemId - Optional: Insert after this line item (shifts subsequent items)
   */
  async createLineItem(data: FSLineItemCreateInput, insertAfterLineItemId?: string) {
    try {
      let sortOrder: number;

      if (insertAfterLineItemId) {
        // Insert after a specific line item
        const afterItem = await prisma.fSLineItem.findUnique({
          where: { id: insertAfterLineItemId },
        });

        if (!afterItem) {
          throw new Error(`Line item ${insertAfterLineItemId} not found`);
        }

        // Verify it's in the same section
        if (afterItem.sectionId !== data.sectionId) {
          throw new Error("Cannot insert after a line item in a different section");
        }

        // Shift all items after the target position
        await prisma.fSLineItem.updateMany({
          where: {
            sectionId: data.sectionId,
            sortOrder: { gt: afterItem.sortOrder },
          },
          data: {
            sortOrder: { increment: 1 },
          },
        });

        sortOrder = afterItem.sortOrder + 1;
      } else if (data.sortOrder !== undefined) {
        // Use provided sortOrder
        sortOrder = data.sortOrder;
      } else {
        // Append at end (default)
        const maxSort = await prisma.fSLineItem.aggregate({
          where: { sectionId: data.sectionId },
          _max: { sortOrder: true },
        });
        sortOrder = (maxSort._max.sortOrder || 0) + 1;
      }

      const lineItem = await prisma.fSLineItem.create({
        data: {
          sectionId: data.sectionId,
          lineItemType: data.lineItemType,
          code: data.code,
          label: data.label,
          description: data.description,
          sortOrder,
          formulaType: data.formulaType,
          formulaExpression: data.formulaExpression,
          referencedLineItems: data.referencedLineItems || [],
          signConvention: data.signConvention || "NATURAL",
          reverseSign: data.reverseSign ?? false,
          indentLevel: data.indentLevel || 0,
          isBold: data.isBold ?? false,
          isItalic: data.isItalic ?? false,
          fontSize: data.fontSize,
          fontColor: data.fontColor,
          backgroundColor: data.backgroundColor,
          topBorder: data.topBorder,
          bottomBorder: data.bottomBorder,
          hideIfZero: data.hideIfZero ?? false,
        },
        include: {
          accountMappings: true,
        },
      });

      return lineItem;
    } catch (error) {
      console.error("Error creating line item:", error);
      throw error;
    }
  }

  /**
   * Update a line item
   */
  async updateLineItem(lineItemId: string, data: FSLineItemUpdateInput) {
    try {
      // Sanitize numeric fields - convert strings to integers
      const sanitizedData = {
        ...data,
        sortOrder: data.sortOrder !== undefined
          ? (typeof data.sortOrder === 'string' ? parseInt(data.sortOrder, 10) : data.sortOrder)
          : undefined,
        indentLevel: data.indentLevel !== undefined
          ? (typeof data.indentLevel === 'string' ? parseInt(data.indentLevel, 10) : data.indentLevel)
          : undefined,
        fontSize: data.fontSize !== undefined
          ? (typeof data.fontSize === 'string' ? parseInt(data.fontSize, 10) || null : data.fontSize)
          : undefined,
      };

      const lineItem = await prisma.fSLineItem.update({
        where: { id: lineItemId },
        data: sanitizedData,
        include: {
          accountMappings: true,
        },
      });

      return lineItem;
    } catch (error) {
      console.error("Error updating line item:", error);
      throw error;
    }
  }

  /**
   * Delete a line item
   */
  async deleteLineItem(lineItemId: string) {
    try {
      await prisma.fSLineItem.delete({
        where: { id: lineItemId },
      });

      console.log(`Deleted line item: ${lineItemId}`);
    } catch (error) {
      console.error("Error deleting line item:", error);
      throw error;
    }
  }

  /**
   * Reorder line items within a section
   */
  async reorderLineItems(sectionId: string, lineItemIds: string[]) {
    try {
      const updates = lineItemIds.map((id, index) =>
        prisma.fSLineItem.update({
          where: { id },
          data: { sortOrder: index },
        })
      );

      await prisma.$transaction(updates);
    } catch (error) {
      console.error("Error reordering line items:", error);
      throw error;
    }
  }

  // --------------------------------------------------------------------------
  // Account Mapping CRUD
  // --------------------------------------------------------------------------

  /**
   * Get all account mappings for a line item
   */
  async getAccountMappings(lineItemId: string) {
    try {
      const mappings = await prisma.fSAccountMapping.findMany({
        where: { lineItemId },
      });

      return mappings;
    } catch (error) {
      console.error("Error fetching account mappings:", error);
      throw error;
    }
  }

  /**
   * Create an account mapping
   */
  async createAccountMapping(data: FSAccountMappingInput) {
    try {
      const mapping = await prisma.fSAccountMapping.create({
        data: {
          lineItemId: data.lineItemId,
          accountId: data.accountId,
          consolidatedAccountId: data.consolidatedAccountId,
          accountCodePattern: data.accountCodePattern,
          aggregationWeight: data.aggregationWeight ?? 1.0,
        },
      });

      return mapping;
    } catch (error) {
      console.error("Error creating account mapping:", error);
      throw error;
    }
  }

  /**
   * Delete an account mapping
   */
  async deleteAccountMapping(mappingId: string) {
    try {
      await prisma.fSAccountMapping.delete({
        where: { id: mappingId },
      });
    } catch (error) {
      console.error("Error deleting account mapping:", error);
      throw error;
    }
  }

  /**
   * Bulk create account mappings for a line item
   */
  async bulkCreateAccountMappings(lineItemId: string, mappings: Omit<FSAccountMappingInput, "lineItemId">[]) {
    try {
      // Delete existing mappings
      await prisma.fSAccountMapping.deleteMany({
        where: { lineItemId },
      });

      // Create new mappings
      const created = await prisma.fSAccountMapping.createMany({
        data: mappings.map((m) => ({
          lineItemId,
          accountId: m.accountId,
          consolidatedAccountId: m.consolidatedAccountId,
          accountCodePattern: m.accountCodePattern,
          aggregationWeight: m.aggregationWeight ?? 1.0,
        })),
      });

      return created;
    } catch (error) {
      console.error("Error bulk creating account mappings:", error);
      throw error;
    }
  }

  /**
   * Get unmapped accounts for a template
   * Returns accounts that are not mapped to any line item in the template
   * @param templateId - The template ID
   * @param options.excludeEliminated - If true, excludes accounts marked for intercompany elimination (GROUP scope only)
   */
  async getUnmappedAccounts(templateId: string, options: { excludeEliminated?: boolean } = {}) {
    try {
      const { excludeEliminated = false } = options;

      const template = await prisma.fSTemplate.findUnique({
        where: { id: templateId },
        include: {
          sections: {
            include: {
              lineItems: {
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

      // Collect all mapped account IDs
      const mappedAccountIds = new Set<string>();
      const mappedConsolidatedAccountIds = new Set<string>();
      const mappedPatterns: string[] = [];

      for (const section of template.sections) {
        for (const lineItem of section.lineItems) {
          for (const mapping of lineItem.accountMappings) {
            if (mapping.accountId) mappedAccountIds.add(mapping.accountId);
            if (mapping.consolidatedAccountId) mappedConsolidatedAccountIds.add(mapping.consolidatedAccountId);
            if (mapping.accountCodePattern) mappedPatterns.push(mapping.accountCodePattern);
          }
        }
      }

      // Get relevant accounts based on template scope
      if (template.scope === "COMPANY" && template.companyId) {
        const accounts = await prisma.account.findMany({
          where: {
            companyId: template.companyId,
            isActive: true,
          },
          orderBy: { accountCode: "asc" },
        });

        // Filter out mapped accounts (including pattern matches)
        return accounts.filter((account) => {
          if (mappedAccountIds.has(account.id)) return false;
          for (const pattern of mappedPatterns) {
            if (this.matchesPattern(account.accountCode, pattern)) return false;
          }
          return true;
        });
      } else if (template.scope === "GROUP" && template.consolidationGroupId) {
        // For GROUP scope, optionally filter out intercompany elimination accounts at DB level
        // BUT always include parentOnlyAccount=true (e.g., share capital - parent values are kept)
        const whereClause: any = {
          consolidationGroupId: template.consolidationGroupId,
          isActive: true,
        };

        // If excludeEliminated is true, exclude intercompany accounts EXCEPT parent-only accounts
        // Parent-only accounts (like share capital) need to be mapped even though they're "eliminated"
        // because the parent company's values are still included in consolidation
        if (excludeEliminated) {
          whereClause.OR = [
            { eliminateIntercompany: false },
            { parentOnlyAccount: true }  // Keep parent-only accounts in the list
          ];
        }

        const accounts = await prisma.consolidatedChartOfAccounts.findMany({
          where: whereClause,
          orderBy: { accountCode: "asc" },
        });

        return accounts.filter((account) => {
          if (mappedConsolidatedAccountIds.has(account.id)) return false;
          for (const pattern of mappedPatterns) {
            if (this.matchesPattern(account.accountCode, pattern)) return false;
          }
          return true;
        });
      }

      return [];
    } catch (error) {
      console.error("Error getting unmapped accounts:", error);
      throw error;
    }
  }

  // --------------------------------------------------------------------------
  // Validation
  // --------------------------------------------------------------------------

  /**
   * Validate a template for completeness and correctness
   */
  async validateTemplate(templateId: string) {
    try {
      const template = await this.getTemplateById(templateId);
      const errors: string[] = [];
      const warnings: string[] = [];

      // Check for sections
      if (template.sections.length === 0) {
        errors.push("Template has no sections defined");
      }

      // Check for line items
      let totalLineItems = 0;
      let detailLineItems = 0;

      for (const section of template.sections) {
        if (section.lineItems.length === 0) {
          warnings.push(`Section "${section.name}" has no line items`);
        }

        for (const lineItem of section.lineItems) {
          totalLineItems++;

          if (lineItem.lineItemType === "DETAIL") {
            detailLineItems++;
            // Check for account mappings on detail lines
            if (lineItem.accountMappings.length === 0) {
              warnings.push(`Detail line "${lineItem.label}" has no account mappings`);
            }
          }

          // Check formula line items
          if (
            (lineItem.lineItemType === "SUBTOTAL" ||
              lineItem.lineItemType === "TOTAL" ||
              lineItem.lineItemType === "FORMULA") &&
            lineItem.referencedLineItems.length === 0 &&
            !lineItem.formulaExpression
          ) {
            warnings.push(`Formula line "${lineItem.label}" has no referenced lines or formula`);
          }
        }
      }

      if (totalLineItems === 0) {
        errors.push("Template has no line items defined");
      }

      if (detailLineItems === 0) {
        warnings.push("Template has no detail lines with account mappings");
      }

      // Check for unmapped accounts
      const unmapped = await this.getUnmappedAccounts(templateId);
      if (unmapped.length > 0) {
        warnings.push(`${unmapped.length} accounts are not mapped to any line item`);
      }

      // SOFP-specific validations
      if (template.templateType === "SOFP") {
        const hasAssets = template.sections.some(
          (s) => s.code.includes("ASSET") || s.name.toLowerCase().includes("asset")
        );
        const hasLiabilities = template.sections.some(
          (s) => s.code.includes("LIAB") || s.name.toLowerCase().includes("liabilit")
        );
        const hasEquity = template.sections.some(
          (s) => s.code.includes("EQUITY") || s.name.toLowerCase().includes("equity")
        );

        if (!hasAssets) warnings.push("SOFP template may be missing Assets section");
        if (!hasLiabilities) warnings.push("SOFP template may be missing Liabilities section");
        if (!hasEquity) warnings.push("SOFP template may be missing Equity section");
      }

      return {
        isValid: errors.length === 0,
        errors,
        warnings,
        stats: {
          sectionCount: template.sections.length,
          lineItemCount: totalLineItems,
          detailLineCount: detailLineItems,
          unmappedAccountCount: unmapped.length,
        },
      };
    } catch (error) {
      console.error("Error validating template:", error);
      throw error;
    }
  }

  // --------------------------------------------------------------------------
  // Helper Methods
  // --------------------------------------------------------------------------

  /**
   * Clear default template flag for a given type/scope
   */
  private async clearDefaultTemplate(
    templateType: FSTemplateType,
    scope: FSTemplateScope,
    companyId?: string,
    consolidationGroupId?: string
  ) {
    const where: Prisma.FSTemplateWhereInput = {
      templateType,
      scope,
      isDefault: true,
    };

    if (scope === "COMPANY" && companyId) {
      where.companyId = companyId;
    }
    if (scope === "GROUP" && consolidationGroupId) {
      where.consolidationGroupId = consolidationGroupId;
    }

    await prisma.fSTemplate.updateMany({
      where,
      data: { isDefault: false },
    });
  }

  /**
   * Clone a section recursively with all line items
   */
  private async cloneSectionRecursive(
    source: any,
    newTemplateId: string,
    newParentId: string | null,
    sectionIdMap: Map<string, string>
  ) {
    // Create the section
    const newSection = await prisma.fSTemplateSection.create({
      data: {
        templateId: newTemplateId,
        name: source.name,
        code: source.code,
        parentSectionId: newParentId,
        sortOrder: source.sortOrder,
        level: source.level,
        showSectionHeader: source.showSectionHeader,
        collapsible: source.collapsible,
        headerBold: source.headerBold,
        headerFontSize: source.headerFontSize,
        headerBackgroundColor: source.headerBackgroundColor,
      },
    });

    sectionIdMap.set(source.id, newSection.id);

    // Clone line items
    for (const lineItem of source.lineItems || []) {
      const newLineItem = await prisma.fSLineItem.create({
        data: {
          sectionId: newSection.id,
          lineItemType: lineItem.lineItemType,
          code: lineItem.code,
          label: lineItem.label,
          description: lineItem.description,
          sortOrder: lineItem.sortOrder,
          formulaType: lineItem.formulaType,
          formulaExpression: lineItem.formulaExpression,
          referencedLineItems: lineItem.referencedLineItems,
          signConvention: lineItem.signConvention,
          reverseSign: lineItem.reverseSign,
          indentLevel: lineItem.indentLevel,
          isBold: lineItem.isBold,
          isItalic: lineItem.isItalic,
          fontSize: lineItem.fontSize,
          fontColor: lineItem.fontColor,
          backgroundColor: lineItem.backgroundColor,
          topBorder: lineItem.topBorder,
          bottomBorder: lineItem.bottomBorder,
          hideIfZero: lineItem.hideIfZero,
        },
      });

      // Clone account mappings
      for (const mapping of lineItem.accountMappings || []) {
        await prisma.fSAccountMapping.create({
          data: {
            lineItemId: newLineItem.id,
            accountId: mapping.accountId,
            consolidatedAccountId: mapping.consolidatedAccountId,
            accountCodePattern: mapping.accountCodePattern,
            aggregationWeight: mapping.aggregationWeight,
          },
        });
      }
    }

    // Clone child sections
    for (const childSection of source.childSections || []) {
      await this.cloneSectionRecursive(childSection, newTemplateId, newSection.id, sectionIdMap);
    }

    return newSection;
  }

  /**
   * Check if an account code matches a pattern
   * Supports wildcards: * for any characters, ? for single character
   */
  private matchesPattern(accountCode: string, pattern: string): boolean {
    const regexPattern = pattern.replace(/\*/g, ".*").replace(/\?/g, ".");
    const regex = new RegExp(`^${regexPattern}$`, "i");
    return regex.test(accountCode);
  }
}
