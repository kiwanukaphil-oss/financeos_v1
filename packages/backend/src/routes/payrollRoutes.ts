// routes/payrollRoutes.ts
/**
 * Payroll API Routes
 *
 * Complete REST API for payroll management:
 * - Employee management
 * - Payroll processing
 * - GL reconciliation
 * - PAYE calculations
 * - Reporting
 */

import { Router, Request, Response } from 'express';
import { employeeService } from '../services/payroll/EmployeeService';
import { payrollService } from '../services/payroll/PayrollService';
import { payrollReconciliationService } from '../services/payroll/PayrollReconciliationService';
import { PAYECalculator } from '../services/payroll/PAYECalculator';
import { salaryAdvanceService } from '../services/payroll/SalaryAdvanceService';
import { isNonNegNumber, isValidPeriod } from '../utils/validation';
import { bulkImportSchema, createPayrollRecordSchema, reconcileSchema } from '../validation/payrollSchemas';

const router = Router();

// Validators centralised in utils/validation

// ============================================
// EMPLOYEE MANAGEMENT ROUTES
// ============================================

/**
 * POST /api/payroll/employees
 * Create a new employee
 */
router.post('/employees', async (req: Request, res: Response) => {
  try {
    const employee = await employeeService.createEmployee(req.body);
    res.status(201).json({
      success: true,
      employee,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to create employee',
    });
  }
});

/**
 * GET /api/payroll/employees
 * List employees with optional filters
 */
router.get('/employees', async (req: Request, res: Response) => {
  try {
    const { companyId, status, employmentType, expenseClassification, department, search, page = '1', pageSize = '50' } = req.query;

    if (!companyId) {
      return res.status(400).json({
        success: false,
        error: 'companyId is required',
      });
    }

    const result = await employeeService.listEmployees(
      companyId as string,
      {
        status: status as string,
        employmentType: employmentType as string,
        expenseClassification: expenseClassification as string,
        department: department as string,
        search: search as string,
      },
      parseInt(page as string),
      parseInt(pageSize as string)
    );

    res.json({
      success: true,
      ...result,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to list employees',
    });
  }
});

/**
 * GET /api/payroll/employees/:id
 * Get employee by ID
 */
router.get('/employees/:id', async (req: Request, res: Response) => {
  try {
    const employee = await employeeService.getEmployeeById(req.params.id);

    if (!employee) {
      return res.status(404).json({
        success: false,
        error: 'Employee not found',
      });
    }

    res.json({
      success: true,
      employee,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to get employee',
    });
  }
});

/**
 * PUT /api/payroll/employees/:id
 * Update employee
 */
router.put('/employees/:id', async (req: Request, res: Response) => {
  try {
    const employee = await employeeService.updateEmployee(req.params.id, req.body);
    res.json({
      success: true,
      employee,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to update employee',
    });
  }
});

/**
 * DELETE /api/payroll/employees/:id
 * Delete employee (soft delete)
 */
router.delete('/employees/:id', async (req: Request, res: Response) => {
  try {
    const employee = await employeeService.deleteEmployee(req.params.id);
    res.json({
      success: true,
      employee,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to delete employee',
    });
  }
});

/**
 * POST /api/payroll/employees/:id/terminate
 * Terminate employee
 */
router.post('/employees/:id/terminate', async (req: Request, res: Response) => {
  try {
    const { terminationDate } = req.body;
    const employee = await employeeService.terminateEmployee(
      req.params.id,
      new Date(terminationDate)
    );
    res.json({
      success: true,
      employee,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to terminate employee',
    });
  }
});

/**
 * GET /api/payroll/employees/stats/:companyId
 * Get employee statistics
 */
router.get('/employees/stats/:companyId', async (req: Request, res: Response) => {
  try {
    const stats = await employeeService.getEmployeeStatsByFunction(req.params.companyId);
    res.json({
      success: true,
      stats,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to get statistics',
    });
  }
});

/**
 * GET /api/payroll/contracts/expiring
 * Get expiring contracts
 */
router.get('/contracts/expiring', async (req: Request, res: Response) => {
  try {
    const { companyId, withinDays = '30' } = req.query;

    if (!companyId) {
      return res.status(400).json({
        success: false,
        error: 'companyId is required',
      });
    }

    const contracts = await employeeService.getExpiringContracts(
      companyId as string,
      parseInt(withinDays as string)
    );

    res.json({
      success: true,
      contracts,
      count: contracts.length,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to get expiring contracts',
    });
  }
});

// ============================================
// PAYROLL PROCESSING ROUTES
// ============================================

