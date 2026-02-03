import prisma from '../config/database';
import { Prisma } from '@prisma/client';

/**
 * Group CTA (Cumulative Translation Adjustment) Ledger Service
 *
 * Manages the Group CTA Ledger as a true general ledger with posted entries.
 * CTA = sum of ledger postings (NOT calculated as plug)
 */

export interface CTALedgerEntry {
  id: string;
  consolidationGroupId: string;
  period: string;
  postingDate: Date;
  description: string;
  debit: number;
  credit: number;
  runningBalance: number;
  openingRetranslationCTA: number | null;
  currentPeriodCTA: number | null;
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

export interface PostMonthlyCTARequest {
  consolidationGroupId: string;
  period: string;
  ctaAmount: number; // Total CTA for the period
  openingRetranslationCTA?: number; // CTA from retranslating opening balances
  currentPeriodCTA?: number; // CTA from current period transactions
  sourceReference: string;
  createdBy: string;
}

export interface PostOpeningBalanceRequest {
  consolidationGroupId: string;
  period: string;
  amount: number; // Opening CTA balance
  createdBy: string;
  notes?: string;
}

export interface PostManualAdjustmentRequest {
  consolidationGroupId: string;
  period: string;
  amount: number; // Positive = credit, negative = debit
  description: string;
  createdBy: string;
  notes?: string;
}

export class GroupCTALedgerService {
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
  ): Promise<CTALedgerEntry[]> {
    const where: Prisma.GroupCTALedgerWhereInput = {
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

    const entries = await prisma.groupCTALedger.findMany({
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
      runningBalance: Number(e.runningBalance),
      openingRetranslationCTA: e.openingRetranslationCTA ? Number(e.openingRetranslationCTA) : null,
      currentPeriodCTA: e.currentPeriodCTA ? Number(e.currentPeriodCTA) : null
    }));
  }

