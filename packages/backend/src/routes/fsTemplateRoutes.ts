// FILE: packages/backend/src/routes/fsTemplateRoutes.ts
// Financial Statement Reports API Routes (Trial Balance, Dimensional P&L, Dimensional BS)

import { Router, Request, Response } from "express";
import { ConsolidatedTrialBalanceService } from "../services/ConsolidatedTrialBalanceService";
import { DimensionalPLService } from "../services/reporting/DimensionalPLService";
import prisma from "../config/database";

const router = Router();
const consolidatedTBService = new ConsolidatedTrialBalanceService();
const dimensionalPLService = new DimensionalPLService();

// Simple authentication placeholder
const authenticateUser = (req: Request, res: Response, next: any) => {
  next();
};

// =============================================================================
// Trial Balance Routes
// =============================================================================

/**
 * GET /api/fs-templates/trial-balance
 * Get trial balance for group or company
 * Query params:
 *   - entityType: 'group' | 'company' (required)
 *   - entityId: string (required)
 *   - periods: comma-separated periods e.g., "2024-12,2023-12" (required)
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

// =============================================================================
// Dimensional P&L Routes
// =============================================================================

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

// =============================================================================
// Dimensional Balance Sheet Routes
// =============================================================================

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
 * POST /api/fs-templates/dimensional-bs/category-accounts
 * Get accounts within a specific balance sheet category (for drill-down)
 */
router.post("/dimensional-bs/category-accounts", authenticateUser, async (req: Request, res: Response) => {
  try {
    const {
      consolidationGroupId,
      companyId,
      periodEnd,
      comparativePeriodEnd,
      accountType,
      balanceSheetCategory,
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

    if (!accountType || !["Assets", "Liabilities"].includes(accountType)) {
      return res.status(400).json({
        success: false,
        message: "accountType must be one of: Assets, Liabilities",
      });
    }

    if (!balanceSheetCategory) {
      return res.status(400).json({
        success: false,
        message: "balanceSheetCategory is required",
      });
    }

    // Get accounts by category
    const { DimensionalBSService } = await import("../services/reporting/DimensionalBSService");
    const service = new DimensionalBSService();

    const accounts = await service.getAccountsByCategory(
      {
        consolidationGroupId,
        companyId,
        periodEnd,
        comparativePeriodEnd,
      },
      accountType,
      balanceSheetCategory
    );

    res.json({
      success: true,
      accounts,
      count: accounts.length,
      category: balanceSheetCategory,
    });
  } catch (error: any) {
    console.error("Error fetching category accounts:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to fetch category accounts",
      error: process.env.NODE_ENV === "development" ? error.stack : undefined,
    });
  }
});

// =============================================================================
// Notes to Financial Statements Routes
// =============================================================================

/**
 * POST /api/fs-templates/notes-to-financials/generate
 * Generate Notes to Financial Statements report
 *
 * Body:
 * - consolidationGroupId or companyId (required)
 * - periodEnd: YYYY-MM (required)
 * - comparativePeriodEnd: YYYY-MM (optional)
 * - includeZeroBalances: boolean (optional, default false)
 */
router.post("/notes-to-financials/generate", authenticateUser, async (req: Request, res: Response) => {
  try {
    const {
      consolidationGroupId,
      companyId,
      periodEnd,
      comparativePeriodEnd,
      includeZeroBalances,
    } = req.body;

    if (!consolidationGroupId && !companyId) {
      return res.status(400).json({
        success: false,
        message: "Either consolidationGroupId or companyId is required",
      });
    }

    if (!periodEnd) {
      return res.status(400).json({
        success: false,
        message: "periodEnd is required",
      });
    }

    const { NotesToFinancialsService } = await import(
      "../services/reporting/NotesToFinancialsService"
    );
    const service = new NotesToFinancialsService();

    const report = await service.generateNotesToFinancials({
      consolidationGroupId,
      companyId,
      periodEnd,
      comparativePeriodEnd,
      includeZeroBalances: includeZeroBalances ?? false,
    });

    res.json({
      success: true,
      report,
    });
  } catch (error: any) {
    console.error("Error generating notes to financials:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to generate notes to financials",
      error: process.env.NODE_ENV === "development" ? error.stack : undefined,
    });
  }
});

// =============================================================================
// Notes to Income Statement (P&L) Routes
// =============================================================================

/**
 * POST /api/fs-templates/notes-to-pl/generate
 * Generate Notes to Income Statement (P&L) report
 *
 * Body:
 * - consolidationGroupId or companyId (required)
 * - periodEnd: YYYY-MM, YYYY-QN, YYYY, or YYYY-MM:YYYY-MM (required)
 * - comparativePeriodEnd: same formats (optional)
 * - includeZeroBalances: boolean (optional, default false)
 */
