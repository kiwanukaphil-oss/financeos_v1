/**
 * Payroll Reconciliation Routes
 *
 * Responsible for: Payroll-to-GL reconciliation, reconciliation status queries,
 *   reconciliation history, unreconciled period detection, reconciliation approval.
 * NOT responsible for: Payroll records, tax calculation, bank files.
 *
 * Key functions:
 *   - POST /reconcile: Run payroll reconciliation
 *   - GET /reconciliation/status: Get reconciliation status for a period
 *   - POST /reconciliation/approve: Approve reconciliation (override variance)
 *
 * Dependencies: services/payroll/PayrollReconciliationService, middleware/validate,
 *   validation/payrollSchemas
 */

import { Router, Request, Response } from 'express';
import { asyncHandler } from '../../middleware/errorHandler';
import { payrollReconciliationService } from '../../services/payroll/PayrollReconciliationService';
import { validateBody } from '../../middleware/validate';
import { reconcileSchema } from '../../validation/payrollSchemas';

const router = Router();

/**
 * POST /api/payroll/reconcile
 * Run payroll reconciliation
 */
router.post('/reconcile', validateBody(reconcileSchema), asyncHandler(async (req: Request, res: Response) => {
  const { companyId, period, payrollAccountCode } = req.body;
  const reconciliation = await payrollReconciliationService.reconcilePayrollToGL(companyId, period, payrollAccountCode);

  res.json({
    success: true,
    reconciliation,
  });
}));

/**
 * GET /api/payroll/reconciliation/status
 * Get reconciliation status for a period
 */
router.get('/reconciliation/status', asyncHandler(async (req: Request, res: Response) => {
  const { companyId, period } = req.query;

  if (!companyId || !period) {
    return res.status(400).json({
      success: false,
      error: 'companyId and period are required',
    });
  }

  const status = await payrollReconciliationService.getReconciliationStatus(
    companyId as string,
    period as string
  );

  if (!status) {
    return res.status(404).json({
      success: false,
      error: 'No reconciliation found for this period',
    });
  }

  res.json({
    success: true,
    status,
  });
}));

/**
 * GET /api/payroll/reconciliation/history
 * Get reconciliation history
 */
router.get('/reconciliation/history', asyncHandler(async (req: Request, res: Response) => {
  const { companyId, limit = '12' } = req.query;

  if (!companyId) {
    return res.status(400).json({
      success: false,
      error: 'companyId is required',
    });
  }

  const history = await payrollReconciliationService.getReconciliationHistory(
    companyId as string,
    parseInt(limit as string)
  );

  res.json({
    success: true,
    history,
    count: history.length,
  });
}));

/**
 * GET /api/payroll/reconciliation/unreconciled
 * Get unreconciled periods
 */
router.get('/reconciliation/unreconciled', asyncHandler(async (req: Request, res: Response) => {
  const { companyId } = req.query;

  if (!companyId) {
    return res.status(400).json({
      success: false,
      error: 'companyId is required',
    });
  }

  const periods = await payrollReconciliationService.getUnreconciledPeriods(
    companyId as string
  );

  res.json({
    success: true,
    periods,
    count: periods.length,
  });
}));

/**
 * POST /api/payroll/reconciliation/approve
 * Approve reconciliation (override variance)
 */
router.post('/reconciliation/approve', asyncHandler(async (req: Request, res: Response) => {
  const { companyId, period, approvedBy } = req.body;

  if (!companyId || !period) {
    return res.status(400).json({
      success: false,
      error: 'companyId and period are required',
    });
  }

  await payrollReconciliationService.approveReconciliation(
    companyId,
    period,
    approvedBy
  );

  res.json({
    success: true,
    message: 'Reconciliation approved',
  });
}));

export default router;
