/**
 * Group Ledger Routes
 *
 * Responsible for: Managing Retained Earnings (RE) and CTA (Currency Translation Adjustment) ledger entries at the consolidation group level, plus period close/reopen and year-end close
 * NOT responsible for: Individual company GL transactions or trial balance generation (delegated to GL upload and financial reporting services)
 *
 * Key functions:
 *   - GET /re/:groupId: Retrieve all RE ledger entries for a consolidation group
 *   - POST /re/:groupId/manual-entry: Post a manual RE adjustment (dividend, correction, etc.)
 *   - GET /cta/:groupId/balance: Get the CTA running balance as of a specific period
 *   - POST /period-close: Close a period for a consolidation group
 *   - POST /year-end-close: Execute year-end close to roll forward RE balances
 *
 * Dependencies: services/GroupRELedgerService, services/GroupCTALedgerService, services/PeriodCloseService, middleware/errorHandler, utils/logger
 *
 * Notes: Both RE and CTA ledgers share parallel CRUD patterns. Period close prevents further postings to a closed period.
 */

import { Router, Request, Response } from 'express';
import { asyncHandler } from '../middleware/errorHandler';
import { loggers } from '../utils/logger';
import { GroupRELedgerService } from '../services/GroupRELedgerService';
import { GroupCTALedgerService } from '../services/GroupCTALedgerService';
import { PeriodCloseService } from '../services/PeriodCloseService';

const router = Router();
const log = loggers.service;
const reLedgerService = new GroupRELedgerService();
const ctaLedgerService = new GroupCTALedgerService();
const periodCloseService = new PeriodCloseService();

// ============================================================================
// RE Ledger Routes
// ============================================================================

/**
 * GET /api/group-ledger/re/:groupId
 * Get all RE ledger entries for a group
 */
router.get('/re/:groupId', asyncHandler(async (req: Request, res: Response) => {
  const { groupId } = req.params;
  const { periodStart, periodEnd, postingType } = req.query;

  const entries = await reLedgerService.getLedgerEntries(groupId, {
    periodStart: periodStart as string | undefined,
    periodEnd: periodEnd as string | undefined,
    postingType: postingType as string | undefined,
  });

  res.json({ success: true, entries });
}));

/**
 * GET /api/group-ledger/re/:groupId/balance
 * Get running balance as of a period
 */
router.get('/re/:groupId/balance', asyncHandler(async (req: Request, res: Response) => {
  const { groupId } = req.params;
  const { period } = req.query;

  if (!period) {
    return res.status(400).json({ success: false, error: 'Period is required' });
  }

  const balance = await reLedgerService.getRunningBalance(groupId, period as string);

  res.json({ success: true, balance, period });
}));

/**
 * POST /api/group-ledger/re/:groupId/opening-balance
 * Post opening balance (manual entry)
 */
router.post('/re/:groupId/opening-balance', asyncHandler(async (req: Request, res: Response) => {
  const { groupId } = req.params;
  const { period, amount, notes } = req.body;
  const createdBy = (req as any).user?.email || (req as any).user?.id || 'UNKNOWN';

  if (!period || amount === undefined) {
    return res.status(400).json({
      success: false,
      error: 'Period and amount are required'
    });
  }

  const entry = await reLedgerService.postOpeningBalance({
    consolidationGroupId: groupId,
    period,
    amount,
    createdBy,
    notes
  });

  res.json({ success: true, entry });
}));

/**
 * POST /api/group-ledger/re/:groupId/manual-entry
 * Post manual adjustment (dividend, correction, etc.)
 */
