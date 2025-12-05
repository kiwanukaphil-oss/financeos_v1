// FILE: packages/frontend/src/utils/dateUtils.ts
// Date utilities to handle timezone issues when displaying dates

/**
 * Formats a date string for display WITHOUT timezone conversion.
 *
 * Problem: When JavaScript parses "2025-01-15" or "2025-01-15T00:00:00.000Z",
 * it treats it as UTC. Then toLocaleDateString() converts to local timezone,
 * which can shift the date by 1 day (e.g., Jan 15 UTC becomes Jan 14 in UTC-5).
 *
 * Solution: Extract the date parts directly from the string to avoid timezone shifts.
 *
 * @param dateInput - Date string (ISO format) or Date object
 * @param options - Intl.DateTimeFormat options (default: short date format)
 * @returns Formatted date string
 */
export function formatDateLocal(
  dateInput: string | Date | null | undefined,
  options: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'short', day: 'numeric' }
): string {
  if (!dateInput) return '-';

  let year: number, month: number, day: number;

  if (typeof dateInput === 'string') {
    // Parse the date string directly to avoid timezone conversion
    // Handles: "2025-01-15", "2025-01-15T00:00:00.000Z", "2025-01-15T12:30:00"
    const dateMatch = dateInput.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (dateMatch) {
      year = parseInt(dateMatch[1], 10);
      month = parseInt(dateMatch[2], 10) - 1; // JS months are 0-indexed
      day = parseInt(dateMatch[3], 10);
    } else {
      // Fallback for other formats
      const d = new Date(dateInput);
      return isNaN(d.getTime()) ? '-' : d.toLocaleDateString(undefined, options);
    }
  } else {
    // Date object - use local date parts
    year = dateInput.getFullYear();
    month = dateInput.getMonth();
    day = dateInput.getDate();
  }

  // Create a date at noon local time to avoid any edge cases
  const localDate = new Date(year, month, day, 12, 0, 0);
  return localDate.toLocaleDateString(undefined, options);
}

/**
 * Formats a date string as a simple date (MM/DD/YYYY or locale default)
 */
export function formatDate(dateInput: string | Date | null | undefined): string {
  return formatDateLocal(dateInput, { year: 'numeric', month: '2-digit', day: '2-digit' });
}

/**
 * Formats a date string as a short date (Jan 15, 2025)
 */
export function formatDateShort(dateInput: string | Date | null | undefined): string {
  return formatDateLocal(dateInput, { year: 'numeric', month: 'short', day: 'numeric' });
}

/**
 * Formats a date string as a long date (January 15, 2025)
 */
export function formatDateLong(dateInput: string | Date | null | undefined): string {
  return formatDateLocal(dateInput, { year: 'numeric', month: 'long', day: 'numeric' });
}

/**
 * Parses a date string and returns a Date object set to noon local time.
 * This prevents timezone-related date shifts when the date is used for display.
 */
export function parseDateLocal(dateInput: string | null | undefined): Date | null {
  if (!dateInput) return null;

  const dateMatch = dateInput.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (dateMatch) {
    const year = parseInt(dateMatch[1], 10);
    const month = parseInt(dateMatch[2], 10) - 1;
    const day = parseInt(dateMatch[3], 10);
    return new Date(year, month, day, 12, 0, 0);
  }

  const d = new Date(dateInput);
  return isNaN(d.getTime()) ? null : d;
}
