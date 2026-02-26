/**
 * BankFileService
 *
 * Responsible for: Generating bank payment files (TXT format) and marking payroll records as paid (the lock point)
 * NOT responsible for: Payroll calculations or status workflow logic (delegated to PayrollService and PayrollStatusService)
 *
 * Key functions:
 *   - generateBankFile: Creates a bank transfer or mobile money file from approved records and locks them as paid
 *   - getBankFiles: Lists all bank files for a company, optionally filtered by period
 *   - downloadBankFile: Returns file content with SHA256 integrity verification
 *   - markAsUploaded: Marks a bank file as uploaded to the bank portal
 *   - updateProcessingStatus: Updates the processing status of a bank file (pending/uploaded/processed/failed)
 *
 * Dependencies: config/database (Prisma client), PayrollStatusService
 *
 * Notes: This is the LEGACY bank file service. For the dual-file architecture (primary bank + other banks),
 *        use BankFileGenerationService instead. Bank file generation is the commitment/lock point --
 *        records become immutable after this step.
 */

import prisma from '../../config/database';
import { createHash } from 'crypto';
import { PayrollStatusService } from './PayrollStatusService';

export interface BankFileOptions {
  companyId: string;
  period: string;
  paymentMethod: 'bank_transfer' | 'mobile_money';
  bankName?: string;
  userId: string;
  payDate?: Date;
}

export interface EmployeePaymentRecord {
  employeeId: string;
  employeeName: string;
  accountNumber: string;
  accountName: string;
  amount: number;
  bankName?: string;
  branchCode?: string;
  mobileNumber?: string;
}

export class BankFileService {
  /**
   * Generate bank file for approved payroll records
   * This automatically marks records as PAID (the lock point)
   *
   * @param options - Bank file generation options
   * @returns Bank file record with content
   */
  static async generateBankFile(options: BankFileOptions) {
    const { companyId, period, paymentMethod, bankName, userId, payDate } = options;

    // 1. Get all approved records for this period
    const approvedRecords = await prisma.payrollRecord.findMany({
      where: {
        companyId: companyId,
        period: period,
        status: 'approved',
      },
      include: {
        employee: true,
      },
      orderBy: {
        employeeId: 'asc',
      },
    });

    if (approvedRecords.length === 0) {
      throw new Error(
        'No approved payroll records found for this period. Records must be approved before generating bank file.'
      );
    }

    // 2. Validate payment details
    const validationErrors: string[] = [];
    approvedRecords.forEach((record) => {
      if (paymentMethod === 'bank_transfer') {
        if (!record.employee.bankAccountNumber) {
          validationErrors.push(
            `Employee ${record.employee.firstName} ${record.employee.lastName} (${record.employee.employeeId}) missing bank account number`
          );
        }
        if (!record.employee.bankAccountName) {
          validationErrors.push(
            `Employee ${record.employee.firstName} ${record.employee.lastName} (${record.employee.employeeId}) missing bank account name`
          );
        }
      } else if (paymentMethod === 'mobile_money') {
        if (!record.employee.mobileMoneyNumber) {
          validationErrors.push(
            `Employee ${record.employee.firstName} ${record.employee.lastName} (${record.employee.employeeId}) missing mobile money number`
          );
        }
        if (!record.employee.mobileMoneyName) {
          validationErrors.push(
            `Employee ${record.employee.firstName} ${record.employee.lastName} (${record.employee.employeeId}) missing mobile money name`
          );
        }
      }
    });

    if (validationErrors.length > 0) {
      throw new Error(
        `Cannot generate bank file due to missing payment details:\n${validationErrors.join('\n')}`
      );
    }

    // 3. Generate bank file content
    const fileContent = this.generateFileContent(
      approvedRecords,
      paymentMethod,
      period
    );

    // 4. Calculate hash for integrity verification
    const fileHash = this.calculateHash(fileContent);

    // 5. Calculate totals
    const totalAmount = approvedRecords.reduce(
      (sum, record) => sum + Number(record.netPay),
      0
    );

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
    const fileName = `payroll_${period}_${paymentMethod}_${timestamp}.txt`;

    // 6. Use transaction to create bank file and mark records as paid
    const result = await prisma.$transaction(async (tx) => {
      // Create bank file record
      const bankFile = await tx.bankFile.create({
        data: {
          companyId: companyId,
          period: period,
          fileName: fileName,
          fileHash: fileHash,
          fileContent: fileContent,
          paymentMethod: paymentMethod,
          bankName: bankName,
          recordCount: approvedRecords.length,
          totalAmount: totalAmount,
          generatedBy: userId,
        },
      });

      // Mark all records as PAID (THE LOCK POINT)
      const payrollUpdates = approvedRecords.map((record) =>
        PayrollStatusService.markAsPaid(
          record.id,
          userId,
          fileName,
          fileHash,
          paymentMethod,
          payDate
        )
      );

      await Promise.all(payrollUpdates);

      return bankFile;
    });

    return {
      success: true,
      message: `Bank file generated successfully. ${approvedRecords.length} payroll records marked as PAID and LOCKED.`,
      bankFile: result,
      recordCount: approvedRecords.length,
      totalAmount: totalAmount,
    };
  }

  /**
   * Generate bank file content based on payment method
   *
   * @param records - Approved payroll records
   * @param paymentMethod - Payment method
   * @param period - Period
   * @returns Bank file content as string
   */
  private static generateFileContent(
    records: any[],
    paymentMethod: string,
    period: string
  ): string {
    if (paymentMethod === 'bank_transfer') {
      return this.generateBankTransferFile(records, period);
    } else if (paymentMethod === 'mobile_money') {
      return this.generateMobileMoneyFile(records, period);
    } else {
      throw new Error(`Unsupported payment method: ${paymentMethod}`);
    }
  }

