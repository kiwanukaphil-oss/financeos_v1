/**
 * StringUtils
 *
 * Responsible for: Providing string cleaning and normalization utilities for GL file processing.
 * NOT responsible for: Parsing or validating domain-specific values (delegates to AmountUtils, DateUtils, and ValidationEngine).
 *
 * Key functions:
 *   - cleanString: Trims whitespace and converts null/undefined values to empty strings.
 *
 * Dependencies: None
 *
 * Notes: Returns empty string (not null) for null/undefined inputs to simplify downstream null checks in FileParser's field mapping.
 */
export class StringUtils {
  /**
   * Utility method to clean string values
   */
  static cleanString(value: any): string {
    if (value === null || value === undefined) {
      return "";
    }
    return value.toString().trim();
  }
}
