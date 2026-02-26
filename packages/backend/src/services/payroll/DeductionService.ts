/**
 * DeductionService
 *
 * Responsible for: Managing deduction templates and employee-specific recurring deductions ("Other Deductions" in payroll)
 * NOT responsible for: Statutory deductions like PAYE, NSSF, or WHT (delegated to PayrollService and TaxConfigurationService)
 *
 * Key functions:
 *   - createTemplate: Creates a company-level deduction template (fixed or percentage-based)
 *   - assignToEmployee: Links a deduction template to a specific employee with custom amounts and date range
 *   - calculateOtherDeductions: Computes total other deductions for an employee in a given period
 *   - bulkAssignToEmployees: Assigns a deduction template to multiple employees at once
 *   - getDeductionsForPeriod: Returns active deductions applicable to a specific payroll period
 *
 * Dependencies: config/database (Prisma client)
 *
 * Notes: Deduction templates support both fixed-amount and percentage-of-gross calculation types.
 *        Deletes are soft (isActive=false) to preserve audit history.
 */

import { DeductionTemplate, EmployeeDeduction } from '@prisma/client';
import prisma from '../../config/database';

export interface CreateDeductionTemplateData {
  companyId: string;
  deductionCode: string;
  deductionName: string;
  description?: string;
  defaultAmount?: number;
  defaultRate?: number;
  calculationType?: 'fixed' | 'percentage';
  glAccountCode?: string;
  glAccountName?: string;
}

export interface CreateEmployeeDeductionData {
  employeeId: string;
  templateId: string;
  deductionAmount?: number;
  deductionRate?: number;
  startDate: Date;
  endDate?: Date;
  notes?: string;
}

export interface BulkAssignDeductionData {
  templateId: string;
  employeeIds: string[];
  deductionAmount?: number;
  deductionRate?: number;
  startDate: Date;
  endDate?: Date;
  notes?: string;
}

export class DeductionService {
  /**
   * Create a deduction template
   */
  async createTemplate(data: CreateDeductionTemplateData): Promise<DeductionTemplate> {
    // Check for duplicate deduction code
    const existing = await prisma.deductionTemplate.findUnique({
      where: {
        companyId_deductionCode: {
          companyId: data.companyId,
          deductionCode: data.deductionCode,
        },
      },
    });

    if (existing) {
      throw new Error(`Deduction template with code ${data.deductionCode} already exists`);
    }

    return await prisma.deductionTemplate.create({
      data: {
        companyId: data.companyId,
        deductionCode: data.deductionCode,
        deductionName: data.deductionName,
        description: data.description,
        defaultAmount: data.defaultAmount,
        defaultRate: data.defaultRate,
        calculationType: data.calculationType || 'fixed',
        glAccountCode: data.glAccountCode,
        glAccountName: data.glAccountName,
      },
    });
  }

  /**
   * Get all templates for a company
   */
  async getTemplatesByCompany(companyId: string): Promise<DeductionTemplate[]> {
    return await prisma.deductionTemplate.findMany({
      where: {
        companyId,
        isActive: true,
      },
      orderBy: {
        deductionName: 'asc',
      },
    });
  }

  /**
   * Get template by ID
   */
  async getTemplateById(id: string): Promise<DeductionTemplate | null> {
    return await prisma.deductionTemplate.findUnique({
      where: { id },
    });
  }

  /**
   * Update deduction template
   */
  async updateTemplate(
    id: string,
    data: Partial<CreateDeductionTemplateData>
  ): Promise<DeductionTemplate> {
    return await prisma.deductionTemplate.update({
      where: { id },
      data: {
        deductionName: data.deductionName,
        description: data.description,
        defaultAmount: data.defaultAmount,
        defaultRate: data.defaultRate,
        calculationType: data.calculationType,
        glAccountCode: data.glAccountCode,
        glAccountName: data.glAccountName,
      },
    });
  }

  /**
   * Delete (deactivate) template
   */
  async deleteTemplate(id: string): Promise<void> {
    await prisma.deductionTemplate.update({
      where: { id },
      data: { isActive: false },
    });
  }

  /**
   * Assign deduction to employee
   */
  async assignToEmployee(data: CreateEmployeeDeductionData): Promise<EmployeeDeduction> {
    return await prisma.employeeDeduction.create({
      data: {
        employeeId: data.employeeId,
        templateId: data.templateId,
        deductionAmount: data.deductionAmount,
        deductionRate: data.deductionRate,
        startDate: data.startDate,
        endDate: data.endDate,
        notes: data.notes,
      },
    });
  }

