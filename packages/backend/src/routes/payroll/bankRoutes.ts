/**
 * Bank File & Configuration Routes
 *
 * Responsible for: Bank file generation (v1 + v2), bank file download/status,
 *   bank CRUD, company payment configuration, bank file validation.
 * NOT responsible for: Payroll records, employee management, tax calculation.
 *
 * Key functions:
 *   - POST /bank-file/generate: Generate bank file (v1 — lock point)
 *   - POST /generate-bank-files: Generate dual bank files (v2 — lock point)
 *   - POST /validate-bank-file-generation: Pre-generation validation
 *   - GET /banks: List active banks
 *   - POST /company-payment-config: Upsert payment config
 *
 * Dependencies: services/payroll/BankFileService, services/payroll/BankConfigurationService,
 *   services/payroll/BankFileValidationService, services/payroll/BankFileGenerationService,
 *   middleware/validate, validation/payrollSchemas
 */

import { Router, Request, Response } from 'express';
import { asyncHandler } from '../../middleware/errorHandler';
import { BankFileService } from '../../services/payroll/BankFileService';
import { BankConfigurationService } from '../../services/payroll/BankConfigurationService';
import { BankFileValidationService } from '../../services/payroll/BankFileValidationService';
import { BankFileGenerationService } from '../../services/payroll/BankFileGenerationService';
import { validateBody } from '../../middleware/validate';
import { generateBankFileSchema } from '../../validation/payrollSchemas';

const router = Router();

// ============================================
// BANK FILE GENERATION ROUTES (LOCK POINT)
// ============================================

/**
 * POST /api/payroll/bank-file/generate
 * Generate bank file for approved payroll.
 * THIS IS THE LOCK POINT — Records become PAID and IMMUTABLE.
 */
router.post('/bank-file/generate', validateBody(generateBankFileSchema), asyncHandler(async (req: Request, res: Response) => {
  const { companyId, period, paymentMethod, bankName, userId, payDate } = req.body;

  const result = await BankFileService.generateBankFile({
    companyId,
    period,
    paymentMethod,
    bankName,
    userId,
    payDate: payDate ? new Date(payDate) : undefined,
  });

  res.json({ ...result, success: true });
}));

/**
 * GET /api/payroll/bank-file/:fileId
 * Get bank file by ID
 */
router.get('/bank-file/:fileId', asyncHandler(async (req: Request, res: Response) => {
  const { fileId } = req.params;

  const bankFile = await BankFileService.getBankFile(fileId);

  res.json({
    success: true,
    bankFile,
  });
}));

/**
 * GET /api/payroll/bank-files/:companyId
 * Get all bank files for a company
 */
router.get('/bank-files/:companyId', asyncHandler(async (req: Request, res: Response) => {
  const { companyId } = req.params;
  const { period } = req.query;

  const bankFiles = await BankFileService.getBankFiles(companyId, period as string | undefined);

  res.json({
    success: true,
    bankFiles,
    count: bankFiles.length,
  });
}));

/**
 * GET /api/payroll/bank-file/:fileId/download
 * Download bank file content
 */
router.get('/bank-file/:fileId/download', asyncHandler(async (req: Request, res: Response) => {
  const { fileId } = req.params;

  const file = await BankFileService.downloadBankFile(fileId);

  res.setHeader('Content-Type', 'text/plain');
  res.setHeader('Content-Disposition', `attachment; filename="${file.fileName}"`);
  res.send(file.content);
}));

/**
 * POST /api/payroll/bank-file/:fileId/mark-uploaded
 * Mark bank file as uploaded to bank
 */
router.post('/bank-file/:fileId/mark-uploaded', asyncHandler(async (req: Request, res: Response) => {
  const { fileId } = req.params;
  const { userId } = req.body;

  const result = await BankFileService.markAsUploaded(fileId, userId);

  res.json({ ...result, success: true });
}));

/**
 * POST /api/payroll/bank-file/:fileId/update-status
 * Update bank file processing status
 */
router.post('/bank-file/:fileId/update-status', asyncHandler(async (req: Request, res: Response) => {
  const { fileId } = req.params;
  const { status } = req.body;

  if (!['pending', 'uploaded', 'processed', 'failed'].includes(status)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid status. Must be: pending, uploaded, processed, or failed',
    });
  }

  const result = await BankFileService.updateProcessingStatus(fileId, status);

  res.json({ ...result, success: true });
}));

// ============================================
// BANK CONFIGURATION ROUTES
// ============================================

/**
 * GET /api/payroll/banks
 * Get all active banks
 */
