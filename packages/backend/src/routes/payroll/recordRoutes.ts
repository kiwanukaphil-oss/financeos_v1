/**
 * Payroll Record Routes
 *
 * Responsible for: Payroll record CRUD, bulk import, Excel export,
 *   payroll summary, employee payroll history, status workflow (process,
 *   approve, reverse, bulk process/approve), period summaries, and audit trail.
 * NOT responsible for: Employee management, tax calculation, salary advances,
 *   bank files, or personal savings (handled by sibling route modules).
 *
 * Key functions:
 *   - POST /records: Create a payroll record
 *   - POST /records/:id/process: Process (finalize) a draft record
 *   - POST /records/:id/approve: Approve a processed record
 *   - POST /records/:id/reverse: Reverse with audit trail
 *   - POST /bulk/process: Bulk process all drafts for a period
 *   - POST /bulk/approve: Bulk approve all processed records for a period
 *
 * Dependencies: services/payroll/PayrollService, services/payroll/PayrollStatusService,
 *   config/database, xlsx, validation/payrollSchemas, middleware/validate, utils/validation
 *
 * Notes: Route ordering matters — /export/:period must come before /records/:period.
 */

import { Router, Request, Response } from 'express';
import { asyncHandler } from '../../middleware/errorHandler';
import { payrollService } from '../../services/payroll/PayrollService';
import { PayrollStatusService } from '../../services/payroll/PayrollStatusService';
import { validateBody } from '../../middleware/validate';
import {
  createPayrollRecordSchema,
  bulkImportSchema,
  bulkProcessSchema,
  bulkApproveSchema,
} from '../../validation/payrollSchemas';
import prisma from '../../config/database';
import xlsx from 'xlsx';
import { isValidPeriod } from '../../utils/validation';

const router = Router();

// ============================================
// PAYROLL PROCESSING ROUTES
// ============================================

/**
 * POST /api/payroll/records
 * Create a payroll record
 */
router.post('/records', asyncHandler(async (req: Request, res: Response) => {
  const parsed = createPayrollRecordSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, error: parsed.error.flatten() });
  }

  const record = await payrollService.createPayrollRecord(parsed.data);
  res.status(201).json({
    success: true,
    record,
  });
}));

/**
 * POST /api/payroll/bulk-import
 * Bulk import payroll records
 */
router.post('/bulk-import', validateBody(bulkImportSchema), asyncHandler(async (req: Request, res: Response) => {
  const { companyId, period, payDate, records } = req.body;
  const result = await payrollService.bulkImportPayroll(companyId, period, payDate, records);

  res.json({
    success: true,
    data: result,
  });
}));

/**
 * GET /api/payroll/export/:period
 * Export payroll records for a period to Excel.
 * Builds a single-sheet workbook with all payroll columns and a totals row.
 * IMPORTANT: This route must come BEFORE /records/:period to avoid conflicts.
 */
