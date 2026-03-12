/**
 * Salary Advance Routes
 *
 * Responsible for: Salary advance CRUD, repayment recording, write-offs,
 *   company advance statistics, employee repayment queries.
 * NOT responsible for: Payroll records, employee management, bank files.
 *
 * Key functions:
 *   - POST /advances: Create a new salary advance with repayment schedule
 *   - POST /advances/:advanceId/repayment: Record a repayment
 *   - POST /advances/:advanceId/write-off: Write off an advance
 *   - GET /advances/stats/:companyId: Company-wide advance statistics
 *
 * Dependencies: services/payroll/SalaryAdvanceService, middleware/validate,
 *   validation/payrollSchemas
 */

import { Router, Request, Response } from 'express';
import { asyncHandler } from '../../middleware/errorHandler';
import { salaryAdvanceService } from '../../services/payroll/SalaryAdvanceService';
import { validateBody } from '../../middleware/validate';
import { createSalaryAdvanceSchema } from '../../validation/payrollSchemas';

const router = Router();

/**
 * POST /api/payroll/advances
 * Create a new salary advance
 */
router.post('/advances', validateBody(createSalaryAdvanceSchema), asyncHandler(async (req: Request, res: Response) => {
  const {
    employeeId,
    companyId,
    advanceAmount,
    repaymentMonths,
    interestRate,
    startRepaymentDate,
    advanceDate,
    reason,
    approvedBy,
    approvalRef,
  } = req.body;

  const advance = await salaryAdvanceService.createSalaryAdvance({
    employeeId,
    companyId,
    advanceAmount: Number(advanceAmount),
    repaymentMonths: Number(repaymentMonths),
    interestRate: interestRate ? Number(interestRate) : 0,
    startRepaymentDate: new Date(startRepaymentDate),
    advanceDate: advanceDate ? new Date(advanceDate) : new Date(),
    reason,
    approvedBy,
    approvalRef,
  });

  res.json({
    success: true,
    advance,
  });
}));

/**
 * GET /api/payroll/advances/:employeeId
 * Get salary advances for an employee
 */
router.get('/advances/:employeeId', asyncHandler(async (req: Request, res: Response) => {
  const { employeeId } = req.params;
  const { status } = req.query;

  let advances;
  if (status === 'active') {
    advances = await salaryAdvanceService.getActiveAdvances(employeeId);
  } else {
    advances = await salaryAdvanceService.getEmployeeAdvanceHistory(employeeId);
  }

  res.json({
    success: true,
    advances,
  });
}));

/**
 * GET /api/payroll/advances/company/:companyId
 * Get all advances for a company
 */
router.get('/advances/company/:companyId', asyncHandler(async (req: Request, res: Response) => {
  const { companyId } = req.params;
  const { status } = req.query;

  const advances = await salaryAdvanceService.getCompanyAdvances(
    companyId,
    status as 'active' | 'completed' | 'written_off' | undefined
  );

  res.json({
    success: true,
    advances,
  });
}));

/**
 * GET /api/payroll/advances/detail/:advanceId
 * Get specific advance details
 */
router.get('/advances/detail/:advanceId', asyncHandler(async (req: Request, res: Response) => {
  const { advanceId } = req.params;

  const advance = await salaryAdvanceService.getAdvanceById(advanceId);

  if (!advance) {
    return res.status(404).json({
      success: false,
      error: 'Salary advance not found',
    });
  }

  res.json({
    success: true,
    advance,
  });
}));

/**
 * GET /api/payroll/advances/:advanceId/schedule
 * Get repayment schedule for an advance
 */
router.get('/advances/:advanceId/schedule', asyncHandler(async (req: Request, res: Response) => {
  const { advanceId } = req.params;

  const advance = await salaryAdvanceService.getAdvanceById(advanceId);

  if (!advance) {
    return res.status(404).json({
      success: false,
      error: 'Salary advance not found',
    });
  }

  const schedule = salaryAdvanceService.getRepaymentSchedule(advance);

  res.json({
    success: true,
    schedule,
    advance: {
      id: advance.id,
      advanceAmount: advance.advanceAmount,
      amountRepaid: advance.amountRepaid,
      balanceRemaining: advance.balanceRemaining,
      monthlyRepayment: advance.monthlyRepayment,
    },
  });
}));

