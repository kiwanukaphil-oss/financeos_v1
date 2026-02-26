/**
 * GroupRELedgerService
 *
 * Responsible for: Managing the Group Retained Earnings ledger as a true general ledger with posted
 *                  debit/credit entries and running balances.
 * NOT responsible for: Calculating P&L amounts (provided by consolidation pipeline) or period close
 *                      orchestration (handled by PeriodCloseService).
 *
 * Key functions:
 *   - postMonthlyPL: Idempotently posts (or updates) a monthly P&L entry into the RE ledger.
 *   - getLedgerEntries: Retrieves all RE ledger entries for a group, with optional period/type filters.
 *   - getRunningBalance: Returns the cumulative RE balance as of a given period.
 *   - lockEntriesForPeriod: Locks all entries for a period to prevent modification (period close).
 *   - postManualAdjustment: Posts manual adjustments such as dividends or corrections.
 *
 * Dependencies: config/database (Prisma)
 *
 * Notes: RE balance is the sum of ledger postings, NOT derived from transaction aggregation.
 *        Locked entries cannot be updated or deleted -- the period must be reopened first.
 *        Running balances are recalculated from the affected period onward when entries are modified.
 */
import prisma from '../config/database';
import { loggers } from '../utils/logger';
import { Prisma } from '@prisma/client';

const log = loggers.consolidation;

