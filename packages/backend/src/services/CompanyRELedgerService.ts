/**
 * CompanyRELedgerService
 *
 * Responsible for: Managing the Company Retained Earnings ledger as a true general ledger with posted
 *                  debit/credit entries and running balances for individual companies.
 * NOT responsible for: Consolidated group RE (handled by GroupRELedgerService) or P&L calculation
 *                      (provided by reporting services).
 *
 * Key functions:
 *   - getLedgerEntries: Retrieves all RE ledger entries for a company, with optional period/type filters.
 *   - getRunningBalance: Returns the cumulative RE balance as of a given period.
 *   - postOpeningBalance: Posts initial RE balance for a period.
 *   - postManualAdjustment: Posts manual adjustments such as dividends or corrections.
 *   - updateEntry / deleteEntry: Modify or remove unlocked entries.
 *
 * Dependencies: config/database (Prisma)
 *
 * Notes: Mirrors GroupRELedgerService but scoped to companyId instead of consolidationGroupId.
 *        RE balance is the sum of ledger postings, NOT derived from transaction aggregation.
 *        Locked entries cannot be updated or deleted.
 */
import prisma from '../config/database';
import { loggers } from '../utils/logger';
import { Prisma } from '@prisma/client';

const log = loggers.service;

export interface CompanyRELedgerEntry {
  id: string;
  companyId: string;
  period: string;
  postingDate: Date;
  description: string;
  debit: number;
  credit: number;
  runningBalance: number;
  postingType: string;
  sourceReference: string | null;
  isLocked: boolean;
  lockedAt: Date | null;
  lockedBy: string | null;
  createdAt: Date;
  createdBy: string;
  updatedAt: Date;
  updatedBy: string | null;
  notes: string | null;
}

export interface CompanyPostOpeningBalanceRequest {
  companyId: string;
  period: string;
  amount: number;
  createdBy: string;
  notes?: string;
}

export interface CompanyPostManualAdjustmentRequest {
  companyId: string;
  period: string;
  amount: number; // Positive = credit, negative = debit
  description: string;
  postingType: 'manual_adjustment' | 'dividend' | 'year_end_close';
  createdBy: string;
  notes?: string;
}

export class CompanyRELedgerService {
  /**
   * Get all ledger entries for a company, with optional period range and posting type filters.
   * Returns entries ordered by period → posting date → creation time.
   */
  async getLedgerEntries(
    companyId: string,
    options?: {
      periodStart?: string;
      periodEnd?: string;
      postingType?: string;
    }
  ): Promise<CompanyRELedgerEntry[]> {
    const where: Prisma.CompanyRELedgerWhereInput = { companyId };

    if (options?.periodStart || options?.periodEnd) {
      where.period = {};
      if (options.periodStart) where.period.gte = options.periodStart;
      if (options.periodEnd) where.period.lte = options.periodEnd;
    }

    if (options?.postingType) {
      where.postingType = options.postingType;
    }

    const entries = await prisma.companyRELedger.findMany({
      where,
      orderBy: [
        { period: 'asc' },
        { postingDate: 'asc' },
        { createdAt: 'asc' }
      ]
    });

    return entries.map(e => ({
      ...e,
      debit: Number(e.debit),
      credit: Number(e.credit),
      runningBalance: Number(e.runningBalance)
    }));
  }

  /**
   * Get running balance as of a specific period.
   * Returns the cumulative sum of all credits minus debits up to and including the period.
   */
  async getRunningBalance(companyId: string, asOfPeriod: string): Promise<number> {
    const result = await prisma.companyRELedger.aggregate({
      where: {
        companyId,
        period: { lte: asOfPeriod }
      },
      _sum: {
        credit: true,
        debit: true
      }
    });

    const totalCredit = Number(result._sum.credit || 0);
    const totalDebit = Number(result._sum.debit || 0);

    return totalCredit - totalDebit;
  }

