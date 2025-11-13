// FILE: packages/backend/src/routes/admin/jurisdictionRoutes.ts
// Routes for managing tax jurisdictions

import express, { Request, Response } from 'express';
import jurisdictionService from '../../services/admin/JurisdictionService';

const router = express.Router();

/**
 * GET /api/admin/jurisdictions
 * Get all jurisdictions with optional filtering
 */
router.get('/', async (req: Request, res: Response) => {
  try {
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
  } catch (error) {
    console.error('Failed to get jurisdictions:', error);
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to get jurisdictions',
    });
  }
});

/**
 * GET /api/admin/jurisdictions/active
 * Get only active jurisdictions (for dropdowns)
 */
router.get('/active', async (req: Request, res: Response) => {
  try {
    const jurisdictions = await jurisdictionService.getActiveJurisdictions();

    res.json({
      success: true,
      jurisdictions,
      count: jurisdictions.length,
    });
  } catch (error) {
    console.error('Failed to get active jurisdictions:', error);
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to get active jurisdictions',
    });
  }
});

/**
 * GET /api/admin/jurisdictions/regions
 * Get available regions
 */
router.get('/regions', async (req: Request, res: Response) => {
  try {
    const regions = await jurisdictionService.getAvailableRegions();

    res.json({
      success: true,
      regions,
    });
  } catch (error) {
    console.error('Failed to get regions:', error);
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to get regions',
    });
  }
});

/**
 * GET /api/admin/jurisdictions/statistics
 * Get jurisdiction statistics
 */
router.get('/statistics', async (req: Request, res: Response) => {
  try {
    const statistics = await jurisdictionService.getStatistics();

    res.json({
      success: true,
      statistics,
    });
  } catch (error) {
    console.error('Failed to get statistics:', error);
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to get statistics',
    });
  }
});

/**
 * GET /api/admin/jurisdictions/:id
 * Get jurisdiction by ID
 */
router.get('/:id', async (req: Request, res: Response) => {
  try {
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
  } catch (error) {
    console.error('Failed to get jurisdiction:', error);
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to get jurisdiction',
    });
  }
});

/**
 * POST /api/admin/jurisdictions
 * Create a new jurisdiction
 */
router.post('/', async (req: Request, res: Response) => {
  try {
    const jurisdiction = await jurisdictionService.createJurisdiction(req.body);

    res.status(201).json({
      success: true,
      message: 'Jurisdiction created successfully',
      jurisdiction,
    });
  } catch (error) {
    console.error('Failed to create jurisdiction:', error);
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to create jurisdiction',
    });
  }
});

/**
 * PUT /api/admin/jurisdictions/:id
 * Update a jurisdiction
 */
router.put('/:id', async (req: Request, res: Response) => {
  try {
    const jurisdiction = await jurisdictionService.updateJurisdiction(req.params.id, req.body);

    res.json({
      success: true,
      message: 'Jurisdiction updated successfully',
      jurisdiction,
    });
  } catch (error) {
    console.error('Failed to update jurisdiction:', error);
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to update jurisdiction',
    });
  }
});

/**
 * DELETE /api/admin/jurisdictions/:id
 * Soft delete a jurisdiction
 */
router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const jurisdiction = await jurisdictionService.deleteJurisdiction(req.params.id);

    res.json({
      success: true,
      message: 'Jurisdiction deactivated successfully',
      jurisdiction,
    });
  } catch (error) {
    console.error('Failed to delete jurisdiction:', error);
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to delete jurisdiction',
    });
  }
});

/**
 * DELETE /api/admin/jurisdictions/:id/hard
 * Hard delete a jurisdiction (permanent)
 */
router.delete('/:id/hard', async (req: Request, res: Response) => {
  try {
    const jurisdiction = await jurisdictionService.hardDeleteJurisdiction(req.params.id);

    res.json({
      success: true,
      message: 'Jurisdiction permanently deleted',
      jurisdiction,
    });
  } catch (error) {
    console.error('Failed to hard delete jurisdiction:', error);
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to permanently delete jurisdiction',
    });
  }
});

export default router;