/**
 * POST /api/payroll/records
 * Create a payroll record
 */
router.post('/records', async (req: Request, res: Response) => {
  try {
    const parsed = createPayrollRecordSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: parsed.error.flatten() });
    }

    const record = await payrollService.createPayrollRecord(parsed.data);
    res.status(201).json({
      success: true,
      record,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to create payroll record',
    });
  }
});

/**
 * POST /api/payroll/bulk-import
 * Bulk import payroll records
 */
router.post('/bulk-import', async (req: Request, res: Response) => {
  try {
    const parsed = bulkImportSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: parsed.error.flatten() });
    }

    const { companyId, period, payDate, records } = parsed.data;
    const result = await payrollService.bulkImportPayroll(companyId, period, payDate, records);

    res.json({
      success: true,
      data: result,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to import payroll',
    });
  }
});

/**
 * GET /api/payroll/records/:period
 * Get payroll records for a period
 */
router.get('/records/:period', async (req: Request, res: Response) => {
  try {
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

    const records = await payrollService.getPayrollByPeriod(
      companyId as string,
      req.params.period
    );

    res.json({
      success: true,
      records,
      count: records.length,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to get payroll records',
    });
  }
});

/**
 * GET /api/payroll/records/:employeeId/:period
 * Get payroll record for specific employee and period
 */
router.get('/records/:employeeId/:period', async (req: Request, res: Response) => {
  try {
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
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to get payroll record',
    });
  }
});

/**
 * PUT /api/payroll/records/:employeeId/:period
 * Update payroll record
 */
router.put('/records/:employeeId/:period', async (req: Request, res: Response) => {
  try {
    const record = await payrollService.updatePayrollRecord(
      req.params.employeeId,
      req.params.period,
      req.body
    );

    res.json({
      success: true,
      record,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to update payroll record',
    });
  }
});

/**
 * DELETE /api/payroll/records/:employeeId/:period
 * Delete payroll record
 */
router.delete('/records/:employeeId/:period', async (req: Request, res: Response) => {
  try {
    await payrollService.deletePayrollRecord(req.params.employeeId, req.params.period);
    res.json({
      success: true,
      message: 'Payroll record deleted',
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to delete payroll record',
    });
  }
});

/**
 * GET /api/payroll/summary/:period
 * Get payroll summary for a period
 */
router.get('/summary/:period', async (req: Request, res: Response) => {
  try {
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
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to get payroll summary',
    });
  }
});

/**
 * GET /api/payroll/employee-history/:employeeId
 * Get employee payroll history
 */
router.get('/employee-history/:employeeId', async (req: Request, res: Response) => {
  try {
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
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to get employee history',
    });
  }
});

// ============================================
// RECONCILIATION ROUTES
// ============================================

/**
 * POST /api/payroll/reconcile
 * Run payroll reconciliation
 */
router.post('/reconcile', async (req: Request, res: Response) => {
  try {
    const parsed = reconcileSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: parsed.error.flatten() });
    }

    const { companyId, period, payrollAccountCode } = parsed.data;
    const reconciliation = await payrollReconciliationService.reconcilePayrollToGL(companyId, period, payrollAccountCode);

    res.json({
      success: true,
      reconciliation,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to reconcile payroll',
    });
  }
});

/**
 * GET /api/payroll/reconciliation/status
 * Get reconciliation status for a period
 */
router.get('/reconciliation/status', async (req: Request, res: Response) => {
  try {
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
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to get reconciliation status',
    });
  }
});

/**
 * GET /api/payroll/reconciliation/history
 * Get reconciliation history
 */
router.get('/reconciliation/history', async (req: Request, res: Response) => {
  try {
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
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to get reconciliation history',
    });
  }
});

/**
 * GET /api/payroll/reconciliation/unreconciled
 * Get unreconciled periods
 */
router.get('/reconciliation/unreconciled', async (req: Request, res: Response) => {
  try {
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
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to get unreconciled periods',
    });
  }
});

/**
 * POST /api/payroll/reconciliation/approve
 * Approve reconciliation (override variance)
 */
router.post('/reconciliation/approve', async (req: Request, res: Response) => {
  try {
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
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to approve reconciliation',
    });
  }
});

// ============================================
// PAYE CALCULATOR ROUTES
// ============================================

/**
 * POST /api/payroll/calculate-paye
 * Calculate PAYE for a given gross salary
 */
