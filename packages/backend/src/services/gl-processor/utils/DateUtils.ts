// services/gl-processor/utils/DateUtils.ts

const MONTH_MAP: { [key: string]: number } = {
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

export class DateUtils {
  /**
   * Parse various date formats and return ISO date string (YYYY-MM-DD).
   * This is the primary function for storing dates - returns a simple string
   * with no timezone complications.
   */
  static parseTransactionDate(dateStr: string): string {
    // Handle ISO format: YYYY-MM-DD or YYYY-MM-DDTHH:MM:SS...
    const isoPattern = /^(\d{4})-(\d{2})-(\d{2})/;
    // Handle DD/MM/YYYY format
    const ddmmyyyyPattern = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;
    const ddmmmyyPattern = /^(\d{1,2})\/([A-Za-z]{3})\/(\d{2})$/;
    const mmddyyPattern = /^(\d{1,2})\/(\d{1,2})\/(\d{2})$/; // MM/DD/YY format
    const ddmmmyyDashPattern = /^(\d{1,2})-([A-Za-z]{3})-(\d{2})$/; // DD-MMM-YY format

    let year: number;
    let month: number;
    let day: number;

    if (isoPattern.test(dateStr)) {
      const [, y, m, d] = dateStr.match(isoPattern)!;
      year = parseInt(y);
      month = parseInt(m);
      day = parseInt(d);
    } else if (ddmmyyyyPattern.test(dateStr)) {
      const [, d, m, y] = dateStr.match(ddmmyyyyPattern)!;
      year = parseInt(y);
      month = parseInt(m);
      day = parseInt(d);
    } else if (ddmmmyyPattern.test(dateStr)) {
      const [, d, monthName, y] = dateStr.match(ddmmmyyPattern)!;
      const monthNum = MONTH_MAP[monthName.toLowerCase()];
      const fullYear = parseInt(y) + (parseInt(y) > 50 ? 1900 : 2000);
      year = fullYear;
      month = monthNum + 1;
      day = parseInt(d);
    } else if (ddmmmyyDashPattern.test(dateStr)) {
      const [, d, monthName, y] = dateStr.match(ddmmmyyDashPattern)!;
      const monthNum = MONTH_MAP[monthName.toLowerCase()];
      const fullYear = parseInt(y) + (parseInt(y) > 50 ? 1900 : 2000);
      year = fullYear;
      month = monthNum + 1;
      day = parseInt(d);
    } else if (mmddyyPattern.test(dateStr)) {
      const [, m, d, y] = dateStr.match(mmddyyPattern)!;
      const fullYear = parseInt(y) + (parseInt(y) > 50 ? 1900 : 2000);
      year = fullYear;
      month = parseInt(m);
      day = parseInt(d);
    } else {
      // Fallback to current date
      const now = new Date();
      year = now.getFullYear();
      month = now.getMonth() + 1;
      day = now.getDate();
    }

    // Return ISO format string: YYYY-MM-DD
    return `${year}-${month.toString().padStart(2, "0")}-${day.toString().padStart(2, "0")}`;
  }

  /**
   * Convert an ISO date string (YYYY-MM-DD) to a Date object.
   * Use this only when you need Date methods for calculations.
   * The Date is created at noon UTC to avoid any timezone edge cases.
   */
  static toDate(isoDateStr: string): Date {
    const [year, month, day] = isoDateStr.split("-").map(Number);
    return new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  }

  /**
   * Get today's date as an ISO string (YYYY-MM-DD)
   */
  static today(): string {
    const now = new Date();
    return `${now.getFullYear()}-${(now.getMonth() + 1).toString().padStart(2, "0")}-${now.getDate().toString().padStart(2, "0")}`;
  }

  static validateDateFormat(dateStr: string): {
    isValid: boolean;
    period?: string;
    error?: string;
  } {
    const isoPattern = /^(\d{4})-(\d{2})-(\d{2})/;
    const ddmmyyyyPattern = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;
    const ddmmmyyPattern = /^(\d{1,2})\/([A-Za-z]{3})\/(\d{2})$/;
    const mmddyyPattern = /^(\d{1,2})\/(\d{1,2})\/(\d{2})$/; // MM/DD/YY format
    const ddmmmyyDashPattern = /^(\d{1,2})-([A-Za-z]{3})-(\d{2})$/; // DD-MMM-YY format

    // Handle ISO format: YYYY-MM-DD
    if (isoPattern.test(dateStr)) {
      const [, year, month] = dateStr.match(isoPattern)!;
      const period = `${year}-${month}`;
      return { isValid: true, period };
    }

    // Handle DD/MM/YYYY format
    else if (ddmmyyyyPattern.test(dateStr)) {
      const [, day, month, year] = dateStr.match(ddmmyyyyPattern)!;
      const period = `${year}-${month.padStart(2, "0")}`;
      return { isValid: true, period };
    }

    // Handle DD/MMM/YY format (slash-separated)
    else if (ddmmmyyPattern.test(dateStr)) {
      const [, day, monthName, year] = dateStr.match(ddmmmyyPattern)!;
      const monthNum = MONTH_MAP[monthName.toLowerCase()];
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

    // Handle DD-MMM-YY format (dash-separated)
    else if (ddmmmyyDashPattern.test(dateStr)) {
      const [, day, monthName, year] = dateStr.match(ddmmmyyDashPattern)!;
      const monthNum = MONTH_MAP[monthName.toLowerCase()];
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
      error: `Invalid date format "${dateStr}". Expected YYYY-MM-DD, DD/MM/YYYY, DD/MMM/YY, DD-MMM-YY, or MM/DD/YY`,
    };
  }
}
