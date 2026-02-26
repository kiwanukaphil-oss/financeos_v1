// CHARACTERIZATION TEST — describes current behaviour, not intended behaviour
import { describe, it, expect } from 'vitest';
import { AmountUtils } from '../../src/services/gl-processor/utils/AmountUtils';

describe('AmountUtils.parseAmount', () => {
  // --- Null/empty returns ---

  it('should return null for null', () => {
    expect(AmountUtils.parseAmount(null)).toBeNull();
  });

  it('should return null for undefined', () => {
    expect(AmountUtils.parseAmount(undefined)).toBeNull();
  });

  it('should return null for empty string', () => {
    expect(AmountUtils.parseAmount('')).toBeNull();
  });

  it('should return null for dash "-"', () => {
    expect(AmountUtils.parseAmount('-')).toBeNull();
  });

  // --- Numeric inputs (passthrough) ---

  it('should return number for numeric input', () => {
    expect(AmountUtils.parseAmount(123.45)).toBe(123.45);
  });

  it('should return 0 for zero', () => {
    expect(AmountUtils.parseAmount(0)).toBe(0);
  });

  it('should return negative number for negative input', () => {
    expect(AmountUtils.parseAmount(-500)).toBe(-500);
  });

  // --- String cleaning ---

  it('should strip commas: "1,000,000" -> 1000000', () => {
    expect(AmountUtils.parseAmount('1,000,000')).toBe(1000000);
  });

  it('should strip dollar sign: "$500" -> 500', () => {
    expect(AmountUtils.parseAmount('$500')).toBe(500);
  });

  it('should strip pound sign: "£500" -> 500', () => {
    expect(AmountUtils.parseAmount('£500')).toBe(500);
  });

  it('should strip euro sign: "€500" -> 500', () => {
    expect(AmountUtils.parseAmount('€500')).toBe(500);
  });

  it('should strip yen sign: "¥500" -> 500', () => {
    expect(AmountUtils.parseAmount('¥500')).toBe(500);
  });

  it('should strip parentheses but NOT negate: "(500)" -> 500', () => {
    // NOTE: Current behaviour strips parentheses without adding a negative sign.
    // Accounting convention treats (500) as negative, but this function returns positive.
    expect(AmountUtils.parseAmount('(500)')).toBe(500);
  });

  it('should handle combined symbols: "$1,234.56" -> 1234.56', () => {
    expect(AmountUtils.parseAmount('$1,234.56')).toBe(1234.56);
  });

  it('should trim whitespace: "  500  " -> 500', () => {
    expect(AmountUtils.parseAmount('  500  ')).toBe(500);
  });

  // --- Unparseable strings ---

  it('should return null for non-numeric string: "abc"', () => {
    expect(AmountUtils.parseAmount('abc')).toBeNull();
  });

  it('should return null for string that becomes empty after cleaning', () => {
    expect(AmountUtils.parseAmount('$')).toBeNull();
  });

  // --- Decimals ---

  it('should preserve decimal places: "123.45" -> 123.45', () => {
    expect(AmountUtils.parseAmount('123.45')).toBe(123.45);
  });

  it('should parse negative string: "-123.45" -> -123.45', () => {
    expect(AmountUtils.parseAmount('-123.45')).toBe(-123.45);
  });
});

describe('AmountUtils.validateAmount', () => {
  it('should return valid for null amount', () => {
    expect(AmountUtils.validateAmount(null)).toEqual({ isValid: true });
  });

  it('should return valid for zero', () => {
    expect(AmountUtils.validateAmount(0)).toEqual({ isValid: true });
  });

  it('should return valid for positive amount within range', () => {
    expect(AmountUtils.validateAmount(1000000)).toEqual({ isValid: true });
  });

  it('should return valid for negative amount within range', () => {
    expect(AmountUtils.validateAmount(-1000000)).toEqual({ isValid: true });
  });

  it('should return valid for max boundary: 999999999999.99', () => {
    expect(AmountUtils.validateAmount(999999999999.99)).toEqual({ isValid: true });
  });

  it('should return valid for min boundary: -999999999999.99', () => {
    expect(AmountUtils.validateAmount(-999999999999.99)).toEqual({ isValid: true });
  });

  it('should return invalid for amount exceeding max', () => {
    const result = AmountUtils.validateAmount(1000000000000);
    expect(result.isValid).toBe(false);
    expect(result.error).toContain('1000000000000');
  });

  it('should return invalid for amount below min', () => {
    const result = AmountUtils.validateAmount(-1000000000000);
    expect(result.isValid).toBe(false);
    expect(result.error).toContain('-1000000000000');
  });
});
