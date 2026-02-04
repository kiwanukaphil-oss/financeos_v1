// FILE: packages/backend/src/routes/fsTemplateRoutes.ts
// Financial Statement Template Designer API Routes

import { Router, Request, Response } from "express";
import { FSTemplateType, FSLineItemType, FSTemplateScope } from "@prisma/client";
import { FSTemplateService } from "../services/financial-statements/FSTemplateService";
import { FSGeneratorService } from "../services/financial-statements/FSGeneratorService";
import { ConsolidatedTrialBalanceService } from "../services/ConsolidatedTrialBalanceService";
import { DimensionalPLService } from "../services/reporting/DimensionalPLService";
import prisma from "../config/database";

const router = Router();
const fsTemplateService = new FSTemplateService();
const fsGeneratorService = new FSGeneratorService();
const consolidatedTBService = new ConsolidatedTrialBalanceService();
const dimensionalPLService = new DimensionalPLService();

// Simple authentication placeholder
const authenticateUser = (req: Request, res: Response, next: any) => {
  next();
};

// =============================================================================
// Template Routes
// =============================================================================

/**
 * GET /api/fs-templates
 * List all templates with optional filters
 * Query params: templateType, scope, companyId, consolidationGroupId, isActive
 */
router.get("/", authenticateUser, async (req: Request, res: Response) => {
  try {
    const { templateType, scope, companyId, consolidationGroupId, isActive } = req.query;

    const filters: any = {};
    if (templateType) filters.templateType = templateType as FSTemplateType;
    if (scope) filters.scope = scope as FSTemplateScope;
    if (companyId) filters.companyId = companyId as string;
    if (consolidationGroupId) filters.consolidationGroupId = consolidationGroupId as string;
    if (isActive !== undefined) filters.isActive = isActive === "true";

    const templates = await fsTemplateService.getTemplates(filters);

    res.json({
      success: true,
      templates,
      count: templates.length,
    });
  } catch (error: any) {
    console.error("Error fetching templates:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to fetch templates",
    });
  }
});

/**
 * GET /api/fs-templates/trial-balance
 * Get trial balance for group or company
 * Query params:
 *   - entityType: 'group' | 'company' (required)
 *   - entityId: string (required)
 *   - periods: comma-separated periods e.g., "2024-12,2023-12" (required)
 *
 * IMPORTANT: This route MUST be defined BEFORE /:id to avoid "trial-balance" being treated as an ID
 */
router.get("/trial-balance", authenticateUser, async (req: Request, res: Response) => {
  try {
    const { entityType, entityId, periods } = req.query;

    if (!entityType || !["group", "company"].includes(entityType as string)) {
      return res.status(400).json({
        success: false,
        message: "entityType must be 'group' or 'company'",
      });
    }

    if (!entityId) {
      return res.status(400).json({
        success: false,
        message: "entityId is required",
      });
    }

    if (!periods) {
      return res.status(400).json({
        success: false,
        message: "periods is required (comma-separated, e.g., '2024-12,2023-12')",
      });
    }

    const periodList = (periods as string).split(",").map(p => p.trim());
    const results: any[] = [];

    if (entityType === "group") {
      // Use the consolidated trial balance service for groups
      for (const period of periodList) {
        const tbResult = await consolidatedTBService.generateConsolidatedTB(
          entityId as string,
          period
        );

        // Transform to single-column format
        const rows = tbResult.trialBalance.map(entry => ({
          accountCode: entry.accountCode,
          accountName: entry.accountName,
          accountType: entry.accountType,
          balance: entry.netBalance,
          isEliminated: entry.isEliminated,
          eliminationReason: entry.eliminationReason,
        }));

        results.push({
          period,
          currency: tbResult.consolidationCurrency,
          rows,
          summary: tbResult.summary,
          validation: tbResult.validation,
        });
      }
    } else {
      // Single company trial balance
      const company = await prisma.company.findUnique({
        where: { id: entityId as string },
      });

      if (!company) {
        return res.status(404).json({
          success: false,
          message: "Company not found",
        });
      }

      for (const period of periodList) {
        const rows = await generateCompanyTrialBalance(entityId as string, period);

        // Calculate totals
        const totalDebits = rows.reduce((sum, r) => sum + Math.max(0, r.balance), 0);
        const totalCredits = rows.reduce((sum, r) => sum + Math.abs(Math.min(0, r.balance)), 0);

        results.push({
          period,
          currency: company.functionalCurrency,
          rows,
          summary: {
            totalDebits,
            totalCredits,
            isBalanced: Math.abs(totalDebits - totalCredits) < 0.01,
            totalAccounts: rows.length,
          },
        });
      }
    }

    res.json({
      success: true,
      entityType,
      entityId,
      trialBalances: results,
    });
  } catch (error: any) {
    console.error("Error generating trial balance:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to generate trial balance",
    });
  }
});

