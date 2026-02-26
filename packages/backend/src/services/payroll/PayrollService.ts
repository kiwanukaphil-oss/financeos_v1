/**
 * PayrollService
 *
 * Responsible for: Creating, calculating, and managing payroll records including tax deductions and net pay computation
 * NOT responsible for: Status workflow transitions (delegated to PayrollStatusService) or bank file generation (delegated to BankFileService)
 *
 * Key functions:
 *   - calculatePayroll: Computes PAYE, NSSF, WHT deductions based on employment type and jurisdiction
 *   - createPayrollRecord: Creates a single payroll record with auto-calculated deductions
 *   - bulkImportPayroll: Batch-creates payroll records for a period from import data
 *   - getPayrollSummary: Aggregates payroll totals by function and employment type
 *   - recordAdvanceRepayments: Distributes repayments across active salary advances on approval
 *
 * Dependencies: PAYECalculator, TaxConfigurationService, DeductionService, SalaryAdvanceService, PersonalSavingsService, payrollMath
 *
 * Notes: Advance repayments are only recorded when payroll is approved (not at draft creation).
 *        Tax calculations fall back to hardcoded Uganda defaults when no DB configuration exists.
 */

import { PayrollRecord, Employee, Prisma } from '@prisma/client';
import { PAYECalculator, PAYETaxBracket } from './PAYECalculator';
import { TaxConfigurationService } from './TaxConfigurationService';
import { deductionService } from './DeductionService';
import { salaryAdvanceService } from './SalaryAdvanceService';
import prisma from '../../config/database';
import { recomputeNetPayForUpdate } from './payrollMath';
import { loggers } from '../../utils/logger';

const log = loggers.payroll;

export interface CreatePayrollRecordData {
  employeeId: string;
  companyId: string;
  period: string; // YYYY-MM
  payDate: Date;
  grossSalary: number;
  // Optional overrides
  nssf?: number;
  paye?: number;
  wht?: number;
  savings?: number;
  advanceRepayment?: number;
  otherDeductions?: number;
}

export interface PayrollCalculation {
  grossSalary: number;
  nssf: number;
  paye: number;
  wht: number;
  totalDeductions: number;
  netPay: number;
  expenseFunction: string;
}

export interface BulkPayrollImport {
  employeeId: string;
  grossSalary: number;
  nssf?: number;
  paye?: number;
  wht?: number;
  savings?: number;
  advanceRepayment?: number;
  otherDeductions?: number;
}

