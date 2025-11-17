// Currency utilities for formatting amounts with proper currency symbols

/**
 * Map of currency codes to their symbols
 */
const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: "$",
  EUR: "€",
  GBP: "£",
  JPY: "¥",
  CNY: "¥",
  AUD: "A$",
  CAD: "C$",
  CHF: "Fr",
  HKD: "HK$",
  SGD: "S$",
  SEK: "kr",
  NOK: "kr",
  DKK: "kr",
  NZD: "NZ$",
  KRW: "₩",
  INR: "₹",
  RUB: "₽",
  BRL: "R$",
  ZAR: "R",
  MXN: "Mex$",
  TRY: "₺",
  PLN: "zł",
  THB: "฿",
  IDR: "Rp",
  MYR: "RM",
  PHP: "₱",
  CZK: "Kč",
  ILS: "₪",
  CLP: "CLP$",
  AED: "د.إ",
  SAR: "﷼",
  TWD: "NT$",
  VND: "₫",
  ARS: "ARS$",
  COP: "COL$",
  PEN: "S/",
  EGP: "E£",
  NGN: "₦",
  KES: "KES",
  UGX: "UGX",
  PKR: "₨",
  BDT: "৳",
  UAH: "₴",
};

/**
 * Get currency symbol for a given currency code
 * @param currencyCode - ISO 4217 currency code (e.g., "USD", "EUR")
 * @returns Currency symbol (e.g., "$", "€")
 */
export function getCurrencySymbol(currencyCode: string): string {
  return CURRENCY_SYMBOLS[currencyCode.toUpperCase()] || currencyCode;
}

/**
 * Currencies that don't use decimal places (no cents/subunits)
 */
const ZERO_DECIMAL_CURRENCIES = [
  "UGX", // Ugandan Shilling
  "KES", // Kenyan Shilling
  "JPY", // Japanese Yen
  "KRW", // South Korean Won
  "VND", // Vietnamese Dong
  "CLP", // Chilean Peso
  "IDR", // Indonesian Rupiah
];

/**
 * Format a number as currency with the appropriate symbol
 * @param amount - The amount to format
 * @param currencyCode - ISO 4217 currency code
 * @param options - Formatting options
 * @returns Formatted currency string
 */
export function formatCurrency(
  amount: number | string,
  currencyCode: string = "USD",
  options: {
    decimals?: number;
    showSymbol?: boolean;
    showCode?: boolean;
  } = {}
): string {
  const {
    decimals,
    showSymbol = true,
    showCode = false,
  } = options;

  const numAmount = typeof amount === "string" ? parseFloat(amount) : amount;

  if (isNaN(numAmount)) {
    const defaultDecimals = decimals ?? (ZERO_DECIMAL_CURRENCIES.includes(currencyCode.toUpperCase()) ? 0 : 2);
    const zeroValue = defaultDecimals === 0 ? "0" : "0.00";
    return showSymbol ? `${getCurrencySymbol(currencyCode)}${zeroValue}` : zeroValue;
  }

  // Determine decimals based on currency type if not explicitly provided
  const finalDecimals = decimals ?? (ZERO_DECIMAL_CURRENCIES.includes(currencyCode.toUpperCase()) ? 0 : 2);

  const formattedAmount = numAmount.toLocaleString("en-US", {
    minimumFractionDigits: finalDecimals,
    maximumFractionDigits: finalDecimals,
  });

  if (!showSymbol && !showCode) {
    return formattedAmount;
  }

  const symbol = getCurrencySymbol(currencyCode);
  const parts: string[] = [];

  if (showSymbol) {
    parts.push(symbol);
  }

  parts.push(formattedAmount);

  if (showCode && currencyCode !== symbol) {
    parts.push(currencyCode);
  }

  return parts.join(" ").trim();
}

/**
 * Format a debit amount (positive or empty)
 * @param amount - The amount to format
 * @param currencyCode - ISO 4217 currency code
 * @returns Formatted currency string or empty string
 */
export function formatDebit(
  amount: number | string | null | undefined,
  currencyCode: string = "USD"
): string {
  if (!amount || amount === 0 || amount === "0") {
    return "";
  }
  return formatCurrency(amount, currencyCode);
}

/**
 * Format a credit amount (positive or empty)
 * @param amount - The amount to format
 * @param currencyCode - ISO 4217 currency code
 * @returns Formatted currency string or empty string
 */
export function formatCredit(
  amount: number | string | null | undefined,
  currencyCode: string = "USD"
): string {
  if (!amount || amount === 0 || amount === "0") {
    return "";
  }
  return formatCurrency(amount, currencyCode);
}

/**
 * Format an amount with optional negative sign
 * @param amount - The amount to format
 * @param currencyCode - ISO 4217 currency code
 * @returns Formatted currency string with sign if negative
 */
export function formatAmount(
  amount: number | string,
  currencyCode: string = "USD"
): string {
  const numAmount = typeof amount === "string" ? parseFloat(amount) : amount;

  if (isNaN(numAmount)) {
    return formatCurrency(0, currencyCode);
  }

  const formatted = formatCurrency(Math.abs(numAmount), currencyCode);
  return numAmount < 0 ? `-${formatted}` : formatted;
}
