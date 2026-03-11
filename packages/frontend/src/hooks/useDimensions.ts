// FILE: packages/frontend/src/hooks/useDimensions.ts
// React hooks for dimension value management

import { useState, useEffect, useCallback } from "react";
import axios from "axios";

const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:3001/api";

// ==============================================================================
// TYPES
// ==============================================================================

export type DimensionType = "revenueType" | "department" | "projectCode";
export type ExpenseFunction = "COGS" | "RD" | "SM" | "GA" | "INT" | "DEPR" | "TAX" | "OTHER";
export type CashFlowTag =
  | "INTEREST_PAID"
  | "LOAN_DRAWDOWN"
  | "LOAN_REPAYMENT"
  | "PPE_PURCHASE"
  | "PPE_DISPOSAL"
  | "INVESTMENT_IN_ASSOCIATE"
  | "DIVIDEND_PAID"
  | "DIVIDEND_RECEIVED"
  | "EQUITY_ISSUANCE"
  | "EQUITY_BUYBACK"
  | "OTHER_INVESTING"
  | "OTHER_FINANCING";

export interface DimensionValue {
  id: string;
  companyId: string;
  dimensionType: DimensionType;
  value: string;
  isActive: boolean;
  usageCount: number;
  lastUsedAt: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
}

// ==============================================================================
// EXPENSE FUNCTION OPTIONS (Hardcoded Enum)
// ==============================================================================

export const EXPENSE_FUNCTION_OPTIONS = [
  { value: "COGS", label: "COGS (Cost of Revenue)" },
  { value: "RD", label: "R&D (Research & Development)" },
  { value: "SM", label: "S&M (Sales & Marketing)" },
  { value: "GA", label: "G&A (General & Administrative)" },
  { value: "INT", label: "Interest / Finance Expenses" },
  { value: "DEPR", label: "Depreciation & Amortization" },
  { value: "SBC", label: "Stock-Based Compensation" },
  { value: "IMPAIR", label: "Impairment Charges" },
  { value: "DISPOSAL", label: "Loss/Gain on Disposal of Assets" },
  { value: "TAX", label: "Income Tax" },
  { value: "OTHER", label: "Other / Miscellaneous" },
] as const;

// ==============================================================================
// CASH FLOW TAG OPTIONS (Hardcoded Enum for Cash Flow Statement Classification)
// ==============================================================================

export const CASH_FLOW_TAG_OPTIONS = [
  { value: "INTEREST_PAID", label: "Interest Paid (Cash)" },
  { value: "LOAN_DRAWDOWN", label: "Loan Drawdown (Proceeds)" },
  { value: "LOAN_REPAYMENT", label: "Loan Repayment (Principal)" },
  { value: "PPE_PURCHASE", label: "PPE Purchase" },
  { value: "PPE_DISPOSAL", label: "PPE Disposal (Proceeds)" },
  { value: "INVESTMENT_IN_ASSOCIATE", label: "Investment in Associate" },
  { value: "DIVIDEND_PAID", label: "Dividend Paid" },
  { value: "DIVIDEND_RECEIVED", label: "Dividend Received" },
  { value: "EQUITY_ISSUANCE", label: "Equity Issuance" },
  { value: "EQUITY_BUYBACK", label: "Equity Buyback" },
  { value: "OTHER_INVESTING", label: "Other Investing" },
  { value: "OTHER_FINANCING", label: "Other Financing" },
] as const;

// ==============================================================================
// FETCH DIMENSION VALUES
// ==============================================================================

/**
 * Hook to fetch dimension values for a company and type
 */
