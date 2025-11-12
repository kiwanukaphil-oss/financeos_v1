// routes/admin/taxConfigRoutes.ts
/**
 * Admin API Routes for Tax Configuration Management
 */

import { Router } from 'express';
import { TaxConfigurationService } from '../../services/payroll/TaxConfigurationService';
import prisma from '../../config/prisma';

const router = Router();

// ============================================================================
// TAX CONFIGURATIONS (PAYE/Income Tax)
// ============================================================================

/**
 * GET /api/admin/tax-configurations
 * List all tax configurations with optional filters
 */
router.get('/tax-configurations', async (req, res) => {
  try {
    const { jurisdiction, taxType, isActive } = req.query;

    const configs = await prisma.taxConfiguration.findMany({
      where: {
        ...(jurisdiction && { jurisdiction: jurisdiction as string }),
        ...(taxType && { taxType: taxType as string }),
        ...(isActive !== undefined && { isActive: isActive === 'true' }),
      },
      orderBy: [
        { jurisdiction: 'asc' },
        { effectiveFrom: 'desc' },
      ],
    });

    res.json({
      success: true,
      data: configs,
      count: configs.length,
    });
  } catch (error: any) {
    console.error('Error fetching tax configurations:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch tax configurations',
      message: error.message,
    });
  }
});

/**
 * GET /api/admin/tax-configurations/:id
 * Get single tax configuration by ID
 */
router.get('/tax-configurations/:id', async (req, res) => {
  try {
    const config = await prisma.taxConfiguration.findUnique({
      where: { id: req.params.id },
      include: {
        companyTaxConfigs: {
          where: { isActive: true },
          take: 10,
        },
      },
    });

    if (!config) {
      return res.status(404).json({
        success: false,
        error: 'Configuration not found',
      });
    }

    res.json({
      success: true,
      data: config,
    });
  } catch (error: any) {
    console.error('Error fetching tax configuration:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch configuration',
      message: error.message,
    });
  }
});

/**
 * POST /api/admin/tax-configurations
 * Create new tax configuration
 */
router.post('/tax-configurations', async (req, res) => {
  try {
    const {
      jurisdiction,
      taxType,
      configName,
      description,
      effectiveFrom,
      effectiveTo,
      taxBrackets,
      calculationMethod,
      currency,
      regulatoryReference,
      isDefault,
    } = req.body;

    // Validate required fields
    if (!jurisdiction || !taxType || !configName || !effectiveFrom || !taxBrackets) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields',
        required: ['jurisdiction', 'taxType', 'configName', 'effectiveFrom', 'taxBrackets'],
      });
    }

    // Validate tax brackets structure
    if (!Array.isArray(taxBrackets) || taxBrackets.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'taxBrackets must be a non-empty array',
      });
    }

    // Create configuration
    const config = await prisma.taxConfiguration.create({
      data: {
        jurisdiction,
        taxType,
        configName,
        description,
        effectiveFrom: new Date(effectiveFrom),
        effectiveTo: effectiveTo ? new Date(effectiveTo) : null,
        taxBrackets: taxBrackets,
        calculationMethod: calculationMethod || 'progressive',
        currency: currency || 'USD',
        regulatoryReference,
        isActive: true,
        isDefault: isDefault || false,
        createdBy: 'admin', // TODO: Get from auth middleware
      },
    });

    // Clear cache
    TaxConfigurationService.clearCache();

    res.status(201).json({
      success: true,
      data: config,
      message: 'Tax configuration created successfully',
    });
  } catch (error: any) {
    console.error('Error creating tax configuration:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to create configuration',
      message: error.message,
    });
  }
});

/**
 * PUT /api/admin/tax-configurations/:id
 * Update tax configuration (creates new version)
 */
router.put('/tax-configurations/:id', async (req, res) => {
  try {
    const { effectiveTo, isActive, ...updateData } = req.body;

    const updated = await prisma.taxConfiguration.update({
      where: { id: req.params.id },
      data: {
        ...(effectiveTo && { effectiveTo: new Date(effectiveTo) }),
        ...(isActive !== undefined && { isActive }),
        ...updateData,
        updatedBy: 'admin', // TODO: Get from auth middleware
      },
    });

    // Clear cache
    TaxConfigurationService.clearCache();

    res.json({
      success: true,
      data: updated,
      message: 'Tax configuration updated successfully',
    });
  } catch (error: any) {
    console.error('Error updating tax configuration:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to update configuration',
      message: error.message,
    });
  }
});

