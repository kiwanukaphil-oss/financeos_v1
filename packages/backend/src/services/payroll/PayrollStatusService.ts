/**
 * PayrollStatusService
 *
 * Responsible for: Managing payroll record status transitions (draft -> processed -> approved -> paid -> reversed)
 * NOT responsible for: Payroll calculations or bank file generation (delegated to PayrollService and BankFileService)
 *
 * Key functions:
 *   - processDraft: Moves a draft record to processed status (ready for review)
 *   - approve: Approves a processed record and triggers advance repayment recording
 *   - markAsPaid: Locks a record as paid after bank file generation (immutability point)
 *   - reverse: Reverses a processed/approved record with audit trail and optional correction draft
 *   - bulkApprove: Batch-approves all processed records for a period
 *
 * Dependencies: config/database (Prisma client), PayrollService (dynamic import for advance repayments)
 *
 * Notes: Paid records are IMMUTABLE -- reversal is blocked after bank file generation.
 *        Status workflow: draft -> processed -> approved -> paid | reversed.
 *        Advance repayments are recorded at approval time, not at draft creation.
 */

import prisma from '../../config/database';
import { Prisma } from '@prisma/client';

export class PayrollStatusService {
  /**
   * Check if a payroll record can be deleted
   */
  static canDelete(status: string): boolean {
    return status === 'draft';
  }

  /**
   * Check if a payroll record can be reversed
   */
  static canReverse(status: string): boolean {
    return ['processed', 'approved'].includes(status);
  }

  /**
   * Check if a payroll record is immutable (locked)
   */
  static isImmutable(status: string): boolean {
    return ['paid', 'reversed', 'correction'].includes(status);
  }

  /**
   * Delete a draft payroll record
   * Only draft records can be deleted
   *
   * @param recordId - Payroll record ID
   * @param userId - User performing the action
   * @returns Success message
   */
  static async deleteDraft(recordId: string, userId?: string) {
    const record = await prisma.payrollRecord.findUnique({
      where: { id: recordId },
    });

    if (!record) {
      throw new Error('Payroll record not found');
    }

    if (!this.canDelete(record.status)) {
      throw new Error(
        `Cannot delete payroll record with status '${record.status}'. Only draft records can be deleted. Use reversal for processed/approved records.`
      );
    }

    await prisma.payrollRecord.delete({
      where: { id: recordId },
    });

    return {
      success: true,
      message: 'Draft payroll record deleted successfully',
      deletedId: recordId
    };
  }

  /**
   * Process (finalize) a draft payroll record
   * Marks as ready for review
   *
   * @param recordId - Payroll record ID
   * @param userId - User performing the action
   * @returns Updated payroll record
   */
  static async processDraft(recordId: string, userId?: string) {
    const record = await prisma.payrollRecord.findUnique({
      where: { id: recordId },
    });

    if (!record) {
      throw new Error('Payroll record not found');
    }

    if (record.status !== 'draft') {
      throw new Error(
        `Cannot process payroll record with status '${record.status}'. Only draft records can be processed.`
      );
    }

    const updated = await prisma.payrollRecord.update({
      where: { id: recordId },
      data: {
        status: 'processed',
        submittedForReviewAt: new Date(),
        submittedForReviewBy: userId,
        updatedAt: new Date(),
      },
    });

    return updated;
  }

  /**
   * Approve a processed payroll record
   * Marks as ready for payment
   * IMPORTANT: This is when advance repayments are recorded and advances become locked
   *
   * @param recordId - Payroll record ID
   * @param userId - User performing the action (approver)
   * @returns Updated payroll record
   */
  static async approve(recordId: string, userId: string) {
    const record = await prisma.payrollRecord.findUnique({
      where: { id: recordId },
    });

    if (!record) {
      throw new Error('Payroll record not found');
    }

    if (record.status !== 'processed') {
      throw new Error(
        `Cannot approve payroll record with status '${record.status}'. Only processed records can be approved.`
      );
    }

    // Import payrollService dynamically to avoid circular dependency
    const { payrollService } = await import('./PayrollService');

    // Record advance repayments - this locks the advances from further editing
    await payrollService.recordAdvanceRepayments(recordId);

    const updated = await prisma.payrollRecord.update({
      where: { id: recordId },
      data: {
        status: 'approved',
        approvedAt: new Date(),
        approvedBy: userId,
      },
    });

    return updated;
  }

