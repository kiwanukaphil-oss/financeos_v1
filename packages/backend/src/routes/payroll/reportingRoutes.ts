/**
 * Payroll Reporting & Dashboard Routes
 *
 * Responsible for: Period status summaries, employee configuration warnings,
 *   configuration summary statistics, bank-grouped transactions report (Excel).
 * NOT responsible for: Payroll records, employee CRUD, bank files.
 *
 * Key functions:
 *   - GET /period-status-summary/:companyId: YTD period status dashboard
 *   - GET /employee-warnings/:companyId: Missing bank/tax info warnings
 *   - GET /configuration-summary/:companyId: Config completeness stats
 *   - GET /transactions-report/:period: Excel report grouped by bank
 *
 * Dependencies: config/database, xlsx, utils/validation
 */

import { Router, Request, Response } from 'express';
import { asyncHandler } from '../../middleware/errorHandler';
import prisma from '../../config/database';
import xlsx from 'xlsx';
import { isValidPeriod } from '../../utils/validation';

const router = Router();

/**
 * GET /api/payroll/period-status-summary/:companyId
 * Get payroll period status summary for all periods (YTD).
 * For each period, queries status counts, financial totals, and bank file status,
 * then derives an overall status (not_started → in_progress → approved → paid).
 */
router.get('/period-status-summary/:companyId', asyncHandler(async (req: Request, res: Response) => {
  const { companyId } = req.params;

  const payrollRecords = await prisma.payrollRecord.groupBy({
      by: ['period'],
      where: {
        companyId,
      },
      _count: {
        id: true,
      },
      orderBy: {
        period: 'desc',
      },
    });

    const periods = await Promise.all(
      payrollRecords.map(async (periodGroup) => {
        const period = periodGroup.period;

        const statusCounts = await prisma.payrollRecord.groupBy({
          by: ['status'],
          where: {
            companyId,
            period,
          },
          _count: {
            id: true,
          },
        });

        const totals = await prisma.payrollRecord.aggregate({
          where: {
            companyId,
            period,
          },
          _sum: {
            grossSalary: true,
            netPay: true,
            paye: true,
            wht: true,
          },
        });

        const bankFiles = await prisma.bankFile.count({
          where: {
            companyId,
            period,
          },
        });

        const draftCount = statusCounts.find((s) => s.status === 'draft')?._count.id || 0;
        const approvedCount = statusCounts.find((s) => s.status === 'approved')?._count.id || 0;
        const paidCount = statusCounts.find((s) => s.status === 'paid')?._count.id || 0;
        const totalEmployees = periodGroup._count.id;

        // Derive overall status from individual record statuses
        let status: 'not_started' | 'in_progress' | 'approved' | 'paid' | 'partial';
        if (paidCount === totalEmployees) {
          status = 'paid';
        } else if (paidCount > 0) {
          status = 'partial';
        } else if (approvedCount === totalEmployees) {
          status = 'approved';
        } else if (approvedCount > 0 || draftCount > 0) {
          status = 'in_progress';
        } else {
          status = 'not_started';
        }

        const totalTax = Number(totals._sum?.paye || 0) + Number(totals._sum?.wht || 0);

        return {
          period,
          totalEmployees,
          draftCount,
          approvedCount,
          paidCount,
          totalGross: Number(totals._sum?.grossSalary || 0),
          totalNet: Number(totals._sum?.netPay || 0),
          totalTax,
          status,
          bankFilesGenerated: bankFiles > 0,
          lastUpdated: new Date().toISOString(),
        };
      })
    );

  res.json({
    success: true,
    periods,
    count: periods.length,
  });
}));

/**
 * GET /api/payroll/employee-warnings/:companyId
 * Get employee configuration warnings (missing bank info, tax info, etc.).
 * Checks all active employees and flags missing critical data.
 */
