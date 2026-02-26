/**
 * AmountUtils
 *
 * Responsible for: Parsing raw amount values from uploaded files into numbers and validating that amounts fall within acceptable ranges.
 * NOT responsible for: Financial calculations or trial balance checks (delegates to ValidationEngine and GLFileProcessor).
 *
 * Key functions:
 *   - parseAmount: Converts raw string/number values (with commas, currency symbols, parentheses) to numeric amounts or null.
 *   - validateAmount: Checks that a parsed amount is within the allowed range (+/- 999,999,999,999.99).
 *
 * Dependencies: None
 *
 * Notes: parseAmount returns null (not 0) for empty, missing, or unparseable values. Currency symbols ($, GBP, EUR, JPY) and thousands separators are stripped before parsing.
 */
export class AmountUtils {
  /**
   * Utility method to parse amount values
   */
  static parseAmount(value: any): number | null {
    if (
      value === null ||
      value === undefined ||
      value === "" ||
      value === "-"
    ) {
      return null;
    }

    // Convert to string and clean up
    const cleanValue = value
      .toString()
      .replace(/,/g, "") // Remove commas
      .replace(/[()]/g, "") // Remove parentheses
      .replace(/[$£€¥]/g, "") // Remove currency symbols
      .trim();

    if (cleanValue === "") {
      return null;
    }

    const parsed = parseFloat(cleanValue);
    return isNaN(parsed) ? null : parsed;
  }

  static validateAmount(amount: number | null): {
    isValid: boolean;
    error?: string;
  } {
    if (amount === null) return { isValid: true };

    const maxAmount = 999999999999.99;
    const minAmount = -999999999999.99;

    if (amount > maxAmount || amount < minAmount) {
      return {
        isValid: false,
        error: `Amount ${amount} is outside allowed range`,
      };
    }

    return { isValid: true };
  }
}
