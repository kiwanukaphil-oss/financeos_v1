/**
 * BankFileGenerationService
 *
 * Responsible for: Generating dual bank payment TXT files (primary bank + other banks) and locking payroll as paid
 * NOT responsible for: Payroll calculations or validation logic (delegated to PayrollService and BankFileValidationService)
 *
 * Key functions:
 *   - generateBankFiles: Creates primary + other-banks TXT files, line items, and marks records as paid (the lock point)
 *   - downloadBankFile: Returns file content with SHA256 integrity verification
 *   - getBankFiles: Lists generated bank files for a company and period
 *   - markAsUploaded: Marks a bank file as uploaded to the bank portal
 *
 * Dependencies: config/database (Prisma client), BankConfigurationService, BankFileValidationService
 *
 * Notes: Two-file architecture -- primary bank file contains primary bank salaries + ALL savings;
 *        other banks file contains only non-primary-bank salaries. Amounts are whole UGX integers.
 *        File format is comma-delimited TXT (not CSV) to preserve leading zeros in account numbers.
 *        This is the LOCK POINT -- payroll records become immutable after file generation.
 */

import prisma from '../../config/database';
import { createHash } from 'crypto';
import { BankConfigurationService } from './BankConfigurationService';
import { BankFileValidationService } from './BankFileValidationService';

export interface BankFileGenerationOptions {
  companyId: string;
  period: string;
  userId: string;
  skipValidation?: boolean; // For testing only - should NEVER be true in production
}

export interface BankFileGenerationResult {
  success: boolean;
  message: string;
  primaryBankFile?: {
    id: string;
    fileName: string;
    fileHash: string;
    recordCount: number;
    salaryRecordCount: number;
    savingsRecordCount: number;
    totalSalaryAmount: number;
    totalSavingsAmount: number;
    totalAmount: number;
  };
  otherBanksFile?: {
    id: string;
    fileName: string;
    fileHash: string;
    recordCount: number;
    salaryRecordCount: number;
    totalAmount: number;
  };
}

interface PaymentLine {
  name: string;
  accountNumber: string;
  sortCode: string;
  amount: number;
  narration: string;
}

