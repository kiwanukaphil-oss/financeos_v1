/**
 * Jurisdiction Admin Routes
 *
 * Responsible for: CRUD for tax jurisdictions, filtering by region/status, and jurisdiction statistics
 * NOT responsible for: Tax bracket or rate configuration (delegated to admin/taxConfigRoutes)
 *
 * Key functions:
 *   - GET /: List all jurisdictions with optional filtering by active status, region, and search term
 *   - GET /active: List only active jurisdictions (optimized for dropdown population)
 *   - GET /statistics: Get aggregate jurisdiction statistics
 *   - POST /: Create a new tax jurisdiction
 *   - DELETE /:id/hard: Permanently delete a jurisdiction (vs. soft-delete on DELETE /:id)
 *
 * Dependencies: services/admin/JurisdictionService, middleware/errorHandler, utils/logger
 *
 * Notes: Supports both soft-delete (DELETE /:id) and hard-delete (DELETE /:id/hard). Region list is dynamically derived from existing jurisdiction data.
 */

import express, { Request, Response } from 'express';
import { asyncHandler } from '../../middleware/errorHandler';
import { loggers } from '../../utils/logger';
import jurisdictionService from '../../services/admin/JurisdictionService';

const router = express.Router();
const log = loggers.service;

/**
 * GET /api/admin/jurisdictions
 * Get all jurisdictions with optional filtering
 */
router.get('/', asyncHandler(async (req: Request, res: Response) => {
  const { isActive, region, searchTerm } = req.query;

  const filter: any = {};

  if (isActive !== undefined) {
    filter.isActive = isActive === 'true';
  }

  if (region) {
    filter.region = region as string;
  }

  if (searchTerm) {
    filter.searchTerm = searchTerm as string;
  }

  const jurisdictions = await jurisdictionService.getAllJurisdictions(filter);

  res.json({
    success: true,
    jurisdictions,
    count: jurisdictions.length,
  });
}));

/**
 * GET /api/admin/jurisdictions/active
 * Get only active jurisdictions (for dropdowns)
 */
router.get('/active', asyncHandler(async (req: Request, res: Response) => {
  const jurisdictions = await jurisdictionService.getActiveJurisdictions();

  res.json({
    success: true,
    jurisdictions,
    count: jurisdictions.length,
  });
}));

/**
 * GET /api/admin/jurisdictions/regions
 * Get available regions
 */
router.get('/regions', asyncHandler(async (req: Request, res: Response) => {
  const regions = await jurisdictionService.getAvailableRegions();

  res.json({
    success: true,
    regions,
  });
}));

/**
 * GET /api/admin/jurisdictions/statistics
 * Get jurisdiction statistics
 */
router.get('/statistics', asyncHandler(async (req: Request, res: Response) => {
  const statistics = await jurisdictionService.getStatistics();

  res.json({
    success: true,
    statistics,
  });
}));

/**
 * GET /api/admin/jurisdictions/:id
 * Get jurisdiction by ID
 */
router.get('/:id', asyncHandler(async (req: Request, res: Response) => {
  const jurisdiction = await jurisdictionService.getJurisdictionById(req.params.id);

  if (!jurisdiction) {
    return res.status(404).json({
      success: false,
      error: 'Jurisdiction not found',
    });
  }

  res.json({
    success: true,
    jurisdiction,
  });
}));

/**
 * POST /api/admin/jurisdictions
 * Create a new jurisdiction
 */
router.post('/', asyncHandler(async (req: Request, res: Response) => {
  const jurisdiction = await jurisdictionService.createJurisdiction(req.body);

  log.info({ jurisdictionId: jurisdiction.id }, 'Jurisdiction created');

  res.status(201).json({
    success: true,
    message: 'Jurisdiction created successfully',
    jurisdiction,
  });
}));

/**
 * PUT /api/admin/jurisdictions/:id
 * Update a jurisdiction
 */
router.put('/:id', asyncHandler(async (req: Request, res: Response) => {
  const jurisdiction = await jurisdictionService.updateJurisdiction(req.params.id, req.body);

  log.info({ jurisdictionId: jurisdiction.id }, 'Jurisdiction updated');

  res.json({
    success: true,
    message: 'Jurisdiction updated successfully',
    jurisdiction,
  });
}));

/**
 * DELETE /api/admin/jurisdictions/:id
 * Soft delete a jurisdiction
 */
router.delete('/:id', asyncHandler(async (req: Request, res: Response) => {
  const jurisdiction = await jurisdictionService.deleteJurisdiction(req.params.id);

  log.info({ jurisdictionId: req.params.id }, 'Jurisdiction deactivated');

  res.json({
    success: true,
    message: 'Jurisdiction deactivated successfully',
    jurisdiction,
  });
}));

/**
 * DELETE /api/admin/jurisdictions/:id/hard
 * Hard delete a jurisdiction (permanent)
 */
router.delete('/:id/hard', asyncHandler(async (req: Request, res: Response) => {
  const jurisdiction = await jurisdictionService.hardDeleteJurisdiction(req.params.id);

  log.info({ jurisdictionId: req.params.id }, 'Jurisdiction permanently deleted');

  res.json({
    success: true,
    message: 'Jurisdiction permanently deleted',
    jurisdiction,
  });
}));

export default router;