/**
 * DELETE /api/admin/tax-configurations/:id
 * Soft delete (set isActive = false)
 */
router.delete('/tax-configurations/:id', async (req, res) => {
  try {
    await prisma.taxConfiguration.update({
      where: { id: req.params.id },
      data: {
        isActive: false,
        updatedBy: 'admin', // TODO: Get from auth middleware
      },
    });

    // Clear cache
    TaxConfigurationService.clearCache();

    res.json({
      success: true,
      message: 'Configuration deactivated successfully',
    });
  } catch (error: any) {
    console.error('Error deleting tax configuration:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to delete configuration',
      message: error.message,
    });
  }
});

// ============================================================================
// SOCIAL SECURITY CONFIGURATIONS (NSSF, NHIF, etc.)
// ============================================================================

/**
 * GET /api/admin/social-security-configurations
 * List all social security configurations
 */
router.get('/social-security-configurations', async (req, res) => {
  try {
    const { jurisdiction, schemeName } = req.query;

    const configs = await prisma.socialSecurityConfiguration.findMany({
      where: {
        ...(jurisdiction && { jurisdiction: jurisdiction as string }),
        ...(schemeName && { schemeName: schemeName as string }),
      },
      orderBy: [
        { jurisdiction: 'asc' },
        { schemeName: 'asc' },
        { effectiveFrom: 'desc' },
      ],
    });

    res.json({
      success: true,
      data: configs,
      count: configs.length,
    });
  } catch (error: any) {
    console.error('Error fetching social security configurations:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch configurations',
      message: error.message,
    });
  }
});

/**
 * GET /api/admin/social-security-configurations/:id
 * Get single social security configuration by ID
 */
router.get('/social-security-configurations/:id', async (req, res) => {
  try {
    const config = await prisma.socialSecurityConfiguration.findUnique({
      where: { id: req.params.id },
    });

    if (!config) {
      return res.status(404).json({
        success: false,
        error: 'Configuration not found',
      });
    }

    res.json({
      success: true,
      data: config,
    });
  } catch (error: any) {
    console.error('Error fetching social security configuration:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch configuration',
      message: error.message,
    });
  }
});

/**
 * POST /api/admin/social-security-configurations
 * Create new social security configuration
 */
router.post('/social-security-configurations', async (req, res) => {
  try {
    const config = await prisma.socialSecurityConfiguration.create({
      data: {
        ...req.body,
        effectiveFrom: new Date(req.body.effectiveFrom),
        effectiveTo: req.body.effectiveTo ? new Date(req.body.effectiveTo) : null,
        createdBy: 'admin', // TODO: Get from auth middleware
      },
    });

    res.status(201).json({
      success: true,
      data: config,
      message: 'Social security configuration created successfully',
    });
  } catch (error: any) {
    console.error('Error creating social security configuration:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to create configuration',
      message: error.message,
    });
  }
});

/**
 * PUT /api/admin/social-security-configurations/:id
 * Update social security configuration
 */
router.put('/social-security-configurations/:id', async (req, res) => {
  try {
    const updated = await prisma.socialSecurityConfiguration.update({
      where: { id: req.params.id },
      data: {
        ...req.body,
        ...(req.body.effectiveFrom && { effectiveFrom: new Date(req.body.effectiveFrom) }),
        ...(req.body.effectiveTo && { effectiveTo: new Date(req.body.effectiveTo) }),
      },
    });

    res.json({
      success: true,
      data: updated,
      message: 'Configuration updated successfully',
    });
  } catch (error: any) {
    console.error('Error updating social security configuration:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to update configuration',
      message: error.message,
    });
  }
});

/**
 * DELETE /api/admin/social-security-configurations/:id
 * Soft delete (set isActive = false)
 */
router.delete('/social-security-configurations/:id', async (req, res) => {
  try {
    await prisma.socialSecurityConfiguration.update({
      where: { id: req.params.id },
      data: {
        isActive: false,
      },
    });

    res.json({
      success: true,
      message: 'Configuration deactivated successfully',
    });
  } catch (error: any) {
    console.error('Error deleting social security configuration:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to delete configuration',
      message: error.message,
    });
  }
});

// ============================================================================
// WITHHOLDING TAX CONFIGURATIONS
// ============================================================================