  /**
   * Mark as paid (called automatically by BankFileService)
   * This happens when bank file is generated - THE LOCK POINT
   *
   * @param recordId - Payroll record ID
   * @param userId - User generating bank file
   * @param bankFileName - Generated bank file name
   * @param bankFileHash - SHA256 hash of bank file
   * @param paymentMethod - Payment method used
   * @param payDate - Payment date
   * @returns Updated payroll record
   */
  static async markAsPaid(
    recordId: string,
    userId: string,
    bankFileName: string,
    bankFileHash: string,
    paymentMethod: string,
    payDate?: Date
  ) {
    const record = await prisma.payrollRecord.findUnique({
      where: { id: recordId },
    });

    if (!record) {
      throw new Error('Payroll record not found');
    }

    if (record.status !== 'approved') {
      throw new Error(
        `Cannot mark as paid. Record must be in 'approved' status. Current status: '${record.status}'`
      );
    }

    const updated = await prisma.payrollRecord.update({
      where: { id: recordId },
      data: {
        status: 'paid',
        bankFileGenerated: true,
        bankFileGeneratedAt: new Date(),
        bankFileGeneratedBy: userId,
        bankFileName: bankFileName,
        bankFileHash: bankFileHash,
        paymentMethod: paymentMethod,
        paidAt: new Date(),
        paidBy: userId,
        payDate: payDate || new Date(),
      },
    });

    return updated;
  }

  /**
   * Reverse a payroll record with full audit trail
   * Creates reversal entry and optionally a correction draft
   *
   * For PAID records: Requires explicit override (contact admin)
   * For PROCESSED/APPROVED: Can be reversed normally
   *
   * @param recordId - Payroll record ID to reverse
   * @param reason - Reason for reversal (required)
   * @param userId - User performing reversal
   * @param createCorrection - Create correction draft (default: true)
   * @returns Reversal result with original and correction records
   */
  static async reverse(
    recordId: string,
    reason: string,
    userId: string,
    createCorrection: boolean = true
  ) {
    if (!reason || reason.trim().length === 0) {
      throw new Error('Reversal reason is required');
    }

    const record = await prisma.payrollRecord.findUnique({
      where: { id: recordId },
      include: { employee: true },
    });

    if (!record) {
      throw new Error('Payroll record not found');
    }

    // Paid records are IMMUTABLE - block reversal
    if (record.status === 'paid') {
      throw new Error(
        'IMMUTABLE RECORD: Cannot reverse paid payroll records. Paid records are locked after bank file generation. ' +
        'Contact system administrator for assistance with emergency corrections.'
      );
    }

    if (!this.canReverse(record.status)) {
      throw new Error(
        `Cannot reverse payroll record with status '${record.status}'. Only processed or approved records can be reversed.`
      );
    }

    // Use transaction to ensure atomicity
    const result = await prisma.$transaction(async (tx) => {
      // 1. Mark original as reversed
      const reversed = await tx.payrollRecord.update({
        where: { id: recordId },
        data: {
          status: 'reversed',
          isReversed: true,
          reversedAt: new Date(),
          reversedBy: userId,
          reversalReason: reason,
        },
      });

      // 2. Optionally create correction draft
      let correction = null;
      if (createCorrection) {
        correction = await tx.payrollRecord.create({
          data: {
            companyId: record.companyId,
            employeeId: record.employeeId,
            period: record.period,
            payDate: record.payDate,
            grossSalary: record.grossSalary,
            netPay: record.netPay,
            nssf: record.nssf,
            paye: record.paye,
            wht: record.wht,
            savings: record.savings,
            advanceRepayment: record.advanceRepayment,
            otherDeductions: record.otherDeductions,
            expenseFunction: record.expenseFunction,
            glPeriod: record.glPeriod,
            status: 'draft', // Start as draft for editing
            originalRecordId: record.id,
            processingNotes: `Correction for reversed record ${record.id}. Reason: ${reason}`,
            createdBy: userId,
          },
        });

        // Link back to correction
        await tx.payrollRecord.update({
          where: { id: recordId },
          data: { correctionRecordId: correction.id },
        });
      }

      return { reversed, correction };
    });

    return {
      success: true,
      message: `Payroll record reversed. ${createCorrection ? 'Correction draft created.' : ''}`,
      reversed: result.reversed,
      correction: result.correction,
    };
  }

