// services/payroll/PayrollReconciliationService.ts
/**
 * Payroll to GL Reconciliation Service
 *
 * THE KEY VALUE FEATURE
 * Reconciles payroll records against GL payroll expense accounts
 * Calculates function-based allocation for investor reporting
 * Ensures payroll integrity and compliance
 */

import { PrismaClient, Prisma } from '@prisma/client';

const prisma = new PrismaClient();

export interface ReconciliationResult {
  companyId: string;
  period: string;
  glTotal: number;
  payrollTotal: number;
  variance: number;
  variancePercent: number;
  isReconciled: boolean;
  allocation: {
    rd: number;
    sm: number;
    ga: number;
    total: number;
  };
  details: {
    glAccountsUsed: string[];
    payrollRecordCount: number;
    employeeCount: number;
  };
}

export interface PayrollGLClassificationRecord {
  id: string;
  companyId: string;
  period: string;
  totalPayrollExpense: number;
  payrollAccountCode: string;
  rdAllocation: number;
  smAllocation: number;
  gaAllocation: number;
  totalClassified: number;
  variance: number;
  status: string;
  createdAt: Date;
}

export class PayrollReconciliationService {
  /**
   * Main reconciliation: Reconcile payroll records to GL
   *
   * This is the core function that validates payroll vs GL and calculates
   * function-based allocation
   */
  async reconcilePayrollToGL(
    companyId: string,
    period: string,
    payrollAccountCode?: string
  ): Promise<ReconciliationResult> {
    console.log(`🔄 Starting payroll reconciliation for ${companyId} period ${period}`);

    // Step 1: Get GL payroll total
    const glResult = await this.getGLPayrollTotal(companyId, period, payrollAccountCode);

    // Step 2: Get payroll system total
    const payrollTotal = await this.getPayrollTotal(companyId, period);

    // Step 3: Get function allocation from employees
    const allocation = await this.calculateFunctionAllocation(companyId, period);

    // Step 4: Calculate variance
    const variance = glResult.total - payrollTotal;
    const variancePercent = glResult.total > 0 ? (variance / glResult.total) * 100 : 0;
    const isReconciled = Math.abs(variance) < 1; // Within 1 UGX tolerance

    // Step 5: Get details
    const payrollRecords = await prisma.payrollRecord.findMany({
      where: { companyId, period },
      include: { employee: true },
    });

    const uniqueEmployees = new Set(payrollRecords.map((r) => r.employeeId)).size;

    // Step 6: Save to PayrollGLClassification
    await this.savePayrollGLClassification({
      companyId,
      period,
      totalPayrollExpense: glResult.total,
      payrollAccountCode: payrollAccountCode || glResult.accountsUsed[0] || '5000',
      rdAllocation: allocation.rd,
      smAllocation: allocation.sm,
      gaAllocation: allocation.ga,
      totalClassified: allocation.total,
      variance,
      status: isReconciled ? 'active' : 'under_review',
    });

    console.log(`✅ Reconciliation complete: ${isReconciled ? 'MATCHED' : 'VARIANCE DETECTED'}`);
    console.log(`   GL Total: ${glResult.total.toFixed(2)}`);
    console.log(`   Payroll Total: ${payrollTotal.toFixed(2)}`);
    console.log(`   Variance: ${variance.toFixed(2)} (${variancePercent.toFixed(2)}%)`);

    return {
      companyId,
      period,
      glTotal: glResult.total,
      payrollTotal,
      variance,
      variancePercent,
      isReconciled,
      allocation,
      details: {
        glAccountsUsed: glResult.accountsUsed,
        payrollRecordCount: payrollRecords.length,
        employeeCount: uniqueEmployees,
      },
    };
  }

