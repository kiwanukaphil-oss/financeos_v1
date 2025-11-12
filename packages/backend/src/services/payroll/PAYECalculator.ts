// services/payroll/PAYECalculator.ts
/**
 * PAYE (Pay As You Earn) Tax Calculator for Uganda
 *
 * Implements progressive tax brackets as per Uganda Revenue Authority (URA) regulations
 *
 * Tax Brackets (UGX per month):
 * - 0 – 235,000: 0%
 * - 235,001 – 335,000: 10% of amount above 235,000
 * - 335,001 – 410,000: 10,000 + 20% of amount above 335,000
 * - 410,001 – 10,000,000: 25,000 + 30% of amount above 410,000
 * - Above 10,000,000: 2,902,000 + 40% of amount above 10,000,000
 */

export interface PAYETaxBracket {
  min: number;
  max: number | null; // null means infinity
  baseAmount: number;
  rate: number;
  threshold: number;
}

export interface PAYECalculationResult {
  chargeableIncome: number;
  taxBracket: string;
  taxRate: number;
  taxAmount: number;
  netIncome: number;
  breakdown: {
    bracketMin: number;
    bracketMax: number | null;
    baseAmount: number;
    excessAmount: number;
    taxOnExcess: number;
  };
}

export class PAYECalculator {
  /**
   * Uganda PAYE tax brackets (UGX per month)
   * Based on URA progressive tax system
   */
  private static readonly TAX_BRACKETS: PAYETaxBracket[] = [
    {
      min: 0,
      max: 235000,
      baseAmount: 0,
      rate: 0,
      threshold: 0,
    },
    {
      min: 235001,
      max: 335000,
      baseAmount: 0,
      rate: 0.10, // 10%
      threshold: 235000,
    },
    {
      min: 335001,
      max: 410000,
      baseAmount: 10000,
      rate: 0.20, // 20%
      threshold: 335000,
    },
    {
      min: 410001,
      max: 10000000,
      baseAmount: 25000,
      rate: 0.30, // 30%
      threshold: 410000,
    },
    {
      min: 10000001,
      max: null, // Infinity
      baseAmount: 2902000,
      rate: 0.40, // 40%
      threshold: 10000000,
    },
  ];

  /**
   * Calculate PAYE tax on chargeable income
   *
   * @param chargeableIncome - Monthly chargeable income in UGX
   * @returns Detailed PAYE calculation result
   *
   * @example
   * ```typescript
   * const result = PAYECalculator.calculatePAYE(500000);
   * // Returns: { taxAmount: 52000, netIncome: 448000, ... }
   * ```
   */
  static calculatePAYE(chargeableIncome: number): PAYECalculationResult {
    // Validate input
    if (chargeableIncome < 0) {
      throw new Error('Chargeable income cannot be negative');
    }

    // Round to nearest UGX (no decimals)
    chargeableIncome = Math.round(chargeableIncome);

    // Find applicable tax bracket
    const bracket = this.findTaxBracket(chargeableIncome);

    if (!bracket) {
      throw new Error('Could not determine tax bracket');
    }

    // Calculate tax
    const excessAmount = Math.max(0, chargeableIncome - bracket.threshold);
    const taxOnExcess = excessAmount * bracket.rate;
    const taxAmount = bracket.baseAmount + taxOnExcess;
    const netIncome = chargeableIncome - taxAmount;

    return {
      chargeableIncome,
      taxBracket: this.formatBracketRangeClean(bracket),
      taxRate: bracket.rate,
      taxAmount: Math.round(taxAmount),
      netIncome: Math.round(netIncome),
      breakdown: {
        bracketMin: bracket.min,
        bracketMax: bracket.max,
        baseAmount: bracket.baseAmount,
        excessAmount: Math.round(excessAmount),
        taxOnExcess: Math.round(taxOnExcess),
      },
    };
  }

