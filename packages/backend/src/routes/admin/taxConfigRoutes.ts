/**
 * Tax Configuration Admin Routes
 *
 * Responsible for: CRUD for tax configurations (PAYE/income tax brackets), social security configurations, withholding tax configurations, and cache management
 * NOT responsible for: Actual PAYE calculation at payroll time (delegated to PAYECalculator via payrollRoutes)
 *
 * Key functions:
 *   - GET /tax-configurations: List all tax configurations with optional jurisdiction/type filters
 *   - POST /tax-configurations: Create a new tax configuration with brackets and calculation method
 *   - GET /social-security-configurations: List social security contribution configurations
 *   - POST /withholding-tax-configurations: Create a withholding tax configuration
 *   - POST /cache/clear: Clear the tax configuration cache
 *
 * Dependencies: services/payroll/TaxConfigurationService, config/database, middleware/errorHandler, utils/logger
 *
 * Notes: Supports three tax types: income tax (PAYE), social security, and withholding tax. Each has its own set of CRUD endpoints. Cache clearing is exposed for admin use after config changes.
 */

import { Router } from 'express';
import { asyncHandler } from '../../middleware/errorHandler';
import { loggers } from '../../utils/logger';
import { TaxConfigurationService } from '../../services/payroll/TaxConfigurationService';
import prisma from '../../config/database';

const router = Router();
const log = loggers.service;

// ============================================================================
// TAX CONFIGURATIONS (PAYE/Income Tax)
// ============================================================================

/**
 * GET /api/admin/tax-configurations
 * List all tax configurations with optional filters
 */
router.get('/tax-configurations', asyncHandler(async (req, res) => {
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
}));

/**
 * GET /api/admin/tax-configurations/:id
 * Get single tax configuration by ID
 */
router.get('/tax-configurations/:id', asyncHandler(async (req, res) => {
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
}));

/**
 * POST /api/admin/tax-configurations
 * Create new tax configuration
 */
router.post('/tax-configurations', asyncHandler(async (req, res) => {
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

  log.info({ configId: config.id, jurisdiction, taxType }, 'Tax configuration created');

  res.status(201).json({
    success: true,
    data: config,
    message: 'Tax configuration created successfully',
  });
}));

/**
 * PUT /api/admin/tax-configurations/:id
 * Update tax configuration (creates new version)
 */
router.put('/tax-configurations/:id', asyncHandler(async (req, res) => {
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

  log.info({ configId: updated.id }, 'Tax configuration updated');

  res.json({
    success: true,
    data: updated,
    message: 'Tax configuration updated successfully',
  });
}));

/**
 * DELETE /api/admin/tax-configurations/:id
 * Soft delete (set isActive = false)
 */
router.delete('/tax-configurations/:id', asyncHandler(async (req, res) => {
  await prisma.taxConfiguration.update({
    where: { id: req.params.id },
    data: {
      isActive: false,
      updatedBy: 'admin', // TODO: Get from auth middleware
    },
  });

  // Clear cache
  TaxConfigurationService.clearCache();

  log.info({ configId: req.params.id }, 'Tax configuration deactivated');

  res.json({
    success: true,
    message: 'Configuration deactivated successfully',
  });
}));

// ============================================================================
// SOCIAL SECURITY CONFIGURATIONS (NSSF, NHIF, etc.)
// ============================================================================

/**
 * GET /api/admin/social-security-configurations
 * List all social security configurations
 */
router.get('/social-security-configurations', asyncHandler(async (req, res) => {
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
}));

/**
 * GET /api/admin/social-security-configurations/:id
 * Get single social security configuration by ID
 */
router.get('/social-security-configurations/:id', asyncHandler(async (req, res) => {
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
}));

/**
 * POST /api/admin/social-security-configurations
 * Create new social security configuration
 */
router.post('/social-security-configurations', asyncHandler(async (req, res) => {
  const config = await prisma.socialSecurityConfiguration.create({
    data: {
      ...req.body,
      effectiveFrom: new Date(req.body.effectiveFrom),
      effectiveTo: req.body.effectiveTo ? new Date(req.body.effectiveTo) : null,
      createdBy: 'admin', // TODO: Get from auth middleware
    },
  });

  log.info({ configId: config.id }, 'Social security configuration created');

  res.status(201).json({
    success: true,
    data: config,
    message: 'Social security configuration created successfully',
  });
}));