export class BankFileGenerationService {
  /**
   * Generate dual bank files for approved payroll
   * This is the LOCK POINT - records become immutable after this
   *
   * @param options - Generation options
   * @returns Generation result with file details
   */
  static async generateBankFiles(
    options: BankFileGenerationOptions
  ): Promise<BankFileGenerationResult> {
    const { companyId, period, userId, skipValidation = false } = options;

    // 1. VALIDATION (BLOCKING) - Must pass 100%
    if (!skipValidation) {
      const validation = await BankFileValidationService.validateBeforeGeneration(
        companyId,
        period
      );

      if (!validation.isValid) {
        const errorMessage = BankFileValidationService.formatErrors(validation);
        throw new Error(errorMessage);
      }
    }

    // 2. Get company payment configuration
    const configValidation = await BankConfigurationService.validateCompanyPaymentConfig(
      companyId
    );

    if (!configValidation.isValid) {
      throw new Error(
        `Company payment configuration invalid: ${configValidation.errors.join(', ')}`
      );
    }

    const config = configValidation.config!;
    const primaryBank = config.primaryBank;

    // 3. Get approved payroll records with employee and bank details
    const payrollRecords = await prisma.payrollRecord.findMany({
      where: {
        companyId,
        period,
        status: 'approved',
      },
      include: {
        employee: {
          include: {
            bank: true,
          },
        },
      },
      orderBy: {
        employee: {
          employeeId: 'asc',
        },
      },
    });

    // 4. Get personal savings
    const personalSavings = await prisma.personalSavingsDeduction.findMany({
      where: {
        companyId,
        period,
        amount: {
          gt: 0,
        },
      },
      include: {
        employee: {
          include: {
            bank: true,
          },
        },
      },
      orderBy: {
        employee: {
          employeeId: 'asc',
        },
      },
    });

    // 5. Prepare payment lines for primary bank file (salaries + ALL savings)
    const primaryBankLines: PaymentLine[] = [];
    const primaryBankEmployeeIds: string[] = [];
    let primarySalaryTotal = 0;
    let primarySalaryCount = 0;

    // Add primary bank employees' salaries
    for (const record of payrollRecords) {
      const employee = record.employee;

      if (employee.bankId === primaryBank.id) {
        const amount = Math.round(Number(record.netPay)); // Round to whole number
        const employeeName = `${employee.firstName} ${employee.lastName}`;

        primaryBankLines.push({
          name: employeeName,
          accountNumber: employee.bankAccountNumber!,
          sortCode: primaryBank.sortCode,
          amount: amount,
          narration: `${config.salaryNarrationPrefix} ${employeeName}`,
        });

        primaryBankEmployeeIds.push(employee.id);
        primarySalaryTotal += amount;
        primarySalaryCount++;
      }
    }

    // Add ALL employees' savings to primary bank file (regardless of salary bank)
    const savingsLines: PaymentLine[] = [];
    let savingsTotal = 0;
    let savingsCount = 0;

    for (const saving of personalSavings) {
      const employee = saving.employee;
      const amount = Math.round(Number(saving.amount)); // Round to whole number
      const employeeName = `${employee.firstName} ${employee.lastName}`;

      // Format account reference (replace special characters with underscore)
      let accountRef = saving.accountReference || `701_${employee.employeeId}`;
      accountRef = accountRef.replace(/[^a-zA-Z0-9]/g, '_');

      savingsLines.push({
        name: config.investmentAccountName,
        accountNumber: config.investmentAccountNumber,
        sortCode: primaryBank.sortCode,
        amount: amount,
        narration: `${config.savingsNarrationPrefix} ${employeeName} ${accountRef}`,
      });

      savingsTotal += amount;
      savingsCount++;
    }

    primaryBankLines.push(...savingsLines);

    // 6. Prepare payment lines for other banks file (salaries only, NO savings)
    const otherBanksLines: PaymentLine[] = [];
    let otherSalaryTotal = 0;
    let otherSalaryCount = 0;

    for (const record of payrollRecords) {
      const employee = record.employee;

      if (employee.bankId !== primaryBank.id) {
        const amount = Math.round(Number(record.netPay)); // Round to whole number
        const employeeName = `${employee.firstName} ${employee.lastName}`;
        const employeeBank = employee.bank!;

        otherBanksLines.push({
          name: employeeName,
          accountNumber: employee.bankAccountNumber!,
          sortCode: employeeBank.sortCode,
          amount: amount,
          narration: `${config.salaryNarrationPrefix} ${employeeName}`,
        });

        otherSalaryTotal += amount;
        otherSalaryCount++;
      }
    }

    // 7. Generate TXT file contents
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -16);

    const primaryBankFileName = `${primaryBank.bankName.replace(/\s+/g, '_')}_${period}_${timestamp}.txt`;
    const primaryBankContent = this.generateTXTContent(primaryBankLines);
    const primaryBankHash = this.calculateHash(primaryBankContent);

    let otherBanksFileName: string | null = null;
    let otherBanksContent: string | null = null;
    let otherBanksHash: string | null = null;

    if (otherBanksLines.length > 0) {
      otherBanksFileName = `Other_Banks_${period}_${timestamp}.txt`;
      otherBanksContent = this.generateTXTContent(otherBanksLines);
      otherBanksHash = this.calculateHash(otherBanksContent);
    }

