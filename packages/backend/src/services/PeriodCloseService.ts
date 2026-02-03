import { GroupRELedgerService } from './GroupRELedgerService';
import { GroupCTALedgerService } from './GroupCTALedgerService';

/**
 * Period Close Service
 *
 * Handles closing and reopening of periods for consolidation groups.
 * When a period is closed, all ledger entries (RE and CTA) for that period are locked.
 */

export interface ClosePeriodRequest {
  consolidationGroupId: string;
  period: string; // "2024-12"
  closedBy: string;
}

export interface ReopenPeriodRequest {
  consolidationGroupId: string;
  period: string;
}

export interface PeriodCloseResult {
  success: boolean;
  period: string;
  consolidationGroupId: string;
  reLedgerEntriesLocked: number;
  ctaLedgerEntriesLocked: number;
  closedAt: Date;
  closedBy: string;
}

export interface PeriodReopenResult {
  success: boolean;
  period: string;
  consolidationGroupId: string;
  reLedgerEntriesUnlocked: number;
  ctaLedgerEntriesUnlocked: number;
  reopenedAt: Date;
}

export class PeriodCloseService {
  private reLedgerService: GroupRELedgerService;
  private ctaLedgerService: GroupCTALedgerService;

  constructor() {
    this.reLedgerService = new GroupRELedgerService();
    this.ctaLedgerService = new GroupCTALedgerService();
  }

  /**
   * Close a period - locks all RE and CTA ledger entries
   */
  async closePeriod(request: ClosePeriodRequest): Promise<PeriodCloseResult> {
    const { consolidationGroupId, period, closedBy } = request;

    console.log(`\n🔒 Closing period ${period} for group ${consolidationGroupId}...`);

    // Lock RE ledger entries
    const reLocked = await this.reLedgerService.lockEntriesForPeriod(
      consolidationGroupId,
      period,
      closedBy
    );

    // Lock CTA ledger entries
    const ctaLocked = await this.ctaLedgerService.lockEntriesForPeriod(
      consolidationGroupId,
      period,
      closedBy
    );

    console.log(`✅ Period ${period} closed successfully`);
    console.log(`   - RE ledger entries locked: ${reLocked}`);
    console.log(`   - CTA ledger entries locked: ${ctaLocked}`);

    return {
      success: true,
      period,
      consolidationGroupId,
      reLedgerEntriesLocked: reLocked,
      ctaLedgerEntriesLocked: ctaLocked,
      closedAt: new Date(),
      closedBy
    };
  }

  /**
   * Reopen a period - unlocks all RE and CTA ledger entries
   */
  async reopenPeriod(request: ReopenPeriodRequest): Promise<PeriodReopenResult> {
    const { consolidationGroupId, period } = request;

    console.log(`\n🔓 Reopening period ${period} for group ${consolidationGroupId}...`);

    // Unlock RE ledger entries
    const reUnlocked = await this.reLedgerService.unlockEntriesForPeriod(
      consolidationGroupId,
      period
    );

    // Unlock CTA ledger entries
    const ctaUnlocked = await this.ctaLedgerService.unlockEntriesForPeriod(
      consolidationGroupId,
      period
    );

    console.log(`✅ Period ${period} reopened successfully`);
    console.log(`   - RE ledger entries unlocked: ${reUnlocked}`);
    console.log(`   - CTA ledger entries unlocked: ${ctaUnlocked}`);

    return {
      success: true,
      period,
      consolidationGroupId,
      reLedgerEntriesUnlocked: reUnlocked,
      ctaLedgerEntriesUnlocked: ctaUnlocked,
      reopenedAt: new Date()
    };
  }

  /**
   * Check if a period is closed (has any locked entries)
   */
  async isPeriodClosed(consolidationGroupId: string, period: string): Promise<boolean> {
    const reEntries = await this.reLedgerService.getLedgerEntries(
      consolidationGroupId,
      { periodStart: period, periodEnd: period }
    );

    const ctaEntries = await this.ctaLedgerService.getLedgerEntries(
      consolidationGroupId,
      { periodStart: period, periodEnd: period }
    );

    const hasLockedRE = reEntries.some(e => e.isLocked);
    const hasLockedCTA = ctaEntries.some(e => e.isLocked);

    return hasLockedRE || hasLockedCTA;
  }
}