  /**
   * Get GL payroll expense total for period
   */
  private async getGLPayrollTotal(
    companyId: string,
    period: string,
    payrollAccountCode?: string
  ): Promise<{ total: number; accountsUsed: string[] }> {
    // Query TransactionLine where:
    // - account is a payroll expense account
    // - transaction.period = period
    // - transaction.companyId = companyId

    const where: any = {
      transaction: {
        companyId,
        period,
      },
      account: {
        accountType: {
          contains: 'Expense',
          mode: 'insensitive',
        },
      },
    };

    if (payrollAccountCode) {
      // Use specific account
      where.account.accountCode = payrollAccountCode;
    } else {
      // Auto-detect payroll accounts (5000-5099 range or name contains 'payroll')
      where.OR = [
        {
          account: {
            accountCode: {
              gte: '5000',
              lt: '5100',
            },
          },
        },
        {
          account: {
            accountName: {
              contains: 'payroll',
              mode: 'insensitive',
            },
          },
        },
        {
          account: {
            accountName: {
              contains: 'salary',
              mode: 'insensitive',
            },
          },
        },
        {
          account: {
            accountName: {
              contains: 'wages',
              mode: 'insensitive',
            },
          },
        },
      ];
    }

    const result = await prisma.transactionLine.findMany({
      where,
      include: {
        account: true,
      },
    });

    const total = result.reduce((sum, line) => {
      return sum + Number(line.debitAmountFunctional);
    }, 0);

    const accountsUsed = [
      ...new Set(result.map((line) => line.account.accountCode)),
    ];

    console.log(
      `   📊 GL Payroll: ${total.toFixed(2)} from accounts: ${accountsUsed.join(', ')}`
    );

    return { total, accountsUsed };
  }

  /**
   * Get payroll records total
   */
  private async getPayrollTotal(companyId: string, period: string): Promise<number> {
    const result = await prisma.payrollRecord.aggregate({
      where: { companyId, period },
      _sum: { grossSalary: true },
    });

    const total = Number(result._sum.grossSalary || 0);
    console.log(`   📊 Payroll System: ${total.toFixed(2)}`);
    return total;
  }

  /**
   * Calculate function-based allocation (R&D, S&M, G&A)
   */
  private async calculateFunctionAllocation(
    companyId: string,
    period: string
  ): Promise<{
    rd: number;
    sm: number;
    ga: number;
    total: number;
  }> {
    const records = await prisma.payrollRecord.findMany({
      where: { companyId, period },
      include: { employee: true },
    });

    let rd = 0;
    let sm = 0;
    let ga = 0;

    for (const record of records) {
      const salary = Number(record.grossSalary);
      switch (record.employee.expenseClassification) {
        case 'R&D':
          rd += salary;
          break;
        case 'S&M':
          sm += salary;
          break;
        case 'G&A':
          ga += salary;
          break;
      }
    }

    const total = rd + sm + ga;

    console.log(`   📊 Function Allocation:`);
    console.log(`      R&D: ${rd.toFixed(2)} (${total > 0 ? ((rd / total) * 100).toFixed(1) : 0}%)`);
    console.log(`      S&M: ${sm.toFixed(2)} (${total > 0 ? ((sm / total) * 100).toFixed(1) : 0}%)`);
    console.log(`      G&A: ${ga.toFixed(2)} (${total > 0 ? ((ga / total) * 100).toFixed(1) : 0}%)`);

    return { rd, sm, ga, total };
  }

