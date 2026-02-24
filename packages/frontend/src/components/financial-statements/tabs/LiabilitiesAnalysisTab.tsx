// FILE: packages/frontend/src/components/financial-statements/tabs/LiabilitiesAnalysisTab.tsx
// Liabilities Analysis Tab - Group-only, consolidated COA
// Supports month-on-month multi-column view for quarter/year/range selections.
// Opening balances, movements, and closing balances aggregated across member companies.

import React, { useState, useEffect } from "react";
import {
  Download,
  RefreshCw,
  AlertTriangle,
  CheckSquare,
  Square,
  Search,
  TrendingDown,
} from "lucide-react";
import { API_URL, getAuthHeaders } from "../../../services/api";
import { formatCurrency } from "../../../utils/currencyUtils";
import { PeriodSelector } from "../../common/PeriodSelector";

// ============================================================
// Interfaces
// ============================================================

interface LiabilitiesAnalysisTabProps {
  entityType: "group" | "company";
  groupId?: string;
  companyId?: string;
  currency: string;
  entityName?: string;
  liabilitiesAnalysisState: LiabilitiesAnalysisState;
  onStateChange: (state: LiabilitiesAnalysisState) => void;
}

export interface LiabilityAccountOption {
  accountCode: string;
  accountName: string;
  balanceSheetCategory: string | null;
}

interface LiabilityAccountBalance {
  accountCode: string;
  accountName: string;
  openingBalance: number;
  closingBalance: number;
}

interface LiabilityCompanyBreakdown {
  companyId: string;
  companyName: string;
  originalCurrency: string;
  openingBalance: number;
  totalAdditions: number;
  totalPayments: number;
  netMovement: number;
  closingBalance: number;
  exchangeRate: number;
  translatedOpening: number;
  translatedAdditions: number;
  translatedPayments: number;
  translatedNetMovement: number;
  translatedClosing: number;
}

interface PeriodColumnData {
  period: string;
  periodLabel: string;
  accountBalances: LiabilityAccountBalance[];
  totalOpeningBalance: number;
  totalAdditions: number;
  totalPayments: number;
  netMovement: number;
  fxEffects: number;
  totalClosingBalance: number;
  companyBreakdown: LiabilityCompanyBreakdown[];
}

interface LiabilitiesAnalysisResult {
  consolidationGroupId: string;
  periodEnd: string;
  periodLabel: string;
  consolidationCurrency: string;
  generatedAt: string;
  accountBalances: LiabilityAccountBalance[];
  totalOpeningBalance: number;
  totalAdditions: number;
  totalPayments: number;
  netMovement: number;
  fxEffects: number;
  totalClosingBalance: number;
  companyBreakdown: LiabilityCompanyBreakdown[];
  periods: PeriodColumnData[];
  validation: { errors: string[]; warnings: string[] };
}

export interface LiabilitiesAnalysisState {
  periodEnd: string;
  availableAccounts: LiabilityAccountOption[];
  selectedAccountCodes: string[];
  report: LiabilitiesAnalysisResult | null;
  loading: boolean;
  loadingAccounts: boolean;
  error: string | null;
}

// ============================================================
// Component
// ============================================================