  /**
   * Bulk process all draft records for a period
   * Moves all drafts to processed status
   *
   * @param companyId - Company ID
   * @param period - Period (e.g., "2025-01")
   * @param userId - User performing the action
   * @returns Count of processed records
   */
  static async bulkProcess(companyId: string, period: string, userId?: string) {
    const drafts = await prisma.payrollRecord.findMany({
      where: {
        companyId: companyId,
        period: period,
        status: 'draft',
      },
    });

    if (drafts.length === 0) {
      throw new Error('No draft payroll records found for this period');
    }

    const updated = await prisma.payrollRecord.updateMany({
      where: {
        companyId: companyId,
        period: period,
        status: 'draft',
      },
      data: {
        status: 'processed',
        submittedForReviewAt: new Date(),
        submittedForReviewBy: userId,
        updatedAt: new Date(),
      },
    });

    return {
      success: true,
      count: updated.count,
      message: `${updated.count} payroll records processed and submitted for review`,
    };
  }

  /**
   * Bulk approve all processed records for a period
   * Moves all processed to approved status
   * IMPORTANT: This is when advance repayments are recorded and advances become locked
   *
   * @param companyId - Company ID
   * @param period - Period (e.g., "2025-01")
   * @param userId - User performing the action (approver)
   * @returns Count of approved records
   */
  static async bulkApprove(companyId: string, period: string, userId: string) {
    const processed = await prisma.payrollRecord.findMany({
      where: {
        companyId: companyId,
        period: period,
        status: 'processed',
      },
    });

    if (processed.length === 0) {
      throw new Error('No processed payroll records found for this period');
    }

    // Import payrollService dynamically to avoid circular dependency
    const { payrollService } = await import('./PayrollService');

    // Record advance repayments for all records - this locks the advances
    for (const record of processed) {
      await payrollService.recordAdvanceRepayments(record.id);
    }

    const updated = await prisma.payrollRecord.updateMany({
      where: {
        companyId: companyId,
        period: period,
        status: 'processed',
      },
      data: {
        status: 'approved',
        approvedAt: new Date(),
        approvedBy: userId,
      },
    });

    return {
      success: true,
      count: updated.count,
      message: `${updated.count} payroll records approved and ready for payment`,
    };
  }

  /**
   * Get period summary with status breakdown
   * Shows counts and totals for each status
   *
   * @param companyId - Company ID
   * @param period - Period (e.g., "2025-01")
   * @returns Status breakdown with counts and totals
   */
  static async getPeriodSummary(companyId: string, period: string) {
    const records = await prisma.payrollRecord.groupBy({
      by: ['status'],
      where: {
        companyId: companyId,
        period: period,
        isReversed: false, // Exclude reversed from summary
      },
      _count: true,
      _sum: {
        grossSalary: true,
        netPay: true,
        paye: true,
        nssf: true,
      },
    });

    return {
      period,
      companyId,
      breakdown: records,
      total: {
        count: records.reduce((sum, r) => sum + r._count, 0),
        grossSalary: records.reduce((sum, r) => sum + (Number(r._sum.grossSalary) || 0), 0),
        netPay: records.reduce((sum, r) => sum + (Number(r._sum.netPay) || 0), 0),
        paye: records.reduce((sum, r) => sum + (Number(r._sum.paye) || 0), 0),
        nssf: records.reduce((sum, r) => sum + (Number(r._sum.nssf) || 0), 0),
      },
    };
  }

  /**
   * Get all reversals for audit trail
   * Shows all reversed records with their corrections
   *
   * @param companyId - Company ID
   * @param period - Period (optional)
   * @returns List of reversed records with corrections
   */
  static async getReversalAuditTrail(companyId: string, period?: string) {
    const where: any = {
      companyId: companyId,
      isReversed: true,
    };

    if (period) {
      where.period = period;
    }

    const reversals = await prisma.payrollRecord.findMany({
      where,
      include: {
        employee: {
          select: {
            employeeId: true,
            firstName: true,
            lastName: true,
          },
        },
      },
      orderBy: {
        reversedAt: 'desc',
      },
    });

    return reversals;
  }
}

export const payrollStatusService = new PayrollStatusService();
