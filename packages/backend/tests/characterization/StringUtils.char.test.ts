// CHARACTERIZATION TEST — describes current behaviour, not intended behaviour
import { describe, it, expect } from 'vitest';
import { StringUtils } from '../../src/services/gl-processor/utils/StringUtils';

describe('StringUtils.cleanString', () => {
  it('should return empty string for null', () => {
    expect(StringUtils.cleanString(null)).toBe('');
  });

  it('should return empty string for undefined', () => {
    expect(StringUtils.cleanString(undefined)).toBe('');
  });

  it('should trim leading whitespace', () => {
    expect(StringUtils.cleanString('  hello')).toBe('hello');
  });

  it('should trim trailing whitespace', () => {
    expect(StringUtils.cleanString('hello  ')).toBe('hello');
  });

  it('should trim both leading and trailing whitespace', () => {
    expect(StringUtils.cleanString('  hello  ')).toBe('hello');
  });

  it('should convert number to trimmed string', () => {
    expect(StringUtils.cleanString(42)).toBe('42');
  });

  it('should convert boolean to string', () => {
    expect(StringUtils.cleanString(true)).toBe('true');
  });

  it('should handle empty string', () => {
    expect(StringUtils.cleanString('')).toBe('');
  });

  it('should preserve internal whitespace', () => {
    expect(StringUtils.cleanString('hello world')).toBe('hello world');
  });

  it('should handle string with only whitespace', () => {
    expect(StringUtils.cleanString('   ')).toBe('');
  });
});
