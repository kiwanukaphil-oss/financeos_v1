/**
 * Payroll Tax Calculation Routes
 *
 * Responsible for: PAYE tax calculation (single + batch), tax bracket queries.
 * NOT responsible for: Tax configuration management (handled by admin/taxConfigRoutes),
 *   payroll records, or bank files.
 *
 * Key functions:
 *   - POST /calculate-paye: Calculate PAYE for a given gross salary
 *   - POST /batch-calculate: Batch calculate PAYE for multiple employees
 *   - GET /tax-brackets: Get Uganda tax brackets
 *
 * Dependencies: services/payroll/PAYECalculator, config/database, middleware/validate,
 *   validation/payrollSchemas
 */

import { Router, Request, Response } from 'express';
import { asyncHandler } from '../../middleware/errorHandler';
import { PAYECalculator } from '../../services/payroll/PAYECalculator';
import { validateBody } from '../../middleware/validate';
import { calculatePayeSchema } from '../../validation/payrollSchemas';
import prisma from '../../config/database';

const router = Router();

/**
 * POST /api/payroll/calculate-paye
 * Calculate PAYE for a given gross salary with jurisdiction-specific configuration.
 * Fetches active tax brackets and social security config for the jurisdiction,
 * then delegates to PAYECalculator for the actual calculation.
 */
router.post('/calculate-paye', validateBody(calculatePayeSchema), asyncHandler(async (req: Request, res: Response) => {
  const { grossSalary, includeNSSF = true, jurisdiction } = req.body;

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
}));

/**
 * POST /api/payroll/batch-calculate
 * Batch calculate PAYE for multiple employees
 */
router.post('/batch-calculate', asyncHandler(async (req: Request, res: Response) => {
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
}));

/**
 * GET /api/payroll/tax-brackets
 * Get Uganda tax brackets
 */
router.get('/tax-brackets', asyncHandler(async (req: Request, res: Response) => {
  const brackets = PAYECalculator.getTaxBrackets();
  res.json({
    success: true,
    brackets,
  });
}));

export default router;
