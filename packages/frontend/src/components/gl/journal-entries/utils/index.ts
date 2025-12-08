// FILE: packages/frontend/src/components/gl/journal-entries/utils/index.ts
// Utility functions for journal entries

import { StatusConfig } from "../types";
import { API_URL } from "../../../../services/api";

export const API_BASE = `${API_URL}/api`;

/**
 * Parse amount from various formats to number
 */
export const parseAmount = (value: number | string): number => {
  if (typeof value === "number") {
    return value || 0;
  }
  if (!value) return 0;
  const cleaned = value.toString().replace(/,/g, "");
  const parsed = Number(cleaned);
  return Number.isNaN(parsed) ? 0 : parsed;
};

/**
 * Format amount input with thousand separators
 * More permissive: strips invalid characters instead of rejecting entirely
 */
export const formatAmountInput = (value: string): string => {
  // Remove commas and any non-numeric characters except decimal point
  let cleaned = value.replace(/,/g, "").replace(/[^\d.]/g, "");

  // Handle empty string
  if (cleaned === "") return "";

  // Handle multiple decimal points - keep only the first one
  const decimalIndex = cleaned.indexOf(".");
  if (decimalIndex !== -1) {
    const beforeDecimal = cleaned.substring(0, decimalIndex);
    const afterDecimal = cleaned.substring(decimalIndex + 1).replace(/\./g, "");
    cleaned = beforeDecimal + "." + afterDecimal;
  }

  // Handle leading decimal point
  if (cleaned.startsWith(".")) {
    cleaned = "0" + cleaned;
  }

  const [integerPart, decimalPart] = cleaned.split(".");
  const integerNumber = integerPart ? parseInt(integerPart, 10) : 0;

  // Handle NaN case (shouldn't happen after cleaning, but be safe)
  if (Number.isNaN(integerNumber)) return "";

  const formattedInteger = integerNumber.toLocaleString("en-US");

  return decimalPart !== undefined
    ? `${formattedInteger}.${decimalPart}`
    : formattedInteger;
};

/**
 * Get status badge configuration
 */
export const getStatusConfig = (
  status: string
): StatusConfig => {
  const statusConfigs: Record<string, StatusConfig> = {
    DRAFT: { bg: "bg-gray-100", text: "text-gray-800", label: "Draft" },
    PENDING_APPROVAL: {
      bg: "bg-yellow-100",
      text: "text-yellow-800",
      label: "Pending Approval",
    },
    POSTED: { bg: "bg-blue-100", text: "text-blue-800", label: "Posted" },
    REJECTED: { bg: "bg-red-100", text: "text-red-800", label: "Rejected" },
    REVERSED: {
      bg: "bg-purple-100",
      text: "text-purple-800",
      label: "Reversed",
    },
  };

  return statusConfigs[status] || statusConfigs.DRAFT;
};

/**
 * Transform API response entries to flatten account and entity data
 */
export const transformEntries = (entries: any[]): any[] => {
  return entries.map((entry: any) => ({
    ...entry,
    lines: (entry.lines || []).map((line: any) => ({
      ...line,
      accountCode: line.account?.accountCode || "",
      accountName: line.account?.accountName || "",
      accountType: line.account?.accountType || "",
      description: line.lineDescription || "",
      debit: parseFloat(line.debitAmountFunctional || 0),
      credit: parseFloat(line.creditAmountFunctional || 0),
      entityId: line.entityId || line.entity?.id || undefined,
      entityName: line.entity?.entityName || "",
      entityCode: line.entity?.entityCode || "",
      entityType: line.entity?.entityType || "",
    })),
  }));
};

/**
 * Format amount for display in edit mode
 */
export const formatAmountForEdit = (amount: number | string): string => {
  const parsed = parseAmount(amount);
  if (parsed === 0) return "";

  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(parsed);
};