/**
 * GET /api/fs-templates/:id
 * Get a single template with full structure
 */
router.get("/:id", authenticateUser, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const template = await fsTemplateService.getTemplateById(id);

    res.json({
      success: true,
      template,
    });
  } catch (error: any) {
    console.error("Error fetching template:", error);
    res.status(404).json({
      success: false,
      message: error.message || "Template not found",
    });
  }
});

/**
 * POST /api/fs-templates
 * Create a new template
 */
router.post("/", authenticateUser, async (req: Request, res: Response) => {
  try {
    const {
      name,
      description,
      templateType,
      scope,
      companyId,
      consolidationGroupId,
      reportingStandard,
      isDefault,
      defaultFontFamily,
      defaultFontSize,
      numberFormat,
      negativeFormat,
      showCentsInTotals,
      indentPixels,
    } = req.body;

    // Validate required fields
    if (!name) {
      return res.status(400).json({
        success: false,
        message: "Template name is required",
      });
    }

    if (!templateType || !Object.values(FSTemplateType).includes(templateType)) {
      return res.status(400).json({
        success: false,
        message: "Valid template type is required (SOFP, PL, CASH_FLOW, EQUITY)",
      });
    }

    if (!scope || !Object.values(FSTemplateScope).includes(scope)) {
      return res.status(400).json({
        success: false,
        message: "Valid scope is required (COMPANY, GROUP)",
      });
    }

    const template = await fsTemplateService.createTemplate({
      name,
      description,
      templateType,
      scope,
      companyId,
      consolidationGroupId,
      reportingStandard,
      isDefault,
      defaultFontFamily,
      defaultFontSize,
      numberFormat,
      negativeFormat,
      showCentsInTotals,
      indentPixels,
      createdBy: (req as any).user?.id || "system",
    });

    res.status(201).json({
      success: true,
      message: "Template created successfully",
      template,
    });
  } catch (error: any) {
    console.error("Error creating template:", error);

    if (error.code === "P2002") {
      return res.status(400).json({
        success: false,
        message: "A template with this name already exists for this scope",
      });
    }

    res.status(500).json({
      success: false,
      message: error.message || "Failed to create template",
    });
  }
});

/**
 * PUT /api/fs-templates/:id
 * Update a template
 */
router.put("/:id", authenticateUser, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const {
      name,
      description,
      reportingStandard,
      isDefault,
      isActive,
      defaultFontFamily,
      defaultFontSize,
      numberFormat,
      negativeFormat,
      showCentsInTotals,
      indentPixels,
      versionNotes,
    } = req.body;

    const template = await fsTemplateService.updateTemplate(id, {
      name,
      description,
      reportingStandard,
      isDefault,
      isActive,
      defaultFontFamily,
      defaultFontSize,
      numberFormat,
      negativeFormat,
      showCentsInTotals,
      indentPixels,
      versionNotes,
    });

    res.json({
      success: true,
      message: "Template updated successfully",
      template,
    });
  } catch (error: any) {
    console.error("Error updating template:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to update template",
    });
  }
});

/**
 * DELETE /api/fs-templates/:id
 * Delete (deactivate) a template
 */
router.delete("/:id", authenticateUser, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    await fsTemplateService.deleteTemplate(id);

    res.json({
      success: true,
      message: "Template deleted successfully",
    });
  } catch (error: any) {
    console.error("Error deleting template:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to delete template",
    });
  }
});

/**
 * POST /api/fs-templates/:id/clone
 * Clone a template
 */
router.post("/:id/clone", authenticateUser, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { newName, targetScope, targetCompanyId, targetGroupId } = req.body;

    if (!newName) {
      return res.status(400).json({
        success: false,
        message: "New template name is required",
      });
    }

    const template = await fsTemplateService.cloneTemplate(
      id,
      newName,
      targetScope,
      targetCompanyId,
      targetGroupId
    );

    res.status(201).json({
      success: true,
      message: "Template cloned successfully",
      template,
    });
  } catch (error: any) {
    console.error("Error cloning template:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to clone template",
    });
  }
});

/**
 * GET /api/fs-templates/default/:templateType/:scope
 * Get the default template for a type/scope
 */
