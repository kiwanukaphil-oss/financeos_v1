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
import { BankConfigurationService } from '../services/payroll/BankConfigurationService';
import { BankFileValidationService } from '../services/payroll/BankFileValidationService';
import { BankFileGenerationService } from '../services/payroll/BankFileGenerationService';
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
 * GET /api/payroll/employees/export
 * Export employee list to Excel (with current filters applied)
 * IMPORTANT: This route must be BEFORE /employees/:id to avoid matching "export" as an ID
 */
router.get('/employees/export', async (req: Request, res: Response) => {
  try {
    const { companyId, search, status, employmentType, expenseClassification } = req.query;

    if (!companyId) {
      return res.status(400).json({
        success: false,
        error: 'companyId is required',
      });
    }

    // Get company details
    const company = await prisma.company.findUnique({
      where: { id: companyId as string },
      select: { name: true },
    });

    if (!company) {
      return res.status(404).json({
        success: false,
        error: 'Company not found',
      });
    }

    // Build filter criteria (same as the GET /employees endpoint)
    const where: any = {
      companyId: companyId as string,
    };

    if (search) {
      where.OR = [
        { employeeId: { contains: search as string, mode: 'insensitive' } },
        { firstName: { contains: search as string, mode: 'insensitive' } },
        { lastName: { contains: search as string, mode: 'insensitive' } },
        { email: { contains: search as string, mode: 'insensitive' } },
      ];
    }

    if (status && status !== 'all') {
      where.status = status as string;
    }

    if (employmentType && employmentType !== 'all') {
      where.employmentType = employmentType as string;
    }

    if (expenseClassification && expenseClassification !== 'all') {
      where.expenseClassification = expenseClassification as string;
    }

    // Fetch employees with bank details
    const employees = await prisma.employee.findMany({
      where,
      include: {
        bank: {
          select: {
            bankName: true,
            sortCode: true,
          },
        },
      },
      orderBy: [
        { status: 'asc' },
        { lastName: 'asc' },
        { firstName: 'asc' },
      ],
    });

    // Create workbook
    const wb = xlsx.utils.book_new();

    // Prepare data for Excel
    const headers = [
      'Employee ID',
      'First Name',
      'Last Name',
      'Email',
      'Phone',
      'TIN',
      'NSSF Number',
      'Gender',
      'Hire Date',
      'Job Title',
      'Department',
      'Employment Type',
      'Expense Classification',
      'Salary Type',
      'Base Salary',
      'Currency',
      'Contract Start',
      'Contract End',
      'Status',
      'Bank Name',
      'Bank Sort Code',
      'Bank Branch',
      'Account Number',
      'Account Name',
      'Mobile Money Number',
      'Mobile Money Provider',
    ];

    const rows = employees.map(emp => [
      emp.employeeId,
      emp.firstName,
      emp.lastName,
      emp.email || '',
      emp.phone || '',
      emp.tin || '',
      emp.nssfNumber || '',
      emp.gender || '',
      emp.hireDate ? new Date(emp.hireDate).toISOString().split('T')[0] : '',
      emp.jobTitle || '',
      emp.department || '',
      emp.employmentType === 'full_time' ? 'Full Time' : 'Contractor',
      emp.expenseClassification,
      emp.salaryType || '',
      emp.baseSalary ? Number(emp.baseSalary) : '',
      emp.currency || '',
      emp.contractStartDate ? new Date(emp.contractStartDate).toISOString().split('T')[0] : '',
      emp.contractEndDate ? new Date(emp.contractEndDate).toISOString().split('T')[0] : '',
      emp.status.charAt(0).toUpperCase() + emp.status.slice(1),
      emp.bank?.bankName || '',
      emp.bank?.sortCode || '',
      emp.bankBranch || '',
      emp.bankAccountNumber || '',
      emp.bankAccountName || '',
      emp.mobileMoneyNumber || '',
      emp.mobileMoneyName || '',
    ]);

    const data = [headers, ...rows];
    const worksheet = xlsx.utils.aoa_to_sheet(data);

    // Set column widths
    worksheet['!cols'] = [
      { wch: 15 }, // Employee ID
      { wch: 15 }, // First Name
      { wch: 15 }, // Last Name
      { wch: 25 }, // Email
      { wch: 15 }, // Phone
      { wch: 15 }, // TIN
      { wch: 15 }, // NSSF Number
      { wch: 10 }, // Gender
      { wch: 12 }, // Hire Date
      { wch: 20 }, // Job Title
      { wch: 15 }, // Department
      { wch: 15 }, // Employment Type
      { wch: 20 }, // Expense Classification
      { wch: 12 }, // Salary Type
      { wch: 15 }, // Base Salary
      { wch: 10 }, // Currency
      { wch: 12 }, // Contract Start
      { wch: 12 }, // Contract End
      { wch: 12 }, // Status
      { wch: 25 }, // Bank Name
      { wch: 12 }, // Bank Sort Code
      { wch: 20 }, // Bank Branch
      { wch: 18 }, // Account Number
      { wch: 20 }, // Account Name
      { wch: 18 }, // Mobile Money Number
      { wch: 15 }, // Mobile Money Provider
    ];

    xlsx.utils.book_append_sheet(wb, worksheet, 'Employee List');

    // Generate buffer
    const buffer = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });

    // Send file
    const date = new Date().toISOString().split('T')[0];
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename=Employee_List_${company.name.replace(/[^a-zA-Z0-9]/g, '_')}_${date}.xlsx`);
    res.send(buffer);
  } catch (error) {
    console.error('Employee export error:', error);
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to export employee list',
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
      select: {
        name: true,
        defaultPayrollCurrency: true,
        functionalCurrency: true,
        jurisdiction: true,
      },
    });

    if (!company) {
      return res.status(404).json({
        success: false,
        error: 'Company not found',
      });
    }

    const currency = company.defaultPayrollCurrency || company.functionalCurrency || 'USD';

    // Fetch available banks for the company's jurisdiction
    const banks = await prisma.bank.findMany({
      where: {
        isActive: true,
        ...(company.jurisdiction ? { country: company.jurisdiction } : {}),
      },
      select: {
        bankName: true,
        sortCode: true,
        country: true,
      },
      orderBy: {
        bankName: 'asc',
      },
    });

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
      ['4. Employment Type: full_time (PAYE+NSSF) or contractor (WHT only)'],
      ['5. Expense Classification: R&D, S&M, or G&A'],
      ['6. Salary Type: monthly, hourly, or fixed_contract'],
      ['7. Gender: Male, Female, or Other'],
      ['8. Status: active or inactive'],
      ['9. hasSavings: TRUE or FALSE'],
      ['10. Mobile Money Provider: MTN, Airtel, or M-Pesa'],
      ['11. Currency: ' + currency],
      ['12. Bank Name: See "Available Banks" sheet for exact bank names to use'],
      ['13. Copy the exact bank name from the "Available Banks" sheet to avoid errors'],
      ['14. Save the file and upload it through the employee management interface'],
      [''],
      ['FIELD DESCRIPTIONS:'],
      ['employeeId* - Unique identifier for the employee (e.g., EMP001)'],
      ['firstName* - Employee first name'],
      ['lastName* - Employee last name'],
      ['email - Employee email address (optional)'],
      ['phone - Employee phone number (optional)'],
      ['tin - Tax Identification Number (optional, recommended)'],
      ['nssfNumber - NSSF Number (REQUIRED for full_time employees)'],
      ['gender - Gender (Male/Female/Other, optional)'],
      ['hireDate* - Date employee was hired (YYYY-MM-DD)'],
      ['jobTitle - Job title or position (optional)'],
      ['department - Department name (optional)'],
      ['employmentType* - Type of employment: full_time (PAYE+NSSF) or contractor (WHT only)'],
      ['expenseClassification* - Expense classification: R&D (Research & Development), S&M (Sales & Marketing), or G&A (General & Administrative)'],
      ['salaryType - Salary type: monthly, hourly, or fixed_contract (optional)'],
      ['baseSalary - Base salary amount (numbers only, no currency symbols)'],
      ['contractStartDate - Contract start date for contract employees (YYYY-MM-DD)'],
      ['contractEndDate - Contract end date for contract employees (YYYY-MM-DD)'],
      ['contractWarningDays - Days before contract expiry to show warning (default: 30)'],
      ['status - Employee status (active/inactive, default: active)'],
      ['bankName* - Bank name (must match registered bank exactly)'],
      ['bankBranch - Bank branch name'],
      ['bankAccountNumber - Bank account number (10-20 digits)'],
      ['bankAccountName - Bank account holder name'],
      ['mobileMoneyNumber - Mobile money number (optional)'],
      ['mobileMoneyName - Mobile money provider: MTN, Airtel, or M-Pesa (optional)'],
      ['hasSavings - Whether employee has savings deduction (TRUE/FALSE)'],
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
      'tin',
      'nssfNumber',
      'gender',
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
      'bankName*',
      'bankBranch',
      'bankAccountNumber',
      'bankAccountName',
      'mobileMoneyNumber',
      'mobileMoneyName',
      'hasSavings',
      'savingsAmount',
    ];

    const exampleRow = [
      'EMP001',
      'John',
      'Doe',
      'john.doe@example.com',
      '+256700000000',
      '1000123456',
      'SF123456789',
      'Male',
      '2024-01-15',
      'Software Engineer',
      'IT',
      'full_time',
      'R&D',
      'monthly',
      '5000000',
      '',
      '',
      '30',
      'active',
      'Stanbic Bank Uganda',
      'Kampala Road Branch',
      '9030012345678',
      'John Doe',
      '256700000000',
      'MTN',
      'FALSE',
      '',
    ];

    const templateData = [headers, exampleRow];
    const templateSheet = xlsx.utils.aoa_to_sheet(templateData);

    // Set column widths
    templateSheet['!cols'] = headers.map(() => ({ wch: 20 }));

    xlsx.utils.book_append_sheet(wb, templateSheet, 'Employee Data');

    // Available Banks sheet - makes it easy to copy exact bank names
    const bankHeaders = ['Bank Name', 'Sort Code', 'Country'];
    const bankRows = banks.map(bank => [
      bank.bankName,
      bank.sortCode || '',
      bank.country || '',
    ]);

    const banksData = [bankHeaders, ...bankRows];
    const banksSheet = xlsx.utils.aoa_to_sheet(banksData);

    // Set column widths for banks sheet
    banksSheet['!cols'] = [
      { wch: 40 }, // Bank Name
      { wch: 15 }, // Sort Code
      { wch: 20 }, // Country
    ];

    // Add header styling hint
    if (banks.length === 0) {
      const noBanksData = [
        bankHeaders,
        ['No banks available', '', ''],
        ['', '', ''],
        ['Please ensure banks are registered in the system before uploading employees.', '', ''],
      ];
      const noBanksSheet = xlsx.utils.aoa_to_sheet(noBanksData);
      noBanksSheet['!cols'] = [{ wch: 60 }, { wch: 15 }, { wch: 20 }];
      xlsx.utils.book_append_sheet(wb, noBanksSheet, 'Available Banks');
    } else {
      xlsx.utils.book_append_sheet(wb, banksSheet, 'Available Banks');
    }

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
      select: {
        id: true,
        defaultPayrollCurrency: true,
        functionalCurrency: true,
        jurisdiction: true,
      },
    });

    if (!company) {
      return res.status(404).json({
        success: false,
        error: 'Company not found',
      });
    }

    const currency = company.defaultPayrollCurrency || company.functionalCurrency || 'USD';

    // Fetch all banks for lookup (with jurisdiction filter if available)
    const banks = await prisma.bank.findMany({
      where: {
        isActive: true,
        ...(company.jurisdiction ? { country: company.jurisdiction } : {}),
      },
      select: {
        id: true,
        bankName: true,
        sortCode: true,
        country: true,
      },
    });

    // Create a map for quick bank lookup by name (case-insensitive)
    // Also create variations for fuzzy matching
    const bankMap = new Map<string, string>();
    const bankVariations = new Map<string, { id: string; originalName: string }>();

    banks.forEach(bank => {
      const normalizedName = bank.bankName.toLowerCase().trim();
      bankMap.set(normalizedName, bank.id);

      // Create additional search variations for fuzzy matching
      // Remove common suffixes and variations
      const variations = [
        normalizedName,
        normalizedName.replace(/\s+(bank|ltd|limited|uganda|kenya|tanzania|plc|inc)\b/gi, '').trim(),
        normalizedName.replace(/[^a-z0-9]/g, ''), // Remove all special characters
        normalizedName.replace(/\s+/g, ''), // Remove all spaces
      ];

      variations.forEach(variation => {
        if (variation) {
          bankVariations.set(variation, { id: bank.id, originalName: bank.bankName });
        }
      });
    });

    // Parse Excel file
    const workbook = xlsx.read(req.file.buffer, { type: 'buffer' });

    // Look for the "Employee Data" sheet specifically
    const sheetName = workbook.SheetNames.find(name => name === 'Employee Data');

    if (!sheetName) {
      return res.status(400).json({
        success: false,
        error: 'No "Employee Data" sheet found in Excel file. Please ensure you are using the correct template with an "Employee Data" sheet.',
      });
    }

    const worksheet = workbook.Sheets[sheetName];

    if (!worksheet) {
      return res.status(400).json({
        success: false,
        error: 'Could not read "Employee Data" sheet',
      });
    }

    const data: any[] = xlsx.utils.sheet_to_json(worksheet);

    if (data.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'No employee data found in Excel file. Please add at least one employee to the "Employee Data" sheet.',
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
        const requiredFields = ['employeeId*', 'firstName*', 'lastName*', 'hireDate*', 'employmentType*', 'expenseClassification*', 'bankName*'];
        const missingFields = requiredFields.filter(field => !row[field] || String(row[field]).trim() === '');

        if (missingFields.length > 0) {
          throw new Error(`Missing required fields: ${missingFields.join(', ')}`);
        }

        // Validate gender if provided
        const validGenders = ['male', 'female', 'other', ''];
        const gender = row['gender'] ? String(row['gender']).toLowerCase().trim() : '';
        if (gender && !validGenders.includes(gender)) {
          throw new Error(`Invalid gender. Must be one of: Male, Female, or Other`);
        }

        // Lookup bank ID from bank name with fuzzy matching
        const bankName = String(row['bankName*']).trim();
        const normalizedBankName = bankName.toLowerCase().trim();

        // Try exact match first
        let bankId = bankMap.get(normalizedBankName);
        let matchedBankName = bankName;

        // If no exact match, try fuzzy matching
        if (!bankId) {
          // Try variations
          const searchVariations = [
            normalizedBankName.replace(/\s+(bank|ltd|limited|uganda|kenya|tanzania|plc|inc)\b/gi, '').trim(),
            normalizedBankName.replace(/[^a-z0-9]/g, ''),
            normalizedBankName.replace(/\s+/g, ''),
          ];

          for (const variation of searchVariations) {
            const match = bankVariations.get(variation);
            if (match) {
              bankId = match.id;
              matchedBankName = match.originalName;
              console.log(`Fuzzy matched "${bankName}" to "${matchedBankName}"`);
              break;
            }
          }
        }

        if (!bankId) {
          // Provide helpful error with available banks
          const availableBanks = banks.slice(0, 5).map(b => b.bankName).join(', ');
          const moreBanks = banks.length > 5 ? ` and ${banks.length - 5} more` : '';
          throw new Error(
            `Bank not found: "${bankName}". Please check the "Available Banks" sheet. Available: ${availableBanks}${moreBanks}`
          );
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

        // Validate employment type - only accept full_time or contractor
        const validEmploymentTypes = ['full_time', 'contractor'];
        const employmentType = String(row['employmentType*']).toLowerCase().trim();
        if (!validEmploymentTypes.includes(employmentType)) {
          throw new Error(`Invalid employment type. Must be either: full_time or contractor`);
        }

        // Validate NSSF number is provided for full_time employees
        if (employmentType === 'full_time' && (!row['nssfNumber'] || String(row['nssfNumber']).trim() === '')) {
          throw new Error(`NSSF number is required for full_time employees`);
        }

        // Validate expense classification
        const validExpenseClassifications = ['r&d', 's&m', 'g&a'];
        const rawExpenseClassification = String(row['expenseClassification*']).toLowerCase().trim();
        if (!validExpenseClassifications.includes(rawExpenseClassification)) {
          throw new Error(`Invalid expense classification. Must be one of: R&D, S&M, or G&A`);
        }
        // Convert to proper case for database (R&D, S&M, G&A)
        const expenseClassification = rawExpenseClassification.toUpperCase();

        // Validate salary type if provided
        const validSalaryTypes = ['monthly', 'hourly', 'fixed_contract', ''];
        const salaryType = row['salaryType'] ? String(row['salaryType']).toLowerCase().trim() : '';
        if (salaryType && !validSalaryTypes.includes(salaryType)) {
          throw new Error(`Invalid salary type. Must be one of: monthly, hourly, or fixed_contract`);
        }

        // Validate mobile money provider if provided
        const validMobileMoneyProviders = ['mtn', 'airtel', 'm-pesa', ''];
        const mobileMoneyName = row['mobileMoneyName'] ? String(row['mobileMoneyName']).toLowerCase().trim() : '';
        if (mobileMoneyName && !validMobileMoneyProviders.includes(mobileMoneyName)) {
          throw new Error(`Invalid mobile money provider. Must be one of: MTN, Airtel, or M-Pesa`);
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
          tin: row['tin'] ? String(row['tin']).trim() : null,
          nssfNumber: row['nssfNumber'] ? String(row['nssfNumber']).trim() : null,
          gender: gender ? gender.charAt(0).toUpperCase() + gender.slice(1) : null,
          hireDate: hireDate,
          jobTitle: row['jobTitle'] ? String(row['jobTitle']).trim() : null,
          department: row['department'] ? String(row['department']).trim() : null,
          employmentType: employmentType,
          expenseClassification: expenseClassification,
          salaryType: salaryType || null,
          baseSalary: row['baseSalary'] ? parseFloat(String(row['baseSalary']).replace(/[^0-9.-]/g, '')) : null,
          currency: currency,
          contractStartDate: parseDate(row['contractStartDate']),
          contractEndDate: parseDate(row['contractEndDate']),
          contractWarningDays: row['contractWarningDays'] ? parseInt(String(row['contractWarningDays'])) : 30,
          status: row['status'] ? String(row['status']).toLowerCase().trim() : 'active',
          bankId: bankId,
          bankAccountName: row['bankAccountName'] ? String(row['bankAccountName']).trim() : null,
          bankAccountNumber: row['bankAccountNumber'] ? String(row['bankAccountNumber']).trim() : null,
          bankBranch: row['bankBranch'] ? String(row['bankBranch']).trim() : null,
          hasSavings: row['hasSavings'] ? parseBoolean(row['hasSavings']) : false,
          mobileMoneyName: mobileMoneyName ? mobileMoneyName.toUpperCase() : null,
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
 * GET /api/payroll/export/:period
 * Export payroll records for a period to Excel
 * IMPORTANT: This route must come BEFORE /records/:period to avoid conflicts
 */
router.get('/export/:period', async (req: Request, res: Response) => {
  try {
    const { period } = req.params;
    const { companyId } = req.query;

    if (!isValidPeriod(period)) {
      return res.status(400).json({ success: false, error: 'period must be YYYY-MM' });
    }

    if (!companyId) {
      return res.status(400).json({ success: false, error: 'companyId is required' });
    }

    // Get payroll records (companyId first, then period)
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

    // Prepare data for Excel export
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

    // Add totals row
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

    // Create workbook and worksheet
    const wb = xlsx.utils.book_new();
    const ws = xlsx.utils.json_to_sheet(exportData);

    // Set column widths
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

    // Generate buffer
    const buffer = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });

    // Set headers and send file
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename=Payroll_${period}_${new Date().toISOString().split('T')[0]}.xlsx`);
    res.send(buffer);

  } catch (error) {
    console.error('Export error:', error);
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to export payroll',
    });
  }
});

