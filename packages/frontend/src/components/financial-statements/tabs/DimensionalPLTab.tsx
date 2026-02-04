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
} from "lucide-react";
import { API_URL, getAuthHeaders } from "../../../services/api";
import { formatCurrency } from "../../../utils/currencyUtils";
import { YearEndCloseModal } from "../modals/YearEndCloseModal";
import { DimensionalPLState } from "../FinancialStatementsPage";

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

  const formatPeriod = (period: string): string => {
    const [year, month] = period.split("-");
    const date = new Date(parseInt(year), parseInt(month) - 1);
    return date.toLocaleDateString("en-US", { month: "short", year: "numeric" });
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

  const renderLineItem = (
    item: DimensionalPLLineItem,
    isUnclassified: boolean = false
  ) => {
    const isExpanded = expandedLineItems.has(item.dimensionValue);
    const hasBreakdown = item.companyBreakdown.length > 0;

    return (
      <div
        key={item.dimensionValue}
        className={`${
          isUnclassified ? "bg-yellow-50 border-l-4 border-yellow-400" : ""
        }`}
      >
        <div className="grid grid-cols-5 gap-4 py-2 px-4 hover:bg-gray-50">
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
              className={`${isUnclassified ? "font-medium text-yellow-700" : ""}`}
            >
              {isUnclassified && "⚠ "}
              {item.dimensionValue}
            </span>
          </div>
          <div className="text-right font-mono">
            {formatCurrency(item.currentAmount)}
          </div>
          <div className="text-right font-mono text-gray-600">
            {item.comparativeAmount !== undefined
              ? formatCurrency(item.comparativeAmount)
              : "-"}
          </div>
          <div
            className={`text-right font-mono ${
              item.variance !== undefined && item.variance > 0
                ? "text-green-600"
                : item.variance !== undefined && item.variance < 0
                ? "text-red-600"
                : ""
            }`}
          >
            {formatVariance(item.variance)}
          </div>
          <div
            className={`text-right font-mono ${
              item.variancePercent !== undefined && item.variancePercent > 0
                ? "text-green-600"
                : item.variancePercent !== undefined && item.variancePercent < 0
                ? "text-red-600"
                : ""
            }`}
          >
            {formatVariancePercent(item.variancePercent)}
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
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Period
            </label>
            <input
              type="month"
              value={period}
              onChange={(e) =>
                onStateChange({
                  ...dimensionalPLState,
                  period: e.target.value,
                })
              }
              className="w-full px-3 py-2 border border-gray-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Comparative Period
            </label>
            <input
              type="month"
              value={comparativePeriod}
              onChange={(e) =>
                onStateChange({
                  ...dimensionalPLState,
                  comparativePeriod: e.target.value,
                })
              }
              className="w-full px-3 py-2 border border-gray-300 rounded-md"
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
            <button className="px-4 py-2 border border-gray-300 rounded-md hover:bg-gray-50 flex items-center space-x-2">
              <Download className="w-4 h-4" />
              <span>Export</span>
            </button>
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

      {/* Report Display */}
      {report && (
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

          {/* Revenue Section */}
          <div className="mb-6">
            <div className="bg-blue-50 border-b-2 border-blue-600 p-3 mb-2">
              <h4 className="font-bold text-lg">REVENUE BY TYPE</h4>
            </div>
            <div className="grid grid-cols-5 gap-4 px-4 py-2 bg-gray-100 font-semibold text-sm">
              <div>Revenue Type</div>
              <div className="text-right">Current</div>
              <div className="text-right">Comparative</div>
              <div className="text-right">Variance</div>
              <div className="text-right">Var %</div>
            </div>
            {report.sections.revenue.lineItems.map((item) =>
              renderLineItem(item)
            )}
            {renderLineItem(report.sections.revenue.unclassified, true)}
            <div className="grid grid-cols-5 gap-4 px-4 py-3 bg-gray-200 font-bold border-t-2 border-gray-400">
              <div>Total Revenue</div>
              <div className="text-right font-mono">
                {formatCurrency(report.sections.revenue.sectionTotal)}
              </div>
              <div className="text-right font-mono">
                {report.sections.revenue.comparativeSectionTotal !== undefined
                  ? formatCurrency(report.sections.revenue.comparativeSectionTotal)
                  : "-"}
              </div>
              <div className="text-right font-mono">
                {report.sections.revenue.comparativeSectionTotal !== undefined
                  ? formatVariance(
                      report.sections.revenue.sectionTotal -
                        report.sections.revenue.comparativeSectionTotal
                    )
                  : "-"}
              </div>
              <div className="text-right font-mono">
                {report.sections.revenue.comparativeSectionTotal !== undefined &&
                report.sections.revenue.comparativeSectionTotal !== 0
                  ? formatVariancePercent(
                      ((report.sections.revenue.sectionTotal -
                        report.sections.revenue.comparativeSectionTotal) /
                        Math.abs(report.sections.revenue.comparativeSectionTotal)) *
                        100
                    )
                  : "-"}
              </div>
            </div>
          </div>

          {/* Expenses Section */}
          <div className="mb-6">
            <div className="bg-red-50 border-b-2 border-red-600 p-3 mb-2">
              <h4 className="font-bold text-lg">EXPENSES BY FUNCTION</h4>
            </div>
            <div className="grid grid-cols-5 gap-4 px-4 py-2 bg-gray-100 font-semibold text-sm">
              <div>Expense Function</div>
              <div className="text-right">Current</div>
              <div className="text-right">Comparative</div>
              <div className="text-right">Variance</div>
              <div className="text-right">Var %</div>
            </div>
            {report.sections.expenses.lineItems.map((item) =>
              renderLineItem(item)
            )}
            {renderLineItem(report.sections.expenses.unclassified, true)}
            <div className="grid grid-cols-5 gap-4 px-4 py-3 bg-gray-200 font-bold border-t-2 border-gray-400">
              <div>Total Expenses</div>
              <div className="text-right font-mono">
                {formatCurrency(report.sections.expenses.sectionTotal)}
              </div>
              <div className="text-right font-mono">
                {report.sections.expenses.comparativeSectionTotal !== undefined
                  ? formatCurrency(report.sections.expenses.comparativeSectionTotal)
                  : "-"}
              </div>
              <div className="text-right font-mono">
                {report.sections.expenses.comparativeSectionTotal !== undefined
                  ? formatVariance(
                      report.sections.expenses.sectionTotal -
                        report.sections.expenses.comparativeSectionTotal
                    )
                  : "-"}
              </div>
              <div className="text-right font-mono">
                {report.sections.expenses.comparativeSectionTotal !== undefined &&
                report.sections.expenses.comparativeSectionTotal !== 0
                  ? formatVariancePercent(
                      ((report.sections.expenses.sectionTotal -
                        report.sections.expenses.comparativeSectionTotal) /
                        Math.abs(report.sections.expenses.comparativeSectionTotal)) *
                        100
                    )
                  : "-"}
              </div>
            </div>
          </div>

          {/* Net Income */}
          <div className="mb-6">
            <div className="grid grid-cols-5 gap-4 px-4 py-4 bg-green-100 border-2 border-green-600 font-bold text-lg rounded">
              <div>NET INCOME</div>
              <div className="text-right font-mono">
                {formatCurrency(report.netIncome.current)}
              </div>
              <div className="text-right font-mono">
                {report.netIncome.comparative !== undefined
                  ? formatCurrency(report.netIncome.comparative)
                  : "-"}
              </div>
              <div className="text-right font-mono">
                {formatVariance(report.netIncome.variance)}
              </div>
              <div className="text-right font-mono">
                {formatVariancePercent(report.netIncome.variancePercent)}
              </div>
            </div>
          </div>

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
      )}

      {/* Year-End Close Modal */}
      {report && groupId && (
        <YearEndCloseModal
          isOpen={isYearEndModalOpen}
          onClose={() => setIsYearEndModalOpen(false)}
          netIncome={report.netIncome.current}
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