router.get(
  "/default/:templateType/:scope",
  authenticateUser,
  async (req: Request, res: Response) => {
    try {
      const { templateType, scope } = req.params;
      const { companyId, consolidationGroupId } = req.query;

      const template = await fsTemplateService.getDefaultTemplate(
        templateType as FSTemplateType,
        scope as FSTemplateScope,
        companyId as string,
        consolidationGroupId as string
      );

      if (!template) {
        return res.status(404).json({
          success: false,
          message: "No default template found for this type and scope",
        });
      }

      res.json({
        success: true,
        template,
      });
    } catch (error: any) {
      console.error("Error fetching default template:", error);
      res.status(500).json({
        success: false,
        message: error.message || "Failed to fetch default template",
      });
    }
  }
);

/**
 * POST /api/fs-templates/:id/validate
 * Validate a template for completeness
 */
router.post("/:id/validate", authenticateUser, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const validation = await fsTemplateService.validateTemplate(id);

    res.json({
      success: true,
      validation,
    });
  } catch (error: any) {
    console.error("Error validating template:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to validate template",
    });
  }
});

/**
 * GET /api/fs-templates/:id/unmapped-accounts
 * Get accounts not mapped to any line item
 * Query params:
 *   - excludeEliminated: boolean - exclude accounts marked for intercompany elimination (default: false)
 */
router.get("/:id/unmapped-accounts", authenticateUser, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const excludeEliminated = req.query.excludeEliminated === 'true';

    const unmappedAccounts = await fsTemplateService.getUnmappedAccounts(id, { excludeEliminated });

    res.json({
      success: true,
      unmappedAccounts,
      count: unmappedAccounts.length,
    });
  } catch (error: any) {
    console.error("Error fetching unmapped accounts:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to fetch unmapped accounts",
    });
  }
});

// =============================================================================
// Section Routes
// =============================================================================

/**
 * POST /api/fs-templates/:id/sections
 * Create a section in a template
 */
router.post("/:id/sections", authenticateUser, async (req: Request, res: Response) => {
  try {
    const { id: templateId } = req.params;
    const {
      name,
      code,
      parentSectionId,
      sortOrder,
      level,
      showSectionHeader,
      collapsible,
      headerBold,
      headerFontSize,
      headerBackgroundColor,
    } = req.body;

    if (!name || !code) {
      return res.status(400).json({
        success: false,
        message: "Section name and code are required",
      });
    }

    const section = await fsTemplateService.createSection({
      templateId,
      name,
      code,
      parentSectionId,
      sortOrder,
      level,
      showSectionHeader,
      collapsible,
      headerBold,
      headerFontSize,
      headerBackgroundColor,
    });

    res.status(201).json({
      success: true,
      message: "Section created successfully",
      section,
    });
  } catch (error: any) {
    console.error("Error creating section:", error);

    if (error.code === "P2002") {
      return res.status(400).json({
        success: false,
        message: "A section with this code already exists in the template",
      });
    }

    res.status(500).json({
      success: false,
      message: error.message || "Failed to create section",
    });
  }
});

/**
 * PUT /api/fs-templates/:templateId/sections/:sectionId
 * Update a section
 */
router.put(
  "/:templateId/sections/:sectionId",
  authenticateUser,
  async (req: Request, res: Response) => {
    try {
      const { sectionId } = req.params;
      const {
        name,
        code,
        parentSectionId,
        sortOrder,
        level,
        showSectionHeader,
        collapsible,
        headerBold,
        headerFontSize,
        headerBackgroundColor,
      } = req.body;

      const section = await fsTemplateService.updateSection(sectionId, {
        name,
        code,
        parentSectionId,
        sortOrder,
        level,
        showSectionHeader,
        collapsible,
        headerBold,
        headerFontSize,
        headerBackgroundColor,
      });

      res.json({
        success: true,
        message: "Section updated successfully",
        section,
      });
    } catch (error: any) {
      console.error("Error updating section:", error);
      res.status(500).json({
        success: false,
        message: error.message || "Failed to update section",
      });
    }
  }
);

/**
 * DELETE /api/fs-templates/:templateId/sections/:sectionId
 * Delete a section
 */
router.delete(
  "/:templateId/sections/:sectionId",
  authenticateUser,
  async (req: Request, res: Response) => {
    try {
      const { sectionId } = req.params;

      await fsTemplateService.deleteSection(sectionId);

      res.json({
        success: true,
        message: "Section deleted successfully",
      });
    } catch (error: any) {
      console.error("Error deleting section:", error);
      res.status(500).json({
        success: false,
        message: error.message || "Failed to delete section",
      });
    }
  }
);