    // 8. Create bank file records and line items in a transaction
    const result = await prisma.$transaction(async (tx) => {
      // 8.1. Create primary bank file
      const primaryBankFile = await tx.bankFile.create({
        data: {
          companyId,
          period,
          fileName: primaryBankFileName,
          fileType: 'primary_bank',
          fileHash: primaryBankHash,
          fileContent: primaryBankContent,
          paymentMethod: 'bank_transfer',
          bankName: primaryBank.bankName,
          bankId: primaryBank.id,
          recordCount: primaryBankLines.length,
          salaryRecordCount: primarySalaryCount,
          savingsRecordCount: savingsCount,
          totalSalaryAmount: primarySalaryTotal,
          totalSavingsAmount: savingsTotal,
          totalAmount: primarySalaryTotal + savingsTotal,
          generatedBy: userId,
          processingStatus: 'pending',
        },
      });

      // 8.2. Create line items for primary bank file
      const primaryLineItems = primaryBankLines.map((line, index) => {
        const isSavings = index >= primarySalaryCount;
        const payrollRecordId = isSavings
          ? null
          : payrollRecords.find(
              (r) =>
                r.employee.bankAccountNumber === line.accountNumber &&
                r.employee.bankId === primaryBank.id
            )?.id;

        const employeeId = isSavings
          ? personalSavings[index - primarySalaryCount]?.employeeId
          : payrollRecords.find(
              (r) =>
                r.employee.bankAccountNumber === line.accountNumber &&
                r.employee.bankId === primaryBank.id
            )?.employeeId;

        return {
          bankFileId: primaryBankFile.id,
          lineNumber: index + 1,
          paymentType: isSavings ? 'savings' : 'salary',
          employeeId,
          payrollRecordId,
          recipientName: line.name,
          accountNumber: line.accountNumber,
          sortCode: line.sortCode,
          amount: line.amount,
          narration: line.narration,
          accountReference: isSavings
            ? line.narration.split(' ').pop() || null
            : null,
        };
      });

      await tx.bankFileLineItem.createMany({
        data: primaryLineItems,
      });

      // 8.3. Create other banks file (if applicable)
      let otherBanksFile = null;
      if (otherBanksLines.length > 0 && otherBanksContent && otherBanksHash && otherBanksFileName) {
        otherBanksFile = await tx.bankFile.create({
          data: {
            companyId,
            period,
            fileName: otherBanksFileName,
            fileType: 'other_banks',
            fileHash: otherBanksHash,
            fileContent: otherBanksContent,
            paymentMethod: 'bank_transfer',
            bankName: 'Multiple Banks',
            recordCount: otherBanksLines.length,
            salaryRecordCount: otherSalaryCount,
            savingsRecordCount: 0,
            totalSalaryAmount: otherSalaryTotal,
            totalSavingsAmount: 0,
            totalAmount: otherSalaryTotal,
            generatedBy: userId,
            processingStatus: 'pending',
          },
        });

        // 8.4. Create line items for other banks file
        const otherLineItems = otherBanksLines.map((line, index) => {
          const payrollRecord = payrollRecords.find(
            (r) =>
              r.employee.bankAccountNumber === line.accountNumber &&
              r.employee.bankId !== primaryBank.id
          );

          return {
            bankFileId: otherBanksFile!.id,
            lineNumber: index + 1,
            paymentType: 'salary',
            employeeId: payrollRecord?.employeeId,
            payrollRecordId: payrollRecord?.id,
            recipientName: line.name,
            accountNumber: line.accountNumber,
            sortCode: line.sortCode,
            amount: line.amount,
            narration: line.narration,
            accountReference: null,
          };
        });

        await tx.bankFileLineItem.createMany({
          data: otherLineItems,
        });
      }

      // 8.5. Mark payroll records as PAID (THE LOCK POINT)
      await tx.payrollRecord.updateMany({
        where: {
          companyId,
          period,
          status: 'approved',
        },
        data: {
          status: 'paid',
          paidAt: new Date(),
          paymentMethod: 'bank_transfer',
          paymentReference: primaryBankFileName,
        },
      });

      return {
        primaryBankFile,
        otherBanksFile,
      };
    });