router.get('/export/:period', asyncHandler(async (req: Request, res: Response) => {
  const { period } = req.params;
  const { companyId } = req.query;

  if (!isValidPeriod(period)) {
    return res.status(400).json({ success: false, error: 'period must be YYYY-MM' });
  }

  if (!companyId) {
    return res.status(400).json({ success: false, error: 'companyId is required' });
  }

  const records = await payrollService.getPayrollByPeriod(
    companyId as string,
    period
  );

  if (!records || records.length === 0) {
    return res.status(404).json({
      success: false,
      error: 'No payroll records found for this period',
    });
  }

  const exportData = records.map((record: any) => ({
    'Employee ID': record.employee.employeeId,
    'First Name': record.employee.firstName,
    'Last Name': record.employee.lastName,
    'Function': record.employee.expenseClassification,
    'Employment Type': record.employee.employmentType === 'full_time' ? 'Full Time' : 'Contractor',
    'Status': record.status || 'draft',
    'Gross Salary': Number(record.grossSalary),
    'NSSF': Number(record.nssf),
    'PAYE': Number(record.paye),
    'WHT': Number(record.wht),
    'Personal Savings': Number(record.savings),
    'Advance Repayment': Number(record.advanceRepayment),
    'Other Deductions': Number(record.otherDeductions),
    'Total Deductions': Number(record.nssf) + Number(record.paye) + Number(record.wht) +
                        Number(record.savings) + Number(record.advanceRepayment) + Number(record.otherDeductions),
    'Net Pay': Number(record.netPay),
  }));

  const totals = {
    'Employee ID': 'TOTALS',
    'First Name': `${records.length} employees`,
    'Last Name': '',
    'Function': '',
    'Employment Type': '',
    'Status': '',
    'Gross Salary': exportData.reduce((sum: number, r: any) => sum + r['Gross Salary'], 0),
    'NSSF': exportData.reduce((sum: number, r: any) => sum + r['NSSF'], 0),
    'PAYE': exportData.reduce((sum: number, r: any) => sum + r['PAYE'], 0),
    'WHT': exportData.reduce((sum: number, r: any) => sum + r['WHT'], 0),
    'Personal Savings': exportData.reduce((sum: number, r: any) => sum + r['Personal Savings'], 0),
    'Advance Repayment': exportData.reduce((sum: number, r: any) => sum + r['Advance Repayment'], 0),
    'Other Deductions': exportData.reduce((sum: number, r: any) => sum + r['Other Deductions'], 0),
    'Total Deductions': exportData.reduce((sum: number, r: any) => sum + r['Total Deductions'], 0),
    'Net Pay': exportData.reduce((sum: number, r: any) => sum + r['Net Pay'], 0),
  };
  exportData.push(totals);

  const wb = xlsx.utils.book_new();
  const ws = xlsx.utils.json_to_sheet(exportData);

  ws['!cols'] = [
    { wch: 12 }, // Employee ID
    { wch: 15 }, // First Name
    { wch: 15 }, // Last Name
    { wch: 10 }, // Function
    { wch: 15 }, // Employment Type
    { wch: 10 }, // Status
    { wch: 15 }, // Gross Salary
    { wch: 12 }, // NSSF
    { wch: 12 }, // PAYE
    { wch: 12 }, // WHT
    { wch: 15 }, // Personal Savings
    { wch: 17 }, // Advance Repayment
    { wch: 15 }, // Other Deductions
    { wch: 15 }, // Total Deductions
    { wch: 15 }, // Net Pay
  ];

  xlsx.utils.book_append_sheet(wb, ws, `Payroll ${period}`);

  const buffer = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename=Payroll_${period}_${new Date().toISOString().split('T')[0]}.xlsx`);
  res.send(buffer);
}));

/**
 * GET /api/payroll/records/:period
 * Get payroll records for a period
 */
router.get('/records/:period', asyncHandler(async (req: Request, res: Response) => {
  const { companyId, page = '1', pageSize = '50', status } = req.query;

  if (!companyId) {
    return res.status(400).json({
      success: false,
      error: 'companyId is required',
    });
  }

  if (!isValidPeriod(req.params.period)) {
    return res.status(400).json({ success: false, error: 'period must be YYYY-MM' });
  }

  const pageNum = parseInt(page as string);
  const pageSizeNum = parseInt(pageSize as string);

  if (isNaN(pageNum) || pageNum < 1) {
    return res.status(400).json({ success: false, error: 'page must be a positive number' });
  }
  if (isNaN(pageSizeNum) || pageSizeNum < 1 || pageSizeNum > 500) {
    return res.status(400).json({ success: false, error: 'pageSize must be between 1 and 500' });
  }

  const result = await payrollService.getPayrollByPeriodPaginated(
    companyId as string,
    req.params.period,
    pageNum,
    pageSizeNum,
    status as string | undefined
  );

  res.json({
    success: true,
    ...result,
  });
}));

/**
 * GET /api/payroll/records/:employeeId/:period
 * Get payroll record for specific employee and period
 */
router.get('/records/:employeeId/:period', asyncHandler(async (req: Request, res: Response) => {
  if (!isValidPeriod(req.params.period)) {
    return res.status(400).json({ success: false, error: 'period must be YYYY-MM' });
  }
  const record = await payrollService.getEmployeePayroll(
    req.params.employeeId,
    req.params.period
  );

  if (!record) {
    return res.status(404).json({
      success: false,
      error: 'Payroll record not found',
    });
  }

  res.json({
    success: true,
    record,
  });
}));

/**
 * PUT /api/payroll/records/:employeeId/:period
 * Update payroll record
 */
router.put('/records/:employeeId/:period', asyncHandler(async (req: Request, res: Response) => {
  const record = await payrollService.updatePayrollRecord(
    req.params.employeeId,
    req.params.period,
    req.body
  );

  res.json({
    success: true,
    record,
  });
}));

/**
 * DELETE /api/payroll/records/:employeeId/:period
 * Delete payroll record
 */
router.delete('/records/:employeeId/:period', asyncHandler(async (req: Request, res: Response) => {
  await payrollService.deletePayrollRecord(req.params.employeeId, req.params.period);
  res.json({
    success: true,
    message: 'Payroll record deleted',
  });
}));

/**
 * GET /api/payroll/summary/:period
 * Get payroll summary for a period
 */
router.get('/summary/:period', asyncHandler(async (req: Request, res: Response) => {
  const { companyId } = req.query;

  if (!companyId) {
    return res.status(400).json({
      success: false,
      error: 'companyId is required',
    });
  }

  if (!isValidPeriod(req.params.period)) {
    return res.status(400).json({ success: false, error: 'period must be YYYY-MM' });
  }

  const summary = await payrollService.getPayrollSummary(
    companyId as string,
    req.params.period
  );

  res.json({
    success: true,
    summary,
  });
}));

/**
 * GET /api/payroll/employee-history/:employeeId
 * Get employee payroll history
 */
router.get('/employee-history/:employeeId', asyncHandler(async (req: Request, res: Response) => {
  const { limit = '12' } = req.query;
  const parsedLimit = parseInt(limit as string, 10);
  if (!Number.isFinite(parsedLimit) || parsedLimit <= 0) {
    return res.status(400).json({ success: false, error: 'limit must be a positive integer' });
  }

  const history = await payrollService.getEmployeePayrollHistory(
    req.params.employeeId,
    parsedLimit
  );

  res.json({
    success: true,
    history,
    count: history.length,
  });
}));

// ============================================
// PAYROLL STATUS WORKFLOW ROUTES
// ============================================

/**
 * DELETE /api/payroll/records/:id
 * Delete a draft payroll record
 */
router.delete('/records/:id', asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const userId = req.body.userId || 'system';

  const result = await PayrollStatusService.deleteDraft(id, userId);

  res.json({ ...result, success: true });
}));

/**
 * POST /api/payroll/records/:id/process
 * Process (finalize) a draft payroll record
 */
router.post('/records/:id/process', asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const userId = req.body.userId || 'system';

  const record = await PayrollStatusService.processDraft(id, userId);

  res.json({
    success: true,
    message: 'Payroll record processed and submitted for review',
    record,
  });
}));

/**
 * POST /api/payroll/records/:id/approve
 * Approve a processed payroll record
 */
router.post('/records/:id/approve', asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const userId = req.body.userId;

  if (!userId) {
    return res.status(400).json({
      success: false,
      error: 'userId is required for approval',
    });
  }

  const record = await PayrollStatusService.approve(id, userId);

  res.json({
    success: true,
    message: 'Payroll record approved and ready for payment',
    record,
  });
}));

/**
 * POST /api/payroll/records/:id/reverse
 * Reverse a payroll record with audit trail
 */
router.post('/records/:id/reverse', asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { reason, userId, createCorrection = true } = req.body;

  if (!reason) {
    return res.status(400).json({
      success: false,
      error: 'Reversal reason is required',
    });
  }

  if (!userId) {
    return res.status(400).json({
      success: false,
      error: 'userId is required for reversal',
    });
  }

  const result = await PayrollStatusService.reverse(id, reason, userId, createCorrection);

  res.json({ ...result, success: true });
}));

/**
 * POST /api/payroll/bulk/process
 * Bulk process all draft records for a period
 */
router.post('/bulk/process', validateBody(bulkProcessSchema), asyncHandler(async (req: Request, res: Response) => {
  const { companyId, period, userId } = req.body;

  const result = await PayrollStatusService.bulkProcess(companyId, period, userId);

  res.json({ ...result, success: true });
}));

/**
 * POST /api/payroll/bulk/approve
 * Bulk approve all processed records for a period
 */
router.post('/bulk/approve', validateBody(bulkApproveSchema), asyncHandler(async (req: Request, res: Response) => {
  const { companyId, period, userId } = req.body;

  const result = await PayrollStatusService.bulkApprove(companyId, period, userId);

  res.json({ ...result, success: true });
}));

/**
 * GET /api/payroll/period-summary/:companyId/:period
 * Get period summary with status breakdown
 */
router.get('/period-summary/:companyId/:period', asyncHandler(async (req: Request, res: Response) => {
  const { companyId, period } = req.params;

  const summary = await PayrollStatusService.getPeriodSummary(companyId, period);

  res.json({
    success: true,
    summary,
  });
}));

/**
 * GET /api/payroll/period-report-summary/:companyId/:period
 * Get detailed payroll summary for monthly report (with breakdowns by function,
 * status, and deductions). Queries payroll records directly and aggregates in-memory.
 */
router.get('/period-report-summary/:companyId/:period', asyncHandler(async (req: Request, res: Response) => {
  const { companyId, period } = req.params;

  const records = await prisma.payrollRecord.findMany({
      where: {
        companyId,
        period,
        isReversed: false,
      },
      include: {
        employee: {
          select: {
            expenseClassification: true,
          },
        },
      },
    });

    const totalEmployees = records.length;
    const totalGrossSalary = records.reduce((sum, r) => sum + Number(r.grossSalary), 0);
    const totalNSSF = records.reduce((sum, r) => sum + Number(r.nssf), 0);
    const totalPAYE = records.reduce((sum, r) => sum + Number(r.paye), 0);
    const totalWHT = records.reduce((sum, r) => sum + Number(r.wht || 0), 0);
    const totalSavings = records.reduce((sum, r) => sum + Number(r.savings || 0), 0);
    const totalAdvanceRepayment = records.reduce((sum, r) => sum + Number(r.advanceRepayment || 0), 0);
    const totalOtherDeductions = records.reduce((sum, r) => sum + Number(r.otherDeductions || 0), 0);
    const totalNetPay = records.reduce((sum, r) => sum + Number(r.netPay), 0);

    const byFunction: Record<string, any> = {};
    records.forEach((record) => {
      const func = record.employee.expenseClassification || 'Unclassified';
      if (!byFunction[func]) {
        byFunction[func] = {
          function: func,
          employeeCount: 0,
          totalGross: 0,
          totalNet: 0,
        };
      }
      byFunction[func].employeeCount++;
      byFunction[func].totalGross += Number(record.grossSalary);
      byFunction[func].totalNet += Number(record.netPay);
    });

    const byStatus: Record<string, any> = {};
    records.forEach((record) => {
      if (!byStatus[record.status]) {
        byStatus[record.status] = {
          status: record.status,
          count: 0,
        };
      }
      byStatus[record.status].count++;
    });

    const summary = {
      period,
      employeeCount: totalEmployees,
      totalGrossSalary,
      totalNSSF,
      totalPAYE,
      totalWHT,
      totalSavings,
      totalAdvanceRepayment,
      totalOtherDeductions,
      totalNetPay,
      byFunction: Object.values(byFunction),
      byStatus: Object.values(byStatus),
    };

  res.json({
    success: true,
    summary,
  });
}));

/**
 * GET /api/payroll/periods/processed/:companyId
 * Get list of periods that have payroll records (any status)
 */
router.get('/periods/processed/:companyId', asyncHandler(async (req: Request, res: Response) => {
  const { companyId } = req.params;

  const periods = await prisma.payrollRecord.findMany({
    where: { companyId },
    select: { period: true },
    distinct: ['period'],
    orderBy: { period: 'desc' },
  });

  res.json({
    success: true,
    periods: periods.map(p => p.period),
  });
}));

/**
 * GET /api/payroll/status-summary/:companyId
 * Get summary of payroll records by status
 */
router.get('/status-summary/:companyId', asyncHandler(async (req: Request, res: Response) => {
  const { companyId } = req.params;

  const summary = await prisma.payrollRecord.groupBy({
    by: ['status', 'period'],
    where: { companyId },
    _count: true,
    orderBy: [
      { period: 'desc' },
      { status: 'asc' },
    ],
  });

  res.json({
    success: true,
    summary,
  });
}));

/**
 * GET /api/payroll/pending/:companyId
 * Get all pending (draft + processed) payroll records with employee details
 */
router.get('/pending/:companyId', asyncHandler(async (req: Request, res: Response) => {
  const { companyId } = req.params;

  const pendingRecords = await prisma.payrollRecord.findMany({
    where: {
      companyId,
      status: {
        in: ['draft', 'processed'],
      },
    },
    include: {
      employee: {
        select: {
          id: true,
          employeeId: true,
          firstName: true,
          lastName: true,
          department: true,
          jobTitle: true,
        },
      },
    },
    orderBy: [
      { period: 'desc' },
      { status: 'asc' },
      { employee: { lastName: 'asc' } },
    ],
  });

  res.json({
    success: true,
    records: pendingRecords,
    count: pendingRecords.length,
  });
}));

/**
 * GET /api/payroll/audit/reversals/:companyId
 * Get reversal audit trail
 */
router.get('/audit/reversals/:companyId', asyncHandler(async (req: Request, res: Response) => {
  const { companyId } = req.params;
  const { period } = req.query;

  const reversals = await PayrollStatusService.getReversalAuditTrail(
    companyId,
    period as string | undefined
  );

  res.json({
    success: true,
    reversals,
    count: reversals.length,
  });
}));

export default router;