router.post("/notes-to-pl/generate", authenticateUser, async (req: Request, res: Response) => {
  try {
    const {
      consolidationGroupId,
      companyId,
      periodEnd,
      comparativePeriodEnd,
      includeZeroBalances,
    } = req.body;

    if (!consolidationGroupId && !companyId) {
      return res.status(400).json({
        success: false,
        message: "Either consolidationGroupId or companyId is required",
      });
    }

    if (!periodEnd) {
      return res.status(400).json({
        success: false,
        message: "periodEnd is required",
      });
    }

    const { NotesToPLService } = await import(
      "../services/reporting/NotesToPLService"
    );
    const service = new NotesToPLService();

    const report = await service.generateNotesToPL({
      consolidationGroupId,
      companyId,
      periodEnd,
      comparativePeriodEnd,
      includeZeroBalances: includeZeroBalances ?? false,
    });

    res.json({
      success: true,
      report,
    });
  } catch (error: any) {
    console.error("Error generating notes to P&L:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to generate notes to P&L",
      error: process.env.NODE_ENV === "development" ? error.stack : undefined,
    });
  }
});

// =============================================================================
// Cash Flow Statement Routes
// =============================================================================

/**
 * POST /api/fs-templates/cash-flow-statement/generate
 * Generate cash flow statement using indirect method
 *
 * Body:
 * - consolidationGroupId or companyId (required)
 * - periodEnd: YYYY-MM (month), YYYY-QN (quarter), YYYY (annual), or YYYY-MM:YYYY-MM (range) (required)
 * - comparativePeriodEnd: YYYY-MM (month), YYYY-QN (quarter), YYYY (annual), or YYYY-MM:YYYY-MM (range) (optional)
 */
router.post("/cash-flow-statement/generate", authenticateUser, async (req: Request, res: Response) => {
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

    const cfsPeriodFormats = [
      /^\d{4}-\d{2}$/,           // Month: YYYY-MM
      /^\d{4}-Q[1-4]$/,          // Quarter: YYYY-QN
      /^\d{4}$/,                 // Annual: YYYY
      /^\d{4}-\d{2}:\d{4}-\d{2}$/ // Range: YYYY-MM:YYYY-MM
    ];

    if (!cfsPeriodFormats.some(regex => regex.test(periodEnd))) {
      return res.status(400).json({
        success: false,
        message: "periodEnd must be in format: YYYY-MM (month), YYYY-QN (quarter), YYYY (annual), or YYYY-MM:YYYY-MM (range)",
      });
    }

    if (comparativePeriodEnd && !cfsPeriodFormats.some(regex => regex.test(comparativePeriodEnd))) {
      return res.status(400).json({
        success: false,
        message: "comparativePeriodEnd must be in format: YYYY-MM (month), YYYY-QN (quarter), YYYY (annual), or YYYY-MM:YYYY-MM (range)",
      });
    }

    // Generate cash flow statement
    const { CashFlowStatementService } = await import("../services/reporting/CashFlowStatementService");
    const service = new CashFlowStatementService();

    const report = await service.generateCashFlowStatement({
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
    console.error("Error generating cash flow statement:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to generate cash flow statement",
      error: process.env.NODE_ENV === "development" ? error.stack : undefined,
    });
  }
});

/**
 * GET /api/fs-templates/cash-flow-statement/adjustments
 * Get all adjustments for a period
 *
 * Query params:
 * - entityType: 'group' | 'company' (required)
 * - entityId: string (required)
 * - period: YYYY-MM (required)
 */
router.get("/cash-flow-statement/adjustments", authenticateUser, async (req: Request, res: Response) => {
  try {
    const { entityType, entityId, period } = req.query;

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

    if (!period || !/^\d{4}-\d{2}$/.test(period as string)) {
      return res.status(400).json({
        success: false,
        message: "period is required (format: YYYY-MM)",
      });
    }

    const { CashFlowAdjustmentService } = await import("../services/CashFlowAdjustmentService");
    const service = new CashFlowAdjustmentService();

    const adjustments = await service.getAdjustments(
      entityId as string,
      period as string,
      entityType === "group"
    );

    res.json({
      success: true,
      adjustments,
      count: adjustments.length,
    });
  } catch (error: any) {
    console.error("Error fetching cash flow adjustments:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to fetch cash flow adjustments",
    });
  }
});