  /**
   * Get running balance as of a specific period
   */
  async getRunningBalance(
    consolidationGroupId: string,
    asOfPeriod: string
  ): Promise<number> {
    const result = await prisma.groupCTALedger.aggregate({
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
   * Auto-post monthly CTA to ledger (IDEMPOTENT)
   * If entry exists and unlocked: UPDATE
   * If entry exists and locked: ERROR
   * If entry doesn't exist: CREATE
   */
  async postMonthlyCTA(request: PostMonthlyCTARequest): Promise<CTALedgerEntry> {
    const {
      consolidationGroupId,
      period,
      ctaAmount,
      openingRetranslationCTA,
      currentPeriodCTA,
      sourceReference,
      createdBy
    } = request;

    console.log(`[GroupCTALedger] Posting monthly CTA for ${consolidationGroupId}, period ${period}, amount ${ctaAmount}`);

    // Check if entry already exists
    const existing = await prisma.groupCTALedger.findFirst({
      where: {
        consolidationGroupId,
        period,
        postingType: 'monthly_cta'
      }
    });

    if (existing) {
      // Entry exists - check if locked
      if (existing.isLocked) {
        throw new Error(`Period ${period} is closed. Cannot update locked entry.`);
      }

      console.log(`[GroupCTALedger] Updating existing CTA entry for period ${period}`);

      // UPDATE existing entry with new CTA amount
      const credit = ctaAmount >= 0 ? ctaAmount : 0;
      const debit = ctaAmount < 0 ? Math.abs(ctaAmount) : 0;

      // Recalculate running balance
      const runningBalance = await this.getRunningBalance(consolidationGroupId, period);

      const updated = await prisma.groupCTALedger.update({
        where: { id: existing.id },
        data: {
          credit,
          debit,
          runningBalance,
          openingRetranslationCTA,
          currentPeriodCTA,
          sourceReference,
          updatedBy: createdBy,
          updatedAt: new Date()
        }
      });

      return {
        ...updated,
        debit: Number(updated.debit),
        credit: Number(updated.credit),
        runningBalance: Number(updated.runningBalance),
        openingRetranslationCTA: updated.openingRetranslationCTA ? Number(updated.openingRetranslationCTA) : null,
        currentPeriodCTA: updated.currentPeriodCTA ? Number(updated.currentPeriodCTA) : null
      };
    } else {
      // CREATE new entry
      console.log(`[GroupCTALedger] Creating new CTA entry for period ${period}`);

      const credit = ctaAmount >= 0 ? ctaAmount : 0;
      const debit = ctaAmount < 0 ? Math.abs(ctaAmount) : 0;

      // Calculate running balance
      const priorBalance = await this.getRunningBalance(consolidationGroupId, this.getPriorPeriod(period));
      const runningBalance = priorBalance + credit - debit;

      const created = await prisma.groupCTALedger.create({
        data: {
          consolidationGroupId,
          period,
          postingDate: new Date(),
          description: `CTA for period ${period}`,
          credit,
          debit,
          runningBalance,
          openingRetranslationCTA,
          currentPeriodCTA,
          postingType: 'monthly_cta',
          sourceReference,
          createdBy,
          isLocked: false
        }
      });

      return {
        ...created,
        debit: Number(created.debit),
        credit: Number(created.credit),
        runningBalance: Number(created.runningBalance),
        openingRetranslationCTA: created.openingRetranslationCTA ? Number(created.openingRetranslationCTA) : null,
        currentPeriodCTA: created.currentPeriodCTA ? Number(created.currentPeriodCTA) : null
      };
    }
  }

  /**
   * Post opening balance (manual entry by user)
   */
  async postOpeningBalance(request: PostOpeningBalanceRequest): Promise<CTALedgerEntry> {
    const { consolidationGroupId, period, amount, createdBy, notes } = request;

    console.log(`[GroupCTALedger] Posting opening balance for ${consolidationGroupId}, period ${period}, amount ${amount}`);

    // Check if opening balance already exists
    const existing = await prisma.groupCTALedger.findFirst({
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

    const created = await prisma.groupCTALedger.create({
      data: {
        consolidationGroupId,
        period,
        postingDate: new Date(),
        description: `Opening CTA balance as of ${period}`,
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
      runningBalance: Number(created.runningBalance),
      openingRetranslationCTA: created.openingRetranslationCTA ? Number(created.openingRetranslationCTA) : null,
      currentPeriodCTA: created.currentPeriodCTA ? Number(created.currentPeriodCTA) : null
    };
  }

  /**
   * Post manual adjustment
   */
  async postManualAdjustment(request: PostManualAdjustmentRequest): Promise<CTALedgerEntry> {
    const { consolidationGroupId, period, amount, description, createdBy, notes } = request;

    console.log(`[GroupCTALedger] Posting manual adjustment for ${consolidationGroupId}, period ${period}, amount ${amount}`);

    // Check if period is locked
    const lockedEntries = await prisma.groupCTALedger.findFirst({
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

    const created = await prisma.groupCTALedger.create({
      data: {
        consolidationGroupId,
        period,
        postingDate: new Date(),
        description,
        credit,
        debit,
        runningBalance: newBalance,
        postingType: 'manual_adjustment',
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
      runningBalance: Number(created.runningBalance),
      openingRetranslationCTA: created.openingRetranslationCTA ? Number(created.openingRetranslationCTA) : null,
      currentPeriodCTA: created.currentPeriodCTA ? Number(created.currentPeriodCTA) : null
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
    console.log(`[GroupCTALedger] Locking entries for ${consolidationGroupId}, period ${period}`);

    const result = await prisma.groupCTALedger.updateMany({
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

    console.log(`[GroupCTALedger] Locked ${result.count} entries`);
    return result.count;
  }

  /**
   * Unlock entries for a period (called when period is reopened)
   */
  async unlockEntriesForPeriod(
    consolidationGroupId: string,
    period: string
  ): Promise<number> {
    console.log(`[GroupCTALedger] Unlocking entries for ${consolidationGroupId}, period ${period}`);

    const result = await prisma.groupCTALedger.updateMany({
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

    console.log(`[GroupCTALedger] Unlocked ${result.count} entries`);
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
    console.log(`[GroupCTALedger] DELETING all entries for ${consolidationGroupId}, period ${period}`);

    const result = await prisma.groupCTALedger.deleteMany({
      where: {
        consolidationGroupId,
        period,
        isLocked: false
      }
    });

    console.log(`[GroupCTALedger] Deleted ${result.count} entries`);
    return result.count;
  }
}