  /**
   * Save reconciliation to PayrollGLClassification table
   */
  private async savePayrollGLClassification(data: {
    companyId: string;
    period: string;
    totalPayrollExpense: number;
    payrollAccountCode: string;
    rdAllocation: number;
    smAllocation: number;
    gaAllocation: number;
    totalClassified: number;
    variance: number;
    status: string;
  }): Promise<void> {
    await prisma.payrollGLClassification.upsert({
      where: {
        companyId_period: {
          companyId: data.companyId,
          period: data.period,
        },
      },
      create: {
        companyId: data.companyId,
        period: data.period,
        totalPayrollExpense: new Prisma.Decimal(data.totalPayrollExpense),
        payrollAccountCode: data.payrollAccountCode,
        rdAllocation: new Prisma.Decimal(data.rdAllocation),
        smAllocation: new Prisma.Decimal(data.smAllocation),
        gaAllocation: new Prisma.Decimal(data.gaAllocation),
        totalClassified: new Prisma.Decimal(data.totalClassified),
        variance: new Prisma.Decimal(data.variance),
        status: data.status,
      },
      update: {
        totalPayrollExpense: new Prisma.Decimal(data.totalPayrollExpense),
        payrollAccountCode: data.payrollAccountCode,
        rdAllocation: new Prisma.Decimal(data.rdAllocation),
        smAllocation: new Prisma.Decimal(data.smAllocation),
        gaAllocation: new Prisma.Decimal(data.gaAllocation),
        totalClassified: new Prisma.Decimal(data.totalClassified),
        variance: new Prisma.Decimal(data.variance),
        status: data.status,
      },
    });
  }

  /**
   * Get reconciliation status for a period
   */
  async getReconciliationStatus(
    companyId: string,
    period: string
  ): Promise<PayrollGLClassificationRecord | null> {
    const result = await prisma.payrollGLClassification.findUnique({
      where: {
        companyId_period: {
          companyId,
          period,
        },
      },
    });

    if (!result) return null;

    return {
      id: result.id,
      companyId: result.companyId,
      period: result.period,
      totalPayrollExpense: Number(result.totalPayrollExpense),
      payrollAccountCode: result.payrollAccountCode,
      rdAllocation: Number(result.rdAllocation),
      smAllocation: Number(result.smAllocation),
      gaAllocation: Number(result.gaAllocation),
      totalClassified: Number(result.totalClassified),
      variance: Number(result.variance),
      status: result.status,
      createdAt: result.createdAt,
    };
  }

  /**
   * Get reconciliation history
   */
  async getReconciliationHistory(
    companyId: string,
    limit: number = 12
  ): Promise<PayrollGLClassificationRecord[]> {
    const results = await prisma.payrollGLClassification.findMany({
      where: { companyId },
      orderBy: { period: 'desc' },
      take: limit,
    });

    return results.map((result) => ({
      id: result.id,
      companyId: result.companyId,
      period: result.period,
      totalPayrollExpense: Number(result.totalPayrollExpense),
      payrollAccountCode: result.payrollAccountCode,
      rdAllocation: Number(result.rdAllocation),
      smAllocation: Number(result.smAllocation),
      gaAllocation: Number(result.gaAllocation),
      totalClassified: Number(result.totalClassified),
      variance: Number(result.variance),
      status: result.status,
      createdAt: result.createdAt,
    }));
  }

  /**
   * Get unreconciled periods (periods with variance)
   */
  async getUnreconciledPeriods(companyId: string): Promise<PayrollGLClassificationRecord[]> {
    const results = await prisma.payrollGLClassification.findMany({
      where: {
        companyId,
        status: 'under_review',
      },
      orderBy: { period: 'desc' },
    });

    return results.map((result) => ({
      id: result.id,
      companyId: result.companyId,
      period: result.period,
      totalPayrollExpense: Number(result.totalPayrollExpense),
      payrollAccountCode: result.payrollAccountCode,
      rdAllocation: Number(result.rdAllocation),
      smAllocation: Number(result.smAllocation),
      gaAllocation: Number(result.gaAllocation),
      totalClassified: Number(result.totalClassified),
      variance: Number(result.variance),
      status: result.status,
      createdAt: result.createdAt,
    }));
  }

  /**
   * Mark reconciliation as approved (override variance)
   */
  async approveReconciliation(
    companyId: string,
    period: string,
    approvedBy?: string
  ): Promise<void> {
    await prisma.payrollGLClassification.update({
      where: {
        companyId_period: {
          companyId,
          period,
        },
      },
      data: {
        status: 'active',
      },
    });
  }
}

export const payrollReconciliationService = new PayrollReconciliationService();
