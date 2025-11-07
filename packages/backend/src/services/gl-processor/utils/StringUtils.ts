// services/gl-processor/utils/StringUtils.ts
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
