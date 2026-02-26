/**
 * Dimension Routes
 *
 * Responsible for: CRUD for dimension values (departments, cost centres, projects, etc.), including merge, bulk remap, and usage tracking
 * NOT responsible for: Dimensional financial reporting (delegated to DimensionalPLService and DimensionalBSService)
 *
 * Key functions:
 *   - GET /:companyId/:type/values: List dimension values for a company and type (for dropdowns/autocomplete)
 *   - POST /:companyId/:type/values: Create a new dimension value
 *   - PUT /:companyId/:type/values/:id: Update an existing dimension value
 *   - POST /:companyId/:type/merge: Merge two dimension values into one
 *   - POST /:companyId/:type/bulk-remap: Bulk remap transaction lines from one dimension value to another
 *
 * Dependencies: services/dimensionService, validation/dimensionSchemas, middleware/errorHandler, utils/logger
 *
 * Notes: Dimension types are validated via Zod schema. Merge and bulk-remap operations update all associated transaction lines.
 */

import { Router, Request, Response } from "express";
import * as dimensionService from "../services/dimensionService";
import {
  createDimensionValueSchema,
  updateDimensionValueSchema,
  mergeDimensionValuesSchema,
  bulkRemapSchema,
  dimensionTypeSchema,
  getDimensionValuesQuerySchema,
} from "../validation/dimensionSchemas";
import { asyncHandler } from "../middleware/errorHandler";
import { loggers } from "../utils/logger";

const log = loggers.service;
const router = Router();

// ==============================================================================
// GET DIMENSION VALUES
// ==============================================================================

/**
 * GET /api/dimensions/:companyId/:type/values
 * Get dimension values for dropdown/autocomplete
 */
router.get(
  "/:companyId/:type/values",
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { companyId, type } = req.params;

    // Validate dimension type
    const validationType = dimensionTypeSchema.safeParse(type);
    if (!validationType.success) {
      res.status(400).json({
        success: false,
        error: "Invalid dimension type",
        details: validationType.error.errors,
      });
      return;
    }

    // Parse query parameters
    const queryValidation = getDimensionValuesQuerySchema.safeParse(
      req.query
    );
    if (!queryValidation.success) {
      res.status(400).json({
        success: false,
        error: "Invalid query parameters",
        details: queryValidation.error.errors,
      });
      return;
    }

    const { includeInactive } = queryValidation.data;

    // Get dimension values
    const values = includeInactive
      ? await dimensionService.getAllDimensionValues(
          companyId,
          validationType.data
        )
      : await dimensionService.getDimensionValues(
          companyId,
          validationType.data
        );

    res.json({
      success: true,
      dimensionType: type,
      values,
      count: values.length,
    });
  })
);

/**
 * GET /api/dimensions/:companyId/:type/values/:id
 * Get a specific dimension value by ID
 */
router.get(
  "/:companyId/:type/values/:id",
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { id } = req.params;

    const value = await dimensionService.getDimensionValueById(id);

    if (!value) {
      res.status(404).json({ success: false, error: "Dimension value not found" });
      return;
    }

    res.json({ success: true, value });
  })
);

// ==============================================================================
// CREATE DIMENSION VALUE
// ==============================================================================

/**
 * POST /api/dimensions/:companyId/:type/values
 * Create a new dimension value
 */
router.post(
  "/:companyId/:type/values",
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { companyId, type } = req.params;

    // Validate dimension type
    const validationType = dimensionTypeSchema.safeParse(type);
    if (!validationType.success) {
      res.status(400).json({
        success: false,
        error: "Invalid dimension type",
        details: validationType.error.errors,
      });
      return;
    }

    // Validate request body
    const validation = createDimensionValueSchema.safeParse(req.body);
    if (!validation.success) {
      res.status(400).json({
        success: false,
        error: "Invalid request body",
        details: validation.error.errors,
      });
      return;
    }

    const { value, createdBy } = validation.data;

    // Create dimension value
    const dimensionValue = await dimensionService.createDimensionValue({
      companyId,
      dimensionType: validationType.data,
      value,
      createdBy: createdBy || req.body.userId, // Use userId from auth middleware if available
    });

    res.status(201).json({
      success: true,
      message: "Dimension value created successfully",
      dimensionValue,
    });
  })
);

// ==============================================================================
// UPDATE DIMENSION VALUE
// ==============================================================================

/**
 * PUT /api/dimensions/:companyId/:type/values/:id
 * Update a dimension value (rename)
 */
router.put(
  "/:companyId/:type/values/:id",
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { id, type } = req.params;

    // Validate dimension type
    const validationType = dimensionTypeSchema.safeParse(type);
    if (!validationType.success) {
      res.status(400).json({
        success: false,
        error: "Invalid dimension type",
        details: validationType.error.errors,
      });
      return;
    }

    // Validate request body
    const validation = updateDimensionValueSchema.safeParse(req.body);
    if (!validation.success) {
      res.status(400).json({
        success: false,
        error: "Invalid request body",
        details: validation.error.errors,
      });
      return;
    }

    const { value } = validation.data;

    // Update dimension value
    const dimensionValue = await dimensionService.updateDimensionValue(
      id,
      value,
      validationType.data
    );

    res.json({
      success: true,
      message: "Dimension value updated successfully",
      dimensionValue,
    });
  })
);

