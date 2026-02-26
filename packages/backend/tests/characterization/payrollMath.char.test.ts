// CHARACTERIZATION TEST — describes current behaviour, not intended behaviour
import { describe, it, expect } from 'vitest';
import { recomputeNetPayForUpdate, UpdateInputs } from '../../src/services/payroll/payrollMath';

describe('recomputeNetPayForUpdate', () => {
  const baseInputs: UpdateInputs = {
    calculation: { grossSalary: 1000000, nssf: 50000, paye: 100000 },
    employmentType: 'employee',
    existing: { wht: 0, savings: 50000, advanceRepayment: 20000, otherDeductions: 10000 },
  };

  // --- Employee (non-contractor) calculations ---

  describe('Employee calculations', () => {
    it('should compute net pay with no overrides', () => {
      const result = recomputeNetPayForUpdate(baseInputs);
      // totalDeductions = nssf(50000) + paye(100000) + wht(0) + savings(50000) + advance(20000) + other(10000) = 230000
      // netPay = 1000000 - 230000 = 770000
      expect(result.netPay).toBe(770000);
      expect(result.wht).toBe(0);
      expect(result.nssf).toBe(50000);
      expect(result.paye).toBe(100000);
    });

    it('should use existing wht for employees (not recalculate)', () => {
      const inputs: UpdateInputs = {
        ...baseInputs,
        existing: { ...baseInputs.existing, wht: 60000 },
      };
      const result = recomputeNetPayForUpdate(inputs);
      expect(result.wht).toBe(60000);
    });

    it('should apply paye override when provided', () => {
      const inputs: UpdateInputs = {
        ...baseInputs,
        overrides: { paye: 80000 },
      };
      const result = recomputeNetPayForUpdate(inputs);
      expect(result.paye).toBe(80000);
      // netPay = 1000000 - (50000 + 80000 + 0 + 50000 + 20000 + 10000) = 790000
      expect(result.netPay).toBe(790000);
    });

    it('should apply all deduction overrides simultaneously', () => {
      const inputs: UpdateInputs = {
        ...baseInputs,
        overrides: { wht: 5000, savings: 30000, advanceRepayment: 0, otherDeductions: 0, paye: 90000 },
      };
      const result = recomputeNetPayForUpdate(inputs);
      // totalDeductions = 50000 + 90000 + 5000 + 30000 + 0 + 0 = 175000
      expect(result.netPay).toBe(825000);
      expect(result.wht).toBe(5000);
      expect(result.paye).toBe(90000);
    });
  });

  // --- Contractor calculations ---

  describe('Contractor calculations', () => {
    it('should auto-calculate wht at default 6% for contractors', () => {
      const inputs: UpdateInputs = {
        ...baseInputs,
        employmentType: 'contractor',
      };
      const result = recomputeNetPayForUpdate(inputs);
      expect(result.wht).toBe(Math.round(1000000 * 0.06)); // 60000
    });

    it('should auto-calculate wht at custom rate for contractors', () => {
      const inputs: UpdateInputs = {
        ...baseInputs,
        employmentType: 'contractor',
        whtRate: 0.10,
      };
      const result = recomputeNetPayForUpdate(inputs);
      expect(result.wht).toBe(Math.round(1000000 * 0.10)); // 100000
    });

    it('should use override wht even for contractors when provided', () => {
      const inputs: UpdateInputs = {
        ...baseInputs,
        employmentType: 'contractor',
        overrides: { wht: 75000 },
      };
      const result = recomputeNetPayForUpdate(inputs);
      expect(result.wht).toBe(75000);
    });
  });

  // --- Edge cases ---

  describe('Edge cases', () => {
    it('should handle zero gross salary', () => {
      const inputs: UpdateInputs = {
        calculation: { grossSalary: 0, nssf: 0, paye: 0 },
        employmentType: 'employee',
        existing: { wht: 0, savings: 0, advanceRepayment: 0, otherDeductions: 0 },
      };
      const result = recomputeNetPayForUpdate(inputs);
      expect(result.netPay).toBe(0);
      expect(result.wht).toBe(0);
    });

    it('should allow negative netPay when deductions exceed gross', () => {
      const inputs: UpdateInputs = {
        calculation: { grossSalary: 100000, nssf: 50000, paye: 100000 },
        employmentType: 'employee',
        existing: { wht: 0, savings: 50000, advanceRepayment: 0, otherDeductions: 0 },
      };
      const result = recomputeNetPayForUpdate(inputs);
      // netPay = 100000 - (50000 + 100000 + 0 + 50000 + 0 + 0) = -100000
      expect(result.netPay).toBe(-100000);
    });

    it('should return calculation.nssf unchanged (pass-through)', () => {
      const result = recomputeNetPayForUpdate(baseInputs);
      expect(result.nssf).toBe(baseInputs.calculation.nssf);
    });

    it('should default whtRate to 0.06 for contractors', () => {
      const inputs: UpdateInputs = {
        calculation: { grossSalary: 500000, nssf: 0, paye: 0 },
        employmentType: 'contractor',
        existing: { wht: 0, savings: 0, advanceRepayment: 0, otherDeductions: 0 },
      };
      const result = recomputeNetPayForUpdate(inputs);
      expect(result.wht).toBe(Math.round(500000 * 0.06)); // 30000
    });

    it('should default overrides to empty object when not provided', () => {
      const inputs: UpdateInputs = {
        calculation: { grossSalary: 500000, nssf: 25000, paye: 50000 },
        employmentType: 'employee',
        existing: { wht: 10000, savings: 5000, advanceRepayment: 0, otherDeductions: 0 },
      };
      const result = recomputeNetPayForUpdate(inputs);
      // Uses existing values for all deductions
      expect(result.wht).toBe(10000);
      expect(result.netPay).toBe(500000 - (25000 + 50000 + 10000 + 5000 + 0 + 0));
    });
  });
});
