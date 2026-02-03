import { Router, Request, Response } from 'express';
import { GroupRELedgerService } from '../services/GroupRELedgerService';
import { GroupCTALedgerService } from '../services/GroupCTALedgerService';
import { PeriodCloseService } from '../services/PeriodCloseService';

const router = Router();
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
router.get('/re/:groupId', async (req: Request, res: Response) => {
  try {
    const { groupId } = req.params;
    const { periodStart, periodEnd, postingType } = req.query;

    const entries = await reLedgerService.getLedgerEntries(groupId, {
      periodStart: periodStart as string | undefined,
      periodEnd: periodEnd as string | undefined,
      postingType: postingType as string | undefined,
    });

    res.json({ success: true, entries });
  } catch (error: any) {
    console.error('Error fetching RE ledger entries:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/group-ledger/re/:groupId/balance
 * Get running balance as of a period
 */
router.get('/re/:groupId/balance', async (req: Request, res: Response) => {
  try {
    const { groupId } = req.params;
    const { period } = req.query;

    if (!period) {
      return res.status(400).json({ success: false, error: 'Period is required' });
    }

    const balance = await reLedgerService.getRunningBalance(groupId, period as string);

    res.json({ success: true, balance, period });
  } catch (error: any) {
    console.error('Error fetching RE balance:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/group-ledger/re/:groupId/opening-balance
 * Post opening balance (manual entry)
 */
router.post('/re/:groupId/opening-balance', async (req: Request, res: Response) => {
  try {
    const { groupId } = req.params;
    const { period, amount, notes } = req.body;
    const createdBy = req.body.createdBy || 'USER'; // TODO: Get from auth context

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
  } catch (error: any) {
    console.error('Error posting RE opening balance:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/group-ledger/re/:groupId/manual-entry
 * Post manual adjustment (dividend, correction, etc.)
 */
router.post('/re/:groupId/manual-entry', async (req: Request, res: Response) => {
  try {
    const { groupId } = req.params;
    const { period, amount, description, postingType, notes } = req.body;
    const createdBy = req.body.createdBy || 'USER';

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
  } catch (error: any) {
    console.error('Error posting RE manual entry:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * PUT /api/group-ledger/re/entry/:entryId
 * Update an RE ledger entry (only if not locked)
 */
router.put('/re/entry/:entryId', async (req: Request, res: Response) => {
  try {
    const { entryId } = req.params;
    const { amount, description, notes } = req.body;
    const updatedBy = req.body.updatedBy || 'USER';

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
  } catch (error: any) {
    console.error('Error updating RE ledger entry:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * DELETE /api/group-ledger/re/entry/:entryId
 * Delete an RE ledger entry (only if not locked)
 */
router.delete('/re/entry/:entryId', async (req: Request, res: Response) => {
  try {
    const { entryId } = req.params;

    await reLedgerService.deleteEntry(entryId);

    res.json({ success: true, message: 'Entry deleted successfully' });
  } catch (error: any) {
    console.error('Error deleting RE ledger entry:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================================================
// CTA Ledger Routes
// ============================================================================

/**
 * GET /api/group-ledger/cta/:groupId
 * Get all CTA ledger entries for a group
 */
router.get('/cta/:groupId', async (req: Request, res: Response) => {
  try {
    const { groupId } = req.params;
    const { periodStart, periodEnd, postingType } = req.query;

    const entries = await ctaLedgerService.getLedgerEntries(groupId, {
      periodStart: periodStart as string | undefined,
      periodEnd: periodEnd as string | undefined,
      postingType: postingType as string | undefined,
    });

    res.json({ success: true, entries });
  } catch (error: any) {
    console.error('Error fetching CTA ledger entries:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/group-ledger/cta/:groupId/balance
 * Get running balance as of a period
 */
router.get('/cta/:groupId/balance', async (req: Request, res: Response) => {
  try {
    const { groupId } = req.params;
    const { period } = req.query;

    if (!period) {
      return res.status(400).json({ success: false, error: 'Period is required' });
    }

    const balance = await ctaLedgerService.getRunningBalance(groupId, period as string);

    res.json({ success: true, balance, period });
  } catch (error: any) {
    console.error('Error fetching CTA balance:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/group-ledger/cta/:groupId/opening-balance
 * Post opening balance (manual entry)
 */
router.post('/cta/:groupId/opening-balance', async (req: Request, res: Response) => {
  try {
    const { groupId } = req.params;
    const { period, amount, notes } = req.body;
    const createdBy = req.body.createdBy || 'USER';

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
  } catch (error: any) {
    console.error('Error posting CTA opening balance:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/group-ledger/cta/:groupId/manual-entry
 * Post manual adjustment
 */
router.post('/cta/:groupId/manual-entry', async (req: Request, res: Response) => {
  try {
    const { groupId } = req.params;
    const { period, amount, description, notes } = req.body;
    const createdBy = req.body.createdBy || 'USER';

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
  } catch (error: any) {
    console.error('Error posting CTA manual entry:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * PUT /api/group-ledger/cta/entry/:entryId
 * Update a CTA ledger entry (only if not locked)
 */
router.put('/cta/entry/:entryId', async (req: Request, res: Response) => {
  try {
    const { entryId } = req.params;
    const { amount, description, notes } = req.body;
    const updatedBy = req.body.updatedBy || 'USER';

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
  } catch (error: any) {
    console.error('Error updating CTA ledger entry:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * DELETE /api/group-ledger/cta/entry/:entryId
 * Delete a CTA ledger entry (only if not locked)
 */
router.delete('/cta/entry/:entryId', async (req: Request, res: Response) => {
  try {
    const { entryId } = req.params;

    await ctaLedgerService.deleteEntry(entryId);

    res.json({ success: true, message: 'Entry deleted successfully' });
  } catch (error: any) {
    console.error('Error deleting CTA ledger entry:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================================================
// Period Close Routes
// ============================================================================

/**
 * POST /api/group-ledger/period-close
 * Close a period (lock all ledger entries)
 */
router.post('/period-close', async (req: Request, res: Response) => {
  try {
    const { consolidationGroupId, period } = req.body;
    const closedBy = req.body.closedBy || 'USER';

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
  } catch (error: any) {
    console.error('Error closing period:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/group-ledger/period-reopen
 * Reopen a period (unlock all ledger entries)
 */
router.post('/period-reopen', async (req: Request, res: Response) => {
  try {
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
  } catch (error: any) {
    console.error('Error reopening period:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/group-ledger/period-status
 * Check if a period is closed
 */
router.get('/period-status', async (req: Request, res: Response) => {
  try {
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
  } catch (error: any) {
    console.error('Error checking period status:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/group-ledger/year-end-close
 * Close fiscal year and post annual P&L to RE ledger
 */
router.post('/year-end-close', async (req: Request, res: Response) => {
  try {
    const { consolidationGroupId, fiscalYearEndPeriod } = req.body;
    const closedBy = req.body.closedBy || 'USER';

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
  } catch (error: any) {
    console.error('Error closing year-end:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/group-ledger/cta-year-end-close
 * Close fiscal year and post annual CTA to CTA ledger
 */
router.post('/cta-year-end-close', async (req: Request, res: Response) => {
  try {
    const { consolidationGroupId, fiscalYearEndPeriod } = req.body;
    const closedBy = req.body.closedBy || 'USER';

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
  } catch (error: any) {
    console.error('Error closing CTA year-end:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