router.get('/employee-warnings/:companyId', asyncHandler(async (req: Request, res: Response) => {
  const { companyId } = req.params;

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
        department: true,
        bankAccountNumber: true,
        bankId: true,
        tin: true,
        nssfNumber: true,
        contractEndDate: true,
        employmentType: true,
      },
    });

    const warnings: any[] = [];
    const now = new Date();
    const thirtyDaysFromNow = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    for (const employee of employees) {
      const issues: string[] = [];
      let severity: 'critical' | 'warning' = 'warning';

      if (!employee.bankAccountNumber || !employee.bankId) {
        issues.push('Missing bank account information');
        severity = 'critical';
      }

      if (!employee.tin) {
        issues.push('Missing TIN (Tax Identification Number)');
      }

      if (!employee.nssfNumber) {
        issues.push('Missing NSSF number');
      }

      if (
        employee.employmentType === 'contractor' &&
        employee.contractEndDate &&
        new Date(employee.contractEndDate) <= thirtyDaysFromNow
      ) {
        issues.push(
          `Contract expiring on ${new Date(employee.contractEndDate).toLocaleDateString()}`
        );
        severity = 'warning';
      }

      if (issues.length > 0) {
        warnings.push({
          employeeId: employee.id,
          employeeNumber: employee.employeeId,
          name: `${employee.firstName} ${employee.lastName}`,
          department: employee.department,
          issues,
          severity,
        });
      }
    }

    // Sort by severity (critical first) and then by name
    warnings.sort((a, b) => {
      if (a.severity === 'critical' && b.severity !== 'critical') return -1;
      if (a.severity !== 'critical' && b.severity === 'critical') return 1;
      return a.name.localeCompare(b.name);
    });

  res.json({
    success: true,
    warnings,
    count: warnings.length,
  });
}));

/**
 * GET /api/payroll/configuration-summary/:companyId
 * Get employee configuration summary statistics
 */
router.get('/configuration-summary/:companyId', asyncHandler(async (req: Request, res: Response) => {
  const { companyId } = req.params;

  const total = await prisma.employee.count({
      where: { companyId, status: 'active' },
    });

    const missingBankAccount = await prisma.employee.count({
      where: {
        companyId,
        status: 'active',
        OR: [{ bankAccountNumber: null }, { bankId: null }],
      },
    });

    const missingTaxInfo = await prisma.employee.count({
      where: {
        companyId,
        status: 'active',
        tin: null,
      },
    });

    const missingNSSF = await prisma.employee.count({
      where: {
        companyId,
        status: 'active',
        nssfNumber: null,
      },
    });

    const now = new Date();
    const thirtyDaysFromNow = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    const expiringContracts = await prisma.employee.count({
      where: {
        companyId,
        status: 'active',
        employmentType: 'contractor',
        contractEndDate: {
          lte: thirtyDaysFromNow,
          gte: now,
        },
      },
    });

    const inactive = await prisma.employee.count({
      where: { companyId, status: { not: 'active' } },
    });

  res.json({
    success: true,
    summary: {
      total,
      missingBankAccount,
      missingTaxInfo,
      missingNSSF,
      expiringContracts,
      inactive,
    },
  });
}));

/**
 * GET /api/payroll/transactions-report/:period
 * Generate bank-grouped transactions report for approved payroll.
 * Used by bank authorizers to process payments.
 * Creates a 2-tab Excel workbook: Summary (primary vs other banks) and Detailed (per bank).
 */