/**
 * GET /api/payroll/records/:period
 * Get payroll records for a period
 */
router.get('/records/:period', async (req: Request, res: Response) => {
  try {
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

    // Validate pagination parameters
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
 * GET /api/payroll/advances/repayment/:employeeId?period=YYYY-MM
 * Get total monthly repayment for an employee for a specific period
 * Only includes advances where repayment has started by the specified period
 */
router.get('/advances/repayment/:employeeId', async (req: Request, res: Response) => {
  try {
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
 * GET /api/payroll/period-report-summary/:companyId/:period
 * Get detailed payroll summary for monthly report (with breakdowns by function, status, and deductions)
 */
router.get('/period-report-summary/:companyId/:period', async (req: Request, res: Response) => {
  try {
    const { companyId, period } = req.params;

    // Get all payroll records for the period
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

    // Calculate totals
    const totalEmployees = records.length;
    const totalGrossSalary = records.reduce((sum, r) => sum + Number(r.grossSalary), 0);
    const totalNSSF = records.reduce((sum, r) => sum + Number(r.nssf), 0);
    const totalPAYE = records.reduce((sum, r) => sum + Number(r.paye), 0);
    const totalWHT = records.reduce((sum, r) => sum + Number(r.wht || 0), 0);
    const totalSavings = records.reduce((sum, r) => sum + Number(r.savings || 0), 0);
    const totalAdvanceRepayment = records.reduce((sum, r) => sum + Number(r.advanceRepayment || 0), 0);
    const totalOtherDeductions = records.reduce((sum, r) => sum + Number(r.otherDeductions || 0), 0);
    const totalNetPay = records.reduce((sum, r) => sum + Number(r.netPay), 0);

    // Group by function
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

    // Group by status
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
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to get period report summary',
    });
  }
});

/**
 * GET /api/payroll/periods/processed/:companyId
 * Get list of periods that have payroll records (any status)
 */
router.get('/periods/processed/:companyId', async (req: Request, res: Response) => {
  try {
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
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to get processed periods',
    });
  }
});

/**
 * GET /api/payroll/status-summary/:companyId
 * Get summary of payroll records by status
 */
router.get('/status-summary/:companyId', async (req: Request, res: Response) => {
  try {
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
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to get status summary',
    });
  }
});

