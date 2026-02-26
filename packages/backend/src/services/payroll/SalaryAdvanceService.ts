/**
 * SalaryAdvanceService
 *
 * Responsible for: Creating salary advances, tracking repayments, and computing monthly repayment schedules
 * NOT responsible for: Triggering repayment deductions from payroll (delegated to PayrollService on approval)
 *
 * Key functions:
 *   - createSalaryAdvance: Issues a new advance with auto-calculated monthly repayment (simple interest)
 *   - recordRepayment: Records a repayment against an active advance, auto-completes when fully repaid
 *   - getTotalMonthlyRepayment: Sums all monthly repayments due for an employee in a given period
 *   - getRepaymentSchedule: Generates a full amortization schedule for an advance
 *   - deleteSalaryAdvance: Hard-deletes an advance only if no repayments or payroll references exist
 *
 * Dependencies: config/database (Prisma client)
 *
 * Notes: Only one active advance per employee is allowed. Advances with existing repayments cannot be
 *        updated or deleted -- use writeOffAdvance instead. Repayment start date controls when deductions begin.
 */

import { SalaryAdvance, Prisma } from '@prisma/client';
import prisma from '../../config/database';

export interface CreateSalaryAdvanceData {
  employeeId: string;
  companyId: string;
  advanceAmount: number;
  repaymentMonths: number;
  interestRate?: number;
  startRepaymentDate: Date;
  advanceDate: Date;
  reason?: string;
  approvedBy?: string;
  approvalRef?: string;
}

export interface UpdateSalaryAdvanceData {
  advanceAmount?: number;
  repaymentMonths?: number;
  interestRate?: number;
  startRepaymentDate?: Date;
  advanceDate?: Date;
  reason?: string;
  approvedBy?: string;
  approvalRef?: string;
}

export interface AdvanceRepaymentSchedule {
  month: number;
  date: Date;
  repaymentAmount: number;
  principalAmount: number;
  interestAmount: number;
  balanceAfter: number;
}

export class SalaryAdvanceService {
  /**
   * Calculate monthly repayment amount (with simple interest)
   */
  private calculateMonthlyRepayment(
    advanceAmount: number,
    repaymentMonths: number,
    annualInterestRate: number
  ): { monthlyRepayment: number; totalInterest: number; totalRepayment: number } {
    // Simple interest: Interest = Principal × Rate × Time
    const monthlyInterestRate = annualInterestRate / 100 / 12;
    const totalInterest = advanceAmount * (annualInterestRate / 100) * (repaymentMonths / 12);
    const totalRepayment = advanceAmount + totalInterest;
    const monthlyRepayment = Math.round(totalRepayment / repaymentMonths);

    return {
      monthlyRepayment,
      totalInterest,
      totalRepayment,
    };
  }

  /**
   * Create a new salary advance
   */
  async createSalaryAdvance(data: CreateSalaryAdvanceData): Promise<SalaryAdvance> {
    const employee = await prisma.employee.findUnique({
      where: { id: data.employeeId },
    });

    if (!employee) {
      throw new Error(`Employee ${data.employeeId} not found`);
    }

    if (employee.companyId !== data.companyId) {
      throw new Error(`Employee does not belong to company ${data.companyId}`);
    }

    // Check for existing active advances
    const activeAdvances = await prisma.salaryAdvance.findMany({
      where: {
        employeeId: data.employeeId,
        status: 'active',
      },
    });

    if (activeAdvances.length > 0) {
      throw new Error(
        `Employee has ${activeAdvances.length} active advance(s). Please clear existing advances before creating new one.`
      );
    }

    // Calculate repayment
    const interestRate = data.interestRate ?? 0;
    const { monthlyRepayment } = this.calculateMonthlyRepayment(
      data.advanceAmount,
      data.repaymentMonths,
      interestRate
    );

    // Create advance
    return await prisma.salaryAdvance.create({
      data: {
        employeeId: data.employeeId,
        companyId: data.companyId,
        advanceAmount: new Prisma.Decimal(data.advanceAmount),
        amountRepaid: new Prisma.Decimal(0),
        balanceRemaining: new Prisma.Decimal(data.advanceAmount),
        repaymentMonths: data.repaymentMonths,
        monthlyRepayment: new Prisma.Decimal(monthlyRepayment),
        interestRate: new Prisma.Decimal(interestRate),
        startRepaymentDate: data.startRepaymentDate,
        advanceDate: data.advanceDate,
        status: 'active',
        reason: data.reason,
        approvedBy: data.approvedBy,
        approvalRef: data.approvalRef,
      },
    });
  }