  /**
   * Generate bank transfer file format
   * Format: Account Number, Account Name, Amount, Bank Name, Branch
   */
  private static generateBankTransferFile(records: any[], period: string): string {
    const lines: string[] = [];

    // Header
    lines.push(`PAYROLL BANK TRANSFER FILE`);
    lines.push(`Period: ${period}`);
    lines.push(`Generated: ${new Date().toISOString()}`);
    lines.push(`Total Records: ${records.length}`);
    lines.push(`Total Amount: ${records.reduce((sum, r) => sum + Number(r.netPay), 0).toFixed(2)}`);
    lines.push('');
    lines.push('ACCOUNT_NUMBER\tACCOUNT_NAME\tAMOUNT\tBANK_NAME\tBRANCH\tEMPLOYEE_ID\tREFERENCE');
    lines.push('-'.repeat(120));

    // Data rows
    records.forEach((record) => {
      const amount = Number(record.netPay).toFixed(2);
      const reference = `PAY-${period}-${record.employee.employeeId}`;

      lines.push(
        [
          record.employee.bankAccountNumber,
          record.employee.bankAccountName,
          amount,
          record.employee.bankName || 'N/A',
          record.employee.bankBranch || 'N/A',
          record.employee.employeeId,
          reference,
        ].join('\t')
      );
    });

    // Footer
    lines.push('-'.repeat(120));
    lines.push(`Total: ${records.reduce((sum, r) => sum + Number(r.netPay), 0).toFixed(2)}`);

    return lines.join('\n');
  }

  /**
   * Generate mobile money file format
   * Format: Mobile Number, Name, Amount, Reference
   */
  private static generateMobileMoneyFile(records: any[], period: string): string {
    const lines: string[] = [];

    // Header
    lines.push(`PAYROLL MOBILE MONEY FILE`);
    lines.push(`Period: ${period}`);
    lines.push(`Generated: ${new Date().toISOString()}`);
    lines.push(`Total Records: ${records.length}`);
    lines.push(`Total Amount: ${records.reduce((sum, r) => sum + Number(r.netPay), 0).toFixed(2)}`);
    lines.push('');
    lines.push('MOBILE_NUMBER\tACCOUNT_NAME\tAMOUNT\tEMPLOYEE_ID\tREFERENCE');
    lines.push('-'.repeat(100));

    // Data rows
    records.forEach((record) => {
      const amount = Number(record.netPay).toFixed(2);
      const reference = `PAY-${period}-${record.employee.employeeId}`;

      lines.push(
        [
          record.employee.mobileMoneyNumber,
          record.employee.mobileMoneyName,
          amount,
          record.employee.employeeId,
          reference,
        ].join('\t')
      );
    });

    // Footer
    lines.push('-'.repeat(100));
    lines.push(`Total: ${records.reduce((sum, r) => sum + Number(r.netPay), 0).toFixed(2)}`);

    return lines.join('\n');
  }

  /**
   * Calculate SHA256 hash of file content
   * Used for integrity verification
   */
  private static calculateHash(content: string): string {
    return createHash('sha256').update(content).digest('hex');
  }

  /**
   * Get bank file by ID
   *
   * @param fileId - Bank file ID
   * @returns Bank file record
   */
  static async getBankFile(fileId: string) {
    const bankFile = await prisma.bankFile.findUnique({
      where: { id: fileId },
      include: {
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

    return bankFile;
  }

  /**
   * Get all bank files for a company
   *
   * @param companyId - Company ID
   * @param period - Period (optional)
   * @returns List of bank files
   */
  static async getBankFiles(companyId: string, period?: string) {
    const where: any = {
      companyId: companyId,
    };

    if (period) {
      where.period = period;
    }

    const bankFiles = await prisma.bankFile.findMany({
      where,
      orderBy: {
        generatedAt: 'desc',
      },
    });

    return bankFiles;
  }

  /**
   * Download bank file content
   *
   * @param fileId - Bank file ID
   * @returns File content with metadata
   */
  static async downloadBankFile(fileId: string) {
    const bankFile = await this.getBankFile(fileId);

    // Verify hash integrity
    const calculatedHash = this.calculateHash(bankFile.fileContent);
    if (calculatedHash !== bankFile.fileHash) {
      throw new Error(
        'INTEGRITY ERROR: Bank file hash mismatch. File may have been corrupted or tampered with.'
      );
    }

    return {
      fileName: bankFile.fileName,
      content: bankFile.fileContent,
      hash: bankFile.fileHash,
      generatedAt: bankFile.generatedAt,
      recordCount: bankFile.recordCount,
      totalAmount: bankFile.totalAmount,
    };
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
        processingStatus: 'uploaded',
      },
    });

    return {
      success: true,
      message: 'Bank file marked as uploaded to bank',
      bankFile,
    };
  }

  /**
   * Update bank file processing status
   *
   * @param fileId - Bank file ID
   * @param status - New status (pending, uploaded, processed, failed)
   * @returns Updated bank file
   */
  static async updateProcessingStatus(
    fileId: string,
    status: 'pending' | 'uploaded' | 'processed' | 'failed'
  ) {
    const bankFile = await prisma.bankFile.update({
      where: { id: fileId },
      data: {
        processingStatus: status,
      },
    });

    return {
      success: true,
      message: `Bank file processing status updated to: ${status}`,
      bankFile,
    };
  }
}

export const bankFileService = new BankFileService();