export function useDimensionValues(companyId: string, dimensionType: DimensionType) {
  const [values, setValues] = useState<DimensionValue[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchValues = useCallback(async () => {
    if (!companyId || !dimensionType) return;

    setLoading(true);
    setError(null);

    try {
      const response = await axios.get(
        `${API_BASE_URL}/dimensions/${companyId}/${dimensionType}/values`,
        {
          headers: {
            "X-Dev-Bypass-Auth": "true",
            "X-Dev-Company-Id": companyId,
          },
        }
      );

      setValues(response.data.values || []);
    } catch (err: any) {
      console.error("Error fetching dimension values:", err);
      setError(err.response?.data?.error || "Failed to fetch dimension values");
      setValues([]);
    } finally {
      setLoading(false);
    }
  }, [companyId, dimensionType]);

  useEffect(() => {
    fetchValues();
  }, [fetchValues]);

  return { values, loading, error, refetch: fetchValues };
}

// ==============================================================================
// CREATE DIMENSION VALUE
// ==============================================================================

/**
 * Hook to create a new dimension value
 */
export function useCreateDimensionValue() {
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const createValue = async (
    companyId: string,
    dimensionType: DimensionType,
    value: string
  ): Promise<DimensionValue | null> => {
    setCreating(true);
    setError(null);

    try {
      const response = await axios.post(
        `${API_BASE_URL}/dimensions/${companyId}/${dimensionType}/values`,
        { value },
        {
          headers: {
            "X-Dev-Bypass-Auth": "true",
            "X-Dev-Company-Id": companyId,
          },
        }
      );

      return response.data.dimensionValue;
    } catch (err: any) {
      console.error("Error creating dimension value:", err);
      setError(err.response?.data?.error || "Failed to create dimension value");
      return null;
    } finally {
      setCreating(false);
    }
  };

  return { createValue, creating, error };
}

// ==============================================================================
// UPDATE DIMENSION VALUE
// ==============================================================================

/**
 * Hook to update a dimension value
 */
export function useUpdateDimensionValue() {
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const updateValue = async (
    companyId: string,
    dimensionType: DimensionType,
    valueId: string,
    newValue: string
  ): Promise<DimensionValue | null> => {
    setUpdating(true);
    setError(null);

    try {
      const response = await axios.put(
        `${API_BASE_URL}/dimensions/${companyId}/${dimensionType}/values/${valueId}`,
        { value: newValue },
        {
          headers: {
            "X-Dev-Bypass-Auth": "true",
            "X-Dev-Company-Id": companyId,
          },
        }
      );

      return response.data.dimensionValue;
    } catch (err: any) {
      console.error("Error updating dimension value:", err);
      setError(err.response?.data?.error || "Failed to update dimension value");
      return null;
    } finally {
      setUpdating(false);
    }
  };

  return { updateValue, updating, error };
}

// ==============================================================================
// DEACTIVATE/REACTIVATE DIMENSION VALUE
// ==============================================================================

/**
 * Hook to deactivate a dimension value
 */
export function useDeactivateDimensionValue() {
  const [deactivating, setDeactivating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const deactivateValue = async (
    companyId: string,
    dimensionType: DimensionType,
    valueId: string
  ): Promise<boolean> => {
    setDeactivating(true);
    setError(null);

    try {
      await axios.delete(
        `${API_BASE_URL}/dimensions/${companyId}/${dimensionType}/values/${valueId}`,
        {
          headers: {
            "X-Dev-Bypass-Auth": "true",
            "X-Dev-Company-Id": companyId,
          },
        }
      );

      return true;
    } catch (err: any) {
      console.error("Error deactivating dimension value:", err);
      setError(err.response?.data?.error || "Failed to deactivate dimension value");
      return false;
    } finally {
      setDeactivating(false);
    }
  };

  return { deactivateValue, deactivating, error };
}

/**
 * Hook to reactivate a dimension value
 */
export function useReactivateDimensionValue() {
  const [reactivating, setReactivating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reactivateValue = async (
    companyId: string,
    dimensionType: DimensionType,
    valueId: string
  ): Promise<boolean> => {
    setReactivating(true);
    setError(null);

    try {
      await axios.post(
        `${API_BASE_URL}/dimensions/${companyId}/${dimensionType}/values/${valueId}/activate`,
        {},
        {
          headers: {
            "X-Dev-Bypass-Auth": "true",
            "X-Dev-Company-Id": companyId,
          },
        }
      );

      return true;
    } catch (err: any) {
      console.error("Error reactivating dimension value:", err);
      setError(err.response?.data?.error || "Failed to reactivate dimension value");
      return false;
    } finally {
      setReactivating(false);
    }
  };

  return { reactivateValue, reactivating, error };
}

// ==============================================================================
// MERGE DIMENSION VALUES
// ==============================================================================

/**
 * Hook to merge dimension values
 */
export function useMergeDimensionValues() {
  const [merging, setMerging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mergeValues = async (
    companyId: string,
    dimensionType: DimensionType,
    targetValueId: string,
    sourceValueIds: string[]
  ): Promise<boolean> => {
    setMerging(true);
    setError(null);

    try {
      await axios.post(
        `${API_BASE_URL}/dimensions/${companyId}/${dimensionType}/merge`,
        { targetValueId, sourceValueIds },
        {
          headers: {
            "X-Dev-Bypass-Auth": "true",
            "X-Dev-Company-Id": companyId,
          },
        }
      );

      return true;
    } catch (err: any) {
      console.error("Error merging dimension values:", err);
      setError(err.response?.data?.error || "Failed to merge dimension values");
      return false;
    } finally {
      setMerging(false);
    }
  };

  return { mergeValues, merging, error };
}

// ==============================================================================
// COPY FROM ANOTHER COMPANY
// ==============================================================================

/**
 * Hook to copy dimension values from another company
 */
export function useCopyDimensionValues() {
  const [copying, setCopying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const copyValues = async (
    targetCompanyId: string,
    sourceCompanyId: string,
    dimensionType: DimensionType
  ): Promise<{
    total: number;
    copied: number;
    skipped: number;
    skippedValues: string[];
  } | null> => {
    setCopying(true);
    setError(null);

    try {
      const response = await axios.post(
        `${API_BASE_URL}/dimensions/${targetCompanyId}/${dimensionType}/copy-from`,
        { sourceCompanyId },
        {
          headers: {
            "X-Dev-Bypass-Auth": "true",
            "X-Dev-Company-Id": targetCompanyId,
          },
        }
      );

      return response.data.results;
    } catch (err: any) {
      console.error("Error copying dimension values:", err);
      setError(err.response?.data?.error || "Failed to copy dimension values");
      return null;
    } finally {
      setCopying(false);
    }
  };

  return { copyValues, copying, error };
}

// ==============================================================================
// DIMENSION STATISTICS
// ==============================================================================

/**
 * Hook to fetch dimension statistics
 */
export function useDimensionStats(companyId: string) {
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchStats = useCallback(async () => {
    if (!companyId) return;

    setLoading(true);
    setError(null);

    try {
      const response = await axios.get(`${API_BASE_URL}/dimensions/${companyId}/stats`, {
        headers: {
          "X-Dev-Bypass-Auth": "true",
          "X-Dev-Company-Id": companyId,
        },
      });

      setStats(response.data);
    } catch (err: any) {
      console.error("Error fetching dimension stats:", err);
      setError(err.response?.data?.error || "Failed to fetch dimension statistics");
      setStats(null);
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  return { stats, loading, error, refetch: fetchStats };
}

// ==============================================================================
// HELPER FUNCTIONS
// ==============================================================================

/**
 * Get dimension value label for display
 */
export function getDimensionLabel(dimensionType: DimensionType): string {
  switch (dimensionType) {
    case "revenueType":
      return "Revenue Type";
    case "department":
      return "Department";
    case "projectCode":
      return "Project Code";
    default:
      return dimensionType;
  }
}

/**
 * Get expense function label from value
 */
export function getExpenseFunctionLabel(value: ExpenseFunction | null): string {
  if (!value) return "";
  const option = EXPENSE_FUNCTION_OPTIONS.find((opt) => opt.value === value);
  return option?.label || value;
}

/**
 * Get cash flow tag label from value
 */
export function getCashFlowTagLabel(value: CashFlowTag | null): string {
  if (!value) return "";
  const option = CASH_FLOW_TAG_OPTIONS.find((opt) => opt.value === value);
  return option?.label || value;
}