export interface RELedgerEntry {
  id: string;
  consolidationGroupId: string;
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

export interface PostMonthlyPLRequest {
  consolidationGroupId: string;
  period: string;
  plAmount: number; // Net income (positive) or net loss (negative)
  sourceReference: string;
  createdBy: string;
}

export interface PostOpeningBalanceRequest {
  consolidationGroupId: string;
  period: string; // Opening period (e.g., "2024-01")
  amount: number; // Opening RE balance
  createdBy: string;
  notes?: string;
}

export interface PostManualAdjustmentRequest {
  consolidationGroupId: string;
  period: string;
  amount: number; // Positive = credit, negative = debit
  description: string;
  postingType: 'manual_adjustment' | 'dividend';
  createdBy: string;
  notes?: string;
}

export class GroupRELedgerService {
  /**
   * Get all ledger entries for a consolidation group
   */
  async getLedgerEntries(
    consolidationGroupId: string,
    options?: {
      periodStart?: string;
      periodEnd?: string;
      postingType?: string;
    }
  ): Promise<RELedgerEntry[]> {
    const where: Prisma.GroupRELedgerWhereInput = {
      consolidationGroupId,
    };

    if (options?.periodStart || options?.periodEnd) {
      where.period = {};
      if (options.periodStart) where.period.gte = options.periodStart;
      if (options.periodEnd) where.period.lte = options.periodEnd;
    }

    if (options?.postingType) {
      where.postingType = options.postingType;
    }

    const entries = await prisma.groupRELedger.findMany({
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
   * Get running balance as of a specific period
   * Returns the cumulative sum of all credits - debits up to and including the period
   */
  async getRunningBalance(
    consolidationGroupId: string,
    asOfPeriod: string
  ): Promise<number> {
    const result = await prisma.groupRELedger.aggregate({
      where: {
        consolidationGroupId,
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
   * Get debit and credit totals as of a specific period
   * Returns the cumulative sum of debits and credits separately
   */
  async getDebitCreditTotals(
    consolidationGroupId: string,
    asOfPeriod: string
  ): Promise<{ totalDebit: number; totalCredit: number }> {
    const result = await prisma.groupRELedger.aggregate({
      where: {
        consolidationGroupId,
        period: { lte: asOfPeriod }
      },
      _sum: {
        credit: true,
        debit: true
      }
    });

    const totalCredit = Number(result._sum.credit || 0);
    const totalDebit = Number(result._sum.debit || 0);

    return { totalDebit, totalCredit };
  }

  /**
   * Auto-post monthly P&L to RE ledger (IDEMPOTENT)
   * If entry exists and unlocked: UPDATE
   * If entry exists and locked: ERROR
   * If entry doesn't exist: CREATE
   */
  async postMonthlyPL(request: PostMonthlyPLRequest): Promise<RELedgerEntry> {
    const { consolidationGroupId, period, plAmount, sourceReference, createdBy } = request;

    log.info({ consolidationGroupId, period, plAmount }, 'Posting monthly P&L');

    // Check if entry already exists
    const existing = await prisma.groupRELedger.findFirst({
      where: {
        consolidationGroupId,
        period,
        postingType: 'monthly_pl'
      }
    });

    if (existing) {
      // Entry exists - check if locked
      if (existing.isLocked) {
        throw new Error(`Period ${period} is closed. Cannot update locked entry.`);
      }

      log.info({ period }, 'Updating existing P&L entry');

      // UPDATE existing entry with new P&L amount
      const credit = plAmount >= 0 ? plAmount : 0;
      const debit = plAmount < 0 ? Math.abs(plAmount) : 0;

      // Recalculate running balance
      const runningBalance = await this.getRunningBalance(consolidationGroupId, period);

      const updated = await prisma.groupRELedger.update({
        where: { id: existing.id },
        data: {
          credit,
          debit,
          runningBalance,
          sourceReference,
          updatedBy: createdBy,
          updatedAt: new Date()
        }
      });

      return {
        ...updated,
        debit: Number(updated.debit),
        credit: Number(updated.credit),
        runningBalance: Number(updated.runningBalance)
      };
    } else {
      // CREATE new entry
      log.info({ period }, 'Creating new P&L entry');

      const credit = plAmount >= 0 ? plAmount : 0;
      const debit = plAmount < 0 ? Math.abs(plAmount) : 0;

      // Calculate running balance (includes this new entry)
      const priorBalance = await this.getRunningBalance(consolidationGroupId, this.getPriorPeriod(period));
      const runningBalance = priorBalance + credit - debit;

      const created = await prisma.groupRELedger.create({
        data: {
          consolidationGroupId,
          period,
          postingDate: new Date(),
          description: `P&L for period ${period}`,
          credit,
          debit,
          runningBalance,
          postingType: 'monthly_pl',
          sourceReference,
          createdBy,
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
  }

  /**
   * Post opening balance (manual entry by user)
   */
  async postOpeningBalance(request: PostOpeningBalanceRequest): Promise<RELedgerEntry> {
    const { consolidationGroupId, period, amount, createdBy, notes } = request;

    log.info({ consolidationGroupId, period, amount }, 'Posting opening balance');

    // Check if opening balance already exists
    const existing = await prisma.groupRELedger.findFirst({
      where: {
        consolidationGroupId,
        period,
        postingType: 'opening_balance'
      }
    });

    if (existing) {
      throw new Error(`Opening balance for period ${period} already exists. Use manual adjustment if you need to correct it.`);
    }

    const credit = amount >= 0 ? amount : 0;
    const debit = amount < 0 ? Math.abs(amount) : 0;

    const created = await prisma.groupRELedger.create({
      data: {
        consolidationGroupId,
        period,
        postingDate: new Date(),
        description: `Opening RE balance as of ${period}`,
        credit,
        debit,
        runningBalance: amount, // First entry sets the running balance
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
   * Post manual adjustment (dividends, corrections, etc.)
   */
  async postManualAdjustment(request: PostManualAdjustmentRequest): Promise<RELedgerEntry> {
    const { consolidationGroupId, period, amount, description, postingType, createdBy, notes } = request;

    log.info({ consolidationGroupId, period, amount, postingType }, 'Posting manual adjustment');

    // Check if period is locked
    const lockedEntries = await prisma.groupRELedger.findFirst({
      where: {
        consolidationGroupId,
        period,
        isLocked: true
      }
    });

    if (lockedEntries) {
      throw new Error(`Period ${period} is closed. Cannot post manual adjustments to closed periods.`);
    }

    const credit = amount >= 0 ? amount : 0;
    const debit = amount < 0 ? Math.abs(amount) : 0;

    // Calculate running balance
    const runningBalance = await this.getRunningBalance(consolidationGroupId, period);
    const newBalance = runningBalance + credit - debit;

    const created = await prisma.groupRELedger.create({
      data: {
        consolidationGroupId,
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
   * Lock all entries for a period (called during period close)
   */
  async lockEntriesForPeriod(
    consolidationGroupId: string,
    period: string,
    lockedBy: string
  ): Promise<number> {
    log.info({ consolidationGroupId, period }, 'Locking RE ledger entries');

    const result = await prisma.groupRELedger.updateMany({
      where: {
        consolidationGroupId,
        period,
        isLocked: false
      },
      data: {
        isLocked: true,
        lockedAt: new Date(),
        lockedBy
      }
    });

    log.info({ count: result.count }, 'Locked RE ledger entries');
    return result.count;
  }

  /**
   * Unlock entries for a period (called when period is reopened)
   */
  async unlockEntriesForPeriod(
    consolidationGroupId: string,
    period: string
  ): Promise<number> {
    log.info({ consolidationGroupId, period }, 'Unlocking RE ledger entries');

    const result = await prisma.groupRELedger.updateMany({
      where: {
        consolidationGroupId,
        period,
        isLocked: true
      },
      data: {
        isLocked: false,
        lockedAt: null,
        lockedBy: null
      }
    });

    log.info({ count: result.count }, 'Unlocked RE ledger entries');
    return result.count;
  }

  /**
   * Get prior period (e.g., "2024-12" => "2024-11")
   */
  private getPriorPeriod(period: string): string {
    const [year, month] = period.split('-').map(Number);
    if (month === 1) {
      return `${year - 1}-12`;
    }
    return `${year}-${String(month - 1).padStart(2, '0')}`;
  }

  /**
   * Delete all entries for a period (USE WITH CAUTION - for testing/cleanup only)
   */
  async deleteEntriesForPeriod(
    consolidationGroupId: string,
    period: string
  ): Promise<number> {
    log.warn({ consolidationGroupId, period }, 'Deleting all RE ledger entries for period');

    const result = await prisma.groupRELedger.deleteMany({
      where: {
        consolidationGroupId,
        period,
        isLocked: false // Cannot delete locked entries
      }
    });

    log.info({ count: result.count }, 'Deleted RE ledger entries');
    return result.count;
  }

  /**
   * Update an individual ledger entry (only if not locked)
   */
  async updateEntry(
    entryId: string,
    updates: {
      amount?: number;
      description?: string;
      notes?: string;
      updatedBy: string;
    }
  ): Promise<RELedgerEntry> {
    // First check if entry exists and is not locked
    const existingEntry = await prisma.groupRELedger.findUnique({
      where: { id: entryId }
    });

    if (!existingEntry) {
      throw new Error('Ledger entry not found');
    }

    if (existingEntry.isLocked) {
      throw new Error('Cannot update locked ledger entry. Period must be reopened first.');
    }

    // Prepare update data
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

    // If amount is being updated, recalculate debit/credit
    if (updates.amount !== undefined) {
      if (updates.amount >= 0) {
        updateData.credit = updates.amount;
        updateData.debit = 0;
      } else {
        updateData.debit = Math.abs(updates.amount);
        updateData.credit = 0;
      }
    }

    // Update the entry
    const updatedEntry = await prisma.groupRELedger.update({
      where: { id: entryId },
      data: updateData
    });

    // If amount changed, recalculate running balances for all subsequent entries
    if (updates.amount !== undefined) {
      await this.recalculateRunningBalances(
        existingEntry.consolidationGroupId,
        existingEntry.period
      );
    }

    log.info({ entryId }, 'Updated RE ledger entry');

    return {
      ...updatedEntry,
      debit: Number(updatedEntry.debit),
      credit: Number(updatedEntry.credit),
      runningBalance: Number(updatedEntry.runningBalance)
    };
  }

  /**
   * Delete an individual ledger entry (only if not locked)
   */
  async deleteEntry(entryId: string): Promise<void> {
    // First check if entry exists and is not locked
    const existingEntry = await prisma.groupRELedger.findUnique({
      where: { id: entryId }
    });

    if (!existingEntry) {
      throw new Error('Ledger entry not found');
    }

    if (existingEntry.isLocked) {
      throw new Error('Cannot delete locked ledger entry. Period must be reopened first.');
    }

    // Delete the entry
    await prisma.groupRELedger.delete({
      where: { id: entryId }
    });

    // Recalculate running balances for remaining entries
    await this.recalculateRunningBalances(
      existingEntry.consolidationGroupId,
      existingEntry.period
    );

    log.info({ entryId }, 'Deleted RE ledger entry');
  }

  /**
   * Recalculate running balances for all entries from a given period onwards
   */
  private async recalculateRunningBalances(
    consolidationGroupId: string,
    fromPeriod: string
  ): Promise<void> {
    // Get all entries from this period onwards, ordered correctly
    const entries = await prisma.groupRELedger.findMany({
      where: {
        consolidationGroupId,
        period: { gte: fromPeriod }
      },
      orderBy: [
        { period: 'asc' },
        { postingDate: 'asc' },
        { createdAt: 'asc' }
      ]
    });

    if (entries.length === 0) return;

    // Get balance before this period
    const priorBalance = await this.getRunningBalance(
      consolidationGroupId,
      this.getPriorPeriod(fromPeriod)
    );

    let runningBalance = priorBalance;

    // Update running balances
    for (const entry of entries) {
      const credit = Number(entry.credit);
      const debit = Number(entry.debit);
      runningBalance = runningBalance + credit - debit;

      await prisma.groupRELedger.update({
        where: { id: entry.id },
        data: { runningBalance }
      });
    }

    log.info({ fromPeriod }, 'Recalculated RE running balances');
  }
}
