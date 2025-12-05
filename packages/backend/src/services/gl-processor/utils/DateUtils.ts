// services/gl-processor/utils/DateUtils.ts
export class DateUtils {
  /**
   * Parse transaction date string to Date object
   */
  static parseTransactionDate(dateStr: string): Date {
    // Handle DD/MM/YYYY format
    const ddmmyyyyPattern = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;
    const ddmmmyyPattern = /^(\d{1,2})\/([A-Za-z]{3})\/(\d{2})$/;
    const mmddyyPattern = /^(\d{1,2})\/(\d{1,2})\/(\d{2})$/; // MM/DD/YY format
    const ddmmmyyDashPattern = /^(\d{1,2})-([A-Za-z]{3})-(\d{2})$/; // NEW: DD-MMM-YY format

    if (ddmmyyyyPattern.test(dateStr)) {
      const [, day, month, year] = dateStr.match(ddmmyyyyPattern)!;
      // Use noon (12:00) to avoid timezone shift issues when converting to UTC
      return new Date(parseInt(year), parseInt(month) - 1, parseInt(day), 12, 0, 0);
    } else if (ddmmmyyPattern.test(dateStr)) {
      const [, day, monthName, year] = dateStr.match(ddmmmyyPattern)!;
      const monthMap: { [key: string]: number } = {
        jan: 0,
        feb: 1,
        mar: 2,
        apr: 3,
        may: 4,
        jun: 5,
        jul: 6,
        aug: 7,
        sep: 8,
        oct: 9,
        nov: 10,
        dec: 11,
      };

      const monthNum = monthMap[monthName.toLowerCase()];
      const fullYear = parseInt(year) + (parseInt(year) > 50 ? 1900 : 2000);
      // Use noon (12:00) to avoid timezone shift issues when converting to UTC
      return new Date(fullYear, monthNum, parseInt(day), 12, 0, 0);
    } else if (ddmmmyyDashPattern.test(dateStr)) {
      // NEW: Handle DD-MMM-YY format (dash-separated)
      const [, day, monthName, year] = dateStr.match(ddmmmyyDashPattern)!;
      const monthMap: { [key: string]: number } = {
        jan: 0,
        feb: 1,
        mar: 2,
        apr: 3,
        may: 4,
        jun: 5,
        jul: 6,
        aug: 7,
        sep: 8,
        oct: 9,
        nov: 10,
        dec: 11,
      };

      const monthNum = monthMap[monthName.toLowerCase()];
      const fullYear = parseInt(year) + (parseInt(year) > 50 ? 1900 : 2000);
      // Use noon (12:00) to avoid timezone shift issues when converting to UTC
      return new Date(fullYear, monthNum, parseInt(day), 12, 0, 0);
    } else if (mmddyyPattern.test(dateStr)) {
      // Handle MM/DD/YY format (assuming it's from Excel parsing)
      const [, month, day, year] = dateStr.match(mmddyyPattern)!;
      const fullYear = parseInt(year) + (parseInt(year) > 50 ? 1900 : 2000);
      // Use noon (12:00) to avoid timezone shift issues when converting to UTC
      return new Date(fullYear, parseInt(month) - 1, parseInt(day), 12, 0, 0);
    }

    // Fallback to current date if parsing fails
    return new Date();
  }

  static validateDateFormat(dateStr: string): {
    isValid: boolean;
    period?: string;
    error?: string;
  } {
    const ddmmyyyyPattern = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;
    const ddmmmyyPattern = /^(\d{1,2})\/([A-Za-z]{3})\/(\d{2})$/;
    const mmddyyPattern = /^(\d{1,2})\/(\d{1,2})\/(\d{2})$/; // MM/DD/YY format
    const ddmmmyyDashPattern = /^(\d{1,2})-([A-Za-z]{3})-(\d{2})$/; // NEW: DD-MMM-YY format

    // Handle DD/MM/YYYY format
    if (ddmmyyyyPattern.test(dateStr)) {
      const [, day, month, year] = dateStr.match(ddmmyyyyPattern)!;
      const period = `${year}-${month.padStart(2, "0")}`;
      return { isValid: true, period };
    }

    // Handle DD/MMM/YY format (slash-separated)
    else if (ddmmmyyPattern.test(dateStr)) {
      const [, day, monthName, year] = dateStr.match(ddmmmyyPattern)!;
      const monthMap: { [key: string]: number } = {
        jan: 0,
        feb: 1,
        mar: 2,
        apr: 3,
        may: 4,
        jun: 5,
        jul: 6,
        aug: 7,
        sep: 8,
        oct: 9,
        nov: 10,
        dec: 11,
      };

      const monthNum = monthMap[monthName.toLowerCase()];
      if (monthNum === undefined) {
        return {
          isValid: false,
          error: `Invalid month abbreviation "${monthName}"`,
        };
      }

      const fullYear = parseInt(year) + (parseInt(year) > 50 ? 1900 : 2000);
      const period = `${fullYear}-${(monthNum + 1)
        .toString()
        .padStart(2, "0")}`;
      return { isValid: true, period };
    }

    // NEW: Handle DD-MMM-YY format (dash-separated)
    else if (ddmmmyyDashPattern.test(dateStr)) {
      const [, day, monthName, year] = dateStr.match(ddmmmyyDashPattern)!;
      const monthMap: { [key: string]: number } = {
        jan: 0,
        feb: 1,
        mar: 2,
        apr: 3,
        may: 4,
        jun: 5,
        jul: 6,
        aug: 7,
        sep: 8,
        oct: 9,
        nov: 10,
        dec: 11,
      };

      const monthNum = monthMap[monthName.toLowerCase()];
      if (monthNum === undefined) {
        return {
          isValid: false,
          error: `Invalid month abbreviation "${monthName}"`,
        };
      }

      const fullYear = parseInt(year) + (parseInt(year) > 50 ? 1900 : 2000);
      const period = `${fullYear}-${(monthNum + 1)
        .toString()
        .padStart(2, "0")}`;
      return { isValid: true, period };
    }

    // Handle MM/DD/YY format (what Excel is giving you)
    else if (mmddyyPattern.test(dateStr)) {
      const [, month, day, year] = dateStr.match(mmddyyPattern)!;
      const fullYear = parseInt(year) + (parseInt(year) > 50 ? 1900 : 2000);
      const period = `${fullYear}-${month.padStart(2, "0")}`;
      return { isValid: true, period };
    }

    return {
      isValid: false,
      error: `Invalid date format "${dateStr}". Expected DD/MM/YYYY, DD/MMM/YY, DD-MMM-YY, or MM/DD/YY`,
    };
  }
}
