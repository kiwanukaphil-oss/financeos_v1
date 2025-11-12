// services/payroll/__tests__/PAYECalculator.config.test.ts
/**
 * Tests for configurable PAYE Calculator
 *
 * Demonstrates how tax calculations work with custom configurations
 */

import { PAYECalculator, PAYETaxBracket } from '../PAYECalculator';

describe('PAYECalculator - Configuration-Driven', () => {
  describe('Default Uganda Configuration', () => {
    it('should calculate PAYE using default Uganda brackets', () => {
      const result = PAYECalculator.calculatePAYE(500000);

      // Expected: 500,000 falls in 410,001 - 10,000,000 bracket (30%)
      // Tax = 25,000 + (500,000 - 410,000) * 0.30 = 25,000 + 27,000 = 52,000
      expect(result.taxAmount).toBe(52000);
      expect(result.chargeableIncome).toBe(500000);
      expect(result.taxRate).toBe(0.3);
    });

    it('should calculate PAYE with NSSF deduction', () => {
      const result = PAYECalculator.calculatePAYEFromGrossSalary(500000, 0.05);

      expect(result.grossSalary).toBe(500000);
      expect(result.nssfDeduction).toBe(25000); // 5% of 500,000
      expect(result.taxAmount).toBe(52000); // PAYE on full gross
      expect(result.netIncome).toBe(423000); // 500,000 - 52,000 - 25,000
    });
  });

  describe('Custom Kenya Configuration', () => {
    const kenyaTaxBrackets: PAYETaxBracket[] = [
      {
        min: 0,
        max: 24000,
        baseAmount: 0,
        rate: 0.1,
        threshold: 0,
      },
      {
        min: 24001,
        max: 32333,
        baseAmount: 2400,
        rate: 0.25,
        threshold: 24000,
      },
      {
        min: 32334,
        max: 500000,
        baseAmount: 4483,
        rate: 0.3,
        threshold: 32333,
      },
      {
        min: 500001,
        max: 800000,
        baseAmount: 144783,
        rate: 0.325,
        threshold: 500000,
      },
      {
        min: 800001,
        max: null,
        baseAmount: 242283,
        rate: 0.35,
        threshold: 800000,
      },
    ];

    it('should calculate PAYE using Kenya brackets', () => {
      const result = PAYECalculator.calculatePAYE(100000, kenyaTaxBrackets);

      // Expected: 100,000 falls in 32,334 - 500,000 bracket (30%)
      // Tax = 4,483 + (100,000 - 32,333) * 0.30 = 4,483 + 20,300 = 24,783
      expect(result.taxAmount).toBe(24783);
      expect(result.chargeableIncome).toBe(100000);
      expect(result.taxRate).toBe(0.3);
    });

    it('should calculate Kenya PAYE with 6% NSSF', () => {
      const result = PAYECalculator.calculatePAYEFromGrossSalary(
        100000,
        0.06, // Kenya NSSF rate
        kenyaTaxBrackets,
        true
      );

      expect(result.grossSalary).toBe(100000);
      expect(result.nssfDeduction).toBe(6000); // 6% of 100,000
      expect(result.taxAmount).toBe(24783);
      expect(result.netIncome).toBe(69217); // 100,000 - 24,783 - 6,000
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

      // Uganda: 0-235,000 is tax-free
      expect(result.taxAmount).toBe(0);
      expect(result.netIncome).toBe(200000);
    });

    it('should throw error for negative income', () => {
      expect(() => {
        PAYECalculator.calculatePAYE(-1000);
      }).toThrow('Chargeable income cannot be negative');
    });

    it('should throw error for empty tax brackets', () => {
      expect(() => {
        PAYECalculator.calculatePAYE(100000, []);
      }).toThrow('Tax brackets cannot be empty');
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
      expect(results[0].taxAmount).toBe(3000); // (300,000 - 235,000) * 10%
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
      expect(info.distanceToNextBracket).toBe(10001); // 410,001 - 400,000
    });
  });

  describe('Effective Tax Rate', () => {
    it('should calculate correct effective tax rate', () => {
      // For 500,000 gross: Tax = 52,000, Effective rate = 10.4%
      const effectiveRate = PAYECalculator.calculateEffectiveTaxRate(500000);

      expect(effectiveRate).toBeCloseTo(10.4, 1);
    });

    it('should handle zero income for effective tax rate', () => {
      const effectiveRate = PAYECalculator.calculateEffectiveTaxRate(0);

      expect(effectiveRate).toBe(0);
    });
  });
});
