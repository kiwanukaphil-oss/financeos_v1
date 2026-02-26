/**
 * MonthlyFXTranslator
 *
 * Responsible for: Providing shared month-by-month FX translation utilities for P&L items per IFRS/IAS 21
 * NOT responsible for: Balance sheet FX translation (closing rate method) — that is handled inline by each BS service
 *
 * Key functions:
 *   - translateBalanceMonthly: Translates monthly P&L balances using each month's average rate, returns weighted average
 *   - getYTDPeriods: Expands a period string (YYYY, YYYY-QN, YYYY-MM, range) into an array of YYYY-MM months
 *
 * Dependencies: None (pure utility; consumes GlobalExchangeRate[] passed by callers)
 *
 * Notes: This is a stateless module exporting pure functions (no class). If an average rate is missing for a
 *        month, it falls back to 1.0 and logs a warning. The effective weighted average rate in the result
 *        is derived from the sum of translated amounts divided by the sum of original amounts.
 */
import { GlobalExchangeRate } from "@prisma/client";
import { loggers } from '../../utils/logger';

const log = loggers.service;

/**
 * Represents a balance for a specific month
 */
export interface MonthlyBalance {
  month: string; // Format: YYYY-MM
  debit: number;
  credit: number;
}

/**
 * Result of monthly FX translation with effective weighted average rate
 */
export interface TranslatedBalance {
  debit: number;
  credit: number;
  exchangeRate: number; // Effective weighted average rate
  rateType: string;
  monthlyDetails: Array<{
    month: string;
    rate: number;
    debit: number;
    credit: number;
  }>;
}

/**
 * Translate P&L balance using month-by-month translation (IFRS/IAS 21 compliant)
 * Each month's balance is translated at that month's average rate, then summed
 *
 * @param monthlyBalances - Array of monthly balances to translate
 * @param fromCurrency - Source currency code
 * @param toCurrency - Target currency code
 * @param exchangeRates - Array of exchange rates (must include average rates for each month)
 * @param entityName - Name of entity (for logging)
 * @returns Translated balance with effective weighted average rate
 */
export function translateBalanceMonthly(
  monthlyBalances: MonthlyBalance[],
  fromCurrency: string,
  toCurrency: string,
  exchangeRates: GlobalExchangeRate[],
  entityName: string
): TranslatedBalance {
  // Same currency - no translation needed
  if (fromCurrency === toCurrency) {
    const totalDebit = monthlyBalances.reduce((sum, m) => sum + m.debit, 0);
    const totalCredit = monthlyBalances.reduce((sum, m) => sum + m.credit, 0);
    return {
      debit: totalDebit,
      credit: totalCredit,
      exchangeRate: 1.0,
      rateType: "none",
      monthlyDetails: monthlyBalances.map((m) => ({
        month: m.month,
        rate: 1.0,
        debit: m.debit,
        credit: m.credit,
      })),
    };
  }

  let totalTranslatedDebit = 0;
  let totalTranslatedCredit = 0;
  let totalOriginalAmount = 0;
  let totalTranslatedAmount = 0;
  const monthlyDetails: Array<{
    month: string;
    rate: number;
    debit: number;
    credit: number;
  }> = [];

  for (const monthBalance of monthlyBalances) {
    // Skip months with no activity
    if (monthBalance.debit === 0 && monthBalance.credit === 0) {
      continue;
    }

    // Find average rate for this specific month
    const rate = exchangeRates.find(
      (r) =>
        r.rateType === "average" &&
        r.period === monthBalance.month &&
        ((r.fromCurrency === fromCurrency && r.toCurrency === toCurrency) ||
          (r.fromCurrency === toCurrency && r.toCurrency === fromCurrency))
    );

    let exchangeRate = 1.0;
    if (rate) {
      exchangeRate =
        rate.fromCurrency === fromCurrency
          ? Number(rate.exchangeRate)
          : 1 / Number(rate.exchangeRate);
      log.debug({ month: monthBalance.month, fromCurrency, toCurrency, avgRate: exchangeRate }, 'Monthly FX translation rate applied');
    } else {
      log.warn({ fromCurrency, toCurrency, month: monthBalance.month, entityName }, 'Missing average rate, using 1.0');
    }

    const translatedDebit = monthBalance.debit * exchangeRate;
    const translatedCredit = monthBalance.credit * exchangeRate;

    totalTranslatedDebit += translatedDebit;
    totalTranslatedCredit += translatedCredit;

    // Track for weighted average calculation
    const monthAmount = monthBalance.debit + monthBalance.credit;
    totalOriginalAmount += monthAmount;
    totalTranslatedAmount += monthAmount * exchangeRate;

    monthlyDetails.push({
      month: monthBalance.month,
      rate: exchangeRate,
      debit: translatedDebit,
      credit: translatedCredit,
    });
  }

  // Calculate effective weighted average rate
  const effectiveRate =
    totalOriginalAmount > 0 ? totalTranslatedAmount / totalOriginalAmount : 1.0;

  return {
    debit: totalTranslatedDebit,
    credit: totalTranslatedCredit,
    exchangeRate: effectiveRate,
    rateType: "monthly-average",
    monthlyDetails,
  };
}