router.post('/calculate-paye', async (req: Request, res: Response) => {
  try {
    const { grossSalary, includeNSSF = true } = req.body;

    if (!grossSalary) {
      return res.status(400).json({
        success: false,
        error: 'grossSalary is required',
      });
    }

    const calculation = PAYECalculator.calculatePAYEFromGrossSalary(
      grossSalary,
      includeNSSF
    );

    res.json({
      success: true,
      calculation,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to calculate PAYE',
    });
  }
});

/**
 * POST /api/payroll/batch-calculate
 * Batch calculate PAYE for multiple employees
 */
router.post('/batch-calculate', async (req: Request, res: Response) => {
  try {
    const { employees } = req.body;

    if (!employees || !Array.isArray(employees)) {
      return res.status(400).json({
        success: false,
        error: 'employees array is required',
      });
    }

    const results = PAYECalculator.calculateBatchPAYE(employees);

    const summary = {
      totalGross: results.reduce((sum, r) => sum + r.grossSalary, 0),
      totalPAYE: results.reduce((sum, r) => sum + r.taxAmount, 0),
      totalNSSF: results.reduce((sum, r) => sum + r.nssfDeduction, 0),
      totalNet: results.reduce((sum, r) => sum + r.netIncome, 0),
    };

    res.json({
      success: true,
      results,
      summary,
      count: results.length,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to calculate batch PAYE',
    });
  }
});

/**
 * GET /api/payroll/tax-brackets
 * Get Uganda tax brackets
 */
router.get('/tax-brackets', async (req: Request, res: Response) => {
  try {
    const brackets = PAYECalculator.getTaxBrackets();
    res.json({
      success: true,
      brackets,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to get tax brackets',
    });
  }
});

// ============================================
// SALARY ADVANCE ROUTES
// ============================================

/**
 * POST /api/payroll/advances
 * Create a new salary advance
 */
router.post('/advances', async (req: Request, res: Response) => {
  try {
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

    if (!employeeId || !companyId || !advanceAmount || !repaymentMonths || !startRepaymentDate) {
      return res.status(400).json({
        success: false,
        error: 'employeeId, companyId, advanceAmount, repaymentMonths, and startRepaymentDate are required',
      });
    }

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
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to create salary advance',
    });
  }
});

/**
 * GET /api/payroll/advances/:employeeId
 * Get salary advances for an employee
 */
router.get('/advances/:employeeId', async (req: Request, res: Response) => {
  try {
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
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to get salary advances',
    });
  }
});

/**
 * GET /api/payroll/advances/company/:companyId
 * Get all advances for a company
 */
router.get('/advances/company/:companyId', async (req: Request, res: Response) => {
  try {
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
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to get company advances',
    });
  }
});

/**
 * GET /api/payroll/advances/detail/:advanceId
 * Get specific advance details
 */
router.get('/advances/detail/:advanceId', async (req: Request, res: Response) => {
  try {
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
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to get salary advance',
    });
  }
});

/**
 * GET /api/payroll/advances/:advanceId/schedule
 * Get repayment schedule for an advance
 */
router.get('/advances/:advanceId/schedule', async (req: Request, res: Response) => {
  try {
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
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to get repayment schedule',
    });
  }
});

/**
 * POST /api/payroll/advances/:advanceId/repayment
 * Record a repayment for an advance
 */
router.post('/advances/:advanceId/repayment', async (req: Request, res: Response) => {
  try {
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
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to record repayment',
    });
  }
});

/**
 * POST /api/payroll/advances/:advanceId/write-off
 * Write off an advance
 */
router.post('/advances/:advanceId/write-off', async (req: Request, res: Response) => {
  try {
    const { advanceId } = req.params;
    const { reason } = req.body;

    const advance = await salaryAdvanceService.writeOffAdvance(advanceId, reason);

    res.json({
      success: true,
      advance,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to write off advance',
    });
  }
});

/**
 * GET /api/payroll/advances/stats/:companyId
 * Get company-wide advance statistics
 */
router.get('/advances/stats/:companyId', async (req: Request, res: Response) => {
  try {
    const { companyId } = req.params;

    const stats = await salaryAdvanceService.getCompanyAdvanceStats(companyId);

    res.json({
      success: true,
      stats,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to get advance statistics',
    });
  }
});

/**
 * GET /api/payroll/advances/repayment/:employeeId
 * Get total monthly repayment for an employee
 */
router.get('/advances/repayment/:employeeId', async (req: Request, res: Response) => {
  try {
    const { employeeId } = req.params;

    const totalRepayment = await salaryAdvanceService.getTotalMonthlyRepayment(employeeId);

    res.json({
      success: true,
      employeeId,
      totalMonthlyRepayment: totalRepayment,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to get monthly repayment',
    });
  }
});

export default router;
