// FILE: packages/frontend/src/components/financial-statements/tabs/DimensionalPLTab.tsx
// Dimensional P&L Tab - P&L by expense function & revenue type

import React, { useState } from "react";
import {
  TrendingUp,
  Download,
  RefreshCw,
  AlertTriangle,
  CheckCircle,
  ChevronDown,
  ChevronRight,
  Info,
  Lock,
  FileText,
  Printer,
} from "lucide-react";
import { API_URL, getAuthHeaders } from "../../../services/api";
import { formatCurrency } from "../../../utils/currencyUtils";
import { YearEndCloseModal } from "../modals/YearEndCloseModal";
import { DimensionalPLState } from "../FinancialStatementsPage";
import { PeriodSelector } from "../../common/PeriodSelector";
import { NotesToPLViewer } from "../../groups/components/NotesToPLViewer";
import * as XLSX from "xlsx";

interface DimensionalPLTabProps {
  entityType: "group" | "company";
  groupId?: string;
  companyId?: string;
  currency: string;
  dimensionalPLState: DimensionalPLState;
  onStateChange: (state: DimensionalPLState) => void;
}

interface CompanyBreakdown {
  companyId: string;
  companyName: string;
  originalCurrency: string;
  originalAmount: number;
  effectiveExchangeRate: number;
  translatedAmount: number;
  monthlyDetails?: Array<{
    month: string;
    rate: number;
    amount: number;
  }>;
}

interface DimensionalPLLineItem {
  dimensionValue: string;
  currentAmount: number;
  comparativeAmount?: number;
  variance?: number;
  variancePercent?: number;
  companyBreakdown: CompanyBreakdown[];
}

interface DimensionalPLSection {
  sectionName: "Revenue" | "Expenses";
  lineItems: DimensionalPLLineItem[];
  unclassified: DimensionalPLLineItem;
  sectionTotal: number;
  comparativeSectionTotal?: number;
}

interface ReconciliationResult {
  trialBalanceRevenue: number;
  trialBalanceExpenses: number;
  dimensionalRevenue: number;
  dimensionalExpenses: number;
  revenueVariance: number;
  expenseVariance: number;
  isReconciled: boolean;
}

interface DimensionalPLResult {
  consolidationGroupId?: string;
  companyId?: string;
  periodEnd: string;
  comparativePeriodEnd?: string;
  consolidationCurrency: string;
  generatedAt: string;
  sections: {
    revenue: DimensionalPLSection;
    expenses: DimensionalPLSection;
  };
  netIncome: {
    current: number;
    comparative?: number;
    variance?: number;
    variancePercent?: number;
  };
  reconciliation: ReconciliationResult;
  validation: {
    errors: string[];
    warnings: string[];
  };
}

