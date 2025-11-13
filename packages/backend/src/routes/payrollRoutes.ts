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
import { PayrollStatusService } from '../services/payroll/PayrollStatusService';
import { BankFileService } from '../services/payroll/BankFileService';
import { isNonNegNumber, isValidPeriod } from '../utils/validation';
import { bulkImportSchema, createPayrollRecordSchema, reconcileSchema } from '../validation/payrollSchemas';
import prisma from '../config/database';
import xlsx from 'xlsx';
import multer from 'multer';

const router = Router();
const upload = multer({ storage: multer.memoryStorage() });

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
 * GET /api/payroll/employees/template/:companyId
 * Download Excel template for bulk employee upload
 */
router.get('/employees/template/:companyId', async (req: Request, res: Response) => {
  try {
    const { companyId } = req.params;

    // Get company details for currency
    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: { name: true, defaultPayrollCurrency: true, functionalCurrency: true },
    });

    if (!company) {
      return res.status(404).json({
        success: false,
        error: 'Company not found',
      });
    }

    const currency = company.defaultPayrollCurrency || company.functionalCurrency || 'USD';

    // Create workbook with instructions and template sheets
    const wb = xlsx.utils.book_new();

    // Instructions sheet
    const instructions = [
      ['Employee Bulk Upload Template'],
      [''],
      ['INSTRUCTIONS:'],
      ['1. Fill in the "Employee Data" sheet with your employee information'],
      ['2. Required fields are marked with * and must not be empty'],
      ['3. Date format: YYYY-MM-DD (e.g., 2024-01-15)'],
      ['4. Employment Type: permanent, contract, casual, intern'],
      ['5. Expense Classification: opex or capex'],
      ['6. Salary Type: monthly, hourly, daily'],
      ['7. Status: active or inactive'],
      ['8. hasSavings: TRUE or FALSE'],
      ['9. Currency: ' + currency],
      ['10. Save the file and upload it through the employee management interface'],
      [''],
      ['FIELD DESCRIPTIONS:'],
      ['employeeId* - Unique identifier for the employee (e.g., EMP001)'],
      ['firstName* - Employee first name'],
      ['lastName* - Employee last name'],
      ['email - Employee email address (optional)'],
      ['phone - Employee phone number (optional)'],
      ['hireDate* - Date employee was hired (YYYY-MM-DD)'],
      ['jobTitle - Job title or position (optional)'],
      ['department - Department name (optional)'],
      ['employmentType* - Type of employment (permanent/contract/casual/intern)'],
      ['expenseClassification* - Expense classification (opex/capex)'],
      ['salaryType - Salary type (monthly/hourly/daily)'],
      ['baseSalary - Base salary amount (numbers only, no currency symbols)'],
      ['contractStartDate - Contract start date for contract employees (YYYY-MM-DD)'],
      ['contractEndDate - Contract end date for contract employees (YYYY-MM-DD)'],
      ['contractWarningDays - Days before contract expiry to show warning (default: 30)'],
      ['status - Employee status (active/inactive, default: active)'],
      ['bankAccountName - Bank account holder name'],
      ['bankAccountNumber - Bank account number'],
      ['bankBranch - Bank branch name'],
      ['bankName - Bank name'],
      ['hasSavings - Whether employee has savings deduction (TRUE/FALSE)'],
      ['mobileMoneyName - Mobile money account name'],
      ['mobileMoneyNumber - Mobile money number'],
      ['savingsAmount - Monthly savings amount if hasSavings is TRUE'],
    ];

    const instructionsSheet = xlsx.utils.aoa_to_sheet(instructions);
    instructionsSheet['!cols'] = [{ wch: 80 }];
    xlsx.utils.book_append_sheet(wb, instructionsSheet, 'Instructions');

    // Template sheet with headers and one example row
    const headers = [
      'employeeId*',
      'firstName*',
      'lastName*',
      'email',
      'phone',
      'hireDate*',
      'jobTitle',
      'department',
      'employmentType*',
      'expenseClassification*',
      'salaryType',
      'baseSalary',
      'contractStartDate',
      'contractEndDate',
      'contractWarningDays',
      'status',
      'bankAccountName',
      'bankAccountNumber',
      'bankBranch',
      'bankName',
      'hasSavings',
      'mobileMoneyName',
      'mobileMoneyNumber',
      'savingsAmount',
    ];

    const exampleRow = [
      'EMP001',
      'John',
      'Doe',
      'john.doe@example.com',
      '+256700000000',
      '2024-01-15',
      'Software Engineer',
      'IT',
      'permanent',
      'opex',
      'monthly',
      '5000000',
      '',
      '',
      '30',
      'active',
      'John Doe',
      '1234567890',
      'Main Branch',
      'ABC Bank',
      'FALSE',
      '',
      '',
      '',
    ];

    const templateData = [headers, exampleRow];
    const templateSheet = xlsx.utils.aoa_to_sheet(templateData);

    // Set column widths
    templateSheet['!cols'] = headers.map(() => ({ wch: 20 }));

    xlsx.utils.book_append_sheet(wb, templateSheet, 'Employee Data');

    // Generate buffer
    const buffer = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });

    // Send file
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename=Employee_Upload_Template_${company.name.replace(/[^a-zA-Z0-9]/g, '_')}.xlsx`);
    res.send(buffer);
  } catch (error) {
    console.error('Template generation error:', error);
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to generate template',
    });
  }
});

/**
 * POST /api/payroll/employees/bulk-upload
 * Bulk upload employees from Excel file
 */
router.post('/employees/bulk-upload', upload.single('file'), async (req: Request, res: Response) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: 'No file uploaded',
      });
    }

    const { companyId } = req.body;
    if (!companyId) {
      return res.status(400).json({
        success: false,
        error: 'companyId is required',
      });
    }

    // Verify company exists
    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: { id: true, defaultPayrollCurrency: true, functionalCurrency: true },
    });

    if (!company) {
      return res.status(404).json({
        success: false,
        error: 'Company not found',
      });
    }

    const currency = company.defaultPayrollCurrency || company.functionalCurrency || 'USD';

    // Parse Excel file
    const workbook = xlsx.read(req.file.buffer, { type: 'buffer' });
    const sheetName = workbook.SheetNames.find(name => name === 'Employee Data') || workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];
    const data: any[] = xlsx.utils.sheet_to_json(worksheet);

    if (data.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'No data found in Excel file',
      });
    }

    const results = {
      total: data.length,
      successful: 0,
      failed: 0,
      errors: [] as any[],
    };

    // Process each row
    for (let i = 0; i < data.length; i++) {
      const row = data[i];
      const rowNumber = i + 2; // +2 because Excel rows start at 1 and we have a header row

      try {
        // Validate required fields
        const requiredFields = ['employeeId*', 'firstName*', 'lastName*', 'hireDate*', 'employmentType*', 'expenseClassification*'];
        const missingFields = requiredFields.filter(field => !row[field] || String(row[field]).trim() === '');

        if (missingFields.length > 0) {
          throw new Error(`Missing required fields: ${missingFields.join(', ')}`);
        }

        // Check if employee ID already exists
        const existingEmployee = await prisma.employee.findUnique({
          where: { employeeId: String(row['employeeId*']).trim() },
        });

        if (existingEmployee) {
          throw new Error(`Employee ID already exists: ${row['employeeId*']}`);
        }

        // Parse dates
        const parseDate = (dateValue: any): Date | undefined => {
          if (!dateValue) return undefined;

          // If it's an Excel date number
          if (typeof dateValue === 'number') {
            const date = xlsx.SSF.parse_date_code(dateValue);
            return new Date(date.y, date.m - 1, date.d);
          }

          // If it's a string
          const dateStr = String(dateValue).trim();
          if (!dateStr) return undefined;

          const parsed = new Date(dateStr);
          if (isNaN(parsed.getTime())) {
            throw new Error(`Invalid date format: ${dateStr}`);
          }
          return parsed;
        };

        const hireDate = parseDate(row['hireDate*']);
        if (!hireDate) {
          throw new Error('Invalid hire date');
        }

        // Validate employment type
        const validEmploymentTypes = ['permanent', 'contract', 'casual', 'intern'];
        const employmentType = String(row['employmentType*']).toLowerCase().trim();
        if (!validEmploymentTypes.includes(employmentType)) {
          throw new Error(`Invalid employment type. Must be one of: ${validEmploymentTypes.join(', ')}`);
        }

        // Validate expense classification
        const validExpenseClassifications = ['opex', 'capex'];
        const expenseClassification = String(row['expenseClassification*']).toLowerCase().trim();
        if (!validExpenseClassifications.includes(expenseClassification)) {
          throw new Error(`Invalid expense classification. Must be one of: ${validExpenseClassifications.join(', ')}`);
        }

        // Parse boolean
        const parseBoolean = (value: any): boolean => {
          if (typeof value === 'boolean') return value;
          const strValue = String(value).toLowerCase().trim();
          return strValue === 'true' || strValue === '1' || strValue === 'yes';
        };

        // Create employee data
        const employeeData: any = {
          companyId: companyId,
          employeeId: String(row['employeeId*']).trim(),
          firstName: String(row['firstName*']).trim(),
          lastName: String(row['lastName*']).trim(),
          email: row['email'] ? String(row['email']).trim() : null,
          phone: row['phone'] ? String(row['phone']).trim() : null,
          hireDate: hireDate,
          jobTitle: row['jobTitle'] ? String(row['jobTitle']).trim() : null,
          department: row['department'] ? String(row['department']).trim() : null,
          employmentType: employmentType,
          expenseClassification: expenseClassification,
          salaryType: row['salaryType'] ? String(row['salaryType']).toLowerCase().trim() : null,
          baseSalary: row['baseSalary'] ? parseFloat(String(row['baseSalary']).replace(/[^0-9.-]/g, '')) : null,
          currency: currency,
          contractStartDate: parseDate(row['contractStartDate']),
          contractEndDate: parseDate(row['contractEndDate']),
          contractWarningDays: row['contractWarningDays'] ? parseInt(String(row['contractWarningDays'])) : 30,
          status: row['status'] ? String(row['status']).toLowerCase().trim() : 'active',
          bankAccountName: row['bankAccountName'] ? String(row['bankAccountName']).trim() : null,
          bankAccountNumber: row['bankAccountNumber'] ? String(row['bankAccountNumber']).trim() : null,
          bankBranch: row['bankBranch'] ? String(row['bankBranch']).trim() : null,
          bankName: row['bankName'] ? String(row['bankName']).trim() : null,
          hasSavings: row['hasSavings'] ? parseBoolean(row['hasSavings']) : false,
          mobileMoneyName: row['mobileMoneyName'] ? String(row['mobileMoneyName']).trim() : null,
          mobileMoneyNumber: row['mobileMoneyNumber'] ? String(row['mobileMoneyNumber']).trim() : null,
          savingsAmount: row['savingsAmount'] ? parseFloat(String(row['savingsAmount']).replace(/[^0-9.-]/g, '')) : null,
        };

        // Create employee
        await prisma.employee.create({ data: employeeData });
        results.successful++;
      } catch (error) {
        results.failed++;
        results.errors.push({
          row: rowNumber,
          employeeId: row['employeeId*'] || 'N/A',
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }

    res.json({
      success: true,
      message: `Bulk upload completed. ${results.successful} employees created, ${results.failed} failed.`,
      results,
    });
  } catch (error) {
    console.error('Bulk upload error:', error);
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to process bulk upload',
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
 * Calculate PAYE for a given gross salary with jurisdiction-specific configuration
 */
router.post('/calculate-paye', async (req: Request, res: Response) => {
  try {
    const { grossSalary, includeNSSF = true, jurisdiction } = req.body;

    // Validate required parameters
    if (!grossSalary) {
      return res.status(400).json({
        success: false,
        error: 'grossSalary is required',
      });
    }

    if (!jurisdiction) {
      return res.status(400).json({
        success: false,
        error: 'jurisdiction is required - PAYE calculations require explicit tax configuration',
      });
    }

    // Get active tax configuration for jurisdiction
    const taxConfig = await prisma.taxConfiguration.findFirst({
      where: {
        jurisdiction: jurisdiction,
        taxType: 'income_tax',
        isActive: true,
      },
      orderBy: {
        effectiveFrom: 'desc',
      },
    });

    if (!taxConfig || !taxConfig.taxBrackets) {
      return res.status(404).json({
        success: false,
        error: `No active PAYE tax configuration found for jurisdiction ${jurisdiction}. Please configure tax brackets in Tax Management before processing payroll.`,
      });
    }

    // Get social security configuration (NSSF - primary pension scheme)
    const ssConfig = await prisma.socialSecurityConfiguration.findFirst({
      where: {
        jurisdiction: jurisdiction,
        isActive: true,
        OR: [
          { isDefault: true },
          { schemeName: { contains: 'NSSF', mode: 'insensitive' } },
        ],
      },
      orderBy: [
        { isDefault: 'desc' },
        { effectiveFrom: 'desc' },
      ],
    });

    if (!ssConfig || ssConfig.employeeRate === null || ssConfig.employeeRate === undefined) {
      return res.status(404).json({
        success: false,
        error: `No active social security (NSSF) configuration found for jurisdiction ${jurisdiction}. Please configure social security rates in Tax Management before processing payroll.`,
      });
    }

    const nssfRate = Number(ssConfig.employeeRate);
    const taxBrackets = taxConfig.taxBrackets as any[];

    const calculation = PAYECalculator.calculatePAYEFromGrossSalary(
      Number(grossSalary),
      nssfRate,
      taxBrackets,
      includeNSSF
    );

    res.json({
      success: true,
      calculation,
    });
  } catch (error) {
    console.error('PAYE calculation error:', error);
    res.status(500).json({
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
 * PUT /api/payroll/advances/:advanceId
 * Update a salary advance
 * Can only update advances that have not started repayment
 */
router.put('/advances/:advanceId', async (req: Request, res: Response) => {
  try {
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
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to update advance',
    });
  }
});

/**
 * DELETE /api/payroll/advances/:advanceId
 * Delete a salary advance
 * Can only delete advances that have not started repayment
 */
router.delete('/advances/:advanceId', async (req: Request, res: Response) => {
  try {
    const { advanceId } = req.params;

    await salaryAdvanceService.deleteSalaryAdvance(advanceId);

    res.json({
      success: true,
      message: 'Salary advance deleted successfully',
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to delete advance',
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

// ============================================
// PAYROLL STATUS WORKFLOW ROUTES
// ============================================

/**
 * DELETE /api/payroll/records/:id
 * Delete a draft payroll record
 */
router.delete('/records/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.body.userId || 'system';

    const result = await PayrollStatusService.deleteDraft(id, userId);

    res.json(result);
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to delete draft',
    });
  }
});

/**
 * POST /api/payroll/records/:id/process
 * Process (finalize) a draft payroll record
 */
router.post('/records/:id/process', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.body.userId || 'system';

    const record = await PayrollStatusService.processDraft(id, userId);

    res.json({
      success: true,
      message: 'Payroll record processed and submitted for review',
      record,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to process draft',
    });
  }
});

/**
 * POST /api/payroll/records/:id/approve
 * Approve a processed payroll record
 */
router.post('/records/:id/approve', async (req: Request, res: Response) => {
  try {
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
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to approve record',
    });
  }
});

/**
 * POST /api/payroll/records/:id/reverse
 * Reverse a payroll record with audit trail
 */
router.post('/records/:id/reverse', async (req: Request, res: Response) => {
  try {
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

    res.json(result);
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to reverse record',
    });
  }
});

/**
 * POST /api/payroll/bulk/process
 * Bulk process all draft records for a period
 */
router.post('/bulk/process', async (req: Request, res: Response) => {
  try {
    const { companyId, period, userId } = req.body;

    if (!companyId || !period) {
      return res.status(400).json({
        success: false,
        error: 'companyId and period are required',
      });
    }

    const result = await PayrollStatusService.bulkProcess(companyId, period, userId);

    res.json(result);
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to bulk process',
    });
  }
});

/**
 * POST /api/payroll/bulk/approve
 * Bulk approve all processed records for a period
 */
router.post('/bulk/approve', async (req: Request, res: Response) => {
  try {
    const { companyId, period, userId } = req.body;

    if (!companyId || !period || !userId) {
      return res.status(400).json({
        success: false,
        error: 'companyId, period, and userId are required',
      });
    }

    const result = await PayrollStatusService.bulkApprove(companyId, period, userId);

    res.json(result);
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to bulk approve',
    });
  }
});

/**
 * GET /api/payroll/period-summary/:companyId/:period
 * Get period summary with status breakdown
 */
router.get('/period-summary/:companyId/:period', async (req: Request, res: Response) => {
  try {
    const { companyId, period } = req.params;

    const summary = await PayrollStatusService.getPeriodSummary(companyId, period);

    res.json({
      success: true,
      summary,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to get period summary',
    });
  }
});

/**
 * GET /api/payroll/audit/reversals/:companyId
 * Get reversal audit trail
 */
router.get('/audit/reversals/:companyId', async (req: Request, res: Response) => {
  try {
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
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to get reversal audit trail',
    });
  }
});

// ============================================
// BANK FILE GENERATION ROUTES (LOCK POINT)
// ============================================

/**
 * POST /api/payroll/bank-file/generate
 * Generate bank file for approved payroll
 * THIS IS THE LOCK POINT - Records become PAID and IMMUTABLE
 */
router.post('/bank-file/generate', async (req: Request, res: Response) => {
  try {
    const { companyId, period, paymentMethod, bankName, userId, payDate } = req.body;

    if (!companyId || !period || !paymentMethod || !userId) {
      return res.status(400).json({
        success: false,
        error: 'companyId, period, paymentMethod, and userId are required',
      });
    }

    if (!['bank_transfer', 'mobile_money'].includes(paymentMethod)) {
      return res.status(400).json({
        success: false,
        error: 'paymentMethod must be either bank_transfer or mobile_money',
      });
    }

    const result = await BankFileService.generateBankFile({
      companyId,
      period,
      paymentMethod,
      bankName,
      userId,
      payDate: payDate ? new Date(payDate) : undefined,
    });

    res.json(result);
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to generate bank file',
    });
  }
});

/**
 * GET /api/payroll/bank-file/:fileId
 * Get bank file by ID
 */
router.get('/bank-file/:fileId', async (req: Request, res: Response) => {
  try {
    const { fileId } = req.params;

    const bankFile = await BankFileService.getBankFile(fileId);

    res.json({
      success: true,
      bankFile,
    });
  } catch (error) {
    res.status(404).json({
      success: false,
      error: error instanceof Error ? error.message : 'Bank file not found',
    });
  }
});

/**
 * GET /api/payroll/bank-files/:companyId
 * Get all bank files for a company
 */
router.get('/bank-files/:companyId', async (req: Request, res: Response) => {
  try {
    const { companyId } = req.params;
    const { period } = req.query;

    const bankFiles = await BankFileService.getBankFiles(companyId, period as string | undefined);

    res.json({
      success: true,
      bankFiles,
      count: bankFiles.length,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to get bank files',
    });
  }
});

/**
 * GET /api/payroll/bank-file/:fileId/download
 * Download bank file content
 */
router.get('/bank-file/:fileId/download', async (req: Request, res: Response) => {
  try {
    const { fileId } = req.params;

    const file = await BankFileService.downloadBankFile(fileId);

    // Set headers for file download
    res.setHeader('Content-Type', 'text/plain');
    res.setHeader('Content-Disposition', `attachment; filename="${file.fileName}"`);
    res.send(file.content);
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to download bank file',
    });
  }
});

/**
 * POST /api/payroll/bank-file/:fileId/mark-uploaded
 * Mark bank file as uploaded to bank
 */
router.post('/bank-file/:fileId/mark-uploaded', async (req: Request, res: Response) => {
  try {
    const { fileId } = req.params;
    const { userId } = req.body;

    const result = await BankFileService.markAsUploaded(fileId, userId);

    res.json(result);
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to mark as uploaded',
    });
  }
});

/**
 * POST /api/payroll/bank-file/:fileId/update-status
 * Update bank file processing status
 */
router.post('/bank-file/:fileId/update-status', async (req: Request, res: Response) => {
  try {
    const { fileId } = req.params;
    const { status } = req.body;

    if (!['pending', 'uploaded', 'processed', 'failed'].includes(status)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid status. Must be: pending, uploaded, processed, or failed',
      });
    }

    const result = await BankFileService.updateProcessingStatus(fileId, status);

    res.json(result);
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to update status',
    });
  }
});

export default router;