/**
 * PUT /api/fs-templates/:id/sections/reorder
 * Reorder sections within a template
 */
router.put("/:id/sections/reorder", authenticateUser, async (req: Request, res: Response) => {
  try {
    const { id: templateId } = req.params;
    const { sectionIds } = req.body;

    if (!sectionIds || !Array.isArray(sectionIds)) {
      return res.status(400).json({
        success: false,
        message: "sectionIds array is required",
      });
    }

    await fsTemplateService.reorderSections(templateId, sectionIds);

    res.json({
      success: true,
      message: "Sections reordered successfully",
    });
  } catch (error: any) {
    console.error("Error reordering sections:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to reorder sections",
    });
  }
});

// =============================================================================
// Line Item Routes
// =============================================================================

/**
 * POST /api/fs-sections/:sectionId/line-items
 * Create a line item in a section
 * Body params:
 *   - insertAfterLineItemId: Optional - Insert after this line item (shifts subsequent items)
 */
router.post(
  "/sections/:sectionId/line-items",
  authenticateUser,
  async (req: Request, res: Response) => {
    try {
      const { sectionId } = req.params;
      const {
        lineItemType,
        code,
        label,
        description,
        sortOrder,
        formulaType,
        formulaExpression,
        referencedLineItems,
        signConvention,
        reverseSign,
        indentLevel,
        isBold,
        isItalic,
        fontSize,
        fontColor,
        backgroundColor,
        topBorder,
        bottomBorder,
        hideIfZero,
        insertAfterLineItemId,
      } = req.body;

      // Label is optional for BLANK line items
      if (!lineItemType || !code || (!label && lineItemType !== 'BLANK')) {
        return res.status(400).json({
          success: false,
          message: "Line item type, code, and label are required (label optional for BLANK)",
        });
      }

      if (!Object.values(FSLineItemType).includes(lineItemType)) {
        return res.status(400).json({
          success: false,
          message: "Invalid line item type (HEADER, DETAIL, SUBTOTAL, TOTAL, BLANK, FORMULA)",
        });
      }

      const lineItem = await fsTemplateService.createLineItem(
        {
          sectionId,
          lineItemType,
          code,
          label,
          description,
          sortOrder,
          formulaType,
          formulaExpression,
          referencedLineItems,
          signConvention,
          reverseSign,
          indentLevel,
          isBold,
          isItalic,
          fontSize,
          fontColor,
          backgroundColor,
          topBorder,
          bottomBorder,
          hideIfZero,
        },
        insertAfterLineItemId
      );

      res.status(201).json({
        success: true,
        message: "Line item created successfully",
        lineItem,
      });
    } catch (error: any) {
      console.error("Error creating line item:", error);

      if (error.code === "P2002") {
        return res.status(400).json({
          success: false,
          message: "A line item with this code already exists in the section",
        });
      }

      res.status(500).json({
        success: false,
        message: error.message || "Failed to create line item",
      });
    }
  }
);

/**
 * PUT /api/fs-line-items/:id
 * Update a line item
 */
router.put("/line-items/:id", authenticateUser, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const {
      lineItemType,
      code,
      label,
      description,
      sortOrder,
      formulaType,
      formulaExpression,
      referencedLineItems,
      signConvention,
      reverseSign,
      indentLevel,
      isBold,
      isItalic,
      fontSize,
      fontColor,
      backgroundColor,
      topBorder,
      bottomBorder,
      hideIfZero,
      isActive,
    } = req.body;

    const lineItem = await fsTemplateService.updateLineItem(id, {
      lineItemType,
      code,
      label,
      description,
      sortOrder,
      formulaType,
      formulaExpression,
      referencedLineItems,
      signConvention,
      reverseSign,
      indentLevel,
      isBold,
      isItalic,
      fontSize,
      fontColor,
      backgroundColor,
      topBorder,
      bottomBorder,
      hideIfZero,
      isActive,
    });

    res.json({
      success: true,
      message: "Line item updated successfully",
      lineItem,
    });
  } catch (error: any) {
    console.error("Error updating line item:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to update line item",
    });
  }
});

/**
 * DELETE /api/fs-line-items/:id
 * Delete a line item
 */
