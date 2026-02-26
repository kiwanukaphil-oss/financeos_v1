// CHARACTERIZATION TEST — describes current behaviour, not intended behaviour
// NOTE: These tests access private methods via type casting. This is intentional
// for characterization purposes. If these methods are refactored to public or
// extracted, update these tests accordingly.
import { describe, it, expect } from 'vitest';
import { DocumentNumberingService } from '../../src/services/DocumentNumberingService';
import { ConsolidationEngine } from '../../src/services/consolidationEngine';

// Access private static methods via type casting
const DNS = DocumentNumberingService as any;

describe('DocumentNumberingService private helpers', () => {
  describe('getCurrentPeriod', () => {
    const date = new Date(2025, 5, 15); // June 15, 2025 (month is 0-indexed)

    it('should return null for CONTINUOUS', () => {
      expect(DNS.getCurrentPeriod('CONTINUOUS', date)).toBeNull();
    });

    it('should return "2025" for YEARLY', () => {
      expect(DNS.getCurrentPeriod('YEARLY', date)).toBe('2025');
    });

    it('should return "2025-06" for MONTHLY', () => {
      expect(DNS.getCurrentPeriod('MONTHLY', date)).toBe('2025-06');
    });

    it('should return null for unknown period type', () => {
      expect(DNS.getCurrentPeriod('WEEKLY', date)).toBeNull();
    });

    it('should zero-pad single-digit months', () => {
      const jan = new Date(2025, 0, 1); // January 1
      expect(DNS.getCurrentPeriod('MONTHLY', jan)).toBe('2025-01');
    });
  });

  describe('formatDocumentNumber', () => {
    const date = new Date(2025, 5, 15); // June 15, 2025

    it('should replace {PREFIX} placeholder', () => {
      const result = DNS.formatDocumentNumber('{PREFIX}-001', 'JE', 1, 3, date, '2025');
      expect(result).toBe('JE-001');
    });

    it('should replace {YEAR} with 4-digit year', () => {
      const result = DNS.formatDocumentNumber('{YEAR}', 'JE', 1, 3, date, '2025');
      expect(result).toBe('2025');
    });

    it('should replace {YY} with 2-digit year', () => {
      const result = DNS.formatDocumentNumber('{YY}', 'JE', 1, 3, date, '2025');
      expect(result).toBe('25');
    });

    it('should replace {MONTH} with zero-padded month', () => {
      const result = DNS.formatDocumentNumber('{MONTH}', 'JE', 1, 3, date, '2025-06');
      expect(result).toBe('06');
    });

    it('should replace {NUMBER} with zero-padded number', () => {
      const result = DNS.formatDocumentNumber('{NUMBER}', 'JE', 42, 5, date, null);
      expect(result).toBe('00042');
    });

    it('should handle full format "JE-{YEAR}-{NUMBER}"', () => {
      const result = DNS.formatDocumentNumber('{PREFIX}-{YEAR}-{NUMBER}', 'JE', 1, 5, date, '2025');
      expect(result).toBe('JE-2025-00001');
    });

    it('should handle monthly format "{PREFIX}-{YEAR}{MONTH}-{NUMBER}"', () => {
      const result = DNS.formatDocumentNumber('{PREFIX}-{YEAR}{MONTH}-{NUMBER}', 'PMT', 7, 4, date, '2025-06');
      expect(result).toBe('PMT-202506-0007');
    });
  });

  describe('getDefaultConfig', () => {
    it('should return config for JOURNAL_ENTRY', () => {
      const config = DNS.getDefaultConfig('JOURNAL_ENTRY');
      expect(config.prefix).toBe('JE');
      expect(config.periodType).toBe('YEARLY');
      expect(config.numberLength).toBe(5);
      expect(config.format).toBe('{PREFIX}-{YEAR}-{NUMBER}');
    });

    it('should return config for PAYMENT', () => {
      const config = DNS.getDefaultConfig('PAYMENT');
      expect(config.prefix).toBe('PMT');
      expect(config.periodType).toBe('MONTHLY');
    });

    it('should return config for PAYROLL_BATCH', () => {
      const config = DNS.getDefaultConfig('PAYROLL_BATCH');
      expect(config.prefix).toBe('PR');
      expect(config.numberLength).toBe(3);
    });

    it('should return fallback config for unknown sequence type', () => {
      const config = DNS.getDefaultConfig('UNKNOWN_TYPE');
      expect(config.prefix).toBe('DOC');
      expect(config.periodType).toBe('YEARLY');
      expect(config.numberLength).toBe(5);
    });
  });
});

