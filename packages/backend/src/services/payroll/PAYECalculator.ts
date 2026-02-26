/**
 * PAYECalculator
 *
 * Responsible for: Computing progressive PAYE (Pay As You Earn) income tax from configurable tax brackets
 * NOT responsible for: Loading tax configurations from the database (delegated to TaxConfigurationService)
 *
 * Key functions:
 *   - calculatePAYE: Computes tax on chargeable income using progressive bracket lookup
 *   - calculatePAYEFromGrossSalary: Calculates PAYE from gross salary with optional NSSF inclusion
 *   - calculateBatchPAYE: Batch-computes PAYE for multiple employees
 *   - calculateEffectiveTaxRate: Returns the effective tax rate as a percentage of gross salary
 *   - getDefaultTaxBrackets: Returns hardcoded Uganda PAYE brackets as a fallback
 *
 * Dependencies: None (pure calculation module with no external imports)
 *
 * Notes: PAYE is calculated on FULL gross salary (not after NSSF deduction) per Uganda tax law.
 *        Default Uganda brackets are kept for backward compatibility but production should use DB-configured brackets.
 *        All monetary amounts are rounded to the nearest whole number (UGX).
 */

export interface PAYETaxBracket {
  min: number;
  max: number | null; // null means infinity
  baseAmount: number;
  rate: number;
  threshold: number;
}

