/**
 * PersonalSavingsService
 *
 * Responsible for: Managing period-specific personal savings/investment deductions (SACCO, unit trust, etc.)
 * NOT responsible for: Applying savings as payroll deductions (delegated to PayrollService during record creation)
 *
 * Key functions:
 *   - getDeductionForPeriod: Returns the savings deduction amount for one employee in a specific period
 *   - bulkUpload: Batch-uploads savings deductions from an external schedule for a given period
 *   - setDeduction: Creates or updates a single employee's savings deduction for a period
 *   - clearPeriod: Deletes all deductions for a period to allow re-upload
 *   - getPeriodSummary: Returns aggregate statistics (count, total, average) for a period
 *
 * Dependencies: config/database (Prisma client)
 *
 * Notes: Deductions are per-period and per-employee (unique constraint on employeeId+period).
 *        bulkUpload maps external employeeId codes to internal system IDs.
 */

import prisma from '../../config/database';

export interface PersonalSavingsDeductionInput {
  employeeId: string;
  amount: number;
  accountReference?: string;
  notes?: string;
}

export interface BulkUploadResult {
  success: boolean;
  processedCount: number;
  errorCount: number;
  errors: Array<{
    row: number;
    employeeId?: string;
    error: string;
  }>;
}

/**
 * Service for managing period-specific personal savings/investment deductions
 * Used for high-volume variable deductions like SACCO contributions, investment accounts, etc.
 */
class PersonalSavingsService {
  /**
   * Get personal savings deduction for a specific employee in a period
   */
  async getDeductionForPeriod(
    employeeId: string,
    period: string
  ): Promise<number> {
    const deduction = await prisma.personalSavingsDeduction.findUnique({
      where: {
        employeeId_period: {
          employeeId,
          period,
        },
      },
    });

    return deduction ? Number(deduction.amount) : 0;
  }

  /**
   * Get all personal savings deductions for a period
   */
  async getDeductionsForPeriod(companyId: string, period: string) {
    return await prisma.personalSavingsDeduction.findMany({
      where: {
        companyId,
        period,
      },
      include: {
        employee: {
          select: {
            id: true,
            employeeId: true,
            firstName: true,
            lastName: true,
            department: true,
            status: true,
          },
        },
      },
      orderBy: {
        employee: {
          employeeId: 'asc',
        },
      },
    });
  }

  /**
   * Set/update personal savings deduction for an employee in a period
   */
  async setDeduction(
    companyId: string,
    employeeId: string,
    period: string,
    amount: number,
    uploadedBy: string,
    accountReference?: string,
    notes?: string
  ) {
    // Verify employee belongs to company
    const employee = await prisma.employee.findFirst({
      where: {
        id: employeeId,
        companyId,
      },
    });

    if (!employee) {
      throw new Error(`Employee ${employeeId} not found in company ${companyId}`);
    }

    return await prisma.personalSavingsDeduction.upsert({
      where: {
        employeeId_period: {
          employeeId,
          period,
        },
      },
      update: {
        amount,
        accountReference,
        notes,
        uploadedBy,
        updatedAt: new Date(),
      },
      create: {
        companyId,
        employeeId,
        period,
        amount,
        accountReference,
        notes,
        uploadedBy,
      },
    });
  }

  /**
   * Bulk upload personal savings deductions from a schedule
   * Validates employees and creates/updates deductions for the period
   */
  async bulkUpload(
    companyId: string,
    period: string,
    deductions: PersonalSavingsDeductionInput[],
    uploadedBy: string
  ): Promise<BulkUploadResult> {
    const result: BulkUploadResult = {
      success: false,
      processedCount: 0,
      errorCount: 0,
      errors: [],
    };

    // Get all employees for the company for validation
    const employees = await prisma.employee.findMany({
      where: { companyId },
      select: { id: true, employeeId: true },
    });

    // Map by familiar employeeId (e.g., EMP001) to system ID
    const employeeMap = new Map(
      employees.map((emp) => [emp.employeeId, emp.id])
    );

    // Process each deduction
    for (let i = 0; i < deductions.length; i++) {
      const deduction = deductions[i];
      const rowNum = i + 1;

      try {
        // Validate employee exists and get system ID
        const systemEmployeeId = employeeMap.get(deduction.employeeId);
        if (!systemEmployeeId) {
          throw new Error(`Employee ID ${deduction.employeeId} not found in company`);
        }

        // Validate amount
        if (deduction.amount <= 0) {
          throw new Error(`Amount must be greater than 0`);
        }

        // Create/update deduction using system ID
        await this.setDeduction(
          companyId,
          systemEmployeeId,
          period,
          deduction.amount,
          uploadedBy,
          deduction.accountReference,
          deduction.notes
        );

        result.processedCount++;
      } catch (error) {
        result.errorCount++;
        result.errors.push({
          row: rowNum,
          employeeId: deduction.employeeId,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }

    result.success = result.errorCount === 0;
    return result;
  }

  /**
   * Delete personal savings deduction for an employee in a period
   */
  async deleteDeduction(employeeId: string, period: string) {
    await prisma.personalSavingsDeduction.delete({
      where: {
        employeeId_period: {
          employeeId,
          period,
        },
      },
    });
  }

  /**
   * Delete all deductions for a period (e.g., to re-upload fresh data)
   */
  async clearPeriod(companyId: string, period: string) {
    const result = await prisma.personalSavingsDeduction.deleteMany({
      where: {
        companyId,
        period,
      },
    });

    return result.count;
  }

  /**
   * Get summary statistics for a period
   */
  async getPeriodSummary(companyId: string, period: string) {
    const deductions = await prisma.personalSavingsDeduction.findMany({
      where: {
        companyId,
        period,
      },
    });

    const totalAmount = deductions.reduce(
      (sum, d) => sum + Number(d.amount),
      0
    );

    return {
      period,
      employeeCount: deductions.length,
      totalAmount,
      averageAmount: deductions.length > 0 ? totalAmount / deductions.length : 0,
    };
  }

  /**
   * Get employee's savings deduction history
   */
  async getEmployeeHistory(employeeId: string, limit: number = 12) {
    return await prisma.personalSavingsDeduction.findMany({
      where: { employeeId },
      orderBy: { period: 'desc' },
      take: limit,
    });
  }
}

export const personalSavingsService = new PersonalSavingsService();