/**
 * GET /api/admin/withholding-tax-configurations
 * List all withholding tax configurations
 */
router.get('/withholding-tax-configurations', async (req, res) => {
  try {
    const { jurisdiction, whtType } = req.query;

    const configs = await prisma.withholdingTaxConfiguration.findMany({
      where: {
        ...(jurisdiction && { jurisdiction: jurisdiction as string }),
        ...(whtType && { whtType: whtType as string }),
      },
      orderBy: [
        { jurisdiction: 'asc' },
        { whtType: 'asc' },
        { effectiveFrom: 'desc' },
      ],
    });

    res.json({
      success: true,
      data: configs,
      count: configs.length,
    });
  } catch (error: any) {
    console.error('Error fetching WHT configurations:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch configurations',
      message: error.message,
    });
  }
});

/**
 * GET /api/admin/withholding-tax-configurations/:id
 * Get single withholding tax configuration by ID
 */
router.get('/withholding-tax-configurations/:id', async (req, res) => {
  try {
    const config = await prisma.withholdingTaxConfiguration.findUnique({
      where: { id: req.params.id },
    });

    if (!config) {
      return res.status(404).json({
        success: false,
        error: 'Configuration not found',
      });
    }

    res.json({
      success: true,
      data: config,
    });
  } catch (error: any) {
    console.error('Error fetching WHT configuration:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch configuration',
      message: error.message,
    });
  }
});

/**
 * POST /api/admin/withholding-tax-configurations
 * Create new withholding tax configuration
 */
router.post('/withholding-tax-configurations', async (req, res) => {
  try {
    const config = await prisma.withholdingTaxConfiguration.create({
      data: {
        ...req.body,
        effectiveFrom: new Date(req.body.effectiveFrom),
        effectiveTo: req.body.effectiveTo ? new Date(req.body.effectiveTo) : null,
        createdBy: 'admin', // TODO: Get from auth middleware
      },
    });

    res.status(201).json({
      success: true,
      data: config,
      message: 'WHT configuration created successfully',
    });
  } catch (error: any) {
    console.error('Error creating WHT configuration:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to create configuration',
      message: error.message,
    });
  }
});

/**
 * PUT /api/admin/withholding-tax-configurations/:id
 * Update withholding tax configuration
 */
router.put('/withholding-tax-configurations/:id', async (req, res) => {
  try {
    const updated = await prisma.withholdingTaxConfiguration.update({
      where: { id: req.params.id },
      data: {
        ...req.body,
        ...(req.body.effectiveFrom && { effectiveFrom: new Date(req.body.effectiveFrom) }),
        ...(req.body.effectiveTo && { effectiveTo: new Date(req.body.effectiveTo) }),
      },
    });

    res.json({
      success: true,
      data: updated,
      message: 'WHT configuration updated successfully',
    });
  } catch (error: any) {
    console.error('Error updating WHT configuration:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to update configuration',
      message: error.message,
    });
  }
});

/**
 * DELETE /api/admin/withholding-tax-configurations/:id
 * Soft delete (set isActive = false)
 */
router.delete('/withholding-tax-configurations/:id', async (req, res) => {
  try {
    await prisma.withholdingTaxConfiguration.update({
      where: { id: req.params.id },
      data: {
        isActive: false,
      },
    });

    res.json({
      success: true,
      message: 'WHT configuration deactivated successfully',
    });
  } catch (error: any) {
    console.error('Error deleting WHT configuration:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to delete configuration',
      message: error.message,
    });
  }
});

// ============================================================================
// UTILITY ENDPOINTS
// ============================================================================

/**
 * GET /api/admin/jurisdictions
 * Get list of all available jurisdictions
 */
router.get('/jurisdictions', async (req, res) => {
  try {
    const jurisdictions = await TaxConfigurationService.getAvailableJurisdictions();

    res.json({
      success: true,
      data: jurisdictions,
    });
  } catch (error: any) {
    console.error('Error fetching jurisdictions:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch jurisdictions',
      message: error.message,
    });
  }
});

/**
 * POST /api/admin/cache/clear
 * Clear configuration cache
 */
router.post('/cache/clear', async (req, res) => {
  try {
    TaxConfigurationService.clearCache();

    res.json({
      success: true,
      message: 'Cache cleared successfully',
    });
  } catch (error: any) {
    console.error('Error clearing cache:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to clear cache',
      message: error.message,
    });
  }
});

export default router;