    // 9. Return success result
    return {
      success: true,
      message: `Bank files generated successfully. ${payrollRecords.length} payroll records marked as PAID and LOCKED.`,
      primaryBankFile: {
        id: result.primaryBankFile.id,
        fileName: result.primaryBankFile.fileName,
        fileHash: result.primaryBankFile.fileHash,
        recordCount: result.primaryBankFile.recordCount,
        salaryRecordCount: result.primaryBankFile.salaryRecordCount,
        savingsRecordCount: result.primaryBankFile.savingsRecordCount,
        totalSalaryAmount: Number(result.primaryBankFile.totalSalaryAmount),
        totalSavingsAmount: Number(result.primaryBankFile.totalSavingsAmount),
        totalAmount: Number(result.primaryBankFile.totalAmount),
      },
      otherBanksFile: result.otherBanksFile
        ? {
            id: result.otherBanksFile.id,
            fileName: result.otherBanksFile.fileName,
            fileHash: result.otherBanksFile.fileHash,
            recordCount: result.otherBanksFile.recordCount,
            salaryRecordCount: result.otherBanksFile.salaryRecordCount,
            totalAmount: Number(result.otherBanksFile.totalAmount),
          }
        : undefined,
    };
  }

  /**
   * Generate TXT content from payment lines
   * Format: Name,Account Number,Sort Code,Amount,Narration
   * Saved as .txt to preserve leading zeros in account numbers
   *
   * @param lines - Payment lines
   * @returns TXT content as string (comma-delimited)
   */
  private static generateTXTContent(lines: PaymentLine[]): string {
    const txtLines: string[] = [];

    // NO HEADER - Bank format does not include header row
    // Format each line as comma-delimited text
    // Using .txt extension preserves leading zeros in account numbers
    for (const line of lines) {
      txtLines.push(
        `${line.name},${line.accountNumber},${line.sortCode},${line.amount},${line.narration}`
      );
    }

    return txtLines.join('\n');
  }

  /**
   * Calculate SHA256 hash of file content
   * Used for integrity verification
   *
   * @param content - File content
   * @returns SHA256 hash
   */
  private static calculateHash(content: string): string {
    return createHash('sha256').update(content).digest('hex');
  }

  /**
   * Download bank file content
   *
   * @param fileId - Bank file ID
   * @returns File content with metadata
   */
  static async downloadBankFile(fileId: string) {
    const bankFile = await prisma.bankFile.findUnique({
      where: { id: fileId },
      include: {
        bank: true,
        company: {
          select: {
            name: true,
          },
        },
      },
    });

    if (!bankFile) {
      throw new Error('Bank file not found');
    }

    // Verify hash integrity
    const calculatedHash = this.calculateHash(bankFile.fileContent);
    if (calculatedHash !== bankFile.fileHash) {
      throw new Error(
        'CRITICAL ERROR: Bank file hash mismatch. File may have been corrupted or tampered with. DO NOT USE THIS FILE.'
      );
    }

    return {
      fileName: bankFile.fileName,
      content: bankFile.fileContent,
      hash: bankFile.fileHash,
      fileType: bankFile.fileType,
      generatedAt: bankFile.generatedAt,
      recordCount: bankFile.recordCount,
      salaryRecordCount: bankFile.salaryRecordCount,
      savingsRecordCount: bankFile.savingsRecordCount,
      totalSalaryAmount: Number(bankFile.totalSalaryAmount),
      totalSavingsAmount: Number(bankFile.totalSavingsAmount),
      totalAmount: Number(bankFile.totalAmount),
      bankName: bankFile.bankName,
    };
  }

  /**
   * Get bank files for a company and period
   *
   * @param companyId - Company ID
   * @param period - Period (optional)
   * @returns List of bank files
   */
  static async getBankFiles(companyId: string, period?: string) {
    const where: any = {
      companyId,
    };

    if (period) {
      where.period = period;
    }

    const bankFiles = await prisma.bankFile.findMany({
      where,
      include: {
        bank: {
          select: {
            bankName: true,
            sortCode: true,
          },
        },
      },
      orderBy: {
        generatedAt: 'desc',
      },
    });

    return bankFiles.map((file) => ({
      id: file.id,
      fileName: file.fileName,
      fileType: file.fileType,
      period: file.period,
      bankName: file.bankName,
      recordCount: file.recordCount,
      salaryRecordCount: file.salaryRecordCount,
      savingsRecordCount: file.savingsRecordCount,
      totalAmount: Number(file.totalAmount),
      totalSalaryAmount: Number(file.totalSalaryAmount),
      totalSavingsAmount: Number(file.totalSavingsAmount),
      generatedAt: file.generatedAt,
      uploadedToBank: file.uploadedToBank,
      processingStatus: file.processingStatus,
    }));
  }

  /**
   * Mark bank file as uploaded to bank
   *
   * @param fileId - Bank file ID
   * @param userId - User performing the action
   * @returns Updated bank file
   */
  static async markAsUploaded(fileId: string, userId: string) {
    const bankFile = await prisma.bankFile.update({
      where: { id: fileId },
      data: {
        uploadedToBank: true,
        uploadedAt: new Date(),
        uploadedBy: userId,
        processingStatus: 'uploaded',
      },
    });

    return {
      success: true,
      message: 'Bank file marked as uploaded to bank',
      bankFile,
    };
  }
}

export const bankFileGenerationService = new BankFileGenerationService();
