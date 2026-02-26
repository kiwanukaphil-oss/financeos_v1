/**
 * Deduction Routes
 *
 * Responsible for: CRUD for deduction templates and managing employee deduction assignments (assign, pause, resume, bulk-assign)
 * NOT responsible for: Payroll calculation or payslip generation (delegated to PayrollService and PAYECalculator)
 *
 * Key functions:
 *   - POST /templates: Create a new deduction template for a company
 *   - GET /templates/:companyId: List all deduction templates for a company
 *   - POST /employee: Assign a deduction to an individual employee
 *   - GET /employee/:employeeId/calculate/:period: Calculate deductions for an employee in a given period
 *   - POST /bulk-assign: Bulk-assign a deduction template to multiple employees
 *
 * Dependencies: services/payroll/DeductionService, middleware/errorHandler, utils/logger
 *
 * Notes: Templates are soft-deleted (deactivated) rather than permanently removed. Employee deductions support pause/resume lifecycle.
 */

import { Router } from 'express';
import { deductionService } from '../services/payroll/DeductionService';
import { asyncHandler } from '../middleware/errorHandler';
import { loggers } from '../utils/logger';

const router = Router();
const log = loggers.route;

/**
 * POST /api/deductions/templates
 * Create a deduction template
 */
router.post('/templates', asyncHandler(async (req, res) => {
  try {
    const template = await deductionService.createTemplate(req.body);
    res.json({ success: true, template });
  } catch (error) {
    log.error({ error, body: req.body }, 'Failed to create deduction template');
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: error instanceof Error ? error.message : 'Failed to create template',
      },
    });
  }
}));

/**
 * GET /api/deductions/templates/:companyId
 * Get all templates for a company
 */
router.get('/templates/:companyId', asyncHandler(async (req, res) => {
  const templates = await deductionService.getTemplatesByCompany(req.params.companyId);
  res.json({ success: true, templates });
}));

/**
 * GET /api/deductions/template/:id
 * Get template by ID
 */
router.get('/template/:id', asyncHandler(async (req, res) => {
  const template = await deductionService.getTemplateById(req.params.id);
  if (!template) {
    return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Template not found' } });
  }
  res.json({ success: true, template });
}));

/**
 * PUT /api/deductions/template/:id
 * Update deduction template
 */
router.put('/template/:id', asyncHandler(async (req, res) => {
  try {
    const template = await deductionService.updateTemplate(req.params.id, req.body);
    res.json({ success: true, template });
  } catch (error) {
    log.error({ error, templateId: req.params.id, body: req.body }, 'Failed to update template');
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: error instanceof Error ? error.message : 'Failed to update template',
      },
    });
  }
}));

/**
 * DELETE /api/deductions/template/:id
 * Delete (deactivate) deduction template
 */
router.delete('/template/:id', asyncHandler(async (req, res) => {
  await deductionService.deleteTemplate(req.params.id);
  res.json({ success: true });
}));

/**
 * POST /api/deductions/employee
 * Assign deduction to employee
 */
router.post('/employee', asyncHandler(async (req, res) => {
  try {
    const deduction = await deductionService.assignToEmployee({
      ...req.body,
      startDate: new Date(req.body.startDate),
      endDate: req.body.endDate ? new Date(req.body.endDate) : undefined,
    });
    res.json({ success: true, deduction });
  } catch (error) {
    log.error({ error, body: req.body }, 'Failed to assign deduction');
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: error instanceof Error ? error.message : 'Failed to assign deduction',
      },
    });
  }
}));

/**
 * GET /api/deductions/employee/:employeeId
 * Get employee deductions
 */
router.get('/employee/:employeeId', asyncHandler(async (req, res) => {
  const activeOnly = req.query.activeOnly !== 'false';
  const deductions = await deductionService.getEmployeeDeductions(
    req.params.employeeId,
    activeOnly
  );
  res.json({ success: true, deductions });
}));

/**
 * GET /api/deductions/employee/:employeeId/period/:period
 * Get deductions for a specific period
 */
router.get('/employee/:employeeId/period/:period', asyncHandler(async (req, res) => {
  const deductions = await deductionService.getDeductionsForPeriod(
    req.params.employeeId,
    req.params.period
  );
  res.json({ success: true, deductions });
}));

/**
 * GET /api/deductions/employee/:employeeId/calculate/:period
 * Calculate total other deductions for an employee in a period
 */
router.get('/employee/:employeeId/calculate/:period', asyncHandler(async (req, res) => {
  const grossSalary = parseFloat(req.query.grossSalary as string) || 0;
  const result = await deductionService.calculateOtherDeductions(
    req.params.employeeId,
    req.params.period,
    grossSalary
  );
  res.json({ success: true, ...result });
}));

/**
 * PUT /api/deductions/employee/:id
 * Update employee deduction
 */
router.put('/employee-deduction/:id', asyncHandler(async (req, res) => {
  try {
    const deduction = await deductionService.updateEmployeeDeduction(req.params.id, {
      ...req.body,
      endDate: req.body.endDate ? new Date(req.body.endDate) : undefined,
    });
    res.json({ success: true, deduction });
  } catch (error) {
    log.error({ error, deductionId: req.params.id, body: req.body }, 'Failed to update employee deduction');
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: error instanceof Error ? error.message : 'Failed to update employee deduction',
      },
    });
  }
}));

/**
 * POST /api/deductions/employee-deduction/:id/pause
 * Pause employee deduction
 */
router.post('/employee-deduction/:id/pause', asyncHandler(async (req, res) => {
  const deduction = await deductionService.pauseEmployeeDeduction(req.params.id);
  res.json({ success: true, deduction });
}));

/**
 * POST /api/deductions/employee-deduction/:id/resume
 * Resume employee deduction
 */
router.post('/employee-deduction/:id/resume', asyncHandler(async (req, res) => {
  const deduction = await deductionService.resumeEmployeeDeduction(req.params.id);
  res.json({ success: true, deduction });
}));

/**
 * DELETE /api/deductions/employee-deduction/:id
 * Delete employee deduction
 */
router.delete('/employee-deduction/:id', asyncHandler(async (req, res) => {
  await deductionService.deleteEmployeeDeduction(req.params.id);
  res.json({ success: true });
}));

/**
 * POST /api/deductions/bulk-assign
 * Bulk assign deduction to multiple employees
 */
router.post('/bulk-assign', asyncHandler(async (req, res) => {
  const result = await deductionService.bulkAssignToEmployees({
    templateId: req.body.templateId,
    employeeIds: req.body.employeeIds,
    deductionAmount: req.body.deductionAmount,
    deductionRate: req.body.deductionRate,
    startDate: new Date(req.body.startDate),
    endDate: req.body.endDate ? new Date(req.body.endDate) : undefined,
    notes: req.body.notes,
  });

  res.json({
    success: true,
    ...result,
  });
}));

export default router;
