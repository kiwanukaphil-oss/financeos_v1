// CHARACTERIZATION TEST — describes current behaviour, not intended behaviour
import { describe, it, expect } from 'vitest';
import { isValidPeriod, isNonNegNumber, PERIOD_RE } from '../../src/utils/validation';

describe('isValidPeriod', () => {
  it('should accept "2025-01"', () => {
    expect(isValidPeriod('2025-01')).toBe(true);
  });

  it('should accept "2025-12"', () => {
    expect(isValidPeriod('2025-12')).toBe(true);
  });

  it('should reject "2025-00"', () => {
    expect(isValidPeriod('2025-00')).toBe(false);
  });

  it('should reject "2025-13"', () => {
    expect(isValidPeriod('2025-13')).toBe(false);
  });

  it('should reject "2025" (no month)', () => {
    expect(isValidPeriod('2025')).toBe(false);
  });

  it('should reject "2025-1" (single digit month)', () => {
    expect(isValidPeriod('2025-1')).toBe(false);
  });

  it('should reject non-string values', () => {
    expect(isValidPeriod(202501)).toBe(false);
  });

  it('should reject null', () => {
    expect(isValidPeriod(null)).toBe(false);
  });

  it('should reject undefined', () => {
    expect(isValidPeriod(undefined)).toBe(false);
  });

  it('should have PERIOD_RE that matches YYYY-MM format', () => {
    expect(PERIOD_RE.test('2025-06')).toBe(true);
    expect(PERIOD_RE.test('abcd-ef')).toBe(false);
  });
});

describe('isNonNegNumber', () => {
  it('should accept 0', () => {
    expect(isNonNegNumber(0)).toBe(true);
  });

  it('should accept positive numbers', () => {
    expect(isNonNegNumber(42)).toBe(true);
    expect(isNonNegNumber(0.001)).toBe(true);
  });

  it('should reject negative numbers', () => {
    expect(isNonNegNumber(-1)).toBe(false);
    expect(isNonNegNumber(-0.001)).toBe(false);
  });

  it('should reject NaN', () => {
    expect(isNonNegNumber(NaN)).toBe(false);
  });

  it('should reject Infinity', () => {
    expect(isNonNegNumber(Infinity)).toBe(false);
  });

  it('should reject string "5"', () => {
    expect(isNonNegNumber('5')).toBe(false);
  });

  it('should reject null', () => {
    expect(isNonNegNumber(null)).toBe(false);
  });
});