/**
 * POST /api/fs-templates/cash-flow-statement/adjustments
 * Create a new cash flow adjustment
 *
 * Body:
 * - consolidationGroupId or companyId (required)
 * - period: YYYY-MM (required)
 * - cashFlowSection: "Operating" | "Investing" | "Financing" (required)
 * - lineItem: string (required)
 * - adjustmentType: "override" | "addition" | "reclassification" (required)
 * - description: string (required)
 * - amount: number (required)
 * - currency: string (optional, default: "USD")
 * - sourceLineItem: string (optional, required for reclassification)
 * - supportingDocRef: string (optional)
 */
router.post("/cash-flow-statement/adjustments", authenticateUser, async (req: Request, res: Response) => {
  try {
    const { CashFlowAdjustmentService } = await import("../services/CashFlowAdjustmentService");
    const service = new CashFlowAdjustmentService();

    const adjustment = await service.createAdjustment(req.body);

    res.status(201).json({
      success: true,
      adjustment,
    });
  } catch (error: any) {
    console.error("Error creating cash flow adjustment:", error);
    res.status(400).json({
      success: false,
      message: error.message || "Failed to create cash flow adjustment",
    });
  }
});

/**
 * PUT /api/fs-templates/cash-flow-statement/adjustments/:id
 * Update an existing cash flow adjustment
 */
router.put("/cash-flow-statement/adjustments/:id", authenticateUser, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const { CashFlowAdjustmentService } = await import("../services/CashFlowAdjustmentService");
    const service = new CashFlowAdjustmentService();

    const adjustment = await service.updateAdjustment(id, req.body);

    res.json({
      success: true,
      adjustment,
    });
  } catch (error: any) {
    console.error("Error updating cash flow adjustment:", error);
    res.status(400).json({
      success: false,
      message: error.message || "Failed to update cash flow adjustment",
    });
  }
});

/**
 * DELETE /api/fs-templates/cash-flow-statement/adjustments/:id
 * Delete a cash flow adjustment
 */
router.delete("/cash-flow-statement/adjustments/:id", authenticateUser, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const { CashFlowAdjustmentService } = await import("../services/CashFlowAdjustmentService");
    const service = new CashFlowAdjustmentService();

    await service.deleteAdjustment(id);

    res.json({
      success: true,
      message: "Adjustment deleted successfully",
    });
  } catch (error: any) {
    console.error("Error deleting cash flow adjustment:", error);
    res.status(400).json({
      success: false,
      message: error.message || "Failed to delete cash flow adjustment",
    });
  }
});

/**
 * POST /api/fs-templates/cash-flow-statement/adjustments/:id/approve
 * Approve a cash flow adjustment
 */
router.post("/cash-flow-statement/adjustments/:id/approve", authenticateUser, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { approvedBy } = req.body;

    if (!approvedBy) {
      return res.status(400).json({
        success: false,
        message: "approvedBy is required",
      });
    }

    const { CashFlowAdjustmentService } = await import("../services/CashFlowAdjustmentService");
    const service = new CashFlowAdjustmentService();

    const adjustment = await service.approveAdjustment(id, approvedBy);

    res.json({
      success: true,
      adjustment,
    });
  } catch (error: any) {
    console.error("Error approving cash flow adjustment:", error);
    res.status(400).json({
      success: false,
      message: error.message || "Failed to approve cash flow adjustment",
    });
  }
});

/**
 * GET /api/fs-templates/cash-flow-statement/adjustments/summary
 * Get adjustments summary by section
 */
router.get("/cash-flow-statement/adjustments/summary", authenticateUser, async (req: Request, res: Response) => {
  try {
    const { entityType, entityId, period } = req.query;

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

    if (!period || !/^\d{4}-\d{2}$/.test(period as string)) {
      return res.status(400).json({
        success: false,
        message: "period is required (format: YYYY-MM)",
      });
    }

    const { CashFlowAdjustmentService } = await import("../services/CashFlowAdjustmentService");
    const service = new CashFlowAdjustmentService();

    const summary = await service.getAdjustmentsSummary(
      entityId as string,
      period as string,
      entityType === "group"
    );

    res.json({
      success: true,
      summary,
    });
  } catch (error: any) {
    console.error("Error fetching adjustments summary:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to fetch adjustments summary",
    });
  }
});

// =============================================================================
// Liabilities Analysis Routes
// =============================================================================

/**
 * POST /api/fs-templates/liabilities-analysis/accounts
 * Get available liability accounts from consolidated COA (group-only)
 *
 * Body:
 * - consolidationGroupId (required)
 */