  /**
   * Record a repayment (called when processing payroll)
   */
  async recordRepayment(
    advanceId: string,
    repaymentAmount: number
  ): Promise<SalaryAdvance> {
    const advance = await prisma.salaryAdvance.findUnique({
      where: { id: advanceId },
    });

    if (!advance) {
      throw new Error(`Salary advance ${advanceId} not found`);
    }

    if (advance.status !== 'active') {
      throw new Error(`Salary advance ${advanceId} is not active`);
    }

    const newAmountRepaid = Number(advance.amountRepaid) + repaymentAmount;
    const newBalance = Number(advance.advanceAmount) - newAmountRepaid;

    // Check if fully repaid
    const isFullyRepaid = newBalance <= 0;

    return await prisma.salaryAdvance.update({
      where: { id: advanceId },
      data: {
        amountRepaid: new Prisma.Decimal(newAmountRepaid),
        balanceRemaining: new Prisma.Decimal(Math.max(0, newBalance)),
        status: isFullyRepaid ? 'completed' : 'active',
        completionDate: isFullyRepaid ? new Date() : null,
      },
    });
  }

  /**
   * Get active advances for an employee
   */
  async getActiveAdvances(employeeId: string): Promise<SalaryAdvance[]> {
    return await prisma.salaryAdvance.findMany({
      where: {
        employeeId,
        status: 'active',
      },
      orderBy: { advanceDate: 'desc' },
    });
  }

  /**
   * Get total monthly repayment due for an employee for a specific period
   * Only includes advances where the repayment has started by the payroll period
   *
   * @param employeeId - Employee ID
   * @param period - Payroll period in YYYY-MM format (e.g., "2025-01")
   * @returns Total monthly repayment amount
   */
  async getTotalMonthlyRepayment(employeeId: string, period: string): Promise<number> {
    const activeAdvances = await this.getActiveAdvances(employeeId);

    // Parse period to get the period date range
    const [year, month] = period.split('-').map(Number);
    const periodStart = new Date(year, month - 1, 1); // First day of month
    const periodEnd = new Date(year, month, 0); // Last day of month

    return activeAdvances.reduce((total, advance) => {
      // Only include advance if repayment has started by this period
      // startRepaymentDate should be <= periodEnd (repayment starts on or before period end)
      const startRepaymentDate = new Date(advance.startRepaymentDate);

      if (startRepaymentDate <= periodEnd) {
        return total + Number(advance.monthlyRepayment);
      }

      return total;
    }, 0);
  }

  /**
   * Get advance history for an employee
   */
  async getEmployeeAdvanceHistory(
    employeeId: string,
    limit: number = 10
  ): Promise<SalaryAdvance[]> {
    return await prisma.salaryAdvance.findMany({
      where: { employeeId },
      orderBy: { advanceDate: 'desc' },
      take: limit,
    });
  }

  /**
   * Get advance by ID
   */
  async getAdvanceById(advanceId: string): Promise<SalaryAdvance | null> {
    return await prisma.salaryAdvance.findUnique({
      where: { id: advanceId },
      include: {
        employee: true,
      },
    });
  }

