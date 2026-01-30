// FILE: packages/backend/src/routes/dimensionRoutes.ts
// API routes for dimension value management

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
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { companyId, type } = req.params;

      // Validate dimension type
      const validationType = dimensionTypeSchema.safeParse(type);
      if (!validationType.success) {
        res.status(400).json({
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
        dimensionType: type,
        values,
        count: values.length,
      });
    } catch (error: any) {
      console.error("Error fetching dimension values:", error);
      res.status(500).json({
        error: "Failed to fetch dimension values",
        details: error.message,
      });
    }
  }
);

/**
 * GET /api/dimensions/:companyId/:type/values/:id
 * Get a specific dimension value by ID
 */
router.get(
  "/:companyId/:type/values/:id",
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { id } = req.params;

      const value = await dimensionService.getDimensionValueById(id);

      if (!value) {
        res.status(404).json({ error: "Dimension value not found" });
        return;
      }

      res.json(value);
    } catch (error: any) {
      console.error("Error fetching dimension value:", error);
      res.status(500).json({
        error: "Failed to fetch dimension value",
        details: error.message,
      });
    }
  }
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
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { companyId, type } = req.params;

      // Validate dimension type
      const validationType = dimensionTypeSchema.safeParse(type);
      if (!validationType.success) {
        res.status(400).json({
          error: "Invalid dimension type",
          details: validationType.error.errors,
        });
        return;
      }

      // Validate request body
      const validation = createDimensionValueSchema.safeParse(req.body);
      if (!validation.success) {
        res.status(400).json({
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
        message: "Dimension value created successfully",
        dimensionValue,
      });
    } catch (error: any) {
      console.error("Error creating dimension value:", error);
      res.status(500).json({
        error: "Failed to create dimension value",
        details: error.message,
      });
    }
  }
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
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { id, type } = req.params;

      // Validate dimension type
      const validationType = dimensionTypeSchema.safeParse(type);
      if (!validationType.success) {
        res.status(400).json({
          error: "Invalid dimension type",
          details: validationType.error.errors,
        });
        return;
      }

      // Validate request body
      const validation = updateDimensionValueSchema.safeParse(req.body);
      if (!validation.success) {
        res.status(400).json({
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
        message: "Dimension value updated successfully",
        dimensionValue,
      });
    } catch (error: any) {
      console.error("Error updating dimension value:", error);
      res.status(500).json({
        error: "Failed to update dimension value",
        details: error.message,
      });
    }
  }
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
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { id } = req.params;

      const dimensionValue = await dimensionService.deactivateDimensionValue(
        id
      );

      res.json({
        message: "Dimension value deactivated successfully",
        dimensionValue,
      });
    } catch (error: any) {
      console.error("Error deactivating dimension value:", error);
      res.status(500).json({
        error: "Failed to deactivate dimension value",
        details: error.message,
      });
    }
  }
);

/**
 * POST /api/dimensions/:companyId/:type/values/:id/activate
 * Reactivate a dimension value
 */
router.post(
  "/:companyId/:type/values/:id/activate",
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { id } = req.params;

      const dimensionValue = await dimensionService.reactivateDimensionValue(
        id
      );

      res.json({
        message: "Dimension value reactivated successfully",
        dimensionValue,
      });
    } catch (error: any) {
      console.error("Error reactivating dimension value:", error);
      res.status(500).json({
        error: "Failed to reactivate dimension value",
        details: error.message,
      });
    }
  }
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
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { companyId, type } = req.params;

      // Validate dimension type
      const validationType = dimensionTypeSchema.safeParse(type);
      if (!validationType.success) {
        res.status(400).json({
          error: "Invalid dimension type",
          details: validationType.error.errors,
        });
        return;
      }

      // Validate request body
      const validation = mergeDimensionValuesSchema.safeParse(req.body);
      if (!validation.success) {
        res.status(400).json({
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
        message: "Dimension values merged successfully",
        result,
      });
    } catch (error: any) {
      console.error("Error merging dimension values:", error);
      res.status(500).json({
        error: "Failed to merge dimension values",
        details: error.message,
      });
    }
  }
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
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { companyId } = req.params;

      const stats = await dimensionService.getDimensionValueStats(companyId);

      res.json({
        companyId,
        statistics: stats,
      });
    } catch (error: any) {
      console.error("Error fetching dimension stats:", error);
      res.status(500).json({
        error: "Failed to fetch dimension statistics",
        details: error.message,
      });
    }
  }
);

/**
 * GET /api/dimensions/:companyId/cleanup-report
 * Generate cleanup report showing potential duplicates and unused values
 */
router.get(
  "/:companyId/cleanup-report",
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { companyId } = req.params;

      const report = await dimensionService.generateCleanupReport(companyId);

      res.json({
        companyId,
        report,
        generatedAt: new Date().toISOString(),
      });
    } catch (error: any) {
      console.error("Error generating cleanup report:", error);
      res.status(500).json({
        error: "Failed to generate cleanup report",
        details: error.message,
      });
    }
  }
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
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { companyId, type } = req.params;

      // Validate dimension type
      const validationType = dimensionTypeSchema.safeParse(type);
      if (!validationType.success) {
        res.status(400).json({
          error: "Invalid dimension type",
          details: validationType.error.errors,
        });
        return;
      }

      // Validate request body
      const validation = bulkRemapSchema.safeParse(req.body);
      if (!validation.success) {
        res.status(400).json({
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
        message: "Bulk remap completed successfully",
        results,
        totalMappings: mappings.length,
        totalLinesUpdated: results.reduce(
          (sum, r) => sum + r.updatedLines,
          0
        ),
      });
    } catch (error: any) {
      console.error("Error bulk remapping dimension values:", error);
      res.status(500).json({
        error: "Failed to bulk remap dimension values",
        details: error.message,
      });
    }
  }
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
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { companyId, type } = req.params;
      const { sourceCompanyId } = req.body;

      // Validate dimension type
      const validationType = dimensionTypeSchema.safeParse(type);
      if (!validationType.success) {
        res.status(400).json({
          error: "Invalid dimension type",
          details: validationType.error.errors,
        });
        return;
      }

      if (!sourceCompanyId) {
        res.status(400).json({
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
        message: "Dimension values copied successfully",
        results,
      });
    } catch (error: any) {
      console.error("Error copying dimension values:", error);
      res.status(500).json({
        error: "Failed to copy dimension values",
        details: error.message,
      });
    }
  }
);

export default router;