  /**
   * Get debit and credit totals as of a specific period.
   */
  async getDebitCreditTotals(
    companyId: string,
    asOfPeriod: string
  ): Promise<{ totalDebit: number; totalCredit: number }> {
    const result = await prisma.companyRELedger.aggregate({
      where: {
        companyId,
        period: { lte: asOfPeriod }
      },
      _sum: {
        credit: true,
        debit: true
      }
    });

    return {
      totalDebit: Number(result._sum.debit || 0),
      totalCredit: Number(result._sum.credit || 0)
    };
  }

  /**
   * Post opening balance for a company's RE ledger.
   * Fails if an opening balance already exists for the period.
   */
  async postOpeningBalance(request: CompanyPostOpeningBalanceRequest): Promise<CompanyRELedgerEntry> {
    const { companyId, period, amount, createdBy, notes } = request;

    log.info({ companyId, period, amount }, 'Posting company opening RE balance');

    const existing = await prisma.companyRELedger.findFirst({
      where: { companyId, period, postingType: 'opening_balance' }
    });

    if (existing) {
      throw new Error(`Opening balance for period ${period} already exists. Use manual adjustment if you need to correct it.`);
    }

    const credit = amount >= 0 ? amount : 0;
    const debit = amount < 0 ? Math.abs(amount) : 0;

    const created = await prisma.companyRELedger.create({
      data: {
        companyId,
        period,
        postingDate: new Date(),
        description: `Opening RE balance as of ${period}`,
        credit,
        debit,
        runningBalance: amount,
        postingType: 'opening_balance',
        sourceReference: 'MANUAL_OPENING',
        createdBy,
        notes,
        isLocked: false
      }
    });

    return {
      ...created,
      debit: Number(created.debit),
      credit: Number(created.credit),
      runningBalance: Number(created.runningBalance)
    };
  }

  /**
   * Post manual adjustment (dividends, year-end close, corrections, etc.)
   * Checks period lock status before posting.
   */
  async postManualAdjustment(request: CompanyPostManualAdjustmentRequest): Promise<CompanyRELedgerEntry> {
    const { companyId, period, amount, description, postingType, createdBy, notes } = request;

    log.info({ companyId, period, amount, postingType }, 'Posting company manual RE adjustment');

    // Check if period is locked
    const lockedEntry = await prisma.companyRELedger.findFirst({
      where: { companyId, period, isLocked: true }
    });

    if (lockedEntry) {
      throw new Error(`Period ${period} is closed. Cannot post manual adjustments to closed periods.`);
    }

    const credit = amount >= 0 ? amount : 0;
    const debit = amount < 0 ? Math.abs(amount) : 0;

    // Calculate new running balance including this entry
    const currentBalance = await this.getRunningBalance(companyId, period);
    const newBalance = currentBalance + credit - debit;

    const created = await prisma.companyRELedger.create({
      data: {
        companyId,
        period,
        postingDate: new Date(),
        description,
        credit,
        debit,
        runningBalance: newBalance,
        postingType,
        sourceReference: 'MANUAL',
        createdBy,
        notes,
        isLocked: false
      }
    });

    return {
      ...created,
      debit: Number(created.debit),
      credit: Number(created.credit),
      runningBalance: Number(created.runningBalance)
    };
  }