const DimensionalPLTab: React.FC<DimensionalPLTabProps> = ({
  entityType,
  groupId,
  companyId,
  currency,
  dimensionalPLState,
  onStateChange,
}) => {
  const {
    period,
    comparativePeriod,
    report,
    loading,
    error,
    showReconciliation,
    expandedLineItems,
  } = dimensionalPLState;

  // Local state for modal (not persisted)
  const [isYearEndModalOpen, setIsYearEndModalOpen] = useState(false);
  // Sub-tab state for P&L vs Notes view
  const [activeSubTab, setActiveSubTab] = useState<"pl" | "notes">("pl");
  // Key to force Notes refresh when P&L is regenerated
  const [notesKey, setNotesKey] = useState(0);

  const handleGenerate = async () => {
    if (!groupId && !companyId) {
      onStateChange({
        ...dimensionalPLState,
        error: "No entity selected",
      });
      return;
    }

    onStateChange({
      ...dimensionalPLState,
      loading: true,
      error: null,
    });

    try {
      const response = await fetch(
        `${API_URL}/api/fs-templates/dimensional-pl/generate`,
        {
          method: "POST",
          headers: getAuthHeaders(),
          body: JSON.stringify({
            consolidationGroupId: groupId,
            companyId: companyId,
            periodEnd: period,
            comparativePeriodEnd: comparativePeriod,
          }),
        }
      );

      const data = await response.json();

      if (data.success) {
        onStateChange({
          ...dimensionalPLState,
          report: data.report,
          loading: false,
        });
        // Increment key to refresh Notes when P&L is regenerated
        setNotesKey((prev) => prev + 1);
        if (data.report.validation.warnings.length > 0) {
          console.warn("Report warnings:", data.report.validation.warnings);
        }
      } else {
        onStateChange({
          ...dimensionalPLState,
          error: data.message || "Failed to generate report",
          loading: false,
        });
      }
    } catch (err: any) {
      console.error("Error generating dimensional P&L:", err);
      onStateChange({
        ...dimensionalPLState,
        error: err.message || "An error occurred",
        loading: false,
      });
    }
  };

  const toggleLineItemExpansion = (dimensionValue: string) => {
    const newExpanded = new Set(expandedLineItems);
    if (newExpanded.has(dimensionValue)) {
      newExpanded.delete(dimensionValue);
    } else {
      newExpanded.add(dimensionValue);
    }
    onStateChange({
      ...dimensionalPLState,
      expandedLineItems: newExpanded,
    });
  };

  const handleYearEndCloseSuccess = () => {
    setIsYearEndModalOpen(false);
    // Optionally refresh the report or show a success message
    console.log("Year-end close posted successfully");
  };

  const isFiscalYearEnd = (period: string): boolean => {
    const [, month] = period.split("-");
    return month === "12";
  };

  const exportToExcel = () => {
    if (!report) return;

    const wb = XLSX.utils.book_new();
    const wsData: any[][] = [];

    // Helper to format currency for Excel
    const formatNum = (val: number | undefined): number | string => {
      if (val === undefined) return "";
      return val;
    };

    // Header
    wsData.push(["CONSOLIDATED DIMENSIONAL P&L"]);
    wsData.push([`Period: ${formatPeriod(report.periodEnd)}`]);
    if (report.comparativePeriodEnd) {
      wsData.push([`Comparative: ${formatPeriod(report.comparativePeriodEnd)}`]);
    }
    wsData.push([`Currency: ${report.consolidationCurrency}`]);
    wsData.push([`Generated: ${new Date(report.generatedAt).toLocaleString()}`]);
    wsData.push([]);

    // Column headers
    const headers = ["Line Item", "Current Period"];
    if (report.comparativePeriodEnd) {
      headers.push("Comparative", "Variance", "Variance %");
    }
    wsData.push(headers);

    // REVENUE Section
    wsData.push([]);
    wsData.push(["REVENUE"]);
    for (const item of report.revenue.lineItems) {
      const row: any[] = [item.dimensionValue, formatNum(item.currentAmount)];
      if (report.comparativePeriodEnd) {
        row.push(
          formatNum(item.comparativeAmount),
          formatNum(item.variance),
          item.variancePercent !== undefined ? `${item.variancePercent.toFixed(1)}%` : ""
        );
      }
      wsData.push(row);
    }
    if (report.revenue.unclassified && Math.abs(report.revenue.unclassified.currentAmount) > 0.01) {
      const row: any[] = ["Unclassified Revenue", formatNum(report.revenue.unclassified.currentAmount)];
      if (report.comparativePeriodEnd) {
        row.push(
          formatNum(report.revenue.unclassified.comparativeAmount),
          formatNum(report.revenue.unclassified.variance),
          report.revenue.unclassified.variancePercent !== undefined
            ? `${report.revenue.unclassified.variancePercent.toFixed(1)}%`
            : ""
        );
      }
      wsData.push(row);
    }
    // Total Revenue row
    const totalRevenueRow: any[] = ["TOTAL REVENUE", formatNum(report.revenue.sectionTotal)];
    if (report.comparativePeriodEnd) {
      const variance = report.revenue.sectionTotal - (report.revenue.comparativeSectionTotal || 0);
      const variancePercent = report.revenue.comparativeSectionTotal
        ? (variance / Math.abs(report.revenue.comparativeSectionTotal)) * 100
        : 0;
      totalRevenueRow.push(
        formatNum(report.revenue.comparativeSectionTotal),
        formatNum(variance),
        `${variancePercent.toFixed(1)}%`
      );
    }
    wsData.push(totalRevenueRow);

    // COST OF REVENUE Section
    wsData.push([]);
    wsData.push(["COST OF REVENUE"]);
    for (const item of report.costOfRevenue.lineItems) {
      const row: any[] = [
        expenseFunctionNames[item.dimensionValue] || item.dimensionValue,
        formatNum(item.currentAmount),
      ];
      if (report.comparativePeriodEnd) {
        row.push(
          formatNum(item.comparativeAmount),
          formatNum(item.variance),
          item.variancePercent !== undefined ? `${item.variancePercent.toFixed(1)}%` : ""
        );
      }
      wsData.push(row);
    }

    // GROSS PROFIT
    wsData.push([]);
    const grossProfitRow: any[] = ["GROSS PROFIT", formatNum(report.grossProfit.currentAmount)];
    if (report.comparativePeriodEnd) {
      grossProfitRow.push(
        formatNum(report.grossProfit.comparativeAmount),
        formatNum(report.grossProfit.variance),
        report.grossProfit.variancePercent !== undefined
          ? `${report.grossProfit.variancePercent.toFixed(1)}%`
          : ""
      );
    }
    wsData.push(grossProfitRow);

    // OPERATING EXPENSES Section
    wsData.push([]);
    wsData.push(["OPERATING EXPENSES"]);
    for (const item of report.operatingExpenses.lineItems) {
      const row: any[] = [
        expenseFunctionNames[item.dimensionValue] || item.dimensionValue,
        formatNum(item.currentAmount),
      ];
      if (report.comparativePeriodEnd) {
        row.push(
          formatNum(item.comparativeAmount),
          formatNum(item.variance),
          item.variancePercent !== undefined ? `${item.variancePercent.toFixed(1)}%` : ""
        );
      }
      wsData.push(row);
    }
    if (report.operatingExpenses.unclassified && Math.abs(report.operatingExpenses.unclassified.currentAmount) > 0.01) {
      const row: any[] = ["Unclassified OpEx", formatNum(report.operatingExpenses.unclassified.currentAmount)];
      if (report.comparativePeriodEnd) {
        row.push(
          formatNum(report.operatingExpenses.unclassified.comparativeAmount),
          formatNum(report.operatingExpenses.unclassified.variance),
          report.operatingExpenses.unclassified.variancePercent !== undefined
            ? `${report.operatingExpenses.unclassified.variancePercent.toFixed(1)}%`
            : ""
        );
      }
      wsData.push(row);
    }

    // EBIT
    wsData.push([]);
    const ebitRow: any[] = ["EBIT (Operating Income)", formatNum(report.ebit.currentAmount)];
    if (report.comparativePeriodEnd) {
      ebitRow.push(
        formatNum(report.ebit.comparativeAmount),
        formatNum(report.ebit.variance),
        report.ebit.variancePercent !== undefined ? `${report.ebit.variancePercent.toFixed(1)}%` : ""
      );
    }
    wsData.push(ebitRow);

    // NON-OPERATING ITEMS Section
    wsData.push([]);
    wsData.push(["NON-OPERATING ITEMS"]);
    for (const item of report.nonOperatingItems.lineItems) {
      const row: any[] = [
        expenseFunctionNames[item.dimensionValue] || item.dimensionValue,
        formatNum(item.currentAmount),
      ];
      if (report.comparativePeriodEnd) {
        row.push(
          formatNum(item.comparativeAmount),
          formatNum(item.variance),
          item.variancePercent !== undefined ? `${item.variancePercent.toFixed(1)}%` : ""
        );
      }
      wsData.push(row);
    }

    // EBT
    wsData.push([]);
    const ebtRow: any[] = ["Earnings Before Tax (EBT)", formatNum(report.ebt.currentAmount)];
    if (report.comparativePeriodEnd) {
      ebtRow.push(
        formatNum(report.ebt.comparativeAmount),
        formatNum(report.ebt.variance),
        report.ebt.variancePercent !== undefined ? `${report.ebt.variancePercent.toFixed(1)}%` : ""
      );
    }
    wsData.push(ebtRow);

    // Income Tax
    if (report.incomeTax) {
      const taxRow: any[] = ["Income Tax Expense", formatNum(report.incomeTax.currentAmount)];
      if (report.comparativePeriodEnd) {
        taxRow.push(
          formatNum(report.incomeTax.comparativeAmount),
          formatNum(report.incomeTax.variance),
          report.incomeTax.variancePercent !== undefined ? `${report.incomeTax.variancePercent.toFixed(1)}%` : ""
        );
      }
      wsData.push(taxRow);
    }

    // NET INCOME
    wsData.push([]);
    const netIncomeRow: any[] = ["NET INCOME", formatNum(report.netIncome.currentAmount)];
    if (report.comparativePeriodEnd) {
      netIncomeRow.push(
        formatNum(report.netIncome.comparativeAmount),
        formatNum(report.netIncome.variance),
        report.netIncome.variancePercent !== undefined ? `${report.netIncome.variancePercent.toFixed(1)}%` : ""
      );
    }
    wsData.push(netIncomeRow);

    // Reconciliation (if shown)
    if (showReconciliation) {
      wsData.push([]);
      wsData.push([]);
      wsData.push(["RECONCILIATION TO TRIAL BALANCE"]);
      wsData.push(["", "Trial Balance", "Dimensional", "Variance"]);
      wsData.push([
        "Revenue",
        formatNum(report.reconciliation.trialBalanceRevenue),
        formatNum(report.reconciliation.dimensionalRevenue),
        formatNum(report.reconciliation.revenueVariance),
      ]);
      wsData.push([
        "Expenses",
        formatNum(report.reconciliation.trialBalanceExpenses),
        formatNum(report.reconciliation.dimensionalExpenses),
        formatNum(report.reconciliation.expenseVariance),
      ]);
      wsData.push(["Status", report.reconciliation.isReconciled ? "Reconciled" : "Variance Detected"]);
    }

    const ws = XLSX.utils.aoa_to_sheet(wsData);

    // Set column widths
    ws["!cols"] = [
      { wch: 35 }, // Line Item
      { wch: 18 }, // Current
      { wch: 18 }, // Comparative
      { wch: 15 }, // Variance
      { wch: 12 }, // Variance %
    ];

    XLSX.utils.book_append_sheet(wb, ws, "P&L");

    // Generate filename
    const filename = `Dimensional_PL_${period}.xlsx`;
    XLSX.writeFile(wb, filename);
  };

  const handlePrint = () => {
    window.print();
  };

  const formatPeriod = (period: string): string => {
    // Month: 2025-03 → "Mar 2025"
    if (/^\d{4}-\d{2}$/.test(period)) {
      const [year, month] = period.split("-");
      const date = new Date(parseInt(year), parseInt(month) - 1);
      return date.toLocaleDateString("en-US", { month: "short", year: "numeric" });
    }

    // Quarter: 2025-Q2 → "2025 Q2"
    if (/^\d{4}-Q[1-4]$/.test(period)) {
      return period.replace("-", " ");
    }

    // Annual: 2025 → "Year 2025"
    if (/^\d{4}$/.test(period)) {
      return `Year ${period}`;
    }

    // Range: 2025-01:2025-06 → "Jan 2025 to Jun 2025"
    if (/^\d{4}-\d{2}:\d{4}-\d{2}$/.test(period)) {
      const [start, end] = period.split(":");
      return `${formatPeriod(start)} to ${formatPeriod(end)}`;
    }

    return period;
  };

  const getPriorYearPeriod = (period: string): string => {
    // Month: 2025-03 → 2024-03
    if (/^\d{4}-\d{2}$/.test(period)) {
      const [year, month] = period.split("-");
      return `${parseInt(year) - 1}-${month}`;
    }

    // Quarter: 2025-Q2 → 2024-Q2
    if (/^\d{4}-Q[1-4]$/.test(period)) {
      const [year, quarter] = period.split("-");
      return `${parseInt(year) - 1}-${quarter}`;
    }

    // Annual: 2025 → 2024
    if (/^\d{4}$/.test(period)) {
      return `${parseInt(period) - 1}`;
    }

    // Range: 2025-01:2025-06 → 2024-01:2024-06
    if (/^\d{4}-\d{2}:\d{4}-\d{2}$/.test(period)) {
      const [start, end] = period.split(":");
      const [startYear, startMonth] = start.split("-");
      const [endYear, endMonth] = end.split("-");
      return `${parseInt(startYear) - 1}-${startMonth}:${parseInt(endYear) - 1}-${endMonth}`;
    }

    return period;
  };

  const formatVariance = (variance: number | undefined): string => {
    if (variance === undefined) return "-";
    const sign = variance >= 0 ? "+" : "";
    return `${sign}${formatCurrency(variance)}`;
  };

  const formatVariancePercent = (percent: number | undefined): string => {
    if (percent === undefined) return "-";
    const sign = percent >= 0 ? "+" : "";
    return `${sign}${percent.toFixed(1)}%`;
  };

  // Get variance color class
  // For revenue/profit: positive = green (good), negative = red (bad)
  // For expenses: negative = green (good - spending less), positive = red (bad - spending more)
  const getVarianceColor = (variance: number | undefined, isExpense: boolean): string => {
    if (variance === undefined || Math.abs(variance) < 0.01) return "text-gray-700";

    if (isExpense) {
      // For expenses: negative variance (spending less) is good
      return variance < 0 ? "text-green-600" : "text-red-600";
    } else {
      // For revenue/profit: positive variance is good
      return variance > 0 ? "text-green-600" : "text-red-600";
    }
  };

  // Map expense function codes to readable names
  const expenseFunctionNames: Record<string, string> = {
    COGS: "Cost of Goods Sold (COGS)",
    RD: "Research & Development (R&D)",
    SM: "Sales & Marketing (S&M)",
    GA: "General & Administrative (G&A)",
    DEPR: "Depreciation & Amortization",
    INT: "Interest Expense",
    TAX: "Income Tax Expense",
    OTHER: "Other Expenses",
  };

  const renderCompanyBreakdown = (breakdown: CompanyBreakdown[]) => {
    return (
      <div className="ml-8 mt-2 mb-3 border-l-2 border-gray-300 pl-4">
        {breakdown.map((company) => (
          <div key={company.companyId} className="mb-2">
            <div className="flex justify-between items-center text-sm">
              <span className="text-gray-700">
                └─ {company.companyName}{" "}
                <span className="text-gray-500">({company.originalCurrency})</span>
              </span>
              <span className="font-mono">
                {formatCurrency(company.translatedAmount)}{" "}
                <span className="text-gray-500 text-xs">
                  @ {company.effectiveExchangeRate.toFixed(4)}
                </span>
              </span>
            </div>
            {company.monthlyDetails && company.monthlyDetails.length > 1 && (
              <div className="ml-6 mt-1 text-xs text-gray-500">
                {company.monthlyDetails.slice(0, 3).map((detail) => (
                  <div key={detail.month}>
                    {detail.month}: {formatCurrency(detail.amount)} @ {detail.rate.toFixed(4)}
                  </div>
                ))}
                {company.monthlyDetails.length > 3 && (
                  <div className="italic">
                    ... and {company.monthlyDetails.length - 3} more months
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    );
  };

  // Render calculated line (Gross Profit, EBIT, etc.) with margin
  const renderCalculatedLine = (
    label: string,
    data: {
      currentAmount: number;
      comparativeAmount?: number;
      variance?: number;
      variancePercent?: number;
      currentMargin?: number;
      comparativeMargin?: number;
    },
    bgColor: string = "bg-green-50",
    borderColor: string = "border-green-500"
  ) => {
    const varianceColor = getVarianceColor(data.variance, false); // Profit lines: higher is better

    return (
      <div className={`border-t-2 ${borderColor}`}>
        <div className={`${bgColor} px-4 py-3`}>
          <div className="grid grid-cols-5 gap-4 items-center">
            <div className="font-bold text-base">{label}</div>
            <div className="text-right">
              <div className="font-mono font-bold">
                {formatCurrency(data.currentAmount)}
              </div>
              {data.currentMargin !== undefined && (
                <div className="text-xs text-gray-600">
                  {data.currentMargin.toFixed(1)}% margin
                </div>
              )}
            </div>
            <div className="text-right font-mono font-semibold">
              {data.comparativeAmount !== undefined
                ? formatCurrency(data.comparativeAmount)
                : "-"}
              {data.comparativeMargin !== undefined && (
                <div className="text-xs text-gray-600">
                  {data.comparativeMargin.toFixed(1)}% margin
                </div>
              )}
            </div>
            <div className={`text-right font-mono font-semibold ${varianceColor}`}>
              {data.variance !== undefined
                ? formatVariance(data.variance)
                : "-"}
            </div>
            <div className={`text-right font-mono font-semibold ${varianceColor}`}>
              {data.variancePercent !== undefined
                ? formatVariancePercent(data.variancePercent)
                : "-"}
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderLineItem = (
    item: DimensionalPLLineItem,
    isUnclassified: boolean = false,
    isExpense: boolean = false
  ) => {
    const isExpanded = expandedLineItems.has(item.dimensionValue);
    const hasBreakdown = item.companyBreakdown.length > 0;
    const displayName = expenseFunctionNames[item.dimensionValue] || item.dimensionValue;
    const varianceColor = getVarianceColor(item.variance, isExpense);

    return (
      <div
        key={item.dimensionValue}
        className={`${
          isUnclassified ? "bg-yellow-50 border-l-4 border-yellow-400" : ""
        }`}
      >
        <div className="grid grid-cols-5 gap-4 items-center py-2 px-4 hover:bg-gray-50">
          <div className="flex items-center">
            {hasBreakdown && (
              <button
                onClick={() => toggleLineItemExpansion(item.dimensionValue)}
                className="mr-2 text-gray-400 hover:text-gray-600"
              >
                {isExpanded ? (
                  <ChevronDown className="w-4 h-4" />
                ) : (
                  <ChevronRight className="w-4 h-4" />
                )}
              </button>
            )}
            <span
              className={`${isUnclassified ? "font-medium text-yellow-700" : "text-gray-700"}`}
            >
              {isUnclassified && "⚠ "}
              {displayName}
            </span>
          </div>
          <div className="text-right font-mono">
            {formatCurrency(item.currentAmount)}
          </div>
          <div className="text-right font-mono">
            {item.comparativeAmount !== undefined
              ? formatCurrency(item.comparativeAmount)
              : "-"}
          </div>
          <div className={`text-right font-mono ${varianceColor}`}>
            {item.variance !== undefined
              ? formatVariance(item.variance)
              : "-"}
          </div>
          <div className={`text-right font-mono ${varianceColor}`}>
            {item.variancePercent !== undefined
              ? formatVariancePercent(item.variancePercent)
              : "-"}
          </div>
        </div>
        {isExpanded && renderCompanyBreakdown(item.companyBreakdown)}
      </div>
    );
  };

  return (
    <div className="p-6">
      {/* Configuration Panel */}
      <div className="bg-white rounded-lg shadow p-6 mb-6">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center space-x-2">
            <TrendingUp className="w-6 h-6 text-blue-600" />
            <h2 className="text-xl font-semibold">Dimensional P&L</h2>
          </div>
          <div className="flex items-center space-x-2 text-sm text-gray-600">
            <Info className="w-4 h-4" />
            <span>By Expense Function & Revenue Type</span>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4 mb-4">
          <div>
            <PeriodSelector
              label="Period"
              value={period}
              onChange={(newPeriod) => {
                onStateChange({
                  ...dimensionalPLState,
                  period: newPeriod,
                  comparativePeriod: getPriorYearPeriod(newPeriod),
                });
              }}
            />
          </div>
          <div>
            <PeriodSelector
              label="Comparative Period (Optional)"
              value={comparativePeriod}
              onChange={(newComparativePeriod) =>
                onStateChange({
                  ...dimensionalPLState,
                  comparativePeriod: newComparativePeriod,
                })
              }
            />
          </div>
          <div className="flex items-end">
            <label className="flex items-center space-x-2 cursor-pointer">
              <input
                type="checkbox"
                checked={showReconciliation}
                onChange={(e) =>
                  onStateChange({
                    ...dimensionalPLState,
                    showReconciliation: e.target.checked,
                  })
                }
                className="rounded"
              />
              <span className="text-sm text-gray-700">
                Show Reconciliation
              </span>
            </label>
          </div>
        </div>

        <div className="flex space-x-3">
          <button
            onClick={handleGenerate}
            disabled={loading}
            className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:bg-gray-400 flex items-center space-x-2"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            <span>{loading ? "Generating..." : "Generate Report"}</span>
          </button>
          {report && (
            <>
              <button
                onClick={exportToExcel}
                className="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 flex items-center space-x-2"
              >
                <Download className="w-4 h-4" />
                <span>Excel</span>
              </button>
              <button
                onClick={handlePrint}
                className="px-4 py-2 border border-gray-300 rounded-md hover:bg-gray-50 flex items-center space-x-2"
              >
                <Printer className="w-4 h-4" />
                <span>Print</span>
              </button>
            </>
          )}
          {report && entityType === "group" && isFiscalYearEnd(period) && (
            <button
              onClick={() => setIsYearEndModalOpen(true)}
              className="px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 flex items-center space-x-2"
            >
              <Lock className="w-4 h-4" />
              <span>Year-End Close</span>
            </button>
          )}
        </div>

        {error && (
          <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-md flex items-start space-x-2">
            <AlertTriangle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
            <span className="text-red-700">{error}</span>
          </div>
        )}
      </div>

      {/* Sub-Tab Navigation - Only show when report exists */}
      {report && (
        <div className="bg-white rounded-lg shadow mb-6">
          <div className="border-b border-gray-200">
            <nav className="flex -mb-px">
              <button
                onClick={() => setActiveSubTab("pl")}
                className={`px-6 py-3 text-sm font-medium border-b-2 ${
                  activeSubTab === "pl"
                    ? "border-blue-500 text-blue-600"
                    : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                }`}
              >
                <div className="flex items-center space-x-2">
                  <TrendingUp className="w-4 h-4" />
                  <span>Income Statement</span>
                </div>
              </button>
              <button
                onClick={() => setActiveSubTab("notes")}
                className={`px-6 py-3 text-sm font-medium border-b-2 ${
                  activeSubTab === "notes"
                    ? "border-blue-500 text-blue-600"
                    : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                }`}
              >
                <div className="flex items-center space-x-2">
                  <FileText className="w-4 h-4" />
                  <span>Notes to Financials</span>
                </div>
              </button>
            </nav>
          </div>
        </div>
      )}

      {/* Report Display - Both components stay mounted, toggle visibility */}
      {report && (
        <div className={activeSubTab === "pl" ? "" : "hidden"}>
        <div className="bg-white rounded-lg shadow p-6">
          {/* Header */}
          <div className="mb-6 pb-4 border-b">
            <h3 className="text-2xl font-bold text-center mb-2">
              CONSOLIDATED DIMENSIONAL P&L
            </h3>
            <div className="text-center text-gray-600">
              <div>
                Period: {formatPeriod(report.periodEnd)} | Comparative:{" "}
                {report.comparativePeriodEnd
                  ? formatPeriod(report.comparativePeriodEnd)
                  : "None"}
              </div>
              <div className="text-sm">Currency: {report.consolidationCurrency}</div>
            </div>
          </div>

          {/* Validation Warnings */}
          {report.validation.warnings.length > 0 && (
            <div className="mb-6 p-4 bg-yellow-50 border border-yellow-200 rounded-md">
              <div className="flex items-start space-x-2">
                <AlertTriangle className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="font-medium text-yellow-800 mb-2">Warnings:</p>
                  <ul className="list-disc list-inside space-y-1 text-sm text-yellow-700">
                    {report.validation.warnings.map((warning, idx) => (
                      <li key={idx}>{warning}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* REVENUE */}
          <div className="mb-6">
            <div className="bg-blue-50 border-b-2 border-blue-600 p-3 mb-2">
              <h4 className="font-bold text-lg">REVENUE</h4>
            </div>
            <div className="grid grid-cols-5 gap-4 px-4 py-2 bg-gray-100 font-semibold text-sm">
              <div>Revenue Type</div>
              <div className="text-right">Current</div>
              <div className="text-right">Comparative</div>
              <div className="text-right">Variance</div>
              <div className="text-right">Var %</div>
            </div>
            {report.revenue.lineItems.map((item) =>
              renderLineItem(item, false, false)
            )}
            {report.revenue.unclassified && Math.abs(report.revenue.unclassified.currentAmount) > 0.01 &&
              renderLineItem(report.revenue.unclassified, true, false)}
            <div className="border-t-2 border-blue-400 bg-blue-100 px-4 py-3">
              <div className="grid grid-cols-5 gap-4 items-center">
                <div className="font-bold text-base">Total Revenue</div>
                <div className="text-right font-mono font-bold">
                  {formatCurrency(report.revenue.sectionTotal)}
                </div>
                <div className="text-right font-mono font-bold">
                  {report.revenue.comparativeSectionTotal !== undefined
                    ? formatCurrency(report.revenue.comparativeSectionTotal)
                    : "-"}
                </div>
                <div className={`text-right font-mono font-bold ${
                  report.revenue.comparativeSectionTotal !== undefined
                    ? getVarianceColor(
                        report.revenue.sectionTotal - report.revenue.comparativeSectionTotal,
                        false
                      )
                    : ""
                }`}>
                  {report.revenue.comparativeSectionTotal !== undefined
                    ? formatVariance(
                        report.revenue.sectionTotal - report.revenue.comparativeSectionTotal
                      )
                    : "-"}
                </div>
                <div className={`text-right font-mono font-bold ${
                  report.revenue.comparativeSectionTotal !== undefined
                    ? getVarianceColor(
                        report.revenue.sectionTotal - report.revenue.comparativeSectionTotal,
                        false
                      )
                    : ""
                }`}>
                  {report.revenue.comparativeSectionTotal !== undefined &&
                  report.revenue.comparativeSectionTotal !== 0
                    ? formatVariancePercent(
                        ((report.revenue.sectionTotal - report.revenue.comparativeSectionTotal) /
                          Math.abs(report.revenue.comparativeSectionTotal)) * 100
                      )
                    : "-"}
                </div>
              </div>
            </div>
          </div>

          {/* COST OF REVENUE */}
          <div className="mb-6">
            <div className="bg-amber-50 border-b-2 border-amber-600 p-3 mb-2">
              <h4 className="font-bold text-lg">COST OF REVENUE</h4>
            </div>
            <div className="grid grid-cols-5 gap-4 px-4 py-2 bg-gray-100 font-semibold text-sm">
              <div>Expense Type</div>
              <div className="text-right">Current</div>
              <div className="text-right">Comparative</div>
              <div className="text-right">Variance</div>
              <div className="text-right">Var %</div>
            </div>
            {report.costOfRevenue.lineItems.map((item) =>
              renderLineItem(item, false, true)
            )}
            {report.costOfRevenue.unclassified && Math.abs(report.costOfRevenue.unclassified.currentAmount) > 0.01 &&
              renderLineItem(report.costOfRevenue.unclassified, true, true)}
          </div>

          {/* GROSS PROFIT */}
          {renderCalculatedLine(
            "Gross Profit",
            report.grossProfit,
            "bg-green-50",
            "border-green-500"
          )}

          {/* OPERATING EXPENSES */}
          <div className="mb-6 mt-6">
            <div className="bg-red-50 border-b-2 border-red-600 p-3 mb-2">
              <h4 className="font-bold text-lg">OPERATING EXPENSES</h4>
            </div>
            <div className="grid grid-cols-5 gap-4 px-4 py-2 bg-gray-100 font-semibold text-sm">
              <div>Expense Function</div>
              <div className="text-right">Current</div>
              <div className="text-right">Comparative</div>
              <div className="text-right">Variance</div>
              <div className="text-right">Var %</div>
            </div>
            {report.operatingExpenses.lineItems.map((item) =>
              renderLineItem(item, false, true)
            )}
            {report.operatingExpenses.unclassified && Math.abs(report.operatingExpenses.unclassified.currentAmount) > 0.01 &&
              renderLineItem(report.operatingExpenses.unclassified, true, true)}
          </div>

          {/* EBIT (Operating Income) */}
          {renderCalculatedLine(
            "EBIT (Operating Income)",
            report.ebit,
            "bg-blue-50",
            "border-blue-500"
          )}

          {/* NON-OPERATING ITEMS */}
          <div className="mb-6 mt-6">
            <div className="bg-purple-50 border-b-2 border-purple-600 p-3 mb-2">
              <h4 className="font-bold text-lg">NON-OPERATING ITEMS</h4>
            </div>
            <div className="grid grid-cols-5 gap-4 px-4 py-2 bg-gray-100 font-semibold text-sm">
              <div>Item</div>
              <div className="text-right">Current</div>
              <div className="text-right">Comparative</div>
              <div className="text-right">Variance</div>
              <div className="text-right">Var %</div>
            </div>
            {report.nonOperatingItems.lineItems.map((item) =>
              renderLineItem(item, false, true)
            )}
            {report.nonOperatingItems.unclassified && Math.abs(report.nonOperatingItems.unclassified.currentAmount) > 0.01 &&
              renderLineItem(report.nonOperatingItems.unclassified, true, true)}
          </div>

          {/* EBT (Earnings Before Tax) */}
          {renderCalculatedLine(
            "Earnings Before Tax (EBT)",
            report.ebt,
            "bg-indigo-50",
            "border-indigo-500"
          )}

          {/* Income Tax (if exists as separate line) */}
          {report.incomeTax && (
            <div className="mb-6 mt-6">
              <div className="bg-gray-50 border-b border-gray-400 p-3">
                <div className="flex justify-between items-center">
                  <div className="font-semibold">Income Tax Expense</div>
                  <div className="font-mono">
                    {formatCurrency(report.incomeTax.currentAmount)}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* NET INCOME */}
          {renderCalculatedLine(
            "NET INCOME",
            report.netIncome,
            "bg-green-100",
            "border-green-600"
          )}

          {/* Reconciliation */}
          {showReconciliation && (
            <div className="mb-4">
              <div className="bg-purple-50 border-b-2 border-purple-600 p-3 mb-2">
                <h4 className="font-bold text-lg">RECONCILIATION TO TRIAL BALANCE</h4>
              </div>
              <div className="grid grid-cols-4 gap-4 px-4 py-2 bg-gray-100 font-semibold text-sm">
                <div></div>
                <div className="text-right">Trial Balance</div>
                <div className="text-right">Dimensional</div>
                <div className="text-right">Variance</div>
              </div>
              <div className="grid grid-cols-4 gap-4 px-4 py-2">
                <div>Revenue</div>
                <div className="text-right font-mono">
                  {formatCurrency(report.reconciliation.trialBalanceRevenue)}
                </div>
                <div className="text-right font-mono">
                  {formatCurrency(report.reconciliation.dimensionalRevenue)}
                </div>
                <div className="text-right font-mono flex items-center justify-end space-x-2">
                  <span
                    className={
                      report.reconciliation.revenueVariance < 0.01
                        ? "text-green-600"
                        : "text-red-600"
                    }
                  >
                    {formatCurrency(report.reconciliation.revenueVariance)}
                  </span>
                  {report.reconciliation.revenueVariance < 0.01 && (
                    <CheckCircle className="w-4 h-4 text-green-600" />
                  )}
                </div>
              </div>
              <div className="grid grid-cols-4 gap-4 px-4 py-2 bg-gray-50">
                <div>Expenses</div>
                <div className="text-right font-mono">
                  {formatCurrency(report.reconciliation.trialBalanceExpenses)}
                </div>
                <div className="text-right font-mono">
                  {formatCurrency(report.reconciliation.dimensionalExpenses)}
                </div>
                <div className="text-right font-mono flex items-center justify-end space-x-2">
                  <span
                    className={
                      report.reconciliation.expenseVariance < 0.01
                        ? "text-green-600"
                        : "text-red-600"
                    }
                  >
                    {formatCurrency(report.reconciliation.expenseVariance)}
                  </span>
                  {report.reconciliation.expenseVariance < 0.01 && (
                    <CheckCircle className="w-4 h-4 text-green-600" />
                  )}
                </div>
              </div>
              <div className="px-4 py-3 bg-gray-200 font-semibold flex items-center justify-between">
                <div>Status</div>
                <div className="flex items-center space-x-2">
                  {report.reconciliation.isReconciled ? (
                    <>
                      <CheckCircle className="w-5 h-5 text-green-600" />
                      <span className="text-green-600">✓ Reconciled</span>
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="w-5 h-5 text-red-600" />
                      <span className="text-red-600">⚠ Variance Detected</span>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
        </div>
      )}

      {/* Notes to Financials - Persists when switching tabs, refreshes when P&L regenerated */}
      {report && (
        <div className={activeSubTab === "notes" ? "" : "hidden"}>
          <NotesToPLViewer
            key={notesKey}
            consolidationGroupId={entityType === "group" ? groupId : undefined}
            companyId={entityType === "company" ? companyId : undefined}
            periodEnd={period}
            comparativePeriodEnd={comparativePeriod || undefined}
          />
        </div>
      )}

      {/* Year-End Close Modal */}
      {report && groupId && (
        <YearEndCloseModal
          isOpen={isYearEndModalOpen}
          onClose={() => setIsYearEndModalOpen(false)}
          netIncome={report.netIncome.currentAmount}
          periodEnd={report.periodEnd}
          groupId={groupId}
          groupName="Consolidation Group"
          currency={report.consolidationCurrency}
          onSuccess={handleYearEndCloseSuccess}
        />
      )}
    </div>
  );
};

export default DimensionalPLTab;