router.post('/re/:groupId/manual-entry', asyncHandler(async (req: Request, res: Response) => {
  const { groupId } = req.params;
  const { period, amount, description, postingType, notes } = req.body;
  const createdBy = (req as any).user?.email || (req as any).user?.id || 'UNKNOWN';

  if (!period || amount === undefined || !description || !postingType) {
    return res.status(400).json({
      success: false,
      error: 'Period, amount, description, and postingType are required'
    });
  }

  const entry = await reLedgerService.postManualAdjustment({
    consolidationGroupId: groupId,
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
 * PUT /api/group-ledger/re/entry/:entryId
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
 * DELETE /api/group-ledger/re/entry/:entryId
 * Delete an RE ledger entry (only if not locked)
 */
router.delete('/re/entry/:entryId', asyncHandler(async (req: Request, res: Response) => {
  const { entryId } = req.params;

  await reLedgerService.deleteEntry(entryId);

  res.json({ success: true, message: 'Entry deleted successfully' });
}));

// ============================================================================
// CTA Ledger Routes
// ============================================================================

/**
 * GET /api/group-ledger/cta/:groupId
 * Get all CTA ledger entries for a group
 */
router.get('/cta/:groupId', asyncHandler(async (req: Request, res: Response) => {
  const { groupId } = req.params;
  const { periodStart, periodEnd, postingType } = req.query;

  const entries = await ctaLedgerService.getLedgerEntries(groupId, {
    periodStart: periodStart as string | undefined,
    periodEnd: periodEnd as string | undefined,
    postingType: postingType as string | undefined,
  });

  res.json({ success: true, entries });
}));

/**
 * GET /api/group-ledger/cta/:groupId/balance
 * Get running balance as of a period
 */
router.get('/cta/:groupId/balance', asyncHandler(async (req: Request, res: Response) => {
  const { groupId } = req.params;
  const { period } = req.query;

  if (!period) {
    return res.status(400).json({ success: false, error: 'Period is required' });
  }

  const balance = await ctaLedgerService.getRunningBalance(groupId, period as string);

  res.json({ success: true, balance, period });
}));

/**
 * POST /api/group-ledger/cta/:groupId/opening-balance
 * Post opening balance (manual entry)
 */
router.post('/cta/:groupId/opening-balance', asyncHandler(async (req: Request, res: Response) => {
  const { groupId } = req.params;
  const { period, amount, notes } = req.body;
  const createdBy = (req as any).user?.email || (req as any).user?.id || 'UNKNOWN';

  if (!period || amount === undefined) {
    return res.status(400).json({
      success: false,
      error: 'Period and amount are required'
    });
  }

  const entry = await ctaLedgerService.postOpeningBalance({
    consolidationGroupId: groupId,
    period,
    amount,
    createdBy,
    notes
  });

  res.json({ success: true, entry });
}));

/**
 * POST /api/group-ledger/cta/:groupId/manual-entry
 * Post manual adjustment
 */
router.post('/cta/:groupId/manual-entry', asyncHandler(async (req: Request, res: Response) => {
  const { groupId } = req.params;
  const { period, amount, description, notes } = req.body;
  const createdBy = (req as any).user?.email || (req as any).user?.id || 'UNKNOWN';

  if (!period || amount === undefined || !description) {
    return res.status(400).json({
      success: false,
      error: 'Period, amount, and description are required'
    });
  }

  const entry = await ctaLedgerService.postManualAdjustment({
    consolidationGroupId: groupId,
    period,
    amount,
    description,
    createdBy,
    notes
  });

  res.json({ success: true, entry });
}));

/**
 * PUT /api/group-ledger/cta/entry/:entryId
 * Update a CTA ledger entry (only if not locked)
 */
router.put('/cta/entry/:entryId', asyncHandler(async (req: Request, res: Response) => {
  const { entryId } = req.params;
  const { amount, description, notes } = req.body;
  const updatedBy = (req as any).user?.email || (req as any).user?.id || 'UNKNOWN';

  if (!amount && !description && !notes) {
    return res.status(400).json({
      success: false,
      error: 'At least one field (amount, description, or notes) must be provided'
    });
  }

  const entry = await ctaLedgerService.updateEntry(entryId, {
    amount,
    description,
    notes,
    updatedBy
  });

  res.json({ success: true, entry });
}));

/**
 * DELETE /api/group-ledger/cta/entry/:entryId
 * Delete a CTA ledger entry (only if not locked)
 */
router.delete('/cta/entry/:entryId', asyncHandler(async (req: Request, res: Response) => {
  const { entryId } = req.params;

  await ctaLedgerService.deleteEntry(entryId);

  res.json({ success: true, message: 'Entry deleted successfully' });
}));

// ============================================================================
// Period Close Routes
// ============================================================================

/**
 * POST /api/group-ledger/period-close
 * Close a period (lock all ledger entries)
 */
router.post('/period-close', asyncHandler(async (req: Request, res: Response) => {
  const { consolidationGroupId, period } = req.body;
  const closedBy = (req as any).user?.email || (req as any).user?.id || 'UNKNOWN';

  if (!consolidationGroupId || !period) {
    return res.status(400).json({
      success: false,
      error: 'consolidationGroupId and period are required'
    });
  }

  const result = await periodCloseService.closePeriod({
    consolidationGroupId,
    period,
    closedBy
  });

  res.json(result);
}));

/**
 * POST /api/group-ledger/period-reopen
 * Reopen a period (unlock all ledger entries)
 */
router.post('/period-reopen', asyncHandler(async (req: Request, res: Response) => {
  const { consolidationGroupId, period } = req.body;

  if (!consolidationGroupId || !period) {
    return res.status(400).json({
      success: false,
      error: 'consolidationGroupId and period are required'
    });
  }

  const result = await periodCloseService.reopenPeriod({
    consolidationGroupId,
    period
  });

  res.json(result);
}));

/**
 * GET /api/group-ledger/period-status
 * Check if a period is closed
 */
router.get('/period-status', asyncHandler(async (req: Request, res: Response) => {
  const { consolidationGroupId, period } = req.query;

  if (!consolidationGroupId || !period) {
    return res.status(400).json({
      success: false,
      error: 'consolidationGroupId and period are required'
    });
  }

  const isClosed = await periodCloseService.isPeriodClosed(
    consolidationGroupId as string,
    period as string
  );

  res.json({ success: true, isClosed, period });
}));

/**
 * POST /api/group-ledger/year-end-close
 * Close fiscal year and post annual P&L to RE ledger
 */
router.post('/year-end-close', asyncHandler(async (req: Request, res: Response) => {
  const { consolidationGroupId, fiscalYearEndPeriod } = req.body;
  const closedBy = (req as any).user?.email || (req as any).user?.id || 'UNKNOWN';

  if (!consolidationGroupId || !fiscalYearEndPeriod) {
    return res.status(400).json({
      success: false,
      error: 'consolidationGroupId and fiscalYearEndPeriod are required'
    });
  }

  // Import and use ConsolidatedTrialBalanceService
  const { ConsolidatedTrialBalanceService } = await import('../services/ConsolidatedTrialBalanceService');
  const tbService = new ConsolidatedTrialBalanceService();

  const result = await tbService.closeYearEndPL(
    consolidationGroupId,
    fiscalYearEndPeriod,
    closedBy
  );

  res.json(result);
}));

/**
 * POST /api/group-ledger/cta-year-end-close
 * Close fiscal year and post annual CTA to CTA ledger
 */
router.post('/cta-year-end-close', asyncHandler(async (req: Request, res: Response) => {
  const { consolidationGroupId, fiscalYearEndPeriod } = req.body;
  const closedBy = (req as any).user?.email || (req as any).user?.id || 'UNKNOWN';

  if (!consolidationGroupId || !fiscalYearEndPeriod) {
    return res.status(400).json({
      success: false,
      error: 'consolidationGroupId and fiscalYearEndPeriod are required'
    });
  }

  // Import and use ConsolidatedTrialBalanceService
  const { ConsolidatedTrialBalanceService } = await import('../services/ConsolidatedTrialBalanceService');
  const tbService = new ConsolidatedTrialBalanceService();

  const result = await tbService.closeYearEndCTA(
    consolidationGroupId,
    fiscalYearEndPeriod,
    closedBy
  );

  res.json(result);
}));

export default router;