router.delete("/line-items/:id", authenticateUser, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    await fsTemplateService.deleteLineItem(id);

    res.json({
      success: true,
      message: "Line item deleted successfully",
    });
  } catch (error: any) {
    console.error("Error deleting line item:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to delete line item",
    });
  }
});

/**
 * PUT /api/fs-sections/:sectionId/line-items/reorder
 * Reorder line items within a section
 */
router.put(
  "/sections/:sectionId/line-items/reorder",
  authenticateUser,
  async (req: Request, res: Response) => {
    try {
      const { sectionId } = req.params;
      const { lineItemIds } = req.body;

      if (!lineItemIds || !Array.isArray(lineItemIds)) {
        return res.status(400).json({
          success: false,
          message: "lineItemIds array is required",
        });
      }

      await fsTemplateService.reorderLineItems(sectionId, lineItemIds);

      res.json({
        success: true,
        message: "Line items reordered successfully",
      });
    } catch (error: any) {
      console.error("Error reordering line items:", error);
      res.status(500).json({
        success: false,
        message: error.message || "Failed to reorder line items",
      });
    }
  }
);

// =============================================================================
// Account Mapping Routes
// =============================================================================

/**
 * GET /api/fs-line-items/:id/mappings
 * Get all account mappings for a line item
 */
router.get("/line-items/:id/mappings", authenticateUser, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const mappings = await fsTemplateService.getAccountMappings(id);

    res.json({
      success: true,
      mappings,
      count: mappings.length,
    });
  } catch (error: any) {
    console.error("Error fetching account mappings:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to fetch account mappings",
    });
  }
});

/**
 * POST /api/fs-line-items/:id/mappings
 * Create account mapping(s) for a line item
 */
router.post("/line-items/:id/mappings", authenticateUser, async (req: Request, res: Response) => {
  try {
    const { id: lineItemId } = req.params;
    const { accountId, consolidatedAccountId, accountCodePattern, aggregationWeight, mappings } =
      req.body;

    // Bulk mapping mode
    if (mappings && Array.isArray(mappings)) {
      const result = await fsTemplateService.bulkCreateAccountMappings(lineItemId, mappings);

      return res.status(201).json({
        success: true,
        message: `${result.count} account mappings created`,
        count: result.count,
      });
    }

    // Single mapping mode
    if (!accountId && !consolidatedAccountId && !accountCodePattern) {
      return res.status(400).json({
        success: false,
        message:
          "Either accountId, consolidatedAccountId, or accountCodePattern is required",
      });
    }

    const mapping = await fsTemplateService.createAccountMapping({
      lineItemId,
      accountId,
      consolidatedAccountId,
      accountCodePattern,
      aggregationWeight,
    });

    res.status(201).json({
      success: true,
      message: "Account mapping created successfully",
      mapping,
    });
  } catch (error: any) {
    console.error("Error creating account mapping:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to create account mapping",
    });
  }
});

/**
 * DELETE /api/fs-account-mappings/:id
 * Delete an account mapping
 */
router.delete("/account-mappings/:id", authenticateUser, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    await fsTemplateService.deleteAccountMapping(id);

    res.json({
      success: true,
      message: "Account mapping deleted successfully",
    });
  } catch (error: any) {
    console.error("Error deleting account mapping:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to delete account mapping",
    });
  }
});

// =============================================================================
// Statement Generation Routes
// =============================================================================

/**
 * POST /api/fs-statements/generate
 * Generate a financial statement from a template
 */
router.post("/statements/generate", authenticateUser, async (req: Request, res: Response) => {
  try {
    const {
      templateId,
      companyId,
      consolidationGroupId,
      periodEnd,
      comparativePeriod,
      includeMovement,
      includeVariance,
      varianceType,
      suppressZeroLines,
      currency,
    } = req.body;

    if (!templateId) {
      return res.status(400).json({
        success: false,
        message: "Template ID is required",
      });
    }

    if (!periodEnd) {
      return res.status(400).json({
        success: false,
        message: "Period end (YYYY-MM) is required",
      });
    }

    const options = {
      periodEnd,
      comparativePeriod,
      includeMovement,
      includeVariance,
      varianceType,
      suppressZeroLines,
      currency,
    };

    let statement;

    if (companyId) {
      statement = await fsGeneratorService.generateCompanyStatement(
        templateId,
        companyId,
        options
      );
    } else if (consolidationGroupId) {
      statement = await fsGeneratorService.generateConsolidatedStatement(
        templateId,
        consolidationGroupId,
        options
      );
    } else {
      return res.status(400).json({
        success: false,
        message: "Either companyId or consolidationGroupId is required",
      });
    }

    res.json({
      success: true,
      statement,
    });
  } catch (error: any) {
    console.error("Error generating statement:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to generate statement",
    });
  }
});