export class PayrollService {
  /**
   * Calculate payroll deductions for an employee using configuration-driven approach
   * Handles both full-time employees (PAYE + NSSF) and contractors (WHT only)
   *
   * @param grossSalary - Gross monthly salary
   * @param employee - Employee record
   * @param jurisdiction - Tax jurisdiction (default: 'UG')
   * @param payDate - Pay date for determining applicable tax rates
   * @param overrides - Optional manual overrides for any deduction
   */
  async calculatePayroll(
    grossSalary: number,
    employee: Employee,
    jurisdiction: string = 'UG',
    payDate: Date = new Date(),
    overrides?: Partial<CreatePayrollRecordData>
  ): Promise<PayrollCalculation> {
    let nssf = 0;
    let paye = 0;
    let wht = 0;

    // Determine tax treatment based on employment type
    if (employee.employmentType === 'contractor') {
      // CONTRACTORS: WHT only, no PAYE, no NSSF
      if (overrides?.wht !== undefined) {
        wht = overrides.wht;
      } else {
        // Fetch WHT configuration from database
        const whtConfig = await TaxConfigurationService.getWithholdingTaxConfig(
          jurisdiction,
          'professional_services',
          payDate
        );

        if (whtConfig) {
          wht = TaxConfigurationService.calculateWHT(grossSalary, whtConfig);
        } else {
          // Fallback to default Uganda rate (6%)
          log.warn({ jurisdiction }, 'No WHT configuration found, using default 6%');
          wht = Math.round(grossSalary * 0.06);
        }
      }

      nssf = 0;
      paye = 0;
    } else {
      // FULL-TIME: PAYE + NSSF, no WHT
      // Fetch tax configuration (checks for company-specific overrides first)
      const taxConfig = await TaxConfigurationService.getIncomeTaxConfig(
        jurisdiction,
        payDate,
        employee.companyId // Pass companyId to check for company-specific overrides
      );
      const nssfConfig = await TaxConfigurationService.getSocialSecurityConfig(
        jurisdiction,
        'NSSF',
        payDate
      );

      // Calculate NSSF
      if (overrides?.nssf !== undefined) {
        nssf = overrides.nssf;
      } else if (nssfConfig) {
        nssf = TaxConfigurationService.calculateNSSF(grossSalary, nssfConfig);
      } else {
        // Fallback to default Uganda rate (5%)
        log.warn({ jurisdiction }, 'No NSSF configuration found, using default 5%');
        nssf = Math.round(grossSalary * 0.05);
      }

      // Calculate PAYE
      if (overrides?.paye !== undefined) {
        paye = overrides.paye;
      } else {
        const taxBrackets: PAYETaxBracket[] = taxConfig
          ? taxConfig.taxBrackets
          : PAYECalculator.getDefaultTaxBrackets();

        const nssfRate = nssfConfig ? nssfConfig.employeeRate : 0.05;

        const payeCalc = PAYECalculator.calculatePAYEFromGrossSalary(
          grossSalary,
          nssfRate,
          taxBrackets,
          true
        );

        paye = payeCalc.taxAmount;
      }

      wht = 0;
    }

    // Other deductions (apply to both types)
    const savings = overrides?.savings ?? 0;
    const advanceRepayment = overrides?.advanceRepayment ?? 0;
    const otherDeductions = overrides?.otherDeductions ?? 0;

    const totalDeductions = nssf + paye + wht + savings + advanceRepayment + otherDeductions;
    const netPay = grossSalary - totalDeductions;

    return {
      grossSalary,
      nssf,
      paye,
      wht,
      totalDeductions,
      netPay,
      expenseFunction: employee.expenseClassification,
    };
  }

