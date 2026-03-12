/**
 * Company Ledger Routes
 *
 * Responsible for: Managing Retained Earnings (RE) ledger entries at the individual company level
 * NOT responsible for: Consolidated group RE/CTA (handled by groupLedgerRoutes) or GL transactions
 *
 * Key functions:
 *   - GET /re/:companyId: Retrieve all RE ledger entries for a company
 *   - POST /re/:companyId/manual-entry: Post a manual RE adjustment (dividend, correction, etc.)
 *   - POST /re/:companyId/opening-balance: Post opening RE balance
 *   - POST /re/:companyId/year-end-close: Execute year-end close to post annual P&L to RE
 *
 * Dependencies: services/CompanyRELedgerService, middleware/errorHandler, utils/logger
 *
 * Notes: Mirrors the RE section of groupLedgerRoutes but scoped to individual companies.
 */

import { Router, Request, Response } from 'express';
import { asyncHandler } from '../middleware/errorHandler';
import { loggers } from '../utils/logger';
import { CompanyRELedgerService } from '../services/CompanyRELedgerService';

const router = Router();
const log = loggers.service;
const reLedgerService = new CompanyRELedgerService();

// ============================================================================
// RE Ledger Routes
// ============================================================================

/**
 * GET /api/company-ledger/re/:companyId
 * Get all RE ledger entries for a company
 */
router.get('/re/:companyId', asyncHandler(async (req: Request, res: Response) => {
  const { companyId } = req.params;
  const { periodStart, periodEnd, postingType } = req.query;

  const entries = await reLedgerService.getLedgerEntries(companyId, {
    periodStart: periodStart as string | undefined,
    periodEnd: periodEnd as string | undefined,
    postingType: postingType as string | undefined,
  });

  res.json({ success: true, entries });
}));

/**
 * GET /api/company-ledger/re/:companyId/balance
 * Get running balance as of a period
 */
router.get('/re/:companyId/balance', asyncHandler(async (req: Request, res: Response) => {
  const { companyId } = req.params;
  const { period } = req.query;

  if (!period) {
    return res.status(400).json({ success: false, error: 'Period is required' });
  }

  const balance = await reLedgerService.getRunningBalance(companyId, period as string);

  res.json({ success: true, balance, period });
}));

/**
 * POST /api/company-ledger/re/:companyId/opening-balance
 * Post opening balance (manual entry)
 */
router.post('/re/:companyId/opening-balance', asyncHandler(async (req: Request, res: Response) => {
  const { companyId } = req.params;
  const { period, amount, notes } = req.body;
  const createdBy = (req as any).user?.email || (req as any).user?.id || 'UNKNOWN';

  if (!period || amount === undefined) {
    return res.status(400).json({
      success: false,
      error: 'Period and amount are required'
    });
  }

  const entry = await reLedgerService.postOpeningBalance({
    companyId,
    period,
    amount,
    createdBy,
    notes
  });

  res.json({ success: true, entry });
}));

/**
 * POST /api/company-ledger/re/:companyId/manual-entry
 * Post manual adjustment (dividend, correction, etc.)
 */
router.post('/re/:companyId/manual-entry', asyncHandler(async (req: Request, res: Response) => {
  const { companyId } = req.params;
  const { period, amount, description, postingType, notes } = req.body;
  const createdBy = (req as any).user?.email || (req as any).user?.id || 'UNKNOWN';

  if (!period || amount === undefined || !description || !postingType) {
    return res.status(400).json({
      success: false,
      error: 'Period, amount, description, and postingType are required'
    });
  }

  const entry = await reLedgerService.postManualAdjustment({
    companyId,
    period,
    amount,
    description,
    postingType,
    createdBy,
    notes
  });

  res.json({ success: true, entry });
}));

/**
 * PUT /api/company-ledger/re/entry/:entryId
 * Update an RE ledger entry (only if not locked)
 */
router.put('/re/entry/:entryId', asyncHandler(async (req: Request, res: Response) => {
  const { entryId } = req.params;
  const { amount, description, notes } = req.body;
  const updatedBy = (req as any).user?.email || (req as any).user?.id || 'UNKNOWN';

  if (!amount && !description && !notes) {
    return res.status(400).json({
      success: false,
      error: 'At least one field (amount, description, or notes) must be provided'
    });
  }

  const entry = await reLedgerService.updateEntry(entryId, {
    amount,
    description,
    notes,
    updatedBy
  });

  res.json({ success: true, entry });
}));

/**
 * DELETE /api/company-ledger/re/entry/:entryId
 * Delete an RE ledger entry (only if not locked)
 */
router.delete('/re/entry/:entryId', asyncHandler(async (req: Request, res: Response) => {
  const { entryId } = req.params;

  await reLedgerService.deleteEntry(entryId);

  res.json({ success: true, message: 'Entry deleted successfully' });
}));

/**
 * POST /api/company-ledger/re/:companyId/year-end-close
 * Close fiscal year — generates P&L for the fiscal year and posts net income to RE ledger
 */
router.post('/re/:companyId/year-end-close', asyncHandler(async (req: Request, res: Response) => {
  const { companyId } = req.params;
  const { fiscalYearEndPeriod, netIncome } = req.body;
  const closedBy = (req as any).user?.email || (req as any).user?.id || 'UNKNOWN';

  if (!fiscalYearEndPeriod || netIncome === undefined) {
    return res.status(400).json({
      success: false,
      error: 'fiscalYearEndPeriod and netIncome are required'
    });
  }

  log.info({ companyId, fiscalYearEndPeriod, netIncome }, 'Company year-end close');

  // Post the net income as a year-end close entry
  const entry = await reLedgerService.postManualAdjustment({
    companyId,
    period: fiscalYearEndPeriod,
    amount: netIncome,
    description: `Year-end close: Net income for fiscal year ending ${fiscalYearEndPeriod}`,
    postingType: 'year_end_close',
    createdBy: closedBy,
    notes: `Annual P&L posted to RE. Net income: ${netIncome}`
  });

  // Lock all entries for the fiscal year-end period
  const lockedCount = await reLedgerService.lockEntriesForPeriod(companyId, fiscalYearEndPeriod, closedBy);

  res.json({
    success: true,
    entry,
    lockedEntries: lockedCount,
    message: `Year-end close completed. ${lockedCount} entries locked.`
  });
}));

export default router;