/**
 * POST /api/fs-templates/dimensional-pl/generate
 * Generate dimensional P&L report (by expenseFunction and revenueType)
 *
 * Body:
 * - consolidationGroupId or companyId (required)
 * - periodEnd: YYYY-MM (month), YYYY-QN (quarter), YYYY (annual), or YYYY-MM:YYYY-MM (range) (required)
 * - comparativePeriodEnd: YYYY-MM (month), YYYY-QN (quarter), YYYY (annual), or YYYY-MM:YYYY-MM (range) (optional)
 */
router.post("/dimensional-pl/generate", authenticateUser, async (req: Request, res: Response) => {
  try {
    const {
      consolidationGroupId,
      companyId,
      periodEnd,
      comparativePeriodEnd,
    } = req.body;

    // Validation
    if (!consolidationGroupId && !companyId) {
      return res.status(400).json({
        success: false,
        message: "Either consolidationGroupId or companyId is required",
      });
    }

    if (!periodEnd) {
      return res.status(400).json({
        success: false,
        message: "periodEnd is required (format: YYYY-MM, YYYY-QN, YYYY, or YYYY-MM:YYYY-MM)",
      });
    }

    // Validate period format - supports multiple formats
    const periodFormats = [
      /^\d{4}-\d{2}$/,           // Month: YYYY-MM
      /^\d{4}-Q[1-4]$/,          // Quarter: YYYY-QN
      /^\d{4}$/,                 // Annual: YYYY
      /^\d{4}-\d{2}:\d{4}-\d{2}$/ // Range: YYYY-MM:YYYY-MM
    ];

    if (!periodFormats.some(regex => regex.test(periodEnd))) {
      return res.status(400).json({
        success: false,
        message: "periodEnd must be in format: YYYY-MM (month), YYYY-QN (quarter), YYYY (annual), or YYYY-MM:YYYY-MM (range)",
      });
    }

    if (comparativePeriodEnd && !periodFormats.some(regex => regex.test(comparativePeriodEnd))) {
      return res.status(400).json({
        success: false,
        message: "comparativePeriodEnd must be in format: YYYY-MM (month), YYYY-QN (quarter), YYYY (annual), or YYYY-MM:YYYY-MM (range)",
      });
    }

    // Generate dimensional P&L
    const report = await dimensionalPLService.generateDimensionalPL({
      consolidationGroupId,
      companyId,
      periodEnd,
      comparativePeriodEnd,
    });

    res.json({
      success: true,
      report,
    });
  } catch (error: any) {
    console.error("Error generating dimensional P&L:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to generate dimensional P&L",
      error: process.env.NODE_ENV === "development" ? error.stack : undefined,
    });
  }
});

/**
 * POST /api/fs-templates/dimensional-pl/unclassified
 * Get unclassified transactions (missing dimension tags)
 *
 * Body:
 * - consolidationGroupId or companyId (required)
 * - periodEnd: YYYY-MM (required)
 * - category: "Revenue" or "Expense" (required)
 */
router.post("/dimensional-pl/unclassified", authenticateUser, async (req: Request, res: Response) => {
  try {
    const {
      consolidationGroupId,
      companyId,
      periodEnd,
      category,
    } = req.body;

    // Validation
    if (!consolidationGroupId && !companyId) {
      return res.status(400).json({
        success: false,
        message: "Either consolidationGroupId or companyId is required",
      });
    }

    if (!periodEnd) {
      return res.status(400).json({
        success: false,
        message: "periodEnd is required (format: YYYY-MM)",
      });
    }

    if (!/^\d{4}-\d{2}$/.test(periodEnd)) {
      return res.status(400).json({
        success: false,
        message: "periodEnd must be in format YYYY-MM",
      });
    }

    if (!category || !["Revenue", "Expense"].includes(category)) {
      return res.status(400).json({
        success: false,
        message: "category must be either 'Revenue' or 'Expense'",
      });
    }

    // Get unclassified transactions
    const transactions = await dimensionalPLService.getUnclassifiedTransactions(
      {
        consolidationGroupId,
        companyId,
        periodEnd,
      },
      category as "Revenue" | "Expense"
    );

    res.json({
      success: true,
      transactions,
      count: transactions.length,
    });
  } catch (error: any) {
    console.error("Error fetching unclassified transactions:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to fetch unclassified transactions",
      error: process.env.NODE_ENV === "development" ? error.stack : undefined,
    });
  }
});