router.get('/transactions-report/:period', asyncHandler(async (req: Request, res: Response) => {
  const { period } = req.params;
  const { companyId } = req.query;

  if (!companyId) {
      return res.status(400).json({
        success: false,
        error: 'Company ID is required',
      });
    }

    if (!isValidPeriod(period)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid period format. Use YYYY-MM',
      });
    }

    const company = await prisma.company.findUnique({
      where: { id: companyId as string },
      select: {
        name: true,
        paymentConfig: {
          include: {
            primaryBank: true,
          },
        },
      },
    });

    if (!company) {
      return res.status(404).json({
        success: false,
        error: 'Company not found',
      });
    }

    // Get the primary savings bank name from company config
    const savingsBankName = company.paymentConfig?.primaryBank?.bankName || 'Stanbic Bank Uganda Ltd';

    const records = await prisma.payrollRecord.findMany({
      where: {
        period,
        companyId: companyId as string,
        status: 'approved',
      },
      include: {
        employee: {
          include: {
            bank: true,
          },
        },
      },
      orderBy: [
        { employee: { bank: { bankName: 'asc' } } },
        { employee: { lastName: 'asc' } },
        { employee: { firstName: 'asc' } },
      ],
    });

    if (records.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'No approved payroll records found for this period',
      });
    }

    // Group records by bank — salary payments go to employee's bank,
    // voluntary savings always go to the primary savings bank
    const bankGroups = new Map<string, any[]>();

    records.forEach((record) => {
      const bankName = record.employee.bank?.bankName || 'Unknown Bank';

      if (!bankGroups.has(bankName)) {
        bankGroups.set(bankName, []);
      }

      bankGroups.get(bankName)!.push({
        firstName: record.employee.firstName,
        lastName: record.employee.lastName,
        netPay: Number(record.netPay),
        bank: bankName,
        type: 'Salary',
      });

      if (record.savings && Number(record.savings) > 0) {
        if (!bankGroups.has(savingsBankName)) {
          bankGroups.set(savingsBankName, []);
        }

        bankGroups.get(savingsBankName)!.push({
          firstName: 'Voluntary Saving',
          lastName: `${record.employee.firstName} ${record.employee.lastName}`,
          netPay: Number(record.savings),
          bank: savingsBankName,
          type: 'Savings',
        });
      }
    });

    const workbook = xlsx.utils.book_new();

    // TAB 1: Summary View (2 Groups — Primary Bank vs Other Banks)
    const summaryData: any[][] = [];

    const primaryBankTransactions: any[] = [];
    const otherBanksTransactions: any[] = [];

    bankGroups.forEach((transactions, bankName) => {
      if (bankName === savingsBankName) {
        primaryBankTransactions.push(...transactions);
      } else {
        otherBanksTransactions.push(...transactions);
      }
    });

    summaryData.push([period]);
    summaryData.push([]);
    summaryData.push([`${company.name} Payroll Transactions ${period} - Summary`]);
    summaryData.push([]);

    if (primaryBankTransactions.length > 0) {
      const primaryTotal = primaryBankTransactions.reduce((sum, t) => sum + t.netPay, 0);

      summaryData.push(['First Name', 'Last Name', 'Net Pay', 'Bank']);

      primaryBankTransactions.forEach((transaction) => {
        summaryData.push([
          transaction.firstName,
          transaction.lastName,
          transaction.netPay,
          transaction.bank,
        ]);
      });

      summaryData.push(['Total', '', primaryTotal, '']);
      summaryData.push([]);
      summaryData.push([]);
    }

    if (otherBanksTransactions.length > 0) {
      const otherTotal = otherBanksTransactions.reduce((sum, t) => sum + t.netPay, 0);

      summaryData.push(['First Name', 'Last Name', 'Net Pay', 'Bank']);

      otherBanksTransactions.forEach((transaction) => {
        summaryData.push([
          transaction.firstName,
          transaction.lastName,
          transaction.netPay,
          transaction.bank,
        ]);
      });

      summaryData.push(['Total', '', otherTotal, '']);
    }

    const summaryWorksheet = xlsx.utils.aoa_to_sheet(summaryData);
    summaryWorksheet['!cols'] = [
      { wch: 20 }, // First Name
      { wch: 20 }, // Last Name
      { wch: 15 }, // Net Pay
      { wch: 20 }, // Bank
    ];
    xlsx.utils.book_append_sheet(workbook, summaryWorksheet, 'Summary');

    // TAB 2: Detailed View (All Individual Banks)
    const detailedData: any[][] = [];

    detailedData.push([period]);
    detailedData.push([]);
    detailedData.push([`${company.name} Payroll Transactions ${period} - Detailed`]);
    detailedData.push([]);

    const sortedBanks = Array.from(bankGroups.keys()).sort();

    sortedBanks.forEach((bankName, index) => {
      const transactions = bankGroups.get(bankName)!;
      const total = transactions.reduce((sum, t) => sum + t.netPay, 0);

      detailedData.push(['First Name', 'Last Name', 'Net Pay', 'Bank']);

      transactions.forEach((transaction) => {
        detailedData.push([
          transaction.firstName,
          transaction.lastName,
          transaction.netPay,
          transaction.bank,
        ]);
      });

      detailedData.push(['Total', '', total, '']);

      if (index < sortedBanks.length - 1) {
        detailedData.push([]);
        detailedData.push([]);
      }
    });

    const detailedWorksheet = xlsx.utils.aoa_to_sheet(detailedData);
    detailedWorksheet['!cols'] = [
      { wch: 20 }, // First Name
      { wch: 20 }, // Last Name
      { wch: 15 }, // Net Pay
      { wch: 20 }, // Bank
    ];
    xlsx.utils.book_append_sheet(workbook, detailedWorksheet, 'Detailed');

    const excelBuffer = xlsx.write(workbook, { type: 'buffer', bookType: 'xlsx' });

    const filename = `Payroll_Transactions_${company.name.replace(/[^a-zA-Z0-9]/g, '_')}_${period}.xlsx`;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', excelBuffer.length);

  res.send(excelBuffer);
}));

export default router;