  /**
   * Update an individual ledger entry (only if not locked).
   * Recalculates running balances from the affected period onwards when amount changes.
   */
  async updateEntry(
    entryId: string,
    updates: {
      amount?: number;
      description?: string;
      notes?: string;
      updatedBy: string;
    }
  ): Promise<CompanyRELedgerEntry> {
    const existing = await prisma.companyRELedger.findUnique({
      where: { id: entryId }
    });

    if (!existing) {
      throw new Error('Ledger entry not found');
    }

    if (existing.isLocked) {
      throw new Error('Cannot update locked ledger entry. Period must be reopened first.');
    }

    const updateData: any = {
      updatedBy: updates.updatedBy,
      updatedAt: new Date()
    };

    if (updates.description !== undefined) {
      updateData.description = updates.description;
    }

    if (updates.notes !== undefined) {
      updateData.notes = updates.notes;
    }

    if (updates.amount !== undefined) {
      updateData.credit = updates.amount >= 0 ? updates.amount : 0;
      updateData.debit = updates.amount < 0 ? Math.abs(updates.amount) : 0;
    }

    const updated = await prisma.companyRELedger.update({
      where: { id: entryId },
      data: updateData
    });

    // Recalculate running balances if amount changed
    if (updates.amount !== undefined) {
      await this.recalculateRunningBalances(existing.companyId, existing.period);
    }

    log.info({ entryId }, 'Updated company RE ledger entry');

    return {
      ...updated,
      debit: Number(updated.debit),
      credit: Number(updated.credit),
      runningBalance: Number(updated.runningBalance)
    };
  }

  /**
   * Delete an individual ledger entry (only if not locked).
   * Recalculates running balances for remaining entries.
   */
  async deleteEntry(entryId: string): Promise<void> {
    const existing = await prisma.companyRELedger.findUnique({
      where: { id: entryId }
    });

    if (!existing) {
      throw new Error('Ledger entry not found');
    }

    if (existing.isLocked) {
      throw new Error('Cannot delete locked ledger entry. Period must be reopened first.');
    }

    await prisma.companyRELedger.delete({ where: { id: entryId } });

    await this.recalculateRunningBalances(existing.companyId, existing.period);

    log.info({ entryId }, 'Deleted company RE ledger entry');
  }

  /**
   * Lock all entries for a period (prevents modification)
   */
  async lockEntriesForPeriod(companyId: string, period: string, lockedBy: string): Promise<number> {
    log.info({ companyId, period }, 'Locking company RE ledger entries');

    const result = await prisma.companyRELedger.updateMany({
      where: { companyId, period, isLocked: false },
      data: { isLocked: true, lockedAt: new Date(), lockedBy }
    });

    log.info({ count: result.count }, 'Locked company RE ledger entries');
    return result.count;
  }

  /**
   * Unlock entries for a period (allows modification)
   */
  async unlockEntriesForPeriod(companyId: string, period: string): Promise<number> {
    log.info({ companyId, period }, 'Unlocking company RE ledger entries');

    const result = await prisma.companyRELedger.updateMany({
      where: { companyId, period, isLocked: true },
      data: { isLocked: false, lockedAt: null, lockedBy: null }
    });

    log.info({ count: result.count }, 'Unlocked company RE ledger entries');
    return result.count;
  }

  /**
   * Get prior period string (e.g., "2024-12" → "2024-11", "2024-01" → "2023-12")
   */
  private getPriorPeriod(period: string): string {
    const [year, month] = period.split('-').map(Number);
    if (month === 1) {
      return `${year - 1}-12`;
    }
    return `${year}-${String(month - 1).padStart(2, '0')}`;
  }

  /**
   * Recalculate running balances for all entries from a given period onwards.
   * Called after an entry is updated or deleted to maintain consistency.
   */
  private async recalculateRunningBalances(companyId: string, fromPeriod: string): Promise<void> {
    const entries = await prisma.companyRELedger.findMany({
      where: { companyId, period: { gte: fromPeriod } },
      orderBy: [
        { period: 'asc' },
        { postingDate: 'asc' },
        { createdAt: 'asc' }
      ]
    });

    if (entries.length === 0) return;

    const priorBalance = await this.getRunningBalance(companyId, this.getPriorPeriod(fromPeriod));
    let runningBalance = priorBalance;

    for (const entry of entries) {
      runningBalance = runningBalance + Number(entry.credit) - Number(entry.debit);
      await prisma.companyRELedger.update({
        where: { id: entry.id },
        data: { runningBalance }
      });
    }

    log.info({ companyId, fromPeriod }, 'Recalculated company RE running balances');
  }
}