  /**
   * Get all advances for a company
   */
  async getCompanyAdvances(
    companyId: string,
    status?: 'active' | 'completed' | 'written_off'
  ): Promise<SalaryAdvance[]> {
    const where: any = { companyId };
    if (status) {
      where.status = status;
    }

    return await prisma.salaryAdvance.findMany({
      where,
      include: {
        employee: {
          select: {
            employeeId: true,
            firstName: true,
            lastName: true,
            department: true,
          },
        },
      },
      orderBy: { advanceDate: 'desc' },
    });
  }

  /**
   * Update an existing salary advance
   * Can only update advances that are active and have not started repayment
   */
  async updateSalaryAdvance(
    advanceId: string,
    data: UpdateSalaryAdvanceData
  ): Promise<SalaryAdvance> {
    const advance = await prisma.salaryAdvance.findUnique({
      where: { id: advanceId },
    });

    if (!advance) {
      throw new Error(`Salary advance ${advanceId} not found`);
    }

    if (advance.status !== 'active') {
      throw new Error(`Cannot update advance with status: ${advance.status}`);
    }

    // Check if any repayment has been made
    if (Number(advance.amountRepaid) > 0) {
      throw new Error(
        'Cannot update advance that has started repayment. Amount already repaid.'
      );
    }

    // If amount or terms changed, recalculate monthly repayment
    let monthlyRepayment = Number(advance.monthlyRepayment);
    let newAdvanceAmount = Number(advance.advanceAmount);
    let newBalanceRemaining = Number(advance.balanceRemaining);

    if (
      data.advanceAmount !== undefined ||
      data.repaymentMonths !== undefined ||
      data.interestRate !== undefined
    ) {
      const amount = data.advanceAmount ?? Number(advance.advanceAmount);
      const months = data.repaymentMonths ?? advance.repaymentMonths;
      const rate = data.interestRate ?? Number(advance.interestRate);

      const { monthlyRepayment: newMonthly } = this.calculateMonthlyRepayment(
        amount,
        months,
        rate
      );

      monthlyRepayment = newMonthly;
      newAdvanceAmount = amount;
      newBalanceRemaining = amount;
    }

    const updateData: any = {
      ...(data.advanceAmount !== undefined && {
        advanceAmount: new Prisma.Decimal(data.advanceAmount),
        balanceRemaining: new Prisma.Decimal(newBalanceRemaining),
      }),
      ...(data.repaymentMonths !== undefined && {
        repaymentMonths: data.repaymentMonths,
      }),
      ...(data.interestRate !== undefined && {
        interestRate: new Prisma.Decimal(data.interestRate),
      }),
      ...(data.startRepaymentDate !== undefined && {
        startRepaymentDate: data.startRepaymentDate,
      }),
      ...(data.advanceDate !== undefined && {
        advanceDate: data.advanceDate,
      }),
      ...(data.reason !== undefined && { reason: data.reason }),
      ...(data.approvedBy !== undefined && { approvedBy: data.approvedBy }),
      ...(data.approvalRef !== undefined && { approvalRef: data.approvalRef }),
    };

    // Add monthly repayment if it changed
    if (
      data.advanceAmount !== undefined ||
      data.repaymentMonths !== undefined ||
      data.interestRate !== undefined
    ) {
      updateData.monthlyRepayment = new Prisma.Decimal(monthlyRepayment);
    }

    return await prisma.salaryAdvance.update({
      where: { id: advanceId },
      data: updateData,
    });
  }