/**
 * Get year-to-date periods (months) from January to the specified period
 * Used for fetching exchange rates for month-by-month P&L translation
 *
 * @param period - Period string in format YYYY, YYYY-QN, YYYY-MM, or YYYY-MM:YYYY-MM (range)
 * @returns Array of month strings in YYYY-MM format
 *
 * Examples:
 * - "2025" → ["2025-01", "2025-02", ..., "2025-12"]
 * - "2025-Q2" → ["2025-01", "2025-02", ..., "2025-06"]
 * - "2025-03" → ["2025-01", "2025-02", "2025-03"]
 * - "2025-01:2025-06" → ["2025-01", "2025-02", ..., "2025-06"]
 */
export function getYTDPeriods(period: string): string[] {
  // For range format "2025-01:2025-12" - return all months in the range
  if (/^\d{4}-\d{2}:\d{4}-\d{2}$/.test(period)) {
    const [start, end] = period.split(":");
    const [startYear, startMonth] = start.split("-").map(Number);
    const [endYear, endMonth] = end.split("-").map(Number);

    const months: string[] = [];
    let currentYear = startYear;
    let currentMonth = startMonth;

    while (
      currentYear < endYear ||
      (currentYear === endYear && currentMonth <= endMonth)
    ) {
      months.push(`${currentYear}-${String(currentMonth).padStart(2, "0")}`);
      currentMonth++;
      if (currentMonth > 12) {
        currentMonth = 1;
        currentYear++;
      }
    }

    return months;
  }

  // For yearly "2025" - return all 12 months
  if (/^\d{4}$/.test(period)) {
    const year = period;
    return Array.from(
      { length: 12 },
      (_, i) => `${year}-${(i + 1).toString().padStart(2, "0")}`
    );
  }

  // For quarterly "2025-Q2" - return months from Jan to end of quarter
  if (/^\d{4}-Q[1-4]$/.test(period)) {
    const [year, qStr] = period.split("-");
    const q = parseInt(qStr.substring(1), 10);
    const endMonth = q * 3;
    return Array.from(
      { length: endMonth },
      (_, i) => `${year}-${(i + 1).toString().padStart(2, "0")}`
    );
  }

  // For monthly "2025-03" - return months from Jan to that month
  if (/^\d{4}-\d{2}$/.test(period)) {
    const [year, monthStr] = period.split("-");
    const month = parseInt(monthStr, 10);
    return Array.from(
      { length: month },
      (_, i) => `${year}-${(i + 1).toString().padStart(2, "0")}`
    );
  }

  return [period];
}