const LiabilitiesAnalysisTab: React.FC<LiabilitiesAnalysisTabProps> = ({
  entityType,
  groupId,
  currency,
  entityName = "",
  liabilitiesAnalysisState,
  onStateChange,
}) => {
  const [searchTerm, setSearchTerm] = useState("");

  // Auto-load accounts on mount or when group changes
  useEffect(() => {
    if (liabilitiesAnalysisState.availableAccounts.length === 0 && !liabilitiesAnalysisState.loadingAccounts) {
      loadAccounts();
    }
  }, [groupId]);

  const loadAccounts = async () => {
    if (!groupId) return;
    onStateChange({ ...liabilitiesAnalysisState, loadingAccounts: true, error: null });

    try {
      const response = await fetch(
        `${API_URL}/api/fs-templates/liabilities-analysis/accounts`,
        {
          method: "POST",
          headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
          body: JSON.stringify({
            consolidationGroupId: groupId,
          }),
        }
      );

      const data = await response.json();

      if (!data.success) {
        throw new Error(data.message || "Failed to load liability accounts");
      }

      onStateChange({
        ...liabilitiesAnalysisState,
        availableAccounts: data.accounts,
        loadingAccounts: false,
      });
    } catch (error: any) {
      onStateChange({
        ...liabilitiesAnalysisState,
        loadingAccounts: false,
        error: error.message || "Failed to load accounts",
      });
    }
  };

  const generateReport = async () => {
    if (liabilitiesAnalysisState.selectedAccountCodes.length === 0) {
      onStateChange({
        ...liabilitiesAnalysisState,
        error: "Please select at least one liability account",
      });
      return;
    }

    onStateChange({ ...liabilitiesAnalysisState, loading: true, error: null });

    try {
      const response = await fetch(
        `${API_URL}/api/fs-templates/liabilities-analysis/generate`,
        {
          method: "POST",
          headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
          body: JSON.stringify({
            consolidationGroupId: groupId,
            periodEnd: liabilitiesAnalysisState.periodEnd,
            selectedAccountCodes: liabilitiesAnalysisState.selectedAccountCodes,
          }),
        }
      );

      const data = await response.json();

      if (!data.success) {
        throw new Error(data.message || "Failed to generate liabilities analysis");
      }

      onStateChange({
        ...liabilitiesAnalysisState,
        report: data.report,
        loading: false,
        error: null,
      });
    } catch (error: any) {
      onStateChange({
        ...liabilitiesAnalysisState,
        loading: false,
        error: error.message || "An error occurred",
      });
    }
  };

  const toggleAccount = (accountCode: string) => {
    const selected = new Set(liabilitiesAnalysisState.selectedAccountCodes);
    if (selected.has(accountCode)) {
      selected.delete(accountCode);
    } else {
      selected.add(accountCode);
    }
    onStateChange({
      ...liabilitiesAnalysisState,
      selectedAccountCodes: Array.from(selected),
    });
  };

  const selectAll = () => {
    const filtered = getFilteredAccounts();
    onStateChange({
      ...liabilitiesAnalysisState,
      selectedAccountCodes: filtered.map((a) => a.accountCode),
    });
  };

  const deselectAll = () => {
    onStateChange({
      ...liabilitiesAnalysisState,
      selectedAccountCodes: [],
    });
  };

  const getFilteredAccounts = () => {
    if (!searchTerm) return liabilitiesAnalysisState.availableAccounts;
    const term = searchTerm.toLowerCase();
    return liabilitiesAnalysisState.availableAccounts.filter(
      (a) =>
        a.accountCode.toLowerCase().includes(term) ||
        a.accountName.toLowerCase().includes(term) ||
        (a.balanceSheetCategory && a.balanceSheetCategory.toLowerCase().includes(term))
    );
  };

  const formatLiabilityAmount = (amount: number): string => {
    if (Math.abs(amount) < 0.01) return "-";
    if (amount > 0) {
      return `(${formatCurrency(amount, currency, { showSymbol: false })})`;
    }
    return formatCurrency(Math.abs(amount), currency, { showSymbol: false });
  };

  const exportToCSV = () => {
    const report = liabilitiesAnalysisState.report;
    if (!report) return;

    const periods = report.periods || [];
    const isMultiPeriod = periods.length > 1;

    const rows: string[] = [];
    rows.push("Liabilities Analysis Report");
    rows.push(`Period: ${report.periodLabel}`);
    rows.push(`Currency: ${report.consolidationCurrency}`);
    rows.push(`Generated: ${new Date(report.generatedAt).toLocaleString()}`);
    rows.push("");

    if (isMultiPeriod) {
      // Multi-period CSV: columns per month
      const headers = ["", ...periods.map((p) => p.periodLabel)];
      rows.push(headers.join(","));

      // Opening balances per account
      for (const ab of report.accountBalances) {
        const vals = periods.map((p) => {
          const pab = p.accountBalances.find((a) => a.accountCode === ab.accountCode);
          return (pab?.openingBalance || 0).toFixed(2);
        });
        rows.push(`"${ab.accountName}",${vals.join(",")}`);
      }
      rows.push(`"Opening Balance",${periods.map((p) => p.totalOpeningBalance.toFixed(2)).join(",")}`);
      rows.push("");
      rows.push(`"Actual Monthly Accrued",${periods.map((p) => p.totalAdditions.toFixed(2)).join(",")}`);
      rows.push(`"Actual Paid",${periods.map((p) => p.totalPayments.toFixed(2)).join(",")}`);
      rows.push(`"Net Movement",${periods.map((p) => p.netMovement.toFixed(2)).join(",")}`);
      rows.push(`"FX Effects",${periods.map((p) => p.fxEffects.toFixed(2)).join(",")}`);
      rows.push(`"Closing Balance",${periods.map((p) => p.totalClosingBalance.toFixed(2)).join(",")}`);
    } else {
      // Single-period CSV
      rows.push("Opening Balances");
      rows.push("Account Code,Account Name,Amount");
      for (const ab of report.accountBalances) {
        rows.push(`"${ab.accountCode}","${ab.accountName}",${ab.openingBalance.toFixed(2)}`);
      }
      rows.push(`,"Total Opening Balance",${report.totalOpeningBalance.toFixed(2)}`);
      rows.push("");
      rows.push("Movement Summary");
      rows.push(`"Total Additions (Credits)",${report.totalAdditions.toFixed(2)}`);
      rows.push(`"Total Payments (Debits)",${report.totalPayments.toFixed(2)}`);
      rows.push(`"Net Movement",${report.netMovement.toFixed(2)}`);
      rows.push(`"FX Effects",${report.fxEffects.toFixed(2)}`);
      rows.push(`"Closing Balance",${report.totalClosingBalance.toFixed(2)}`);
    }

    const blob = new Blob([rows.join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `liabilities-analysis-${report.periodEnd}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredAccounts = getFilteredAccounts();
  const report = liabilitiesAnalysisState.report;
  const periods = report?.periods || [];
  const isMultiPeriod = periods.length > 1;

  // ============================================================
  // Render helpers
  // ============================================================

  const renderSinglePeriodTable = () => {
    if (!report) return null;
    const col = periods[0] || report;

    return (
      <div className="px-6 py-4">
        <table className="w-full">
          <thead>
            <tr className="border-b-2 border-gray-300">
              <th className="text-left py-2 px-3 text-sm font-semibold text-gray-700" style={{ width: "60%" }}>
                &nbsp;
              </th>
              <th className="text-right py-2 px-3 text-sm font-semibold text-gray-700" style={{ width: "40%" }}>
                {col.periodLabel}
              </th>
            </tr>
          </thead>
          <tbody>
            {col.accountBalances.map((ab) => (
              <tr key={ab.accountCode} className="border-b border-gray-100">
                <td className="py-2 px-3 text-sm text-gray-800">{ab.accountName}</td>
                <td className="py-2 px-3 text-sm text-right font-mono text-gray-800">
                  {formatLiabilityAmount(ab.openingBalance)}
                </td>
              </tr>
            ))}

            <tr className="border-b-2 border-gray-300" style={{ backgroundColor: "#d4edda" }}>
              <td className="py-2 px-3 text-sm font-bold text-gray-900">Opening Balance</td>
              <td className="py-2 px-3 text-sm text-right font-mono font-bold text-gray-900">
                {formatLiabilityAmount(col.totalOpeningBalance)}
              </td>
            </tr>

            <tr className="border-b border-gray-100">
              <td className="py-2 px-3 text-sm text-gray-800">Actual Monthly Accrued</td>
              <td className="py-2 px-3 text-sm text-right font-mono text-gray-800">
                {formatLiabilityAmount(col.totalAdditions)}
              </td>
            </tr>

            <tr className="border-b border-gray-100">
              <td className="py-2 px-3 text-sm text-gray-800">Actual Paid</td>
              <td className="py-2 px-3 text-sm text-right font-mono text-gray-800">
                {formatLiabilityAmount(-col.totalPayments)}
              </td>
            </tr>

            <tr className="border-b border-gray-200">
              <td className="py-2 px-3 text-sm text-gray-800">Net Liabilities Mov&apos;t</td>
              <td className="py-2 px-3 text-sm text-right font-mono text-gray-800">
                {formatLiabilityAmount(col.netMovement)}
              </td>
            </tr>

            {Math.abs(col.fxEffects) >= 0.01 && (
              <tr className="border-b border-gray-200">
                <td className="py-2 px-3 text-sm text-gray-800">FX Effects</td>
                <td className="py-2 px-3 text-sm text-right font-mono text-gray-800">
                  {formatLiabilityAmount(col.fxEffects)}
                </td>
              </tr>
            )}

            <tr style={{ backgroundColor: "#d4edda" }}>
              <td className="py-2 px-3 text-sm font-bold text-gray-900">Closing Balance</td>
              <td className="py-2 px-3 text-sm text-right font-mono font-bold text-gray-900">
                {formatLiabilityAmount(col.totalClosingBalance)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    );
  };

  const renderMultiPeriodTable = () => {
    if (!report || periods.length === 0) return null;

    // Use the first period's account list for row labels
    const accountCodes = periods[0].accountBalances.map((a) => a.accountCode);

    return (
      <div className="px-6 py-4 overflow-x-auto">
        <table className="w-full min-w-max">
          <thead>
            <tr className="border-b-2 border-gray-300">
              <th className="text-left py-2 px-3 text-sm font-semibold text-gray-700 sticky left-0 bg-white min-w-[200px]">
                &nbsp;
              </th>
              {periods.map((p) => (
                <th key={p.period} className="text-right py-2 px-3 text-sm font-semibold text-gray-700 min-w-[120px]">
                  {p.periodLabel}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {/* Section 1: Opening Balances per Account */}
            {accountCodes.map((code) => {
              const name = periods[0].accountBalances.find((a) => a.accountCode === code)?.accountName || code;
              return (
                <tr key={code} className="border-b border-gray-100">
                  <td className="py-2 px-3 text-sm text-gray-800 sticky left-0 bg-white">{name}</td>
                  {periods.map((p) => {
                    const ab = p.accountBalances.find((a) => a.accountCode === code);
                    return (
                      <td key={p.period} className="py-2 px-3 text-sm text-right font-mono text-gray-800">
                        {formatLiabilityAmount(ab?.openingBalance || 0)}
                      </td>
                    );
                  })}
                </tr>
              );
            })}

            {/* Opening Balance Total */}
            <tr className="border-b-2 border-gray-300" style={{ backgroundColor: "#d4edda" }}>
              <td className="py-2 px-3 text-sm font-bold text-gray-900 sticky left-0" style={{ backgroundColor: "#d4edda" }}>
                Opening Balance
              </td>
              {periods.map((p) => (
                <td key={p.period} className="py-2 px-3 text-sm text-right font-mono font-bold text-gray-900">
                  {formatLiabilityAmount(p.totalOpeningBalance)}
                </td>
              ))}
            </tr>

            {/* Section 2: Movement Summary */}
            <tr className="border-b border-gray-100">
              <td className="py-2 px-3 text-sm text-gray-800 sticky left-0 bg-white">Actual Monthly Accrued</td>
              {periods.map((p) => (
                <td key={p.period} className="py-2 px-3 text-sm text-right font-mono text-gray-800">
                  {formatLiabilityAmount(p.totalAdditions)}
                </td>
              ))}
            </tr>

            <tr className="border-b border-gray-100">
              <td className="py-2 px-3 text-sm text-gray-800 sticky left-0 bg-white">Actual Paid</td>
              {periods.map((p) => (
                <td key={p.period} className="py-2 px-3 text-sm text-right font-mono text-gray-800">
                  {formatLiabilityAmount(-p.totalPayments)}
                </td>
              ))}
            </tr>

            <tr className="border-b border-gray-200">
              <td className="py-2 px-3 text-sm text-gray-800 sticky left-0 bg-white">Net Liabilities Mov&apos;t</td>
              {periods.map((p) => (
                <td key={p.period} className="py-2 px-3 text-sm text-right font-mono text-gray-800">
                  {formatLiabilityAmount(p.netMovement)}
                </td>
              ))}
            </tr>

            {/* FX Effects - show if any period has non-zero */}
            {periods.some((p) => Math.abs(p.fxEffects) >= 0.01) && (
              <tr className="border-b border-gray-200">
                <td className="py-2 px-3 text-sm text-gray-800 sticky left-0 bg-white">FX Effects</td>
                {periods.map((p) => (
                  <td key={p.period} className="py-2 px-3 text-sm text-right font-mono text-gray-800">
                    {Math.abs(p.fxEffects) < 0.01 ? "-" : formatLiabilityAmount(p.fxEffects)}
                  </td>
                ))}
              </tr>
            )}

            {/* Closing Balance */}
            <tr style={{ backgroundColor: "#d4edda" }}>
              <td className="py-2 px-3 text-sm font-bold text-gray-900 sticky left-0" style={{ backgroundColor: "#d4edda" }}>
                Closing Balance
              </td>
              {periods.map((p) => (
                <td key={p.period} className="py-2 px-3 text-sm text-right font-mono font-bold text-gray-900">
                  {formatLiabilityAmount(p.totalClosingBalance)}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    );
  };

  // ============================================================
  // Main Render
  // ============================================================

  return (
    <div className="space-y-6">
      {/* Configuration Panel */}
      <div className="bg-gray-50 rounded-lg p-6 border border-gray-200">
        <div className="flex items-center gap-3 mb-4">
          <TrendingDown className="w-5 h-5 text-red-600" />
          <h3 className="text-lg font-semibold text-gray-900">Liabilities Analysis</h3>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left: Period Selection */}
          <div>
            <PeriodSelector
              label="Analysis Period"
              value={liabilitiesAnalysisState.periodEnd}
              onChange={(value) =>
                onStateChange({ ...liabilitiesAnalysisState, periodEnd: value })
              }
            />
          </div>

          {/* Right: Account Selection */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Select Liability Accounts ({liabilitiesAnalysisState.selectedAccountCodes.length} selected)
            </label>

            {liabilitiesAnalysisState.loadingAccounts ? (
              <div className="flex items-center justify-center py-8 bg-white border border-gray-200 rounded-lg">
                <RefreshCw className="w-5 h-5 animate-spin text-gray-400 mr-2" />
                <span className="text-sm text-gray-500">Loading accounts...</span>
              </div>
            ) : liabilitiesAnalysisState.availableAccounts.length === 0 ? (
              <div className="text-center py-8 bg-white border border-gray-200 rounded-lg">
                <p className="text-sm text-gray-500 mb-2">No liability accounts found</p>
                <button
                  onClick={loadAccounts}
                  className="text-sm text-blue-600 hover:text-blue-800"
                >
                  Retry
                </button>
              </div>
            ) : (
              <div className="bg-white border border-gray-200 rounded-lg">
                {/* Search and bulk actions */}
                <div className="p-3 border-b border-gray-200 space-y-2">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
                    <input
                      type="text"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="Search accounts..."
                      className="w-full pl-9 pr-3 py-2 text-sm border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={selectAll}
                      className="text-xs text-blue-600 hover:text-blue-800 font-medium"
                    >
                      Select All
                    </button>
                    <span className="text-gray-300">|</span>
                    <button
                      onClick={deselectAll}
                      className="text-xs text-blue-600 hover:text-blue-800 font-medium"
                    >
                      Deselect All
                    </button>
                  </div>
                </div>

                {/* Account list */}
                <div className="max-h-48 overflow-y-auto p-2">
                  {filteredAccounts.map((account) => {
                    const isSelected = liabilitiesAnalysisState.selectedAccountCodes.includes(
                      account.accountCode
                    );
                    return (
                      <button
                        key={account.accountCode}
                        onClick={() => toggleAccount(account.accountCode)}
                        className={`w-full flex items-center gap-2 px-3 py-2 text-sm rounded-md transition-colors ${
                          isSelected
                            ? "bg-blue-50 text-blue-800"
                            : "hover:bg-gray-50 text-gray-700"
                        }`}
                      >
                        {isSelected ? (
                          <CheckSquare className="w-4 h-4 text-blue-600 flex-shrink-0" />
                        ) : (
                          <Square className="w-4 h-4 text-gray-400 flex-shrink-0" />
                        )}
                        <span className="font-mono text-xs text-gray-500 w-16 text-left flex-shrink-0">
                          {account.accountCode}
                        </span>
                        <span className="text-left flex-1 truncate">{account.accountName}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Generate Button */}
        <div className="mt-4 flex items-center gap-3">
          <button
            onClick={generateReport}
            disabled={
              liabilitiesAnalysisState.loading ||
              liabilitiesAnalysisState.selectedAccountCodes.length === 0
            }
            className="flex items-center gap-2 px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium"
          >
            {liabilitiesAnalysisState.loading ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Generating...</span>
              </>
            ) : (
              <>
                <TrendingDown className="w-4 h-4" />
                <span>Generate Report</span>
              </>
            )}
          </button>

          {report && (
            <button
              onClick={exportToCSV}
              className="flex items-center gap-2 px-4 py-2 bg-white text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm font-medium"
            >
              <Download className="w-4 h-4" />
              <span>Export CSV</span>
            </button>
          )}
        </div>
      </div>

      {/* Error Display */}
      {liabilitiesAnalysisState.error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-medium text-red-800">Error</p>
            <p className="text-sm text-red-700 mt-1">{liabilitiesAnalysisState.error}</p>
          </div>
        </div>
      )}

      {/* Report Display */}
      {report && (
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          {/* Report Header */}
          <div className="bg-gray-50 px-6 py-4 border-b border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-gray-900">Liabilities Analysis</h3>
                <p className="text-sm text-gray-500 mt-1">
                  {entityName} &bull; {report.consolidationCurrency}
                  {isMultiPeriod && ` \u2022 ${periods.length} months`}
                </p>
              </div>
              <div className="text-right">
                <p className="text-sm text-gray-500">Period Ending</p>
                <p className="text-lg font-bold text-gray-900">{report.periodLabel}</p>
              </div>
            </div>
          </div>

          {/* Report Table - Single or Multi-period */}
          {isMultiPeriod ? renderMultiPeriodTable() : renderSinglePeriodTable()}

          {/* Company Breakdown (single-period only) */}
          {!isMultiPeriod && report.companyBreakdown.length > 1 && (
            <div className="px-6 py-4 border-t border-gray-200">
              <h4 className="text-sm font-semibold text-gray-700 mb-3">Company Breakdown</h4>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200">
                    <th className="text-left py-2 px-2 text-xs font-medium text-gray-500">Company</th>
                    <th className="text-left py-2 px-2 text-xs font-medium text-gray-500">Currency</th>
                    <th className="text-right py-2 px-2 text-xs font-medium text-gray-500">Opening</th>
                    <th className="text-right py-2 px-2 text-xs font-medium text-gray-500">Additions</th>
                    <th className="text-right py-2 px-2 text-xs font-medium text-gray-500">Payments</th>
                    <th className="text-right py-2 px-2 text-xs font-medium text-gray-500">Net Mov&apos;t</th>
                    <th className="text-right py-2 px-2 text-xs font-medium text-gray-500">Closing</th>
                  </tr>
                </thead>
                <tbody>
                  {report.companyBreakdown.map((cb) => (
                    <tr key={cb.companyId} className="border-b border-gray-100">
                      <td className="py-2 px-2 text-gray-700">{cb.companyName}</td>
                      <td className="py-2 px-2 text-gray-500">{cb.originalCurrency}</td>
                      <td className="py-2 px-2 text-right font-mono text-gray-700">
                        {formatCurrency(cb.translatedOpening, currency, { showSymbol: false })}
                      </td>
                      <td className="py-2 px-2 text-right font-mono text-gray-700">
                        {formatCurrency(cb.translatedAdditions, currency, { showSymbol: false })}
                      </td>
                      <td className="py-2 px-2 text-right font-mono text-gray-700">
                        {formatCurrency(cb.translatedPayments, currency, { showSymbol: false })}
                      </td>
                      <td className="py-2 px-2 text-right font-mono text-gray-700">
                        {formatCurrency(cb.translatedNetMovement, currency, { showSymbol: false })}
                      </td>
                      <td className="py-2 px-2 text-right font-mono text-gray-700">
                        {formatCurrency(cb.translatedClosing, currency, { showSymbol: false })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Validation Warnings */}
          {report.validation.warnings.length > 0 && (
            <div className="px-6 py-3 bg-yellow-50 border-t border-yellow-200">
              {report.validation.warnings.map((w, i) => (
                <p key={i} className="text-xs text-yellow-800 flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3" />
                  {w}
                </p>
              ))}
            </div>
          )}

          {/* Footer */}
          <div className="px-6 py-3 bg-gray-50 border-t border-gray-200">
            <p className="text-xs text-gray-400">
              Generated {new Date(report.generatedAt).toLocaleString()}
            </p>
          </div>
        </div>
      )}

      {/* Empty State */}
      {!report && !liabilitiesAnalysisState.loading && !liabilitiesAnalysisState.error && (
        <div className="text-center py-12">
          <TrendingDown className="w-12 h-12 text-gray-300 mx-auto mb-4" />
          <p className="text-gray-500 mb-2">No report generated yet</p>
          <p className="text-sm text-gray-400">
            Select a period and liability accounts, then click Generate Report
          </p>
        </div>
      )}
    </div>
  );
};

export default LiabilitiesAnalysisTab;
