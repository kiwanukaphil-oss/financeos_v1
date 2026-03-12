/**
 * Personal Savings Routes
 *
 * Responsible for: Personal savings deduction CRUD, bulk upload from Excel,
 *   template generation, period clearing, employee savings history.
 * NOT responsible for: Template-based deductions (handled by deductionRoutes),
 *   salary advances, or payroll records.
 *
 * Key functions:
 *   - POST /personal-savings/bulk-upload: Bulk upload savings from Excel
 *   - GET /personal-savings/template/:companyId/:period: Download upload template
 *   - POST /personal-savings/set: Set/update individual deduction
 *   - DELETE /personal-savings/clear/:companyId/:period: Clear all for a period
 *
 * Dependencies: services/payroll/PersonalSavingsService (dynamic import),
 *   config/database, xlsx, multer
 *
 * Notes: PersonalSavingsService is dynamically imported to avoid circular
 *   dependency issues during module initialization.
 */

import { Router, Request, Response } from 'express';
import { asyncHandler } from '../../middleware/errorHandler';
import prisma from '../../config/database';
import xlsx from 'xlsx';
import multer from 'multer';

const router = Router();
const upload = multer({ storage: multer.memoryStorage() });

/**
 * Get personal savings deductions for a period
 * GET /api/payroll/personal-savings/:companyId/:period
 */
router.get('/personal-savings/:companyId/:period', asyncHandler(async (req: Request, res: Response) => {
  const { companyId, period } = req.params;
  const { personalSavingsService } = await import('../../services/payroll/PersonalSavingsService');

  const deductions = await personalSavingsService.getDeductionsForPeriod(companyId, period);

  res.json({
    success: true,
    deductions,
  });
}));

/**
 * Get period summary for personal savings
 * GET /api/payroll/personal-savings/summary/:companyId/:period
 */
router.get('/personal-savings/summary/:companyId/:period', asyncHandler(async (req: Request, res: Response) => {
  const { companyId, period } = req.params;
  const { personalSavingsService } = await import('../../services/payroll/PersonalSavingsService');

  const summary = await personalSavingsService.getPeriodSummary(companyId, period);

  res.json({
    success: true,
    summary,
  });
}));

/**
 * Bulk upload personal savings deductions for a period.
 * Parses the "Deductions Data" sheet from the uploaded Excel file,
 * validates against existing payroll records, and delegates to the service.
 * POST /api/payroll/personal-savings/bulk-upload
 */
router.post('/personal-savings/bulk-upload', upload.single('file'), asyncHandler(async (req: Request, res: Response) => {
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

    // Block upload if payroll processing already exists for this period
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

    const workbook = xlsx.read(req.file.buffer);

    // Look for the "Deductions Data" sheet, with fallback logic
    let sheetName = 'Deductions Data';
    if (!workbook.SheetNames.includes(sheetName)) {
      const deductionSheet = workbook.SheetNames.find(name =>
        name.toLowerCase().includes('deduction')
      );
      if (deductionSheet) {
        sheetName = deductionSheet;
      } else {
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

    const deductions = rows.map((row: any) => ({
      employeeId: String(row['employeeId*']).trim(),
      amount: Number(row['amount*']),
      accountReference: row['accountReference'] ? String(row['accountReference']).trim() : undefined,
      notes: row['notes'] ? String(row['notes']).trim() : undefined,
    }));

    const { personalSavingsService } = await import('../../services/payroll/PersonalSavingsService');
    const result = await personalSavingsService.bulkUpload(
      companyId,
      period,
      deductions,
      uploadedBy
    );

  res.json({ ...result, success: true });
}));

/**
 * Generate upload template for personal savings.
 * Creates a 2-sheet workbook: Instructions and Deductions Data (pre-filled
 * with all active employees for the company).
 * GET /api/payroll/personal-savings/template/:companyId/:period
 */
router.get('/personal-savings/template/:companyId/:period', asyncHandler(async (req: Request, res: Response) => {
  const { companyId, period } = req.params;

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

    const wb = xlsx.utils.book_new();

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

    const headers = [
      'employeeId*',
      'employeeName',
      'amount*',
      'accountReference',
      'notes',
    ];

    const templateData = [headers];

    employees.forEach((employee) => {
      templateData.push([
        employee.employeeId,
        `${employee.firstName} ${employee.lastName}`,
        '',
        '',
        '',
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

    const buffer = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });

    res.setHeader(
      'Content-Disposition',
      `attachment; filename=personal-savings-template-${period}.xlsx`
    );
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(buffer);
}));

/**
 * Set/update individual deduction
 * POST /api/payroll/personal-savings/set
 */
router.post('/personal-savings/set', asyncHandler(async (req: Request, res: Response) => {
  const { companyId, employeeId, period, amount, accountReference, notes, uploadedBy } = req.body;

  if (!companyId || !employeeId || !period || amount === undefined || !uploadedBy) {
    return res.status(400).json({
      success: false,
      error: 'Missing required fields',
    });
  }

  const { personalSavingsService } = await import('../../services/payroll/PersonalSavingsService');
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
}));

/**
 * Delete deduction for an employee in a period
 * DELETE /api/payroll/personal-savings/:employeeId/:period
 */
router.delete('/personal-savings/:employeeId/:period', asyncHandler(async (req: Request, res: Response) => {
  const { employeeId, period } = req.params;
  const { personalSavingsService } = await import('../../services/payroll/PersonalSavingsService');

  await personalSavingsService.deleteDeduction(employeeId, period);

  res.json({
    success: true,
    message: 'Deduction deleted successfully',
  });
}));

/**
 * Clear all deductions for a period.
 * Blocks if payroll processing already exists.
 * DELETE /api/payroll/personal-savings/clear/:companyId/:period
 */
router.delete('/personal-savings/clear/:companyId/:period', asyncHandler(async (req: Request, res: Response) => {
  const { companyId, period } = req.params;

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

  const { personalSavingsService } = await import('../../services/payroll/PersonalSavingsService');
  const count = await personalSavingsService.clearPeriod(companyId, period);

  res.json({
    success: true,
    message: `${count} deductions cleared for period ${period}`,
    count,
  });
}));

/**
 * Get employee's savings deduction history
 * GET /api/payroll/personal-savings/employee/:employeeId
 */
router.get('/personal-savings/employee/:employeeId', asyncHandler(async (req: Request, res: Response) => {
  const { employeeId } = req.params;
  const limit = req.query.limit ? Number(req.query.limit) : 12;
  const { personalSavingsService } = await import('../../services/payroll/PersonalSavingsService');

  const history = await personalSavingsService.getEmployeeHistory(employeeId, limit);

  res.json({
    success: true,
    history,
  });
}));

export default router;