/**
 * POST /api/fs-templates/dimensional-bs/generate
 * Generate dimensional balance sheet grouped by balanceSheetCategory tags
 */
router.post("/dimensional-bs/generate", authenticateUser, async (req: Request, res: Response) => {
  try {
    const {
      consolidationGroupId,
      companyId,
      periodEnd,
      comparativePeriodEnd,
    } = req.body;

    // Validation
    if (!consolidationGroupId && !companyId) {
      return res.status(400).json({
        success: false,
        message: "Either consolidationGroupId or companyId is required",
      });
    }

    if (!periodEnd) {
      return res.status(400).json({
        success: false,
        message: "periodEnd is required (format: YYYY-MM)",
      });
    }

    // Validate periodEnd format
    if (!/^\d{4}-\d{2}$/.test(periodEnd)) {
      return res.status(400).json({
        success: false,
        message: "periodEnd must be in format YYYY-MM",
      });
    }

    // Generate dimensional balance sheet
    const { DimensionalBSService } = await import("../services/reporting/DimensionalBSService");
    const service = new DimensionalBSService();

    const report = await service.generateDimensionalBS({
      consolidationGroupId,
      companyId,
      periodEnd,
      comparativePeriodEnd,
    });

    res.json({
      success: true,
      report,
    });
  } catch (error: any) {
    console.error("Error generating dimensional balance sheet:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to generate dimensional balance sheet",
      error: process.env.NODE_ENV === "development" ? error.stack : undefined,
    });
  }
});

/**
 * POST /api/fs-templates/dimensional-bs/unclassified
 * Get unclassified accounts (missing balanceSheetCategory tags)
 */
router.post("/dimensional-bs/unclassified", authenticateUser, async (req: Request, res: Response) => {
  try {
    const {
      consolidationGroupId,
      companyId,
      periodEnd,
      accountType,
    } = req.body;

    // Validation
    if (!consolidationGroupId && !companyId) {
      return res.status(400).json({
        success: false,
        message: "Either consolidationGroupId or companyId is required",
      });
    }

    if (!periodEnd) {
      return res.status(400).json({
        success: false,
        message: "periodEnd is required (format: YYYY-MM)",
      });
    }

    if (!accountType || !["Assets", "Liabilities", "Equity"].includes(accountType)) {
      return res.status(400).json({
        success: false,
        message: "accountType must be one of: Assets, Liabilities, Equity",
      });
    }

    // Get unclassified accounts
    const { DimensionalBSService } = await import("../services/reporting/DimensionalBSService");
    const service = new DimensionalBSService();

    const accounts = await service.getUnclassifiedAccounts(
      {
        consolidationGroupId,
        companyId,
        periodEnd,
      },
      accountType
    );

    res.json({
      success: true,
      accounts,
      count: accounts.length,
    });
  } catch (error: any) {
    console.error("Error fetching unclassified accounts:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to fetch unclassified accounts",
      error: process.env.NODE_ENV === "development" ? error.stack : undefined,
    });
  }
});

/**
 * POST /api/fs-statements/comparative
 * Generate a comparative financial statement with multiple periods
 */
router.post("/statements/comparative", authenticateUser, async (req: Request, res: Response) => {
  try {
    const {
      templateId,
      companyId,
      consolidationGroupId,
      periods, // Array of period strings e.g., ["2024-12", "2023-12"]
      includeMovement,
      includeVariance,
      suppressZeroLines,
    } = req.body;

    if (!templateId) {
      return res.status(400).json({
        success: false,
        message: "Template ID is required",
      });
    }

    if (!periods || !Array.isArray(periods) || periods.length < 1) {
      return res.status(400).json({
        success: false,
        message: "At least one period is required",
      });
    }

    const statements = [];

    for (const period of periods) {
      const options = {
        periodEnd: period,
        comparativePeriod: periods[periods.indexOf(period) + 1],
        includeMovement,
        includeVariance,
        suppressZeroLines,
      };

      let statement;
      if (companyId) {
        statement = await fsGeneratorService.generateCompanyStatement(
          templateId,
          companyId,
          options
        );
      } else if (consolidationGroupId) {
        statement = await fsGeneratorService.generateConsolidatedStatement(
          templateId,
          consolidationGroupId,
          options
        );
      }

      if (statement) {
        statements.push(statement);
      }
    }

    res.json({
      success: true,
      statements,
      periods,
    });
  } catch (error: any) {
    console.error("Error generating comparative statement:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to generate comparative statement",
    });
  }
});