/**
 * GET /api/payroll/pending/:companyId
 * Get all pending (draft + processed) payroll records with employee details
 */
router.get('/pending/:companyId', async (req: Request, res: Response) => {
  try {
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
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to get pending payroll records',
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

// ==================== PERSONAL SAVINGS DEDUCTIONS ====================

/**
 * Get personal savings deductions for a period
 * GET /api/payroll/personal-savings/:companyId/:period
 */
router.get('/personal-savings/:companyId/:period', async (req: Request, res: Response) => {
  try {
    const { companyId, period } = req.params;
    const { personalSavingsService } = await import('../services/payroll/PersonalSavingsService');

    const deductions = await personalSavingsService.getDeductionsForPeriod(companyId, period);

    res.json({
      success: true,
      deductions,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to fetch personal savings deductions',
    });
  }
});

/**
 * Get period summary for personal savings
 * GET /api/payroll/personal-savings/summary/:companyId/:period
 */
router.get('/personal-savings/summary/:companyId/:period', async (req: Request, res: Response) => {
  try {
    const { companyId, period } = req.params;
    const { personalSavingsService } = await import('../services/payroll/PersonalSavingsService');

    const summary = await personalSavingsService.getPeriodSummary(companyId, period);

    res.json({
      success: true,
      summary,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to fetch summary',
    });
  }
});

/**
 * Bulk upload personal savings deductions for a period
 * POST /api/payroll/personal-savings/bulk-upload
 */
router.post('/personal-savings/bulk-upload', upload.single('file'), async (req: Request, res: Response) => {
  try {
    const { companyId, period, uploadedBy } = req.body;

    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: 'No file uploaded',
      });
    }

    if (!companyId || !period || !uploadedBy) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: companyId, period, uploadedBy',
      });
    }

    // Check if payroll processing exists for this period
    const existingPayroll = await prisma.payrollRecord.findFirst({
      where: {
        companyId,
        period,
      },
    });

    if (existingPayroll) {
      return res.status(400).json({
        success: false,
        error: `Cannot upload personal savings for period ${period}. Payroll processing already exists for this period (Status: ${existingPayroll.status}). Please delete the payroll records first or choose a different period.`,
      });
    }

    // Parse the Excel file
    const workbook = xlsx.read(req.file.buffer);

    // Look for the "Deductions Data" sheet specifically
    let sheetName = 'Deductions Data';
    if (!workbook.SheetNames.includes(sheetName)) {
      // Fallback: try to find a sheet with "deduction" in the name (case-insensitive)
      const deductionSheet = workbook.SheetNames.find(name =>
        name.toLowerCase().includes('deduction')
      );
      if (deductionSheet) {
        sheetName = deductionSheet;
      } else {
        // Last resort: use first sheet that's not "Instructions"
        const nonInstructionSheet = workbook.SheetNames.find(name =>
          !name.toLowerCase().includes('instruction')
        );
        if (nonInstructionSheet) {
          sheetName = nonInstructionSheet;
        } else {
          return res.status(400).json({
            success: false,
            error: 'Could not find data sheet in the uploaded file. Please use the template provided by the system.',
          });
        }
      }
    }

    const worksheet = workbook.Sheets[sheetName];
    const rows = xlsx.utils.sheet_to_json(worksheet);

    if (rows.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'No data found in file. Please ensure the "Deductions Data" sheet contains employee records.',
      });
    }

    // Transform rows to deduction inputs
    const deductions = rows.map((row: any) => ({
      employeeId: String(row['employeeId*']).trim(),
      amount: Number(row['amount*']),
      accountReference: row['accountReference'] ? String(row['accountReference']).trim() : undefined,
      notes: row['notes'] ? String(row['notes']).trim() : undefined,
    }));

    const { personalSavingsService } = await import('../services/payroll/PersonalSavingsService');
    const result = await personalSavingsService.bulkUpload(
      companyId,
      period,
      deductions,
      uploadedBy
    );

    res.json(result);
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to upload personal savings',
    });
  }
});