/**
 * POST /api/payroll/advances/:advanceId/repayment
 * Record a repayment for an advance
 */
router.post('/advances/:advanceId/repayment', asyncHandler(async (req: Request, res: Response) => {
  const { advanceId } = req.params;
  const { repaymentAmount } = req.body;

  if (!repaymentAmount || Number(repaymentAmount) <= 0) {
    return res.status(400).json({
      success: false,
      error: 'Valid repaymentAmount is required',
    });
  }

  const advance = await salaryAdvanceService.recordRepayment(
    advanceId,
    Number(repaymentAmount)
  );

  res.json({
    success: true,
    advance,
  });
}));

/**
 * PUT /api/payroll/advances/:advanceId
 * Update a salary advance.
 * Can only update advances that have not started repayment.
 */
router.put('/advances/:advanceId', asyncHandler(async (req: Request, res: Response) => {
  const { advanceId } = req.params;
  const {
    advanceAmount,
    repaymentMonths,
    interestRate,
    startRepaymentDate,
    advanceDate,
    reason,
    approvedBy,
    approvalRef,
  } = req.body;

  const updateData: any = {};

  if (advanceAmount !== undefined) updateData.advanceAmount = advanceAmount;
  if (repaymentMonths !== undefined) updateData.repaymentMonths = repaymentMonths;
  if (interestRate !== undefined) updateData.interestRate = interestRate;
  if (startRepaymentDate) updateData.startRepaymentDate = new Date(startRepaymentDate);
  if (advanceDate) updateData.advanceDate = new Date(advanceDate);
  if (reason !== undefined) updateData.reason = reason;
  if (approvedBy !== undefined) updateData.approvedBy = approvedBy;
  if (approvalRef !== undefined) updateData.approvalRef = approvalRef;

  const advance = await salaryAdvanceService.updateSalaryAdvance(advanceId, updateData);

  res.json({
    success: true,
    advance,
  });
}));

/**
 * DELETE /api/payroll/advances/:advanceId
 * Delete a salary advance.
 * Can only delete advances that have not started repayment.
 */
router.delete('/advances/:advanceId', asyncHandler(async (req: Request, res: Response) => {
  const { advanceId } = req.params;

  await salaryAdvanceService.deleteSalaryAdvance(advanceId);

  res.json({
    success: true,
    message: 'Salary advance deleted successfully',
  });
}));

/**
 * POST /api/payroll/advances/:advanceId/write-off
 * Write off an advance
 */
router.post('/advances/:advanceId/write-off', asyncHandler(async (req: Request, res: Response) => {
  const { advanceId } = req.params;
  const { reason } = req.body;

  const advance = await salaryAdvanceService.writeOffAdvance(advanceId, reason);

  res.json({
    success: true,
    advance,
  });
}));

/**
 * GET /api/payroll/advances/stats/:companyId
 * Get company-wide advance statistics
 */
router.get('/advances/stats/:companyId', asyncHandler(async (req: Request, res: Response) => {
  const { companyId } = req.params;

  const stats = await salaryAdvanceService.getCompanyAdvanceStats(companyId);

  res.json({
    success: true,
    stats,
  });
}));

/**
 * GET /api/payroll/advances/repayment/:employeeId?period=YYYY-MM
 * Get total monthly repayment for an employee for a specific period.
 * Only includes advances where repayment has started by the specified period.
 */
router.get('/advances/repayment/:employeeId', asyncHandler(async (req: Request, res: Response) => {
  const { employeeId } = req.params;
  const { period } = req.query;

  if (!period || typeof period !== 'string') {
    return res.status(400).json({
      success: false,
      error: 'Period parameter is required (format: YYYY-MM)',
    });
  }

  const totalRepayment = await salaryAdvanceService.getTotalMonthlyRepayment(employeeId, period);

  res.json({
    success: true,
    employeeId,
    period,
    totalMonthlyRepayment: totalRepayment,
  });
}));

export default router;
