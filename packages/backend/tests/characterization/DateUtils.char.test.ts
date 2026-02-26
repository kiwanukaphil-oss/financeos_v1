// CHARACTERIZATION TEST — describes current behaviour, not intended behaviour
import { describe, it, expect } from 'vitest';
import { DateUtils } from '../../src/services/gl-processor/utils/DateUtils';

describe('DateUtils.parseTransactionDate', () => {
  // --- ISO format ---

  it('should parse ISO "2025-01-15" -> "2025-01-15"', () => {
    expect(DateUtils.parseTransactionDate('2025-01-15')).toBe('2025-01-15');
  });

  it('should parse ISO with time "2025-01-15T10:30:00Z" -> "2025-01-15"', () => {
    expect(DateUtils.parseTransactionDate('2025-01-15T10:30:00Z')).toBe('2025-01-15');
  });

  // --- DD/MM/YYYY ---

  it('should parse "15/01/2025" -> "2025-01-15"', () => {
    expect(DateUtils.parseTransactionDate('15/01/2025')).toBe('2025-01-15');
  });

  it('should parse single-digit day/month "5/1/2025" -> "2025-01-05"', () => {
    expect(DateUtils.parseTransactionDate('5/1/2025')).toBe('2025-01-05');
  });

  // --- DD/MMM/YY ---

  it('should parse "15/Jan/25" -> "2025-01-15"', () => {
    expect(DateUtils.parseTransactionDate('15/Jan/25')).toBe('2025-01-15');
  });

  it('should parse uppercase "15/DEC/25" -> "2025-12-15"', () => {
    expect(DateUtils.parseTransactionDate('15/DEC/25')).toBe('2025-12-15');
  });

  // --- DD-MMM-YY ---

  it('should parse "15-Jan-25" -> "2025-01-15"', () => {
    expect(DateUtils.parseTransactionDate('15-Jan-25')).toBe('2025-01-15');
  });

  it('should parse "01-Mar-24" -> "2024-03-01"', () => {
    expect(DateUtils.parseTransactionDate('01-Mar-24')).toBe('2024-03-01');
  });

  // --- MM/DD/YY ---

  it('should parse "01/15/25" -> "2025-01-15"', () => {
    expect(DateUtils.parseTransactionDate('01/15/25')).toBe('2025-01-15');
  });

  // --- Two-digit year pivot ---
  // Year > 50 maps to 1900s, year <= 50 maps to 2000s

  it('should parse "15/Jan/99" -> "1999-01-15" (year > 50)', () => {
    expect(DateUtils.parseTransactionDate('15/Jan/99')).toBe('1999-01-15');
  });

  it('should parse "15/Jan/50" -> "2050-01-15" (year = 50)', () => {
    expect(DateUtils.parseTransactionDate('15/Jan/50')).toBe('2050-01-15');
  });

  it('should parse "15/Jan/51" -> "1951-01-15" (year = 51)', () => {
    expect(DateUtils.parseTransactionDate('15/Jan/51')).toBe('1951-01-15');
  });

  it('should parse "15/Jan/00" -> "2000-01-15" (year = 0)', () => {
    expect(DateUtils.parseTransactionDate('15/Jan/00')).toBe('2000-01-15');
  });

  // --- Fallback ---

  it('should return today for unrecognized format', () => {
    // NOTE: Current behaviour silently returns today's date for invalid input
    const result = DateUtils.parseTransactionDate('not-a-date');
    expect(result).toBe(DateUtils.today());
  });
});

describe('DateUtils.validateDateFormat', () => {
  // --- Valid formats ---

  it('should validate ISO format and extract period', () => {
    const result = DateUtils.validateDateFormat('2025-01-15');
    expect(result.isValid).toBe(true);
    expect(result.period).toBe('2025-01');
  });

  it('should validate DD/MM/YYYY and extract period', () => {
    const result = DateUtils.validateDateFormat('15/01/2025');
    expect(result.isValid).toBe(true);
    expect(result.period).toBe('2025-01');
  });

  it('should validate DD/MMM/YY and extract period', () => {
    const result = DateUtils.validateDateFormat('15/Jan/25');
    expect(result.isValid).toBe(true);
    expect(result.period).toBe('2025-01');
  });

  it('should validate DD-MMM-YY and extract period', () => {
    const result = DateUtils.validateDateFormat('15-Jan-25');
    expect(result.isValid).toBe(true);
    expect(result.period).toBe('2025-01');
  });

  it('should validate MM/DD/YY and extract period', () => {
    const result = DateUtils.validateDateFormat('01/15/25');
    expect(result.isValid).toBe(true);
    expect(result.period).toBe('2025-01');
  });

  // --- Invalid formats ---

  it('should reject completely invalid string', () => {
    const result = DateUtils.validateDateFormat('not-a-date');
    expect(result.isValid).toBe(false);
    expect(result.error).toBeDefined();
  });

  it('should reject invalid month abbreviation in DD/MMM/YY', () => {
    const result = DateUtils.validateDateFormat('15/Xyz/25');
    expect(result.isValid).toBe(false);
    expect(result.error).toContain('Xyz');
  });

  it('should reject invalid month abbreviation in DD-MMM-YY', () => {
    const result = DateUtils.validateDateFormat('15-Xyz-25');
    expect(result.isValid).toBe(false);
    expect(result.error).toContain('Xyz');
  });
});

describe('DateUtils.toDate', () => {
  it('should create Date at noon UTC', () => {
    const date = DateUtils.toDate('2025-01-15');
    expect(date.getUTCHours()).toBe(12);
    expect(date.getUTCMinutes()).toBe(0);
    expect(date.getUTCFullYear()).toBe(2025);
    expect(date.getUTCMonth()).toBe(0); // January is 0
    expect(date.getUTCDate()).toBe(15);
  });

  it('should handle December 31 correctly', () => {
    const date = DateUtils.toDate('2025-12-31');
    expect(date.getUTCFullYear()).toBe(2025);
    expect(date.getUTCMonth()).toBe(11); // December is 11
    expect(date.getUTCDate()).toBe(31);
  });
});

describe('DateUtils.today', () => {
  it('should return current date in YYYY-MM-DD format', () => {
    const result = DateUtils.today();
    expect(result).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