/**
 * Generate upload template for personal savings
 * GET /api/payroll/personal-savings/template/:companyId/:period
 */
router.get('/personal-savings/template/:companyId/:period', async (req: Request, res: Response) => {
  try {
    const { companyId, period } = req.params;

    // Get company info for the template
    const company = await prisma.company.findUnique({
      where: { id: companyId },
    });

    if (!company) {
      return res.status(404).json({
        success: false,
        error: 'Company not found',
      });
    }

    const currency = company.defaultPayrollCurrency || company.currency;

    // Get all active employees for the company
    const employees = await prisma.employee.findMany({
      where: {
        companyId,
        status: 'active',
      },
      select: {
        id: true,
        employeeId: true,
        firstName: true,
        lastName: true,
      },
      orderBy: {
        employeeId: 'asc',
      },
    });

    // Create workbook
    const wb = xlsx.utils.book_new();

    // Instructions sheet
    const instructions = [
      ['Personal Savings/Investment Deductions Upload Template'],
      [''],
      ['INSTRUCTIONS:'],
      ['1. Fill in the "Deductions Data" sheet with employee savings deductions for the period'],
      ['2. Required fields are marked with * and must not be empty'],
      ['3. Employee ID must match existing employee records in the system'],
      ['4. Amount must be a positive number (no currency symbols)'],
      ['5. Period format: YYYY-MM (e.g., 2025-01)'],
      ['6. Currency: ' + currency],
      ['7. The "employeeName" column is pre-filled for reference only - do not modify it'],
      ['8. Save the file and upload it through the personal savings management interface'],
      [''],
      ['FIELD DESCRIPTIONS:'],
      ['employeeId* - Employee ID (e.g., EMP001, EMP002)'],
      ['employeeName - Full name of employee (pre-filled for reference, not used in upload)'],
      ['amount* - Deduction amount for this period (numbers only, no currency symbols)'],
      ['accountReference - Investment account number, SACCO account, unit trust account, etc. (optional)'],
      ['notes - Additional notes about this deduction (optional)'],
      [''],
      ['IMPORTANT NOTES:'],
      ['- This upload is period-specific. Each month requires a new upload.'],
      ['- Uploading will replace/update any existing deductions for this period.'],
      ['- Employees not in the file will have 0 personal savings deduction for this period.'],
      ['- These deductions are separate from template-based deductions and salary advances.'],
    ];

    const instructionsSheet = xlsx.utils.aoa_to_sheet(instructions);
    instructionsSheet['!cols'] = [{ wch: 90 }];
    xlsx.utils.book_append_sheet(wb, instructionsSheet, 'Instructions');

    // Template sheet with headers and employee data
    const headers = [
      'employeeId*',
      'employeeName',
      'amount*',
      'accountReference',
      'notes',
    ];

    const templateData = [headers];

    // Add a row for each active employee
    employees.forEach((employee) => {
      templateData.push([
        employee.employeeId,
        `${employee.firstName} ${employee.lastName}`,
        '', // amount (to be filled by user)
        '', // accountReference (optional)
        '', // notes (optional)
      ]);
    });

    const templateSheet = xlsx.utils.aoa_to_sheet(templateData);
    templateSheet['!cols'] = [
      { wch: 25 }, // employeeId
      { wch: 30 }, // employeeName
      { wch: 15 }, // amount
      { wch: 25 }, // accountReference
      { wch: 40 }, // notes
    ];

    xlsx.utils.book_append_sheet(wb, templateSheet, 'Deductions Data');

    // Generate buffer
    const buffer = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });

    // Send file
    res.setHeader(
      'Content-Disposition',
      `attachment; filename=personal-savings-template-${period}.xlsx`
    );
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.send(buffer);
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to generate template',
    });
  }
});