  /**
   * Delete a salary advance
   * Can only delete advances that have not started repayment AND have no payroll records
   */
  async deleteSalaryAdvance(advanceId: string): Promise<void> {
    const advance = await prisma.salaryAdvance.findUnique({
      where: { id: advanceId },
    });

    if (!advance) {
      throw new Error(`Salary advance ${advanceId} not found`);
    }

    // Check if any repayment has been made
    if (Number(advance.amountRepaid) > 0) {
      throw new Error(
        'Cannot delete advance that has started repayment. Use write-off instead.'
      );
    }

    // Check if any payroll records exist (including draft) that have this advance deduction
    // This prevents deletion if payroll has been processed with this advance, even in draft
    const payrollWithAdvance = await prisma.payrollRecord.findFirst({
      where: {
        employeeId: advance.employeeId,
        advanceRepayment: { gt: 0 },
        period: {
          // Only check periods from the advance start date onwards
          gte: advance.startRepaymentDate.toISOString().substring(0, 7), // YYYY-MM
        },
      },
    });

    if (payrollWithAdvance) {
      throw new Error(
        `Cannot delete advance: Payroll records exist with this advance deduction (Period: ${payrollWithAdvance.period}, Status: ${payrollWithAdvance.status}). ` +
        'Delete or modify the payroll records first, or use write-off for the advance.'
      );
    }

    await prisma.salaryAdvance.delete({
      where: { id: advanceId },
    });
  }

  /**
   * Write off an advance (mark as uncollectible)
   */
  async writeOffAdvance(advanceId: string, reason?: string): Promise<SalaryAdvance> {
    return await prisma.salaryAdvance.update({
      where: { id: advanceId },
      data: {
        status: 'written_off',
        completionDate: new Date(),
      },
    });
  }

  /**
   * Get repayment schedule for an advance
   * Payments are scheduled for the last day of each month
   */
  getRepaymentSchedule(advance: SalaryAdvance): AdvanceRepaymentSchedule[] {
    const schedule: AdvanceRepaymentSchedule[] = [];
    const advanceAmount = Number(advance.advanceAmount);
    const monthlyRepayment = Number(advance.monthlyRepayment);
    const annualRate = Number(advance.interestRate);
    const monthlyRate = annualRate / 100 / 12;

    let balance = advanceAmount;
    const startDate = new Date(advance.startRepaymentDate);

    // Get the year and month from the start date
    const startYear = startDate.getFullYear();
    const startMonth = startDate.getMonth(); // 0-11

    for (let month = 1; month <= advance.repaymentMonths; month++) {
      const interestAmount = balance * monthlyRate;
      const principalAmount = monthlyRepayment - interestAmount;
      balance -= principalAmount;

      // Calculate the year and month for this payment
      // month=1 -> startMonth, month=2 -> startMonth+1, etc.
      const paymentMonth = startMonth + (month - 1);
      const paymentYear = startYear + Math.floor(paymentMonth / 12);
      const actualMonth = paymentMonth % 12;

      // Get the last day of the payment month
      // new Date(year, month + 1, 0) gives the last day of 'month'
      const repaymentDate = new Date(paymentYear, actualMonth + 1, 0);

      schedule.push({
        month,
        date: repaymentDate,
        repaymentAmount: monthlyRepayment,
        principalAmount: Math.round(principalAmount),
        interestAmount: Math.round(interestAmount),
        balanceAfter: Math.max(0, Math.round(balance)),
      });
    }

    return schedule;
  }

  /**
   * Get company-wide advance statistics
   */
  async getCompanyAdvanceStats(companyId: string): Promise<{
    totalActive: number;
    totalAdvancedAmount: number;
    totalOutstanding: number;
    totalRepaid: number;
    employeesWithAdvances: number;
  }> {
    const activeAdvances = await prisma.salaryAdvance.findMany({
      where: {
        companyId,
        status: 'active',
      },
    });

    const totalAdvancedAmount = activeAdvances.reduce(
      (sum, adv) => sum + Number(adv.advanceAmount),
      0
    );

    const totalOutstanding = activeAdvances.reduce(
      (sum, adv) => sum + Number(adv.balanceRemaining),
      0
    );

    const totalRepaid = activeAdvances.reduce(
      (sum, adv) => sum + Number(adv.amountRepaid),
      0
    );

    const uniqueEmployees = new Set(activeAdvances.map((adv) => adv.employeeId)).size;

    return {
      totalActive: activeAdvances.length,
      totalAdvancedAmount,
      totalOutstanding,
      totalRepaid,
      employeesWithAdvances: uniqueEmployees,
    };
  }
}

export const salaryAdvanceService = new SalaryAdvanceService();
