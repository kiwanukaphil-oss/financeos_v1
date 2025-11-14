// routes/deductionRoutes.ts
/**
 * Deduction Management Routes
 *
 * API endpoints for managing deduction templates and employee deductions
 */

import { Router } from 'express';
import { deductionService } from '../services/payroll/DeductionService';

const router = Router();

/**
 * POST /api/deductions/templates
 * Create a deduction template
 */
router.post('/templates', async (req, res) => {
  try {
    const template = await deductionService.createTemplate(req.body);
    res.json({ success: true, template });
  } catch (error) {
    console.error('Failed to create deduction template:', error);
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to create template',
    });
  }
});

/**
 * GET /api/deductions/templates/:companyId
 * Get all templates for a company
 */
router.get('/templates/:companyId', async (req, res) => {
  try {
    const templates = await deductionService.getTemplatesByCompany(req.params.companyId);
    res.json({ success: true, templates });
  } catch (error) {
    console.error('Failed to fetch templates:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch templates',
    });
  }
});

/**
 * GET /api/deductions/template/:id
 * Get template by ID
 */
router.get('/template/:id', async (req, res) => {
  try {
    const template = await deductionService.getTemplateById(req.params.id);
    if (!template) {
      return res.status(404).json({ success: false, error: 'Template not found' });
    }
    res.json({ success: true, template });
  } catch (error) {
    console.error('Failed to fetch template:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch template',
    });
  }
});

/**
 * PUT /api/deductions/template/:id
 * Update deduction template
 */
router.put('/template/:id', async (req, res) => {
  try {
    const template = await deductionService.updateTemplate(req.params.id, req.body);
    res.json({ success: true, template });
  } catch (error) {
    console.error('Failed to update template:', error);
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to update template',
    });
  }
});

/**
 * DELETE /api/deductions/template/:id
 * Delete (deactivate) deduction template
 */
router.delete('/template/:id', async (req, res) => {
  try {
    await deductionService.deleteTemplate(req.params.id);
    res.json({ success: true });
  } catch (error) {
    console.error('Failed to delete template:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to delete template',
    });
  }
});

/**
 * POST /api/deductions/employee
 * Assign deduction to employee
 */
router.post('/employee', async (req, res) => {
  try {
    const deduction = await deductionService.assignToEmployee({
      ...req.body,
      startDate: new Date(req.body.startDate),
      endDate: req.body.endDate ? new Date(req.body.endDate) : undefined,
    });
    res.json({ success: true, deduction });
  } catch (error) {
    console.error('Failed to assign deduction:', error);
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to assign deduction',
    });
  }
});

/**
 * GET /api/deductions/employee/:employeeId
 * Get employee deductions
 */
router.get('/employee/:employeeId', async (req, res) => {
  try {
    const activeOnly = req.query.activeOnly !== 'false';
    const deductions = await deductionService.getEmployeeDeductions(
      req.params.employeeId,
      activeOnly
    );
    res.json({ success: true, deductions });
  } catch (error) {
    console.error('Failed to fetch employee deductions:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch employee deductions',
    });
  }
});

/**
 * GET /api/deductions/employee/:employeeId/period/:period
 * Get deductions for a specific period
 */
router.get('/employee/:employeeId/period/:period', async (req, res) => {
  try {
    const deductions = await deductionService.getDeductionsForPeriod(
      req.params.employeeId,
      req.params.period
    );
    res.json({ success: true, deductions });
  } catch (error) {
    console.error('Failed to fetch period deductions:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch period deductions',
    });
  }
});

/**
 * GET /api/deductions/employee/:employeeId/calculate/:period
 * Calculate total other deductions for an employee in a period
 */
router.get('/employee/:employeeId/calculate/:period', async (req, res) => {
  try {
    const grossSalary = parseFloat(req.query.grossSalary as string) || 0;
    const result = await deductionService.calculateOtherDeductions(
      req.params.employeeId,
      req.params.period,
      grossSalary
    );
    res.json({ success: true, ...result });
  } catch (error) {
    console.error('Failed to calculate deductions:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to calculate deductions',
    });
  }
});

/**
 * PUT /api/deductions/employee/:id
 * Update employee deduction
 */
router.put('/employee-deduction/:id', async (req, res) => {
  try {
    const deduction = await deductionService.updateEmployeeDeduction(req.params.id, {
      ...req.body,
      endDate: req.body.endDate ? new Date(req.body.endDate) : undefined,
    });
    res.json({ success: true, deduction });
  } catch (error) {
    console.error('Failed to update employee deduction:', error);
    res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to update employee deduction',
    });
  }
});

/**
 * POST /api/deductions/employee-deduction/:id/pause
 * Pause employee deduction
 */
router.post('/employee-deduction/:id/pause', async (req, res) => {
  try {
    const deduction = await deductionService.pauseEmployeeDeduction(req.params.id);
    res.json({ success: true, deduction });
  } catch (error) {
    console.error('Failed to pause deduction:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to pause deduction',
    });
  }
});

/**
 * POST /api/deductions/employee-deduction/:id/resume
 * Resume employee deduction
 */
router.post('/employee-deduction/:id/resume', async (req, res) => {
  try {
    const deduction = await deductionService.resumeEmployeeDeduction(req.params.id);
    res.json({ success: true, deduction });
  } catch (error) {
    console.error('Failed to resume deduction:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to resume deduction',
    });
  }
});

/**
 * DELETE /api/deductions/employee-deduction/:id
 * Delete employee deduction
 */
router.delete('/employee-deduction/:id', async (req, res) => {
  try {
    await deductionService.deleteEmployeeDeduction(req.params.id);
    res.json({ success: true });
  } catch (error) {
    console.error('Failed to delete employee deduction:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to delete employee deduction',
    });
  }
});

/**
 * POST /api/deductions/bulk-assign
 * Bulk assign deduction to multiple employees
 */
router.post('/bulk-assign', async (req, res) => {
  try {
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
  } catch (error) {
    console.error('Failed to bulk assign deduction:', error);
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to bulk assign deduction',
    });
  }
});

export default router;
