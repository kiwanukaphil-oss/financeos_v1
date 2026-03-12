/**
 * Payroll Employee Routes
 *
 * Responsible for: Employee CRUD, bulk upload from Excel, employee export,
 *   upload template generation, contract expiry tracking, employee statistics.
 * NOT responsible for: Payroll records, tax calculation, salary advances,
 *   or bank file generation (handled by sibling route modules).
 *
 * Key functions:
 *   - POST /employees: Create a new employee record
 *   - POST /employees/bulk-upload: Bulk upload employees from Excel
 *   - GET /employees/export: Export employee list to Excel
 *   - GET /employees/template/:companyId: Download bulk upload template
 *
 * Dependencies: services/payroll/EmployeeService, config/database, xlsx, multer, utils/logger
 *
 * Notes: Route ordering matters — /employees/export and /employees/stats/:companyId
 *   must be declared before /employees/:id to avoid "export"/"stats" matching as an ID.
 */

import { Router, Request, Response } from 'express';
import { asyncHandler } from '../../middleware/errorHandler';
import { employeeService } from '../../services/payroll/EmployeeService';
import prisma from '../../config/database';
import xlsx from 'xlsx';
import multer from 'multer';
import { loggers } from '../../utils/logger';

const log = loggers.payroll;

const router = Router();
const upload = multer({ storage: multer.memoryStorage() });

// ============================================
// EMPLOYEE MANAGEMENT ROUTES
// ============================================

/**
 * POST /api/payroll/employees
 * Create a new employee
 */
router.post('/employees', asyncHandler(async (req: Request, res: Response) => {
  const employee = await employeeService.createEmployee(req.body);
  res.status(201).json({
    success: true,
    employee,
  });
}));

/**
 * GET /api/payroll/employees
 * List employees with optional filters
 */
router.get('/employees', asyncHandler(async (req: Request, res: Response) => {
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
}));

/**
 * GET /api/payroll/employees/export
 * Export employee list to Excel (with current filters applied)
 * IMPORTANT: This route must be BEFORE /employees/:id to avoid matching "export" as an ID
 */
router.get('/employees/export', asyncHandler(async (req: Request, res: Response) => {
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

  // Create workbook — builds a single-sheet Excel file with all employee fields
  const wb = xlsx.utils.book_new();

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

  const buffer = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });

  const date = new Date().toISOString().split('T')[0];
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename=Employee_List_${company.name.replace(/[^a-zA-Z0-9]/g, '_')}_${date}.xlsx`);
  res.send(buffer);
}));

/**
 * GET /api/payroll/employees/:id
 * Get employee by ID
 */
router.get('/employees/:id', asyncHandler(async (req: Request, res: Response) => {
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
}));

/**
 * PUT /api/payroll/employees/:id
 * Update employee
 */
router.put('/employees/:id', asyncHandler(async (req: Request, res: Response) => {
  const employee = await employeeService.updateEmployee(req.params.id, req.body);
  res.json({
    success: true,
    employee,
  });
}));

/**
 * DELETE /api/payroll/employees/:id
 * Delete employee (soft delete)
 */
router.delete('/employees/:id', asyncHandler(async (req: Request, res: Response) => {
  const employee = await employeeService.deleteEmployee(req.params.id);
  res.json({
    success: true,
    employee,
  });
}));

/**
 * POST /api/payroll/employees/:id/terminate
 * Terminate employee
 */
router.post('/employees/:id/terminate', asyncHandler(async (req: Request, res: Response) => {
  const { terminationDate } = req.body;
  const employee = await employeeService.terminateEmployee(
    req.params.id,
    new Date(terminationDate)
  );
  res.json({
    success: true,
    employee,
  });
}));

/**
 * GET /api/payroll/employees/stats/:companyId
 * Get employee statistics
 */
router.get('/employees/stats/:companyId', asyncHandler(async (req: Request, res: Response) => {
  const stats = await employeeService.getEmployeeStatsByFunction(req.params.companyId);
  res.json({
    success: true,
    stats,
  });
}));

/**
 * GET /api/payroll/employees/template/:companyId
 * Download Excel template for bulk employee upload.
 * Creates a 3-sheet workbook: Instructions, Employee Data (with example row),
 * and Available Banks (for the company's jurisdiction).
 */
router.get('/employees/template/:companyId', asyncHandler(async (req: Request, res: Response) => {
  const { companyId } = req.params;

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

    templateSheet['!cols'] = headers.map(() => ({ wch: 20 }));

    xlsx.utils.book_append_sheet(wb, templateSheet, 'Employee Data');

    // Available Banks sheet
    const bankHeaders = ['Bank Name', 'Sort Code', 'Country'];
    const bankRows = banks.map(bank => [
      bank.bankName,
      bank.sortCode || '',
      bank.country || '',
    ]);

    const banksData = [bankHeaders, ...bankRows];
    const banksSheet = xlsx.utils.aoa_to_sheet(banksData);

    banksSheet['!cols'] = [
      { wch: 40 }, // Bank Name
      { wch: 15 }, // Sort Code
      { wch: 20 }, // Country
    ];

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

    const buffer = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename=Employee_Upload_Template_${company.name.replace(/[^a-zA-Z0-9]/g, '_')}.xlsx`);
  res.send(buffer);
}));

/**
 * POST /api/payroll/employees/bulk-upload
 * Bulk upload employees from Excel file.
 * Parses the "Employee Data" sheet, validates each row (required fields,
 * employment type, bank lookup with fuzzy matching), and creates employees.
 */