  /**
   * Get employee deductions
   */
  async getEmployeeDeductions(
    employeeId: string,
    activeOnly: boolean = true
  ): Promise<EmployeeDeduction[]> {
    const where: any = { employeeId };

    if (activeOnly) {
      where.isActive = true;
      where.status = 'active';
    }

    return await prisma.employeeDeduction.findMany({
      where,
      include: {
        template: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  /**
   * Get deductions for a period
   * Returns deductions that are active during the specified period
   */
  async getDeductionsForPeriod(
    employeeId: string,
    period: string // YYYY-MM
  ): Promise<Array<EmployeeDeduction & { template: DeductionTemplate }>> {
    // Parse period to get first and last day of the month
    const [year, month] = period.split('-').map(Number);
    const periodStart = new Date(year, month - 1, 1); // First day of month
    const periodEnd = new Date(year, month, 0); // Last day of month

    return await prisma.employeeDeduction.findMany({
      where: {
        employeeId,
        isActive: true,
        status: 'active',
        startDate: {
          lte: periodEnd, // Deduction must START before or during the month
        },
        OR: [
          { endDate: null }, // Ongoing deduction
          {
            endDate: {
              gte: periodStart, // Deduction must END on or after first day of month
            },
          },
        ],
      },
      include: {
        template: true,
      },
    });
  }

  /**
   * Calculate total deductions for an employee in a period
   */
  async calculateOtherDeductions(
    employeeId: string,
    period: string,
    grossSalary: number
  ): Promise<{
    totalDeductions: number;
    deductions: Array<{
      deductionCode: string;
      deductionName: string;
      amount: number;
      calculationType: string;
    }>;
  }> {
    const deductions = await this.getDeductionsForPeriod(employeeId, period);

    let totalDeductions = 0;
    const deductionDetails = [];

    for (const deduction of deductions) {
      let amount = 0;

      if (deduction.template.calculationType === 'fixed') {
        amount = Number(deduction.deductionAmount || deduction.template.defaultAmount || 0);
      } else if (deduction.template.calculationType === 'percentage') {
        const rate = Number(deduction.deductionRate || deduction.template.defaultRate || 0);
        amount = Math.round((grossSalary * rate) / 100);
      }

      totalDeductions += amount;

      deductionDetails.push({
        deductionCode: deduction.template.deductionCode,
        deductionName: deduction.template.deductionName,
        amount,
        calculationType: deduction.template.calculationType,
      });
    }

    return {
      totalDeductions,
      deductions: deductionDetails,
    };
  }

  /**
   * Update employee deduction
   */
  async updateEmployeeDeduction(
    id: string,
    data: Partial<CreateEmployeeDeductionData>
  ): Promise<EmployeeDeduction> {
    return await prisma.employeeDeduction.update({
      where: { id },
      data: {
        deductionAmount: data.deductionAmount,
        deductionRate: data.deductionRate,
        endDate: data.endDate,
        notes: data.notes,
      },
    });
  }

  /**
   * Pause employee deduction
   */
  async pauseEmployeeDeduction(id: string): Promise<EmployeeDeduction> {
    return await prisma.employeeDeduction.update({
      where: { id },
      data: {
        status: 'paused',
      },
    });
  }

  /**
   * Resume employee deduction
   */
  async resumeEmployeeDeduction(id: string): Promise<EmployeeDeduction> {
    return await prisma.employeeDeduction.update({
      where: { id },
      data: {
        status: 'active',
      },
    });
  }

  /**
   * Delete (deactivate) employee deduction
   */
  async deleteEmployeeDeduction(id: string): Promise<void> {
    await prisma.employeeDeduction.update({
      where: { id },
      data: {
        isActive: false,
        status: 'completed',
      },
    });
  }

  /**
   * Bulk assign deduction to multiple employees
   * @param data - Bulk assignment data with employee IDs
   * @returns Object with success count, failed count, and error details
   */
  async bulkAssignToEmployees(data: BulkAssignDeductionData): Promise<{
    successCount: number;
    failedCount: number;
    errors: Array<{ employeeId: string; error: string }>;
    assignments: EmployeeDeduction[];
  }> {
    // Validate template exists
    const template = await this.getTemplateById(data.templateId);
    if (!template) {
      throw new Error(`Deduction template ${data.templateId} not found`);
    }

    const assignments: EmployeeDeduction[] = [];
    const errors: Array<{ employeeId: string; error: string }> = [];

    for (const employeeId of data.employeeIds) {
      try {
        // Check if employee exists
        const employee = await prisma.employee.findUnique({
          where: { id: employeeId },
        });

        if (!employee) {
          errors.push({ employeeId, error: 'Employee not found' });
          continue;
        }

        // Check for existing active deduction of same template
        const existingDeduction = await prisma.employeeDeduction.findFirst({
          where: {
            employeeId,
            templateId: data.templateId,
            isActive: true,
            status: 'active',
          },
        });

        if (existingDeduction) {
          errors.push({
            employeeId,
            error: `Active deduction for ${template.deductionName} already exists`,
          });
          continue;
        }

        // Create the assignment
        const assignment = await prisma.employeeDeduction.create({
          data: {
            employeeId,
            templateId: data.templateId,
            deductionAmount: data.deductionAmount ?? template.defaultAmount,
            deductionRate: data.deductionRate ?? template.defaultRate,
            startDate: data.startDate,
            endDate: data.endDate,
            notes: data.notes,
          },
          include: {
            template: true,
            employee: {
              select: {
                employeeId: true,
                firstName: true,
                lastName: true,
              },
            },
          },
        });

        assignments.push(assignment);
      } catch (error) {
        errors.push({
          employeeId,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }

    return {
      successCount: assignments.length,
      failedCount: errors.length,
      errors,
      assignments,
    };
  }
}

export const deductionService = new DeductionService();
