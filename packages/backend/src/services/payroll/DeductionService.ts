// services/payroll/DeductionService.ts
/**
 * Deduction Management Service
 *
 * Handles deduction templates and employee-specific deductions
 * Provides "Other Deductions" management for payroll
 */

import { PrismaClient, DeductionTemplate, EmployeeDeduction } from '@prisma/client';

const prisma = new PrismaClient();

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
}

export const deductionService = new DeductionService();