describe('ConsolidationEngine private helpers', () => {
  // Create instance to access private instance methods
  const engine = new ConsolidationEngine() as any;

  describe('parsePeriodDates', () => {
    it('should parse yearly "2025" to Jan 1 - Dec 31', () => {
      const { startDate, endDate } = engine.parsePeriodDates('2025');
      expect(startDate.getUTCFullYear()).toBe(2025);
      expect(startDate.getUTCMonth()).toBe(0);
      expect(startDate.getUTCDate()).toBe(1);
      expect(endDate.getUTCFullYear()).toBe(2025);
      expect(endDate.getUTCMonth()).toBe(11);
      expect(endDate.getUTCDate()).toBe(31);
    });

    it('should parse quarterly "2025-Q1" to Jan 1 - Mar 31', () => {
      const { startDate, endDate } = engine.parsePeriodDates('2025-Q1');
      expect(startDate.getUTCMonth()).toBe(0); // Jan
      expect(startDate.getUTCDate()).toBe(1);
      expect(endDate.getUTCMonth()).toBe(2); // Mar
      expect(endDate.getUTCDate()).toBe(31);
    });

    it('should parse quarterly "2025-Q4" to Oct 1 - Dec 31', () => {
      const { startDate, endDate } = engine.parsePeriodDates('2025-Q4');
      expect(startDate.getUTCMonth()).toBe(9); // Oct
      expect(endDate.getUTCMonth()).toBe(11); // Dec
      expect(endDate.getUTCDate()).toBe(31);
    });

    it('should parse monthly "2025-06" to Jun 1 - Jun 30', () => {
      const { startDate, endDate } = engine.parsePeriodDates('2025-06');
      expect(startDate.getUTCMonth()).toBe(5); // June (0-indexed)
      expect(startDate.getUTCDate()).toBe(1);
      expect(endDate.getUTCMonth()).toBe(5);
      expect(endDate.getUTCDate()).toBe(30);
    });

    it('should handle February in leap year "2024-02"', () => {
      const { endDate } = engine.parsePeriodDates('2024-02');
      expect(endDate.getUTCDate()).toBe(29); // 2024 is a leap year
    });

    it('should handle February in non-leap year "2025-02"', () => {
      const { endDate } = engine.parsePeriodDates('2025-02');
      expect(endDate.getUTCDate()).toBe(28);
    });

    it('should return current date for unrecognized format', () => {
      const { startDate, endDate } = engine.parsePeriodDates('invalid');
      // Both should be approximately now
      const now = Date.now();
      expect(Math.abs(startDate.getTime() - now)).toBeLessThan(5000);
      expect(Math.abs(endDate.getTime() - now)).toBeLessThan(5000);
    });
  });

  describe('buildPeriodFilter', () => {
    it('should create startsWith filter for yearly "2025"', () => {
      const filter = engine.buildPeriodFilter('2025');
      expect(filter).toEqual({ period: { startsWith: '2025' } });
    });

    it('should create IN filter for quarterly "2025-Q1"', () => {
      const filter = engine.buildPeriodFilter('2025-Q1');
      expect(filter).toEqual({
        period: { in: ['2025-01', '2025-02', '2025-03'] },
      });
    });

    it('should create IN filter for quarterly "2025-Q2" (YTD Jan-Jun)', () => {
      const filter = engine.buildPeriodFilter('2025-Q2');
      expect(filter.period.in).toHaveLength(6);
      expect(filter.period.in[0]).toBe('2025-01');
      expect(filter.period.in[5]).toBe('2025-06');
    });

    it('should create IN filter for monthly "2025-03" (YTD Jan-Mar)', () => {
      const filter = engine.buildPeriodFilter('2025-03');
      expect(filter).toEqual({
        period: { in: ['2025-01', '2025-02', '2025-03'] },
      });
    });

    it('should create exact match for unrecognized format', () => {
      const filter = engine.buildPeriodFilter('custom-period');
      expect(filter).toEqual({ period: 'custom-period' });
    });
  });
});