  /**
   * Calculate PAYE from gross salary
   *
   * IMPORTANT: In Uganda, PAYE is calculated on the FULL GROSS SALARY
   * NSSF (5% of gross) is deducted AFTER PAYE calculation
   *
   * @param grossSalary - Gross monthly salary in UGX
   * @param includeNSSF - If true, also calculates NSSF (5% of gross) for net pay calculation
   * @returns PAYE calculation with optional NSSF breakdown
   */
  static calculatePAYEFromGrossSalary(
    grossSalary: number,
    includeNSSF: boolean = true
  ): PAYECalculationResult & { grossSalary: number; nssfDeduction: number } {
    // In Uganda: Chargeable income = Full Gross Salary (no deductions)
    const chargeableIncome = grossSalary;

    const payeResult = this.calculatePAYE(chargeableIncome);

    // Calculate NSSF (5% of gross) for net pay calculation
    const nssfDeduction = includeNSSF ? Math.round(grossSalary * 0.05) : 0;

    // Calculate correct net income: Gross - PAYE - NSSF
    const netIncome = Math.round(grossSalary - payeResult.taxAmount - nssfDeduction);

    return {
      ...payeResult,
      grossSalary: Math.round(grossSalary),
      nssfDeduction: nssfDeduction,
      netIncome: netIncome, // Override netIncome to include NSSF deduction
    };
  }

  /**
   * Batch calculate PAYE for multiple employees
   *
   * @param salaries - Array of gross salaries
   * @returns Array of PAYE calculations
   */
  static calculateBatchPAYE(
    salaries: Array<{ employeeId: string; grossSalary: number; includeNSSF?: boolean }>
  ): Array<{ employeeId: string } & ReturnType<typeof PAYECalculator.calculatePAYEFromGrossSalary>> {
    return salaries.map((entry) => ({
      employeeId: entry.employeeId,
      ...this.calculatePAYEFromGrossSalary(entry.grossSalary, entry.includeNSSF ?? true),
    }));
  }

  /**
   * Find the tax bracket for a given chargeable income
   */
  private static findTaxBracket(chargeableIncome: number): PAYETaxBracket | null {
    for (const bracket of this.TAX_BRACKETS) {
      if (chargeableIncome >= bracket.min) {
        if (bracket.max === null || chargeableIncome <= bracket.max) {
          return bracket;
        }
      }
    }
    return null;
  }

  /**
   * Format tax bracket range for display
   */
  private static formatBracketRange(bracket: PAYETaxBracket): string {
    const min = bracket.min.toLocaleString('en-UG');
    const max = bracket.max === null ? '∞' : bracket.max.toLocaleString('en-UG');
    return `UGX ${min} - ${max}`;
  }

  /**
   * Get all tax brackets for reference
   */
  static getTaxBrackets(): PAYETaxBracket[] {
    return [...this.TAX_BRACKETS];
  }

  /**
   * Calculate annual PAYE from monthly chargeable income
   */
  static calculateAnnualPAYE(monthlyChargeableIncome: number): number {
    const monthlyPAYE = this.calculatePAYE(monthlyChargeableIncome);
    return monthlyPAYE.taxAmount * 12;
  }

  /**
   * Calculate effective tax rate
   * (Actual tax paid / Gross income)
   */
  static calculateEffectiveTaxRate(grossSalary: number): number {
    const result = this.calculatePAYEFromGrossSalary(grossSalary, false); // Don't include NSSF
    if (result.grossSalary === 0) return 0;
    return (result.taxAmount / result.grossSalary) * 100;
  }

  /**
   * Get tax bracket information for a given income
   */
  static getBracketInfo(chargeableIncome: number): {
    bracket: PAYETaxBracket | null;
    nextBracket: PAYETaxBracket | null;
    distanceToNextBracket: number | null;
  } {
    const bracket = this.findTaxBracket(chargeableIncome);

    if (!bracket) {
      return { bracket: null, nextBracket: null, distanceToNextBracket: null };
    }

    // Find next bracket
    const currentIndex = this.TAX_BRACKETS.indexOf(bracket);
    const nextBracket = currentIndex < this.TAX_BRACKETS.length - 1
      ? this.TAX_BRACKETS[currentIndex + 1]
      : null;

    const distanceToNextBracket = nextBracket
      ? nextBracket.min - chargeableIncome
      : null;

    return { bracket, nextBracket, distanceToNextBracket };
  }

  // Clean replacement for display to avoid encoding artifacts
  private static formatBracketRangeClean(bracket: PAYETaxBracket): string {
    const min = bracket.min.toLocaleString('en-UG');
    const max = bracket.max === null ? 'Infinity' : bracket.max.toLocaleString('en-UG');
    return `UGX ${min} - ${max}`;
  }
}

// Export helper functions for common calculations
export const calculatePAYE = PAYECalculator.calculatePAYE.bind(PAYECalculator);
export const calculatePAYEFromGrossSalary = PAYECalculator.calculatePAYEFromGrossSalary.bind(PAYECalculator);
export const calculateBatchPAYE = PAYECalculator.calculateBatchPAYE.bind(PAYECalculator);
