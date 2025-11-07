// services/gl-processor/utils/AmountUtils.ts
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