export interface TaxConfiguration {
  jurisdiction: string;
  taxBrackets: PAYETaxBracket[];
  currency?: string;
  roundingRule?: 'nearest' | 'up' | 'down';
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
   * DEFAULT Uganda PAYE tax brackets (UGX per month)
   * Based on URA progressive tax system
   *
   * This is kept for backward compatibility but should be replaced with
   * configuration from the database in production
   */
  private static readonly DEFAULT_UG_TAX_BRACKETS: PAYETaxBracket[] = [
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
   * Calculate PAYE tax on chargeable income using configurable tax brackets
   *
   * @param chargeableIncome - Monthly chargeable income
   * @param taxBrackets - Tax brackets to use (defaults to Uganda if not provided)
   * @returns Detailed PAYE calculation result
   *
   * @example
   * ```typescript
   * // Using default Uganda brackets
   * const result = PAYECalculator.calculatePAYE(500000);
   *
   * // Using custom brackets (e.g., Kenya)
   * const kenyaBrackets = [...];
   * const result = PAYECalculator.calculatePAYE(500000, kenyaBrackets);
   * ```
   */
  static calculatePAYE(
    chargeableIncome: number,
    taxBrackets: PAYETaxBracket[] = this.DEFAULT_UG_TAX_BRACKETS
  ): PAYECalculationResult {
    // Validate input
    if (chargeableIncome < 0) {
      throw new Error('Chargeable income cannot be negative');
    }

    if (!taxBrackets || taxBrackets.length === 0) {
      throw new Error('Tax brackets cannot be empty');
    }

    // Round to nearest currency unit (no decimals)
    chargeableIncome = Math.round(chargeableIncome);

    // Find applicable tax bracket
    const bracket = this.findTaxBracket(chargeableIncome, taxBrackets);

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
   * Calculate PAYE from gross salary with configurable NSSF rate
   *
   * IMPORTANT: In most jurisdictions, PAYE is calculated on the FULL GROSS SALARY
   * Social security (e.g., NSSF) is deducted AFTER PAYE calculation
   *
   * @param grossSalary - Gross monthly salary
   * @param nssfRate - Social security rate (default 0.05 for Uganda's 5%)
   * @param taxBrackets - Tax brackets to use (defaults to Uganda if not provided)
   * @param includeNSSF - If true, also calculates NSSF for net pay calculation
   * @returns PAYE calculation with optional NSSF breakdown
   */
  static calculatePAYEFromGrossSalary(
    grossSalary: number,
    nssfRate: number = 0.05,
    taxBrackets: PAYETaxBracket[] = this.DEFAULT_UG_TAX_BRACKETS,
    includeNSSF: boolean = true
  ): PAYECalculationResult & { grossSalary: number; nssfDeduction: number } {
    // Chargeable income = Full Gross Salary (no deductions before tax)
    const chargeableIncome = grossSalary;

    const payeResult = this.calculatePAYE(chargeableIncome, taxBrackets);

    // Calculate NSSF/social security for net pay calculation
    const nssfDeduction = includeNSSF ? Math.round(grossSalary * nssfRate) : 0;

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
   * @param nssfRate - Social security rate (default 0.05)
   * @param taxBrackets - Tax brackets to use (defaults to Uganda if not provided)
   * @returns Array of PAYE calculations
   */
  static calculateBatchPAYE(
    salaries: Array<{ employeeId: string; grossSalary: number; includeNSSF?: boolean }>,
    nssfRate: number = 0.05,
    taxBrackets: PAYETaxBracket[] = this.DEFAULT_UG_TAX_BRACKETS
  ): Array<{ employeeId: string } & ReturnType<typeof PAYECalculator.calculatePAYEFromGrossSalary>> {
    return salaries.map((entry) => ({
      employeeId: entry.employeeId,
      ...this.calculatePAYEFromGrossSalary(
        entry.grossSalary,
        nssfRate,
        taxBrackets,
        entry.includeNSSF ?? true
      ),
    }));
  }

  /**
   * Find the tax bracket for a given chargeable income
   */
  private static findTaxBracket(
    chargeableIncome: number,
    taxBrackets: PAYETaxBracket[]
  ): PAYETaxBracket | null {
    for (const bracket of taxBrackets) {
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
   * Get default tax brackets for reference (Uganda)
   *
   * @deprecated Use configuration from database instead
   */
  static getDefaultTaxBrackets(): PAYETaxBracket[] {
    return [...this.DEFAULT_UG_TAX_BRACKETS];
  }

  /**
   * Get default tax brackets for reference (backward compatibility)
   *
   * @deprecated Use getDefaultTaxBrackets() or load from database
   */
  static getTaxBrackets(): PAYETaxBracket[] {
    return this.getDefaultTaxBrackets();
  }

  /**
   * Calculate annual PAYE from monthly chargeable income
   */
  static calculateAnnualPAYE(
    monthlyChargeableIncome: number,
    taxBrackets: PAYETaxBracket[] = this.DEFAULT_UG_TAX_BRACKETS
  ): number {
    const monthlyPAYE = this.calculatePAYE(monthlyChargeableIncome, taxBrackets);
    return monthlyPAYE.taxAmount * 12;
  }

  /**
   * Calculate effective tax rate
   * (Actual tax paid / Gross income)
   */
  static calculateEffectiveTaxRate(
    grossSalary: number,
    taxBrackets: PAYETaxBracket[] = this.DEFAULT_UG_TAX_BRACKETS
  ): number {
    const result = this.calculatePAYEFromGrossSalary(grossSalary, 0, taxBrackets, false); // Don't include NSSF
    if (result.grossSalary === 0) return 0;
    return (result.taxAmount / result.grossSalary) * 100;
  }

  /**
   * Get tax bracket information for a given income
   */
  static getBracketInfo(
    chargeableIncome: number,
    taxBrackets: PAYETaxBracket[] = this.DEFAULT_UG_TAX_BRACKETS
  ): {
    bracket: PAYETaxBracket | null;
    nextBracket: PAYETaxBracket | null;
    distanceToNextBracket: number | null;
  } {
    const bracket = this.findTaxBracket(chargeableIncome, taxBrackets);

    if (!bracket) {
      return { bracket: null, nextBracket: null, distanceToNextBracket: null };
    }

    // Find next bracket
    const currentIndex = taxBrackets.indexOf(bracket);
    const nextBracket = currentIndex < taxBrackets.length - 1
      ? taxBrackets[currentIndex + 1]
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