/**
 * Set/update individual deduction
 * POST /api/payroll/personal-savings/set
 */
router.post('/personal-savings/set', async (req: Request, res: Response) => {
  try {
    const { companyId, employeeId, period, amount, accountReference, notes, uploadedBy } = req.body;

    if (!companyId || !employeeId || !period || amount === undefined || !uploadedBy) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields',
      });
    }

    const { personalSavingsService } = await import('../services/payroll/PersonalSavingsService');
    const deduction = await personalSavingsService.setDeduction(
      companyId,
      employeeId,
      period,
      amount,
      uploadedBy,
      accountReference,
      notes
    );

    res.json({
      success: true,
      deduction,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to set deduction',
    });
  }
});

/**
 * Delete deduction for an employee in a period
 * DELETE /api/payroll/personal-savings/:employeeId/:period
 */
router.delete('/personal-savings/:employeeId/:period', async (req: Request, res: Response) => {
  try {
    const { employeeId, period } = req.params;
    const { personalSavingsService } = await import('../services/payroll/PersonalSavingsService');

    await personalSavingsService.deleteDeduction(employeeId, period);

    res.json({
      success: true,
      message: 'Deduction deleted successfully',
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to delete deduction',
    });
  }
});

/**
 * Clear all deductions for a period
 * DELETE /api/payroll/personal-savings/clear/:companyId/:period
 */