// ==============================================================================
// DEACTIVATE / REACTIVATE
// ==============================================================================

/**
 * DELETE /api/dimensions/:companyId/:type/values/:id
 * Deactivate a dimension value (soft delete)
 */
router.delete(
  "/:companyId/:type/values/:id",
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { id } = req.params;

    const dimensionValue = await dimensionService.deactivateDimensionValue(
      id
    );

    res.json({
      success: true,
      message: "Dimension value deactivated successfully",
      dimensionValue,
    });
  })
);

/**
 * POST /api/dimensions/:companyId/:type/values/:id/activate
 * Reactivate a dimension value
 */
router.post(
  "/:companyId/:type/values/:id/activate",
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { id } = req.params;

    const dimensionValue = await dimensionService.reactivateDimensionValue(
      id
    );

    res.json({
      success: true,
      message: "Dimension value reactivated successfully",
      dimensionValue,
    });
  })
);

// ==============================================================================
// MERGE DIMENSION VALUES
// ==============================================================================

/**
 * POST /api/dimensions/:companyId/:type/merge
 * Merge multiple dimension values into a target value
 */
router.post(
  "/:companyId/:type/merge",
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { companyId, type } = req.params;

    // Validate dimension type
    const validationType = dimensionTypeSchema.safeParse(type);
    if (!validationType.success) {
      res.status(400).json({
        success: false,
        error: "Invalid dimension type",
        details: validationType.error.errors,
      });
      return;
    }

    // Validate request body
    const validation = mergeDimensionValuesSchema.safeParse(req.body);
    if (!validation.success) {
      res.status(400).json({
        success: false,
        error: "Invalid request body",
        details: validation.error.errors,
      });
      return;
    }

    const { targetValueId, sourceValueIds } = validation.data;

    // Merge dimension values
    const result = await dimensionService.mergeDimensionValues(
      companyId,
      validationType.data,
      targetValueId,
      sourceValueIds
    );

    res.json({
      success: true,
      message: "Dimension values merged successfully",
      result,
    });
  })
);

// ==============================================================================
// STATISTICS & REPORTING
// ==============================================================================

/**
 * GET /api/dimensions/:companyId/stats
 * Get dimension value statistics
 */
router.get(
  "/:companyId/stats",
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { companyId } = req.params;

    const stats = await dimensionService.getDimensionValueStats(companyId);

    res.json({
      success: true,
      companyId,
      statistics: stats,
    });
  })
);

/**
 * GET /api/dimensions/:companyId/cleanup-report
 * Generate cleanup report showing potential duplicates and unused values
 */
router.get(
  "/:companyId/cleanup-report",
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { companyId } = req.params;

    const report = await dimensionService.generateCleanupReport(companyId);

    res.json({
      success: true,
      companyId,
      report,
      generatedAt: new Date().toISOString(),
    });
  })
);

// ==============================================================================
// BULK REMAP
// ==============================================================================

/**
 * POST /api/dimensions/:companyId/:type/bulk-remap
 * Bulk remap dimension values
 */
router.post(
  "/:companyId/:type/bulk-remap",
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { companyId, type } = req.params;

    // Validate dimension type
    const validationType = dimensionTypeSchema.safeParse(type);
    if (!validationType.success) {
      res.status(400).json({
        success: false,
        error: "Invalid dimension type",
        details: validationType.error.errors,
      });
      return;
    }

    // Validate request body
    const validation = bulkRemapSchema.safeParse(req.body);
    if (!validation.success) {
      res.status(400).json({
        success: false,
        error: "Invalid request body",
        details: validation.error.errors,
      });
      return;
    }

    const { mappings } = validation.data;

    // Bulk remap
    const results = await dimensionService.bulkRemapDimensionValues(
      companyId,
      validationType.data,
      mappings
    );

    res.json({
      success: true,
      message: "Bulk remap completed successfully",
      results,
      totalMappings: mappings.length,
      totalLinesUpdated: results.reduce(
        (sum, r) => sum + r.updatedLines,
        0
      ),
    });
  })
);

// ==============================================================================
// COPY FROM ANOTHER COMPANY
// ==============================================================================

/**
 * POST /api/dimensions/:companyId/:type/copy-from
 * Copy dimension values from another company
 */
router.post(
  "/:companyId/:type/copy-from",
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { companyId, type } = req.params;
    const { sourceCompanyId } = req.body;

    // Validate dimension type
    const validationType = dimensionTypeSchema.safeParse(type);
    if (!validationType.success) {
      res.status(400).json({
        success: false,
        error: "Invalid dimension type",
        details: validationType.error.errors,
      });
      return;
    }

    if (!sourceCompanyId) {
      res.status(400).json({
        success: false,
        error: "sourceCompanyId is required",
      });
      return;
    }

    // Copy dimension values
    const results = await dimensionService.copyDimensionValuesFromCompany(
      companyId,
      sourceCompanyId,
      validationType.data,
      req.body.userId
    );

    res.json({
      success: true,
      message: "Dimension values copied successfully",
      results,
    });
  })
);

export default router;
