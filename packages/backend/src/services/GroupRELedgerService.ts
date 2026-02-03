import prisma from '../config/database';
import { Prisma } from '@prisma/client';

/**
 * Group Retained Earnings Ledger Service
 *
 * Manages the Group RE Ledger as a true general ledger with posted entries.
 * RE = sum of ledger postings (NOT calculated from transactions)
 */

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
   * Auto-post monthly P&L to RE ledger (IDEMPOTENT)
   * If entry exists and unlocked: UPDATE
   * If entry exists and locked: ERROR
   * If entry doesn't exist: CREATE
   */
  async postMonthlyPL(request: PostMonthlyPLRequest): Promise<RELedgerEntry> {
    const { consolidationGroupId, period, plAmount, sourceReference, createdBy } = request;

    console.log(`[GroupRELedger] Posting monthly P&L for ${consolidationGroupId}, period ${period}, amount ${plAmount}`);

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

      console.log(`[GroupRELedger] Updating existing P&L entry for period ${period}`);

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
      console.log(`[GroupRELedger] Creating new P&L entry for period ${period}`);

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

    console.log(`[GroupRELedger] Posting opening balance for ${consolidationGroupId}, period ${period}, amount ${amount}`);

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

    console.log(`[GroupRELedger] Posting manual adjustment for ${consolidationGroupId}, period ${period}, amount ${amount}, type ${postingType}`);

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
    console.log(`[GroupRELedger] Locking entries for ${consolidationGroupId}, period ${period}`);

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

    console.log(`[GroupRELedger] Locked ${result.count} entries`);
    return result.count;
  }

  /**
   * Unlock entries for a period (called when period is reopened)
   */
  async unlockEntriesForPeriod(
    consolidationGroupId: string,
    period: string
  ): Promise<number> {
    console.log(`[GroupRELedger] Unlocking entries for ${consolidationGroupId}, period ${period}`);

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

    console.log(`[GroupRELedger] Unlocked ${result.count} entries`);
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
    console.log(`[GroupRELedger] DELETING all entries for ${consolidationGroupId}, period ${period}`);

    const result = await prisma.groupRELedger.deleteMany({
      where: {
        consolidationGroupId,
        period,
        isLocked: false // Cannot delete locked entries
      }
    });

    console.log(`[GroupRELedger] Deleted ${result.count} entries`);
    return result.count;
  }
}
