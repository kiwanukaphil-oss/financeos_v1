// Shared formatting functions for PDF components
import { formatCurrency } from "../../../../utils/currencyUtils";

export const fmt = (amount: number | undefined | null, currency: string): string => {
  if (amount === undefined || amount === null) return "-";
  return formatCurrency(amount, currency, { decimals: 0 });
};

export const formatPeriod = (period: string): string => {
  if (/^\d{4}-\d{2}$/.test(period)) {
    const [year, month] = period.split("-");
    const date = new Date(parseInt(year), parseInt(month) - 1);
    return date.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  }
  if (/^\d{4}-Q[1-4]$/.test(period)) return period.replace("-", " ");
  if (/^\d{4}$/.test(period)) return `Year ${period}`;
  if (/^\d{4}-\d{2}:\d{4}-\d{2}$/.test(period)) {
    const [start, end] = period.split(":");
    return `${formatPeriod(start)} to ${formatPeriod(end)}`;
  }
  return period;
};

export const formatPeriodShort = (period: string): string => {
  if (/^\d{4}-\d{2}$/.test(period)) {
    const [year, month] = period.split("-");
    const date = new Date(parseInt(year), parseInt(month) - 1);
    return date.toLocaleDateString("en-US", { month: "short", year: "numeric" });
  }
  return formatPeriod(period);
};