  /**
   * Create a single payroll record
   */
  async createPayrollRecord(data: CreatePayrollRecordData): Promise<PayrollRecord> {
    // Get employee
    const employee = await prisma.employee.findUnique({
      where: { id: data.employeeId },
    });

    if (!employee) {
      throw new Error(`Employee ${data.employeeId} not found`);
    }

    if (employee.companyId !== data.companyId) {
      throw new Error(`Employee ${data.employeeId} does not belong to company ${data.companyId}`);
    }

    // Check for duplicate
    const existing = await prisma.payrollRecord.findUnique({
      where: {
        employeeId_period: {
          employeeId: data.employeeId,
          period: data.period,
        },
      },
    });

    if (existing) {
      throw new Error(`Payroll record already exists for employee ${employee.employeeId} for period ${data.period}`);
    }

    // Get company to determine jurisdiction
    const company = await prisma.company.findUnique({
      where: { id: data.companyId },
      select: { countryCode: true },
    });

    const jurisdiction = company?.countryCode || 'UG';

    // Calculate payroll using configuration-driven approach
    const calculation = await this.calculatePayroll(
      data.grossSalary,
      employee,
      jurisdiction,
      data.payDate,
      data
    );

    // WHT is already calculated in calculatePayroll and included in calculation.wht
    const wht = calculation.wht;

    // Calculate automatic deductions from templates
    let otherDeductions = data.otherDeductions ?? 0;
    let deductionDetails = null;
    if (data.otherDeductions === undefined) {
      try {
        const autoDeductions = await deductionService.calculateOtherDeductions(
          data.employeeId,
          data.period,
          data.grossSalary
        );
        otherDeductions = autoDeductions.totalDeductions;
        if (autoDeductions.deductions.length > 0) {
          deductionDetails = autoDeductions.deductions;
        }
      } catch (error) {
        log.error({ error }, 'Failed to calculate automatic deductions');
        // Continue with otherDeductions = 0
      }
    }

    // Auto-include monthly salary advance repayments when not explicitly provided
    // Only includes advances where repayment has started by this period
    let advanceRepayment = data.advanceRepayment ?? 0;
    if (data.advanceRepayment === undefined) {
      try {
        const autoRepayment = await salaryAdvanceService.getTotalMonthlyRepayment(
          data.employeeId,
          data.period
        );
        advanceRepayment = autoRepayment;
      } catch (error) {
        log.error({ error }, 'Failed to calculate salary advance repayment');
      }
    }

    // Auto-include personal savings/investment deductions for this period
    // These are period-specific variable deductions uploaded via bulk schedule
    let personalSavings = data.savings ?? 0;
    if (data.savings === undefined) {
      try {
        const { personalSavingsService } = await import('./PersonalSavingsService');
        const autoSavings = await personalSavingsService.getDeductionForPeriod(
          data.employeeId,
          data.period
        );
        personalSavings = autoSavings;
      } catch (error) {
        log.error({ error }, 'Failed to calculate personal savings deduction');
      }
    }

    // Create employee snapshot for historical accuracy
    const employeeSnapshot = {
      employeeId: employee.employeeId,
      firstName: employee.firstName,
      lastName: employee.lastName,
      employmentType: employee.employmentType,
      expenseClassification: employee.expenseClassification,
      jobTitle: employee.jobTitle,
      department: employee.department,
      baseSalary: employee.baseSalary?.toString(),
      hireDate: employee.hireDate.toISOString(),
      hasSavings: employee.hasSavings,
      savingsAmount: employee.savingsAmount?.toString(),
      savingsRate: employee.savingsRate?.toString(),
      savingsType: employee.savingsType,
    };

    // Capture tax rates used from configuration
    const taxConfig = await TaxConfigurationService.getIncomeTaxConfig(jurisdiction, data.payDate);
    const nssfConfig = await TaxConfigurationService.getSocialSecurityConfig(
      jurisdiction,
      'NSSF',
      data.payDate
    );
    const whtConfig = await TaxConfigurationService.getWithholdingTaxConfig(
      jurisdiction,
      'professional_services',
      data.payDate
    );

    const taxRatesSnapshot = {
      jurisdiction,
      nssfRate: nssfConfig?.employeeRate ?? 0.05,
      whtRate: whtConfig?.whtRate ?? 0.06,
      payeTaxConfig: taxConfig?.configName ?? 'Default Uganda PAYE',
      nssfConfigName: nssfConfig?.schemeName ?? 'Default Uganda NSSF',
      calculationDate: new Date().toISOString(),
      configEffectiveDate: taxConfig?.effectiveFrom?.toISOString() ?? null,
    };

    // Check for manual adjustments
    const hasManualAdjustments = !!(
      data.paye ||
      data.nssf ||
      data.wht ||
      data.savings ||
      data.advanceRepayment ||
      data.otherDeductions
    );

    const adjustmentDetails = hasManualAdjustments
      ? {
          payeOverride: data.paye !== undefined,
          nssfOverride: data.nssf !== undefined,
          whtOverride: data.wht !== undefined,
          savingsOverride: data.savings !== undefined,
          advanceRepaymentOverride: data.advanceRepayment !== undefined,
          otherDeductionsOverride: data.otherDeductions !== undefined,
          deductionDetails: deductionDetails, // Store breakdown of other deductions
        }
      : deductionDetails
      ? { deductionDetails: deductionDetails } // Store deduction breakdown even without manual adjustments
      : Prisma.JsonNull;

    // Recalculate net pay with all deductions included (including personal savings)
    const totalDeductions =
      calculation.nssf +
      calculation.paye +
      wht +
      personalSavings +
      advanceRepayment +
      otherDeductions;
    const finalNetPay = calculation.grossSalary - totalDeductions;

    // Create record with draft status by default
    const payrollRecord = await prisma.payrollRecord.create({
      data: {
        employeeId: data.employeeId,
        companyId: data.companyId,
        period: data.period,
        payDate: data.payDate,
        grossSalary: new Prisma.Decimal(calculation.grossSalary),
        netPay: new Prisma.Decimal(finalNetPay),
        nssf: new Prisma.Decimal(calculation.nssf),
        paye: new Prisma.Decimal(data.paye ?? calculation.paye),
        wht: new Prisma.Decimal(wht),
        savings: new Prisma.Decimal(personalSavings),
        advanceRepayment: new Prisma.Decimal(advanceRepayment),
        otherDeductions: new Prisma.Decimal(otherDeductions),
        expenseFunction: calculation.expenseFunction,
        glPeriod: data.period, // For GL reconciliation
        // Status workflow - start as draft
        status: 'draft',
        // Historical accuracy fields
        employeeSnapshot: employeeSnapshot,
        calculationVersion: '1.0',
        taxRatesSnapshot: taxRatesSnapshot,
        hasManualAdjustments: hasManualAdjustments,
        adjustmentDetails: adjustmentDetails,
      },
    });

    // NOTE: Advance repayments are NOT recorded here in draft status
    // They are only recorded when payroll is approved (see PayrollStatusService.approve)
    // This allows editing advances while payroll is in draft

    return payrollRecord;
  }