router.post("/liabilities-analysis/accounts", authenticateUser, async (req: Request, res: Response) => {
  try {
    const { consolidationGroupId } = req.body;

    if (!consolidationGroupId) {
      return res.status(400).json({
        success: false,
        message: "consolidationGroupId is required",
      });
    }

    const { LiabilitiesAnalysisService } = await import("../services/reporting/LiabilitiesAnalysisService");
    const service = new LiabilitiesAnalysisService();

    const accounts = await service.getLiabilityAccounts({
      consolidationGroupId,
    });

    res.json({
      success: true,
      accounts,
      count: accounts.length,
    });
  } catch (error: any) {
    console.error("Error fetching liability accounts:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to fetch liability accounts",
      error: process.env.NODE_ENV === "development" ? error.stack : undefined,
    });
  }
});

/**
 * POST /api/fs-templates/liabilities-analysis/generate
 * Generate consolidated liabilities analysis report (group-only)
 *
 * Body:
 * - consolidationGroupId (required)
 * - periodEnd: YYYY-MM (month), YYYY-QN (quarter), YYYY (annual), or YYYY-MM:YYYY-MM (range) (required)
 * - selectedAccountCodes: string[] (required, non-empty) — account codes from consolidated COA
 */
router.post("/liabilities-analysis/generate", authenticateUser, async (req: Request, res: Response) => {
  try {
    const {
      consolidationGroupId,
      periodEnd,
      selectedAccountCodes,
    } = req.body;

    // Validation
    if (!consolidationGroupId) {
      return res.status(400).json({
        success: false,
        message: "consolidationGroupId is required",
      });
    }

    if (!periodEnd) {
      return res.status(400).json({
        success: false,
        message: "periodEnd is required (format: YYYY-MM, YYYY-QN, YYYY, or YYYY-MM:YYYY-MM)",
      });
    }

    const periodFormats = [
      /^\d{4}-\d{2}$/,
      /^\d{4}-Q[1-4]$/,
      /^\d{4}$/,
      /^\d{4}-\d{2}:\d{4}-\d{2}$/,
    ];

    if (!periodFormats.some(regex => regex.test(periodEnd))) {
      return res.status(400).json({
        success: false,
        message: "periodEnd must be in format: YYYY-MM (month), YYYY-QN (quarter), YYYY (annual), or YYYY-MM:YYYY-MM (range)",
      });
    }

    if (!selectedAccountCodes || !Array.isArray(selectedAccountCodes) || selectedAccountCodes.length === 0) {
      return res.status(400).json({
        success: false,
        message: "selectedAccountCodes is required and must be a non-empty array",
      });
    }

    const { LiabilitiesAnalysisService } = await import("../services/reporting/LiabilitiesAnalysisService");
    const service = new LiabilitiesAnalysisService();

    const report = await service.generateLiabilitiesAnalysis({
      consolidationGroupId,
      periodEnd,
      selectedAccountCodes,
    });

    res.json({
      success: true,
      report,
    });
  } catch (error: any) {
    console.error("Error generating liabilities analysis:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to generate liabilities analysis",
      error: process.env.NODE_ENV === "development" ? error.stack : undefined,
    });
  }
});

// =============================================================================
// Statement of Changes in Equity (SOCE) Routes
// =============================================================================

/**
 * POST /api/fs-templates/soce/generate
 * Generate Statement of Changes in Equity
 *
 * Body:
 * - consolidationGroupId or companyId (required)
 * - fiscalYearEnd: YYYY-MM (required) - The last month of the fiscal year (e.g., "2024-12")
 */
router.post("/soce/generate", authenticateUser, async (req: Request, res: Response) => {
  try {
    const {
      consolidationGroupId,
      companyId,
      fiscalYearEnd,
    } = req.body;

    // Validation
    if (!consolidationGroupId && !companyId) {
      return res.status(400).json({
        success: false,
        message: "Either consolidationGroupId or companyId is required",
      });
    }

    if (!fiscalYearEnd) {
      return res.status(400).json({
        success: false,
        message: "fiscalYearEnd is required (format: YYYY-MM, e.g., '2024-12')",
      });
    }

    if (!/^\d{4}-\d{2}$/.test(fiscalYearEnd)) {
      return res.status(400).json({
        success: false,
        message: "fiscalYearEnd must be in format YYYY-MM (e.g., '2024-12')",
      });
    }

    // Generate SOCE
    const { SOCEService } = await import("../services/reporting/SOCEService");
    const service = new SOCEService();

    const report = await service.generateSOCE({
      consolidationGroupId,
      companyId,
      fiscalYearEnd,
    });

    res.json({
      success: true,
      report,
    });
  } catch (error: any) {
    console.error("Error generating SOCE:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to generate Statement of Changes in Equity",
      error: process.env.NODE_ENV === "development" ? error.stack : undefined,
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