/**
 * PUT /api/admin/social-security-configurations/:id
 * Update social security configuration
 */
router.put('/social-security-configurations/:id', asyncHandler(async (req, res) => {
  const updated = await prisma.socialSecurityConfiguration.update({
    where: { id: req.params.id },
    data: {
      ...req.body,
      ...(req.body.effectiveFrom && { effectiveFrom: new Date(req.body.effectiveFrom) }),
      ...(req.body.effectiveTo && { effectiveTo: new Date(req.body.effectiveTo) }),
    },
  });

  log.info({ configId: updated.id }, 'Social security configuration updated');

  res.json({
    success: true,
    data: updated,
    message: 'Configuration updated successfully',
  });
}));

/**
 * DELETE /api/admin/social-security-configurations/:id
 * Soft delete (set isActive = false)
 */
router.delete('/social-security-configurations/:id', asyncHandler(async (req, res) => {
  await prisma.socialSecurityConfiguration.update({
    where: { id: req.params.id },
    data: {
      isActive: false,
    },
  });

  log.info({ configId: req.params.id }, 'Social security configuration deactivated');

  res.json({
    success: true,
    message: 'Configuration deactivated successfully',
  });
}));

// ============================================================================
// WITHHOLDING TAX CONFIGURATIONS
// ============================================================================

/**
 * GET /api/admin/withholding-tax-configurations
 * List all withholding tax configurations
 */
router.get('/withholding-tax-configurations', asyncHandler(async (req, res) => {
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
}));

/**
 * GET /api/admin/withholding-tax-configurations/:id
 * Get single withholding tax configuration by ID
 */
router.get('/withholding-tax-configurations/:id', asyncHandler(async (req, res) => {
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
}));

/**
 * POST /api/admin/withholding-tax-configurations
 * Create new withholding tax configuration
 */
router.post('/withholding-tax-configurations', asyncHandler(async (req, res) => {
  const config = await prisma.withholdingTaxConfiguration.create({
    data: {
      ...req.body,
      effectiveFrom: new Date(req.body.effectiveFrom),
      effectiveTo: req.body.effectiveTo ? new Date(req.body.effectiveTo) : null,
      createdBy: 'admin', // TODO: Get from auth middleware
    },
  });

  log.info({ configId: config.id }, 'WHT configuration created');

  res.status(201).json({
    success: true,
    data: config,
    message: 'WHT configuration created successfully',
  });
}));

/**
 * PUT /api/admin/withholding-tax-configurations/:id
 * Update withholding tax configuration
 */
router.put('/withholding-tax-configurations/:id', asyncHandler(async (req, res) => {
  const updated = await prisma.withholdingTaxConfiguration.update({
    where: { id: req.params.id },
    data: {
      ...req.body,
      ...(req.body.effectiveFrom && { effectiveFrom: new Date(req.body.effectiveFrom) }),
      ...(req.body.effectiveTo && { effectiveTo: new Date(req.body.effectiveTo) }),
    },
  });

  log.info({ configId: updated.id }, 'WHT configuration updated');

  res.json({
    success: true,
    data: updated,
    message: 'WHT configuration updated successfully',
  });
}));

/**
 * DELETE /api/admin/withholding-tax-configurations/:id
 * Soft delete (set isActive = false)
 */
router.delete('/withholding-tax-configurations/:id', asyncHandler(async (req, res) => {
  await prisma.withholdingTaxConfiguration.update({
    where: { id: req.params.id },
    data: {
      isActive: false,
    },
  });

  log.info({ configId: req.params.id }, 'WHT configuration deactivated');

  res.json({
    success: true,
    message: 'WHT configuration deactivated successfully',
  });
}));

// ============================================================================
// UTILITY ENDPOINTS
// ============================================================================

/**
 * GET /api/admin/jurisdictions
 * Get list of all available jurisdictions
 */
router.get('/jurisdictions', asyncHandler(async (req, res) => {
  const jurisdictions = await TaxConfigurationService.getAvailableJurisdictions();

  res.json({
    success: true,
    data: jurisdictions,
  });
}));

/**
 * POST /api/admin/cache/clear
 * Clear configuration cache
 */
router.post('/cache/clear', asyncHandler(async (req, res) => {
  TaxConfigurationService.clearCache();

  log.info('Tax configuration cache cleared');

  res.json({
    success: true,
    message: 'Cache cleared successfully',
  });
}));

export default router;