// =============================================================================
// Trial Balance Helper Functions
// =============================================================================

/**
 * Helper function to generate single-company trial balance
 */
async function generateCompanyTrialBalance(companyId: string, period: string) {
  // Parse period to date range
  const { startDate, endDate } = parsePeriodToDates(period);

  // Get all active accounts for the company
  const accounts = await prisma.account.findMany({
    where: {
      companyId,
      isActive: true,
    },
    orderBy: [
      { accountType: 'asc' },
      { accountCode: 'asc' },
    ],
  });

  const rows: Array<{
    accountCode: string;
    accountName: string;
    accountType: string;
    balance: number;
  }> = [];

  for (const account of accounts) {
    // Determine if balance sheet or P&L account
    const category = normalizeAccountCategory(account.accountType, account.financialStatementCategory);
    const isBalanceSheet = ['assets', 'liabilities', 'equity'].includes(category);

    // Get transactions
    const dateFilter = isBalanceSheet
      ? { lte: endDate }
      : { gte: startDate, lte: endDate };

    const transactionLines = await prisma.transactionLine.findMany({
      where: {
        accountId: account.id,
        transaction: {
          transactionDate: dateFilter as any,
        },
      },
    });

    let debit = 0;
    let credit = 0;

    for (const line of transactionLines) {
      debit += Number(line.debitAmountFunctional || 0);
      credit += Number(line.creditAmountFunctional || 0);
    }

    const netBalance = debit - credit;

    // Only include accounts with balances
    if (Math.abs(netBalance) > 0.001 || Math.abs(debit) > 0.001 || Math.abs(credit) > 0.001) {
      rows.push({
        accountCode: account.accountCode,
        accountName: account.accountName,
        accountType: normalizeAccountTypeForDisplay(category),
        balance: netBalance,
      });
    }
  }

  return rows;
}

/**
 * Parse period string to date range
 */
function parsePeriodToDates(period: string): { startDate: Date; endDate: Date } {
  // Yearly format: "2023"
  if (/^\d{4}$/.test(period)) {
    const year = parseInt(period, 10);
    return {
      startDate: new Date(Date.UTC(year, 0, 1)),
      endDate: new Date(Date.UTC(year, 11, 31)),
    };
  }

  // Quarterly format: "2023-Q1"
  if (/^\d{4}-Q[1-4]$/.test(period)) {
    const [y, qStr] = period.split("-");
    const year = parseInt(y, 10);
    const q = parseInt(qStr.substring(1), 10);
    const endMonth = q * 3 - 1;
    const endDate = new Date(Date.UTC(year, endMonth + 1, 0));
    return { startDate: new Date(Date.UTC(year, 0, 1)), endDate };
  }

  // Monthly format: "2023-01"
  if (/^\d{4}-\d{2}$/.test(period)) {
    const [y, m] = period.split("-");
    const year = parseInt(y, 10);
    const month = parseInt(m, 10) - 1;
    const endDate = new Date(Date.UTC(year, month + 1, 0));
    return { startDate: new Date(Date.UTC(year, 0, 1)), endDate };
  }

  const now = new Date();
  return { startDate: now, endDate: now };
}

/**
 * Normalize account category
 */
function normalizeAccountCategory(
  accountType: string | null | undefined,
  financialStatementCategory?: string | null
): string {
  const category = ((financialStatementCategory || accountType || "") as string).toLowerCase();

  if (category.includes("asset")) return "assets";
  if (category.includes("liabilit")) return "liabilities";
  if (category.includes("equity") || category.includes("capital")) return "equity";
  if (category.includes("revenue") || category.includes("income") || category.includes("sales")) return "revenue";
  if (category.includes("expense") || category.includes("cost")) return "expenses";

  if (accountType) {
    const t = accountType.toLowerCase();
    if (t === "assets") return "assets";
    if (t === "liabilities") return "liabilities";
    if (t === "equity") return "equity";
    if (t === "revenue") return "revenue";
    if (t === "expense") return "expenses";
  }
  return "assets";
}

/**
 * Normalize account type for display
 */
function normalizeAccountTypeForDisplay(category: string): string {
  switch (category.toLowerCase()) {
    case "assets": return "Assets";
    case "liabilities": return "Liabilities";
    case "equity": return "Equity";
    case "revenue": return "Revenue";
    case "expenses": return "Expenses";
    default: return "Assets";
  }
}

export default router;