router.post('/employees/bulk-upload', upload.single('file'), asyncHandler(async (req: Request, res: Response) => {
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

    // Create maps for quick bank lookup — exact match by normalised name,
    // plus fuzzy variations (stripped suffixes, no special chars, no spaces)
    const bankMap = new Map<string, string>();
    const bankVariations = new Map<string, { id: string; originalName: string }>();

    banks.forEach(bank => {
      const normalizedName = bank.bankName.toLowerCase().trim();
      bankMap.set(normalizedName, bank.id);

      const variations = [
        normalizedName,
        normalizedName.replace(/\s+(bank|ltd|limited|uganda|kenya|tanzania|plc|inc)\b/gi, '').trim(),
        normalizedName.replace(/[^a-z0-9]/g, ''),
        normalizedName.replace(/\s+/g, ''),
      ];

      variations.forEach(variation => {
        if (variation) {
          bankVariations.set(variation, { id: bank.id, originalName: bank.bankName });
        }
      });
    });

    // Parse Excel file
    const workbook = xlsx.read(req.file.buffer, { type: 'buffer' });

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

    // Process each row — validates fields, resolves bank by fuzzy name match, creates employee
    for (let i = 0; i < data.length; i++) {
      const row = data[i];
      const rowNumber = i + 2; // +2 because Excel rows start at 1 and we have a header row

      try {
        const requiredFields = ['employeeId*', 'firstName*', 'lastName*', 'hireDate*', 'employmentType*', 'expenseClassification*', 'bankName*'];
        const missingFields = requiredFields.filter(field => !row[field] || String(row[field]).trim() === '');

        if (missingFields.length > 0) {
          throw new Error(`Missing required fields: ${missingFields.join(', ')}`);
        }

        const validGenders = ['male', 'female', 'other', ''];
        const gender = row['gender'] ? String(row['gender']).toLowerCase().trim() : '';
        if (gender && !validGenders.includes(gender)) {
          throw new Error(`Invalid gender. Must be one of: Male, Female, or Other`);
        }

        // Lookup bank ID from bank name with fuzzy matching
        const bankName = String(row['bankName*']).trim();
        const normalizedBankName = bankName.toLowerCase().trim();

        let bankId = bankMap.get(normalizedBankName);
        let matchedBankName = bankName;

        if (!bankId) {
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
              log.debug({ bankName, matchedBankName }, 'Fuzzy matched bank name');
              break;
            }
          }
        }

        if (!bankId) {
          const availableBanks = banks.slice(0, 5).map(b => b.bankName).join(', ');
          const moreBanks = banks.length > 5 ? ` and ${banks.length - 5} more` : '';
          throw new Error(
            `Bank not found: "${bankName}". Please check the "Available Banks" sheet. Available: ${availableBanks}${moreBanks}`
          );
        }

        const existingEmployee = await prisma.employee.findUnique({
          where: { employeeId: String(row['employeeId*']).trim() },
        });

        if (existingEmployee) {
          throw new Error(`Employee ID already exists: ${row['employeeId*']}`);
        }

        const parseDate = (dateValue: any): Date | undefined => {
          if (!dateValue) return undefined;

          if (typeof dateValue === 'number') {
            const date = xlsx.SSF.parse_date_code(dateValue);
            return new Date(date.y, date.m - 1, date.d);
          }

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

        const validEmploymentTypes = ['full_time', 'contractor'];
        const employmentType = String(row['employmentType*']).toLowerCase().trim();
        if (!validEmploymentTypes.includes(employmentType)) {
          throw new Error(`Invalid employment type. Must be either: full_time or contractor`);
        }

        if (employmentType === 'full_time' && (!row['nssfNumber'] || String(row['nssfNumber']).trim() === '')) {
          throw new Error(`NSSF number is required for full_time employees`);
        }

        const validExpenseClassifications = ['r&d', 's&m', 'g&a'];
        const rawExpenseClassification = String(row['expenseClassification*']).toLowerCase().trim();
        if (!validExpenseClassifications.includes(rawExpenseClassification)) {
          throw new Error(`Invalid expense classification. Must be one of: R&D, S&M, or G&A`);
        }
        const expenseClassification = rawExpenseClassification.toUpperCase();

        const validSalaryTypes = ['monthly', 'hourly', 'fixed_contract', ''];
        const salaryType = row['salaryType'] ? String(row['salaryType']).toLowerCase().trim() : '';
        if (salaryType && !validSalaryTypes.includes(salaryType)) {
          throw new Error(`Invalid salary type. Must be one of: monthly, hourly, or fixed_contract`);
        }

        const validMobileMoneyProviders = ['mtn', 'airtel', 'm-pesa', ''];
        const mobileMoneyName = row['mobileMoneyName'] ? String(row['mobileMoneyName']).toLowerCase().trim() : '';
        if (mobileMoneyName && !validMobileMoneyProviders.includes(mobileMoneyName)) {
          throw new Error(`Invalid mobile money provider. Must be one of: MTN, Airtel, or M-Pesa`);
        }

        const parseBoolean = (value: any): boolean => {
          if (typeof value === 'boolean') return value;
          const strValue = String(value).toLowerCase().trim();
          return strValue === 'true' || strValue === '1' || strValue === 'yes';
        };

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
}));

/**
 * GET /api/payroll/contracts/expiring
 * Get expiring contracts
 */
router.get('/contracts/expiring', asyncHandler(async (req: Request, res: Response) => {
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
}));

export default router;