router.delete('/personal-savings/clear/:companyId/:period', async (req: Request, res: Response) => {
  try {
    const { companyId, period } = req.params;

    // Check if payroll processing exists for this period
    const existingPayroll = await prisma.payrollRecord.findFirst({
      where: {
        companyId,
        period,
      },
    });

    if (existingPayroll) {
      return res.status(400).json({
        success: false,
        error: `Cannot clear personal savings for period ${period}. Payroll processing already exists for this period (Status: ${existingPayroll.status}). Please delete the payroll records first.`,
      });
    }

    const { personalSavingsService } = await import('../services/payroll/PersonalSavingsService');
    const count = await personalSavingsService.clearPeriod(companyId, period);

    res.json({
      success: true,
      message: `${count} deductions cleared for period ${period}`,
      count,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to clear deductions',
    });
  }
});

/**
 * Get employee's savings deduction history
 * GET /api/payroll/personal-savings/employee/:employeeId
 */
router.get('/personal-savings/employee/:employeeId', async (req: Request, res: Response) => {
  try {
    const { employeeId } = req.params;
    const limit = req.query.limit ? Number(req.query.limit) : 12;
    const { personalSavingsService } = await import('../services/payroll/PersonalSavingsService');

    const history = await personalSavingsService.getEmployeeHistory(employeeId, limit);

    res.json({
      success: true,
      history,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to fetch employee history',
    });
  }
});

// ============================================
// BANK CONFIGURATION ROUTES
// ============================================

/**
 * GET /api/payroll/banks
 * Get all active banks
 */
router.get('/banks', async (req: Request, res: Response) => {
  try {
    const { country } = req.query;

    const banks = await BankConfigurationService.getAllBanks(country as string | undefined);

    res.json({
      success: true,
      banks,
      count: banks.length,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to get banks',
    });
  }
});

/**
 * POST /api/payroll/banks
 * Create a new bank
 */
router.post('/banks', async (req: Request, res: Response) => {
  try {
    const result = await BankConfigurationService.createBank(req.body);

    res.status(201).json(result);
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to create bank',
    });
  }
});

/**
 * PUT /api/payroll/banks/:bankId
 * Update a bank
 */
router.put('/banks/:bankId', async (req: Request, res: Response) => {
  try {
    const { bankId } = req.params;

    const result = await BankConfigurationService.updateBank(bankId, req.body);

    res.json(result);
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to update bank',
    });
  }
});

/**
 * DELETE /api/payroll/banks/:bankId
 * Delete (deactivate) a bank
 */
router.delete('/banks/:bankId', async (req: Request, res: Response) => {
  try {
    const { bankId } = req.params;

    const result = await BankConfigurationService.deleteBank(bankId);

    res.json(result);
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to delete bank',
    });
  }
});

/**
 * GET /api/payroll/company-payment-config/:companyId
 * Get company payment configuration
 */
router.get('/company-payment-config/:companyId', async (req: Request, res: Response) => {
  try {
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
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to get company payment configuration',
    });
  }
});

/**
 * POST /api/payroll/company-payment-config
 * Create or update company payment configuration
 */
router.post('/company-payment-config', async (req: Request, res: Response) => {
  try {
    const result = await BankConfigurationService.upsertCompanyPaymentConfig(req.body);

    res.json(result);
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to save company payment configuration',
    });
  }
});

/**
 * POST /api/payroll/validate-bank-file-generation
 * Validate before bank file generation
 */
router.post('/validate-bank-file-generation', async (req: Request, res: Response) => {
  try {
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
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Validation failed',
    });
  }
});

/**
 * POST /api/payroll/generate-bank-files
 * Generate dual bank files (primary bank + other banks)
 * THIS IS THE LOCK POINT - Records become PAID and IMMUTABLE
 */
router.post('/generate-bank-files', async (req: Request, res: Response) => {
  try {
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

    res.json(result);
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to generate bank files',
    });
  }
});

/**
 * GET /api/payroll/bank-files-v2/:companyId
 * Get all bank files for a company (v2 - includes new file structure)
 */
router.get('/bank-files-v2/:companyId', async (req: Request, res: Response) => {
  try {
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
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to get bank files',
    });
  }
});

/**
 * GET /api/payroll/download-bank-file/:fileId
 * Download bank file content (v2 - new format)
 */
