// CHARACTERIZATION TEST — describes current behaviour, not intended behaviour
import { describe, it, expect } from 'vitest';
import { PAYECalculator, PAYETaxBracket } from '../../src/services/payroll/PAYECalculator';

// --- Migrated from PAYECalculator.config.test.ts (12 original tests) ---

describe('PAYECalculator', () => {
  describe('Default Uganda Configuration', () => {
    it('should calculate PAYE using default Uganda brackets', () => {
      const result = PAYECalculator.calculatePAYE(500000);
      // 500,000 falls in 410,001–10,000,000 bracket (30%)
      // Tax = 25,000 + (500,000 - 410,000) * 0.30 = 52,000
      expect(result.taxAmount).toBe(52000);
      expect(result.chargeableIncome).toBe(500000);
      expect(result.taxRate).toBe(0.3);
    });

    it('should calculate PAYE with NSSF deduction', () => {
      const result = PAYECalculator.calculatePAYEFromGrossSalary(500000, 0.05);
      expect(result.grossSalary).toBe(500000);
      expect(result.nssfDeduction).toBe(25000);
      expect(result.taxAmount).toBe(52000);
      expect(result.netIncome).toBe(423000); // 500,000 - 52,000 - 25,000
    });
  });

  describe('Custom Kenya Configuration', () => {
    const kenyaTaxBrackets: PAYETaxBracket[] = [
      { min: 0, max: 24000, baseAmount: 0, rate: 0.1, threshold: 0 },
      { min: 24001, max: 32333, baseAmount: 2400, rate: 0.25, threshold: 24000 },
      { min: 32334, max: 500000, baseAmount: 4483, rate: 0.3, threshold: 32333 },
      { min: 500001, max: 800000, baseAmount: 144783, rate: 0.325, threshold: 500000 },
      { min: 800001, max: null, baseAmount: 242283, rate: 0.35, threshold: 800000 },
    ];

    it('should calculate PAYE using Kenya brackets', () => {
      const result = PAYECalculator.calculatePAYE(100000, kenyaTaxBrackets);
      // 100,000 in 32,334–500,000 bracket: 4,483 + (100,000 - 32,333) * 0.30 = 24,783
      expect(result.taxAmount).toBe(24783);
      expect(result.chargeableIncome).toBe(100000);
      expect(result.taxRate).toBe(0.3);
    });

    it('should calculate Kenya PAYE with 6% NSSF', () => {
      const result = PAYECalculator.calculatePAYEFromGrossSalary(100000, 0.06, kenyaTaxBrackets, true);
      expect(result.grossSalary).toBe(100000);
      expect(result.nssfDeduction).toBe(6000);
      expect(result.taxAmount).toBe(24783);
      expect(result.netIncome).toBe(69217);
    });
  });

  describe('Edge Cases', () => {
    it('should handle zero income', () => {
      const result = PAYECalculator.calculatePAYE(0);
      expect(result.taxAmount).toBe(0);
      expect(result.netIncome).toBe(0);
    });

    it('should handle income in first tax-free bracket', () => {
      const result = PAYECalculator.calculatePAYE(200000);
      expect(result.taxAmount).toBe(0);
      expect(result.netIncome).toBe(200000);
    });

    it('should throw error for negative income', () => {
      expect(() => PAYECalculator.calculatePAYE(-1000)).toThrow('Chargeable income cannot be negative');
    });

    it('should throw error for empty tax brackets', () => {
      expect(() => PAYECalculator.calculatePAYE(100000, [])).toThrow('Tax brackets cannot be empty');
    });
  });

  describe('Batch Calculations', () => {
    it('should calculate batch PAYE with default Uganda configuration', () => {
      const salaries = [
        { employeeId: 'EMP-001', grossSalary: 300000 },
        { employeeId: 'EMP-002', grossSalary: 500000 },
        { employeeId: 'EMP-003', grossSalary: 1000000 },
      ];
      const results = PAYECalculator.calculateBatchPAYE(salaries);
      expect(results).toHaveLength(3);
      // 300,000 in 235,001–335,000 bracket: 0 + (300,000 - 235,000) * 0.10 = 6,500
      expect(results[0].taxAmount).toBe(6500);
      expect(results[1].taxAmount).toBe(52000);
      expect(results[2].taxAmount).toBe(202000);
    });
  });

  describe('Tax Bracket Information', () => {
    it('should return correct bracket info for given income', () => {
      const info = PAYECalculator.getBracketInfo(400000);
      expect(info.bracket).toBeDefined();
      expect(info.bracket?.min).toBe(335001);
      expect(info.bracket?.max).toBe(410000);
      expect(info.bracket?.rate).toBe(0.2);
      expect(info.nextBracket).toBeDefined();
      expect(info.nextBracket?.rate).toBe(0.3);
      expect(info.distanceToNextBracket).toBe(10001);
    });
  });

  describe('Effective Tax Rate', () => {
    it('should calculate correct effective tax rate', () => {
      const effectiveRate = PAYECalculator.calculateEffectiveTaxRate(500000);
      expect(effectiveRate).toBeCloseTo(10.4, 1);
    });

    it('should handle zero income for effective tax rate', () => {
      expect(PAYECalculator.calculateEffectiveTaxRate(0)).toBe(0);
    });
  });

  // --- Additional characterization tests ---

  describe('Bracket boundary precision', () => {
    it('should return 0 tax at exactly 235000 (top of tax-free bracket)', () => {
      const result = PAYECalculator.calculatePAYE(235000);
      expect(result.taxAmount).toBe(0);
      expect(result.taxRate).toBe(0);
    });

    it('should apply 10% at 235001', () => {
      const result = PAYECalculator.calculatePAYE(235001);
      expect(result.taxRate).toBe(0.10);
      // Tax = 0 + (235001 - 235000) * 0.10 = 0.10 -> rounds to 0
      expect(result.taxAmount).toBe(0);
    });

    it('should compute tax at exactly 335000 (top of 10% bracket)', () => {
      const result = PAYECalculator.calculatePAYE(335000);
      // Tax = 0 + (335000 - 235000) * 0.10 = 10,000
      expect(result.taxAmount).toBe(10000);
      expect(result.taxRate).toBe(0.10);
    });

    it('should compute tax at 335001 (start of 20% bracket)', () => {
      const result = PAYECalculator.calculatePAYE(335001);
      // Tax = 10000 + (335001 - 335000) * 0.20 = 10000.20 -> rounds to 10000
      expect(result.taxAmount).toBe(10000);
      expect(result.taxRate).toBe(0.20);
    });

    it('should compute tax at exactly 410000 (top of 20% bracket)', () => {
      const result = PAYECalculator.calculatePAYE(410000);
      // Tax = 10000 + (410000 - 335000) * 0.20 = 10000 + 15000 = 25000
      expect(result.taxAmount).toBe(25000);
      expect(result.taxRate).toBe(0.20);
    });

    it('should compute tax at 410001 (start of 30% bracket)', () => {
      const result = PAYECalculator.calculatePAYE(410001);
      // Tax = 25000 + (410001 - 410000) * 0.30 = 25000.30 -> rounds to 25000
      expect(result.taxAmount).toBe(25000);
      expect(result.taxRate).toBe(0.30);
    });

    it('should compute tax at exactly 10000000 (top of 30% bracket)', () => {
      const result = PAYECalculator.calculatePAYE(10000000);
      // Tax = 25000 + (10000000 - 410000) * 0.30 = 25000 + 2877000 = 2902000
      expect(result.taxAmount).toBe(2902000);
      expect(result.taxRate).toBe(0.30);
    });

    it('should compute tax at 10000001 (start of 40% bracket)', () => {
      const result = PAYECalculator.calculatePAYE(10000001);
      // Tax = 2902000 + (10000001 - 10000000) * 0.40 = 2902000.40 -> rounds to 2902000
      expect(result.taxAmount).toBe(2902000);
      expect(result.taxRate).toBe(0.40);
    });

    it('should compute tax for very high income in 40% bracket', () => {
      const result = PAYECalculator.calculatePAYE(20000000);
      // Tax = 2902000 + (20000000 - 10000000) * 0.40 = 2902000 + 4000000 = 6902000
      expect(result.taxAmount).toBe(6902000);
    });
  });

  describe('calculatePAYE rounding', () => {
    it('should round chargeableIncome before calculating', () => {
      const result = PAYECalculator.calculatePAYE(500000.6);
      expect(result.chargeableIncome).toBe(500001);
    });
  });

  describe('calculateAnnualPAYE', () => {
    it('should return 12x the monthly PAYE', () => {
      const annual = PAYECalculator.calculateAnnualPAYE(500000);
      const monthly = PAYECalculator.calculatePAYE(500000);
      expect(annual).toBe(monthly.taxAmount * 12);
    });

    it('should handle zero income', () => {
      expect(PAYECalculator.calculateAnnualPAYE(0)).toBe(0);
    });
  });

  describe('getDefaultTaxBrackets / getTaxBrackets', () => {
    it('should return 5 brackets', () => {
      expect(PAYECalculator.getDefaultTaxBrackets()).toHaveLength(5);
    });

    it('should return a defensive copy', () => {
      const brackets1 = PAYECalculator.getDefaultTaxBrackets();
      const brackets2 = PAYECalculator.getDefaultTaxBrackets();
      expect(brackets1).not.toBe(brackets2); // Different array references
      expect(brackets1).toEqual(brackets2);   // Same content
    });

    it('getTaxBrackets should return same result as getDefaultTaxBrackets', () => {
      expect(PAYECalculator.getTaxBrackets()).toEqual(PAYECalculator.getDefaultTaxBrackets());
    });
  });

  describe('calculateBatchPAYE edge cases', () => {
    it('should handle empty salaries array', () => {
      const results = PAYECalculator.calculateBatchPAYE([]);
      expect(results).toHaveLength(0);
    });

    it('should default includeNSSF to true when not specified', () => {
      const results = PAYECalculator.calculateBatchPAYE([
        { employeeId: 'E1', grossSalary: 500000 },
      ]);
      expect(results[0].nssfDeduction).toBe(25000); // 5% default
    });

    it('should respect includeNSSF=false per employee', () => {
      const results = PAYECalculator.calculateBatchPAYE([
        { employeeId: 'E1', grossSalary: 500000, includeNSSF: false },
      ]);
      expect(results[0].nssfDeduction).toBe(0);
    });
  });

  describe('calculatePAYEFromGrossSalary with includeNSSF=false', () => {
    it('should set nssfDeduction to 0 when includeNSSF=false', () => {
      const result = PAYECalculator.calculatePAYEFromGrossSalary(500000, 0.05, undefined, false);
      expect(result.nssfDeduction).toBe(0);
      expect(result.netIncome).toBe(500000 - 52000); // gross - PAYE only
    });
  });

  describe('getBracketInfo edge cases', () => {
    it('should return null bracket for income that falls outside all brackets (gap)', () => {
      // Brackets have explicit min/max, so this tests the no-match case
      const singleBracket: PAYETaxBracket[] = [
        { min: 100, max: 200, baseAmount: 0, rate: 0.1, threshold: 100 },
      ];
      const info = PAYECalculator.getBracketInfo(50, singleBracket);
      expect(info.bracket).toBeNull();
      expect(info.nextBracket).toBeNull();
    });

    it('should return null nextBracket for highest bracket', () => {
      const info = PAYECalculator.getBracketInfo(20000000); // In 40% bracket (top)
      expect(info.bracket).toBeDefined();
      expect(info.nextBracket).toBeNull();
      expect(info.distanceToNextBracket).toBeNull();
    });
  });
});