  /**
   * Bulk import payroll records for a period
   */
  async bulkImportPayroll(
    companyId: string,
    period: string,
    payDate: Date,
    records: BulkPayrollImport[]
  ): Promise<{
    success: number;
    failed: number;
    errors: Array<{ employeeId: string; error: string }>;
  }> {
    let success = 0;
    let failed = 0;
    const errors: Array<{ employeeId: string; error: string }> = [];

    for (const record of records) {
      try {
        // Find employee by employeeId
        const employee = await prisma.employee.findFirst({
          where: {
            employeeId: record.employeeId,
            companyId,
          },
        });

        if (!employee) {
          throw new Error(`Employee ${record.employeeId} not found in company`);
        }

        // Create record with employee's database ID
        const { employeeId: _, ...recordData } = record; // Remove employeeId from record
        await this.createPayrollRecord({
          employeeId: employee.id,
          companyId,
          period,
          payDate,
          ...recordData,
        });

        success++;
      } catch (error) {
        failed++;
        errors.push({
          employeeId: record.employeeId,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }

    return { success, failed, errors };
  }

  /**
   * Get payroll records for a period
   */
  async getPayrollByPeriod(
    companyId: string,
    period: string
  ): Promise<PayrollRecord[]> {
    return await prisma.payrollRecord.findMany({
      where: {
        companyId,
        period,
      },
      include: {
        employee: true,
      },
      orderBy: {
        employee: {
          employeeId: 'asc',
        },
      },
    });
  }

  /**
   * Get payroll records for a period with pagination
   */
  async getPayrollByPeriodPaginated(
    companyId: string,
    period: string,
    page: number = 1,
    pageSize: number = 50,
    status?: string
  ): Promise<{
    records: PayrollRecord[];
    pagination: {
      page: number;
      pageSize: number;
      total: number;
      totalPages: number;
    };
  }> {
    const where: any = {
      companyId,
      period,
    };

    // Add status filter if provided
    if (status && status !== 'all') {
      where.status = status;
    }

    // Get total count for pagination
    const total = await prisma.payrollRecord.count({ where });

    // Get paginated records
    const records = await prisma.payrollRecord.findMany({
      where,
      include: {
        employee: true,
      },
      orderBy: {
        employee: {
          employeeId: 'asc',
        },
      },
      skip: (page - 1) * pageSize,
      take: pageSize,
    });

    return {
      records,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    };
  }

  /**
   * Get payroll record for specific employee and period
   */
  async getEmployeePayroll(
    employeeId: string,
    period: string
  ): Promise<PayrollRecord | null> {
    return await prisma.payrollRecord.findUnique({
      where: {
        employeeId_period: {
          employeeId,
          period,
        },
      },
      include: {
        employee: true,
      },
    });
  }

  /**
   * Update a payroll record
   */
  async updatePayrollRecord(
    employeeId: string,
    period: string,
    data: Partial<CreatePayrollRecordData>
  ): Promise<PayrollRecord> {
    const existing = await prisma.payrollRecord.findUnique({
      where: {
        employeeId_period: {
          employeeId,
          period,
        },
      },
      include: {
        employee: true,
      },
    });

    if (!existing) {
      throw new Error(`Payroll record not found for employee ${employeeId} period ${period}`);
    }

    // Recalculate if gross salary changed
    let updateData: any = {};

    if (data.grossSalary !== undefined) {
      // Get company jurisdiction
      const company = await prisma.company.findUnique({
        where: { id: existing.companyId },
        select: { countryCode: true },
      });
      const jurisdiction = company?.countryCode || 'UG';

      const calculation = await this.calculatePayroll(
        data.grossSalary,
        existing.employee,
        jurisdiction,
        data.payDate || new Date(),
        data
      );

      const recomputed = recomputeNetPayForUpdate({
        calculation: {
          grossSalary: calculation.grossSalary,
          nssf: calculation.nssf,
          paye: data.paye ?? calculation.paye,
        },
        employmentType: existing.employee.employmentType,
        existing: {
          wht: Number(existing.wht),
          savings: Number(existing.savings),
          advanceRepayment: Number(existing.advanceRepayment),
          otherDeductions: Number(existing.otherDeductions),
        },
        overrides: {
          wht: data.wht,
          savings: data.savings,
          advanceRepayment: data.advanceRepayment,
          otherDeductions: data.otherDeductions,
          paye: data.paye,
        },
      });

      updateData = {
        grossSalary: new Prisma.Decimal(calculation.grossSalary),
        netPay: new Prisma.Decimal(recomputed.netPay),
        nssf: new Prisma.Decimal(recomputed.nssf),
        paye: new Prisma.Decimal(recomputed.paye),
      };
    }

    // Add other fields
    if (data.payDate) updateData.payDate = data.payDate;
    if (data.wht !== undefined) updateData.wht = new Prisma.Decimal(data.wht);
    if (data.savings !== undefined) updateData.savings = new Prisma.Decimal(data.savings);
    if (data.advanceRepayment !== undefined)
      updateData.advanceRepayment = new Prisma.Decimal(data.advanceRepayment);
    if (data.otherDeductions !== undefined)
      updateData.otherDeductions = new Prisma.Decimal(data.otherDeductions);

    return await prisma.payrollRecord.update({
      where: {
        employeeId_period: {
          employeeId,
          period,
        },
      },
      data: updateData,
    });
  }

  /**
   * Delete a payroll record
   */
  /**
   * Delete payroll record (DEPRECATED - use PayrollStatusService.deleteDraft instead)
   * This method enforces status checks to prevent deletion of processed records
   */
  async deletePayrollRecord(employeeId: string, period: string): Promise<void> {
    // Find the record first to check status
    const record = await prisma.payrollRecord.findUnique({
      where: {
        employeeId_period: {
          employeeId,
          period,
        },
      },
    });

    if (!record) {
      throw new Error('Payroll record not found');
    }

    // Only allow deletion of draft records
    if (record.status !== 'draft') {
      throw new Error(
        `Cannot delete payroll record with status '${record.status}'. Only draft records can be deleted. Use reversal for processed/approved/paid records.`
      );
    }

    await prisma.payrollRecord.delete({
      where: {
        employeeId_period: {
          employeeId,
          period,
        },
      },
    });
  }

  /**
   * Get payroll summary for a period
   */
  async getPayrollSummary(companyId: string, period: string): Promise<{
    period: string;
    employeeCount: number;
    totalGrossSalary: number;
    totalNSSF: number;
    totalPAYE: number;
    totalWHT: number;
    totalOtherDeductions: number;
    totalNetPay: number;
    byFunction: Array<{
      function: string;
      employeeCount: number;
      totalGross: number;
      totalNet: number;
    }>;
    byEmploymentType: Array<{
      type: string;
      employeeCount: number;
      totalGross: number;
    }>;
  }> {
    const records = await this.getPayrollByPeriod(companyId, period);

    // Overall totals
    const totalGrossSalary = records.reduce((sum, r) => sum + Number(r.grossSalary), 0);
    const totalNSSF = records.reduce((sum, r) => sum + Number(r.nssf), 0);
    const totalPAYE = records.reduce((sum, r) => sum + Number(r.paye), 0);
    const totalWHT = records.reduce((sum, r) => sum + Number(r.wht), 0);
    const totalOtherDeductions = records.reduce(
      (sum, r) =>
        sum + Number(r.savings) + Number(r.advanceRepayment) + Number(r.otherDeductions),
      0
    );
    const totalNetPay = records.reduce((sum, r) => sum + Number(r.netPay), 0);

    // By function
    const byFunctionMap = new Map<string, { count: number; gross: number; net: number }>();
    records.forEach((record) => {
      const func = record.expenseFunction;
      if (!byFunctionMap.has(func)) {
        byFunctionMap.set(func, { count: 0, gross: 0, net: 0 });
      }
      const entry = byFunctionMap.get(func)!;
      entry.count++;
      entry.gross += Number(record.grossSalary);
      entry.net += Number(record.netPay);
    });

    const byFunction = Array.from(byFunctionMap.entries()).map(([func, data]) => ({
      function: func,
      employeeCount: data.count,
      totalGross: data.gross,
      totalNet: data.net,
    }));

    // By employment type
    const byTypeMap = new Map<string, { count: number; gross: number }>();
    records.forEach((record) => {
      const type = (record as any).employee.employmentType;
      if (!byTypeMap.has(type)) {
        byTypeMap.set(type, { count: 0, gross: 0 });
      }
      const entry = byTypeMap.get(type)!;
      entry.count++;
      entry.gross += Number(record.grossSalary);
    });

    const byEmploymentType = Array.from(byTypeMap.entries()).map(([type, data]) => ({
      type,
      employeeCount: data.count,
      totalGross: data.gross,
    }));

    return {
      period,
      employeeCount: records.length,
      totalGrossSalary,
      totalNSSF,
      totalPAYE,
      totalWHT,
      totalOtherDeductions,
      totalNetPay,
      byFunction,
      byEmploymentType,
    };
  }

  /**
   * Get employee payroll history
   */
  async getEmployeePayrollHistory(
    employeeId: string,
    limit: number = 12
  ): Promise<PayrollRecord[]> {
    return await prisma.payrollRecord.findMany({
      where: { employeeId },
      orderBy: { period: 'desc' },
      take: limit,
      include: {
        employee: true,
      },
    });
  }
  /**
   * Record advance repayments for a payroll record
   * Called when payroll is approved - locks the advances
   */
  async recordAdvanceRepayments(payrollRecordId: string): Promise<void> {
    const record = await prisma.payrollRecord.findUnique({
      where: { id: payrollRecordId },
    });

    if (!record) {
      throw new Error(`Payroll record ${payrollRecordId} not found`);
    }

    const advanceRepayment = Number(record.advanceRepayment);

    if (advanceRepayment > 0) {
      try {
        const activeAdvances = await salaryAdvanceService.getActiveAdvances(record.employeeId);

        // Distribute the total repayment across all active advances
        let remainingRepayment = advanceRepayment;
        for (const advance of activeAdvances) {
          if (remainingRepayment <= 0) break;

          const repaymentForThisAdvance = Math.min(
            remainingRepayment,
            Number(advance.monthlyRepayment)
          );

          await salaryAdvanceService.recordRepayment(advance.id, repaymentForThisAdvance);
          remainingRepayment -= repaymentForThisAdvance;
        }

        log.info({ advanceRepayment, employeeId: record.employeeId }, 'Recorded advance repayments');
      } catch (error) {
        log.error({ error }, 'Failed to record salary advance repayments');
        throw error; // Fail approval if advance recording fails
      }
    }
  }
}

export const payrollService = new PayrollService();