router.get('/download-bank-file/:fileId', async (req: Request, res: Response) => {
  try {
    const { fileId } = req.params;

    const file = await BankFileGenerationService.downloadBankFile(fileId);

    // Set headers for TXT download (text/plain preserves leading zeros)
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
 * POST /api/payroll/mark-bank-file-uploaded/:fileId
 * Mark bank file as uploaded (v2)
 */
router.post('/mark-bank-file-uploaded/:fileId', async (req: Request, res: Response) => {
  try {
    const { fileId } = req.params;
    const { userId } = req.body;

    if (!userId) {
      return res.status(400).json({
        success: false,
        error: 'userId is required',
      });
    }

    const result = await BankFileGenerationService.markAsUploaded(fileId, userId);

    res.json(result);
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to mark as uploaded',
    });
  }
});

/**
 * GET /api/payroll/period-status-summary/:companyId
 * Get payroll period status summary for all periods (YTD)
 */
router.get('/period-status-summary/:companyId', async (req: Request, res: Response) => {
  try {
    const { companyId } = req.params;

    // Get all periods with payroll records
    const payrollRecords = await prisma.payrollRecord.groupBy({
      by: ['period'],
      where: {
        companyId,
      },
      _count: {
        id: true,
      },
      orderBy: {
        period: 'desc',
      },
    });

    const periods = await Promise.all(
      payrollRecords.map(async (periodGroup) => {
        const period = periodGroup.period;

        // Get detailed status counts
        const statusCounts = await prisma.payrollRecord.groupBy({
          by: ['status'],
          where: {
            companyId,
            period,
          },
          _count: {
            id: true,
          },
        });

        // Get financial totals
        const totals = await prisma.payrollRecord.aggregate({
          where: {
            companyId,
            period,
          },
          _sum: {
            grossSalary: true,
            netPay: true,
            paye: true,
            wht: true,
          },
        });

        // Check if bank files generated
        const bankFiles = await prisma.bankFile.count({
          where: {
            companyId,
            period,
          },
        });

        const draftCount = statusCounts.find((s) => s.status === 'draft')?._count.id || 0;
        const approvedCount = statusCounts.find((s) => s.status === 'approved')?._count.id || 0;
        const paidCount = statusCounts.find((s) => s.status === 'paid')?._count.id || 0;
        const totalEmployees = periodGroup._count.id;

        // Determine overall status
        let status: 'not_started' | 'in_progress' | 'approved' | 'paid' | 'partial';
        if (paidCount === totalEmployees) {
          status = 'paid';
        } else if (paidCount > 0) {
          status = 'partial';
        } else if (approvedCount === totalEmployees) {
          status = 'approved';
        } else if (approvedCount > 0 || draftCount > 0) {
          status = 'in_progress';
        } else {
          status = 'not_started';
        }

        const totalTax = Number(totals._sum?.paye || 0) + Number(totals._sum?.wht || 0);

        return {
          period,
          totalEmployees,
          draftCount,
          approvedCount,
          paidCount,
          totalGross: Number(totals._sum?.grossSalary || 0),
          totalNet: Number(totals._sum?.netPay || 0),
          totalTax,
          status,
          bankFilesGenerated: bankFiles > 0,
          lastUpdated: new Date().toISOString(),
        };
      })
    );

    res.json({
      success: true,
      periods,
      count: periods.length,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to get period status summary',
    });
  }
});

/**
 * GET /api/payroll/employee-warnings/:companyId
 * Get employee configuration warnings (missing bank info, tax info, etc.)
 */
router.get('/employee-warnings/:companyId', async (req: Request, res: Response) => {
  try {
    const { companyId } = req.params;

    const employees = await prisma.employee.findMany({
      where: {
        companyId,
        status: 'active',
      },
      select: {
        id: true,
        employeeId: true,
        firstName: true,
        lastName: true,
        department: true,
        bankAccountNumber: true,
        bankId: true,
        tin: true,
        nssfNumber: true,
        contractEndDate: true,
        employmentType: true,
      },
    });

    const warnings: any[] = [];
    const now = new Date();
    const thirtyDaysFromNow = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    for (const employee of employees) {
      const issues: string[] = [];
      let severity: 'critical' | 'warning' = 'warning';

      // Critical: Missing bank account
      if (!employee.bankAccountNumber || !employee.bankId) {
        issues.push('Missing bank account information');
        severity = 'critical';
      }

      // Warning: Missing TIN
      if (!employee.tin) {
        issues.push('Missing TIN (Tax Identification Number)');
      }

      // Warning: Missing NSSF
      if (!employee.nssfNumber) {
        issues.push('Missing NSSF number');
      }

      // Warning: Expiring contract (within 30 days)
      if (
        employee.employmentType === 'contractor' &&
        employee.contractEndDate &&
        new Date(employee.contractEndDate) <= thirtyDaysFromNow
      ) {
        issues.push(
          `Contract expiring on ${new Date(employee.contractEndDate).toLocaleDateString()}`
        );
        severity = 'warning';
      }

      // Only add to warnings if there are issues
      if (issues.length > 0) {
        warnings.push({
          employeeId: employee.id,
          employeeNumber: employee.employeeId,
          name: `${employee.firstName} ${employee.lastName}`,
          department: employee.department,
          issues,
          severity,
        });
      }
    }

    // Sort by severity (critical first) and then by name
    warnings.sort((a, b) => {
      if (a.severity === 'critical' && b.severity !== 'critical') return -1;
      if (a.severity !== 'critical' && b.severity === 'critical') return 1;
      return a.name.localeCompare(b.name);
    });

    res.json({
      success: true,
      warnings,
      count: warnings.length,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to get employee warnings',
    });
  }
});

/**
 * GET /api/payroll/configuration-summary/:companyId
 * Get employee configuration summary statistics
 */
router.get('/configuration-summary/:companyId', async (req: Request, res: Response) => {
  try {
    const { companyId } = req.params;

    const total = await prisma.employee.count({
      where: { companyId, status: 'active' },
    });

    const missingBankAccount = await prisma.employee.count({
      where: {
        companyId,
        status: 'active',
        OR: [{ bankAccountNumber: null }, { bankId: null }],
      },
    });

    const missingTaxInfo = await prisma.employee.count({
      where: {
        companyId,
        status: 'active',
        tin: null,
      },
    });

    const missingNSSF = await prisma.employee.count({
      where: {
        companyId,
        status: 'active',
        nssfNumber: null,
      },
    });

    const now = new Date();
    const thirtyDaysFromNow = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    const expiringContracts = await prisma.employee.count({
      where: {
        companyId,
        status: 'active',
        employmentType: 'contractor',
        contractEndDate: {
          lte: thirtyDaysFromNow,
          gte: now,
        },
      },
    });

    const inactive = await prisma.employee.count({
      where: { companyId, status: { not: 'active' } },
    });

    res.json({
      success: true,
      summary: {
        total,
        missingBankAccount,
        missingTaxInfo,
        missingNSSF,
        expiringContracts,
        inactive,
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to get configuration summary',
    });
  }
});

/**
 * GET /api/payroll/transactions-report/:period
 * Generate bank-grouped transactions report for approved payroll
 * Used by bank authorizers to process payments
 */
router.get('/transactions-report/:period', async (req: Request, res: Response) => {
  try {
    const { period } = req.params;
    const { companyId } = req.query;

    if (!companyId) {
      return res.status(400).json({
        success: false,
        error: 'Company ID is required',
      });
    }

    if (!isValidPeriod(period)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid period format. Use YYYY-MM',
      });
    }

    // Get company details and payment config
    const company = await prisma.company.findUnique({
      where: { id: companyId as string },
      select: {
        name: true,
        paymentConfig: {
          include: {
            primaryBank: true,
          },
        },
      },
    });

    if (!company) {
      return res.status(404).json({
        success: false,
        error: 'Company not found',
      });
    }

    // Get the primary savings bank name from company config
    // Fallback to 'Stanbic Bank Uganda Ltd' if not configured
    const savingsBankName = company.paymentConfig?.primaryBank?.bankName || 'Stanbic Bank Uganda Ltd';

    // Get all approved records for the period
    const records = await prisma.payrollRecord.findMany({
      where: {
        period,
        companyId: companyId as string,
        status: 'approved',
      },
      include: {
        employee: {
          include: {
            bank: true,
          },
        },
      },
      orderBy: [
        { employee: { bank: { bankName: 'asc' } } },
        { employee: { lastName: 'asc' } },
        { employee: { firstName: 'asc' } },
      ],
    });

    if (records.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'No approved payroll records found for this period',
      });
    }

    // Group records by bank
    const bankGroups = new Map<string, any[]>();

    records.forEach((record) => {
      const bankName = record.employee.bank?.bankName || 'Unknown Bank';

      if (!bankGroups.has(bankName)) {
        bankGroups.set(bankName, []);
      }

      // Add salary payment
      bankGroups.get(bankName)!.push({
        firstName: record.employee.firstName,
        lastName: record.employee.lastName,
        netPay: Number(record.netPay),
        bank: bankName,
        type: 'Salary',
      });

      // Add voluntary savings if present
      // IMPORTANT: All voluntary savings are paid to the primary bank (from company payment config)
      if (record.savings && Number(record.savings) > 0) {
        // Create the savings bank group if it doesn't exist
        if (!bankGroups.has(savingsBankName)) {
          bankGroups.set(savingsBankName, []);
        }

        bankGroups.get(savingsBankName)!.push({
          firstName: 'Voluntary Saving',
          lastName: `${record.employee.firstName} ${record.employee.lastName}`,
          netPay: Number(record.savings),
          bank: savingsBankName,
          type: 'Savings',
        });
      }
    });

    // Create Excel workbook
    const workbook = xlsx.utils.book_new();

    // ============================================================================
    // TAB 1: Summary View (2 Groups - Primary Bank vs Other Banks)
    // ============================================================================
    const summaryData: any[][] = [];

    const primaryBankTransactions: any[] = [];
    const otherBanksTransactions: any[] = [];

    // Group into primary vs others based on company's primary bank
    bankGroups.forEach((transactions, bankName) => {
      // Check if this bank matches the primary savings bank
      if (bankName === savingsBankName) {
        primaryBankTransactions.push(...transactions);
      } else {
        otherBanksTransactions.push(...transactions);
      }
    });

    // Add title and period
    summaryData.push([period]);
    summaryData.push([]);
    summaryData.push([`${company.name} Payroll Transactions ${period} - Summary`]);
    summaryData.push([]);

    // Primary Bank Section
    if (primaryBankTransactions.length > 0) {
      const primaryTotal = primaryBankTransactions.reduce((sum, t) => sum + t.netPay, 0);

      summaryData.push(['First Name', 'Last Name', 'Net Pay', 'Bank']);

      primaryBankTransactions.forEach((transaction) => {
        summaryData.push([
          transaction.firstName,
          transaction.lastName,
          transaction.netPay,
          transaction.bank,
        ]);
      });

      summaryData.push(['Total', '', primaryTotal, '']);
      summaryData.push([]);
      summaryData.push([]);
    }

    // Other Banks Section
    if (otherBanksTransactions.length > 0) {
      const otherTotal = otherBanksTransactions.reduce((sum, t) => sum + t.netPay, 0);

      summaryData.push(['First Name', 'Last Name', 'Net Pay', 'Bank']);

      otherBanksTransactions.forEach((transaction) => {
        summaryData.push([
          transaction.firstName,
          transaction.lastName,
          transaction.netPay,
          transaction.bank,
        ]);
      });

      summaryData.push(['Total', '', otherTotal, '']);
    }

    // Create summary worksheet
    const summaryWorksheet = xlsx.utils.aoa_to_sheet(summaryData);
    summaryWorksheet['!cols'] = [
      { wch: 20 }, // First Name
      { wch: 20 }, // Last Name
      { wch: 15 }, // Net Pay
      { wch: 20 }, // Bank
    ];
    xlsx.utils.book_append_sheet(workbook, summaryWorksheet, 'Summary');

    // ============================================================================
    // TAB 2: Detailed View (All Individual Banks)
    // ============================================================================
    const detailedData: any[][] = [];

    // Add title and period
    detailedData.push([period]);
    detailedData.push([]);
    detailedData.push([`${company.name} Payroll Transactions ${period} - Detailed`]);
    detailedData.push([]);

    // Add data for each bank group
    const sortedBanks = Array.from(bankGroups.keys()).sort();

    sortedBanks.forEach((bankName, index) => {
      const transactions = bankGroups.get(bankName)!;
      const total = transactions.reduce((sum, t) => sum + t.netPay, 0);

      // Add group header
      detailedData.push(['First Name', 'Last Name', 'Net Pay', 'Bank']);

      // Add transactions
      transactions.forEach((transaction) => {
        detailedData.push([
          transaction.firstName,
          transaction.lastName,
          transaction.netPay,
          transaction.bank,
        ]);
      });

      // Add total row
      detailedData.push(['Total', '', total, '']);

      // Add spacing between groups (except for last group)
      if (index < sortedBanks.length - 1) {
        detailedData.push([]);
        detailedData.push([]);
      }
    });

    // Create detailed worksheet
    const detailedWorksheet = xlsx.utils.aoa_to_sheet(detailedData);
    detailedWorksheet['!cols'] = [
      { wch: 20 }, // First Name
      { wch: 20 }, // Last Name
      { wch: 15 }, // Net Pay
      { wch: 20 }, // Bank
    ];
    xlsx.utils.book_append_sheet(workbook, detailedWorksheet, 'Detailed');

    // Generate Excel buffer
    const excelBuffer = xlsx.write(workbook, { type: 'buffer', bookType: 'xlsx' });

    // Set response headers
    const filename = `Payroll_Transactions_${company.name.replace(/[^a-zA-Z0-9]/g, '_')}_${period}.xlsx`;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', excelBuffer.length);

    // Send file
    res.send(excelBuffer);
  } catch (error) {
    console.error('Transaction report generation error:', error);
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to generate transaction report',
    });
  }
});

export default router;

