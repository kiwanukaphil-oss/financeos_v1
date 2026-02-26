/**
 * PeriodCloseService
 *
 * Responsible for: Closing and reopening accounting periods for consolidation groups by locking/unlocking
 *                  all RE and CTA ledger entries for the specified period.
 * NOT responsible for: Individual ledger entry management (delegated to GroupRELedgerService and
 *                      GroupCTALedgerService) or validating whether a period is ready to close.
 *
 * Key functions:
 *   - closePeriod: Locks all RE and CTA ledger entries for a period, preventing further modifications.
 *   - reopenPeriod: Unlocks all RE and CTA ledger entries for a period, allowing edits again.
 *   - isPeriodClosed: Checks whether any locked entries exist for a given period.
 *
 * Dependencies: GroupRELedgerService, GroupCTALedgerService
 *
 * Notes: Period close is idempotent -- closing an already-closed period simply returns zero locked entries.
 *        There is currently no validation (e.g., checking that all subsidiaries have posted data)
 *        before allowing a period to be closed.
 */
import { GroupRELedgerService } from './GroupRELedgerService';
import { GroupCTALedgerService } from './GroupCTALedgerService';
import { loggers } from '../utils/logger';

const log = loggers.consolidation;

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

    log.info({ consolidationGroupId, period }, 'Closing period');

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

    log.info({ period, reLocked, ctaLocked }, 'Period closed successfully');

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

    log.info({ consolidationGroupId, period }, 'Reopening period');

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

    log.info({ period, reUnlocked, ctaUnlocked }, 'Period reopened successfully');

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