router.get('/banks', asyncHandler(async (req: Request, res: Response) => {
  const { country } = req.query;

  const banks = await BankConfigurationService.getAllBanks(country as string | undefined);

  res.json({
    success: true,
    banks,
    count: banks.length,
  });
}));

/**
 * POST /api/payroll/banks
 * Create a new bank
 */
router.post('/banks', asyncHandler(async (req: Request, res: Response) => {
  const result = await BankConfigurationService.createBank(req.body);

  res.status(201).json({ ...result, success: true });
}));

/**
 * PUT /api/payroll/banks/:bankId
 * Update a bank
 */
router.put('/banks/:bankId', asyncHandler(async (req: Request, res: Response) => {
  const { bankId } = req.params;

  const result = await BankConfigurationService.updateBank(bankId, req.body);

  res.json({ ...result, success: true });
}));

/**
 * DELETE /api/payroll/banks/:bankId
 * Delete (deactivate) a bank
 */
router.delete('/banks/:bankId', asyncHandler(async (req: Request, res: Response) => {
  const { bankId } = req.params;

  const result = await BankConfigurationService.deleteBank(bankId);

  res.json({ ...result, success: true });
}));

/**
 * GET /api/payroll/company-payment-config/:companyId
 * Get company payment configuration
 */
router.get('/company-payment-config/:companyId', asyncHandler(async (req: Request, res: Response) => {
  const { companyId } = req.params;

  const config = await BankConfigurationService.getCompanyPaymentConfig(companyId);

  if (!config) {
    return res.json({
      success: true,
      config: null,
      message: 'No payment configuration found. Please configure payment settings.',
    });
  }

  res.json({
    success: true,
    config,
  });
}));

/**
 * POST /api/payroll/company-payment-config
 * Create or update company payment configuration
 */
router.post('/company-payment-config', asyncHandler(async (req: Request, res: Response) => {
  const result = await BankConfigurationService.upsertCompanyPaymentConfig(req.body);

  res.json({ ...result, success: true });
}));

/**
 * POST /api/payroll/validate-bank-file-generation
 * Validate before bank file generation
 */
router.post('/validate-bank-file-generation', asyncHandler(async (req: Request, res: Response) => {
  const { companyId, period } = req.body;

  if (!companyId || !period) {
    return res.status(400).json({
      success: false,
      error: 'companyId and period are required',
    });
  }

  const validation = await BankFileValidationService.validateBeforeGeneration(
    companyId,
    period
  );

  res.json({
    success: true,
    validation,
  });
}));

/**
 * POST /api/payroll/generate-bank-files
 * Generate dual bank files (primary bank + other banks).
 * THIS IS THE LOCK POINT — Records become PAID and IMMUTABLE.
 */
router.post('/generate-bank-files', asyncHandler(async (req: Request, res: Response) => {
  const { companyId, period, userId } = req.body;

  if (!companyId || !period || !userId) {
    return res.status(400).json({
      success: false,
      error: 'companyId, period, and userId are required',
    });
  }

  const result = await BankFileGenerationService.generateBankFiles({
    companyId,
    period,
    userId,
  });

  res.json({ ...result, success: true });
}));

/**
 * GET /api/payroll/bank-files-v2/:companyId
 * Get all bank files for a company (v2 — includes new file structure)
 */
router.get('/bank-files-v2/:companyId', asyncHandler(async (req: Request, res: Response) => {
  const { companyId } = req.params;
  const { period } = req.query;

  const bankFiles = await BankFileGenerationService.getBankFiles(
    companyId,
    period as string | undefined
  );

  res.json({
    success: true,
    bankFiles,
    count: bankFiles.length,
  });
}));

/**
 * GET /api/payroll/download-bank-file/:fileId
 * Download bank file content (v2 — new format)
 */
router.get('/download-bank-file/:fileId', asyncHandler(async (req: Request, res: Response) => {
  const { fileId } = req.params;

  const file = await BankFileGenerationService.downloadBankFile(fileId);

  res.setHeader('Content-Type', 'text/plain');
  res.setHeader('Content-Disposition', `attachment; filename="${file.fileName}"`);
  res.send(file.content);
}));

/**
 * POST /api/payroll/mark-bank-file-uploaded/:fileId
 * Mark bank file as uploaded (v2)
 */
router.post('/mark-bank-file-uploaded/:fileId', asyncHandler(async (req: Request, res: Response) => {
  const { fileId } = req.params;
  const { userId } = req.body;

  if (!userId) {
    return res.status(400).json({
      success: false,
      error: 'userId is required',
    });
  }

  const result = await BankFileGenerationService.markAsUploaded(fileId, userId);

  res.json({ ...result, success: true });
}));

export default router;
