// FILE: packages/frontend/src/components/financial-statements/tabs/TrialBalanceTab.tsx
// Trial Balance Tab - Comparative trial balance with period selection

import React, { useState, useEffect, useCallback } from "react";
import {
  Scale,
  Plus,
  X,
  Download,
  RefreshCw,
  AlertTriangle,
  CheckCircle,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import { API_URL, getAuthHeaders } from "../../../services/api";
import { formatCurrency } from "../../../utils/currencyUtils";
import type { TrialBalanceState } from "../FinancialStatementsPage";

interface TrialBalanceRow {
  accountCode: string;
  accountName: string;
  accountType: string;
  balance: number;
  isEliminated?: boolean;
  eliminationReason?: string;
}

interface TrialBalancePeriod {
  period: string;
  currency: string;
  rows: TrialBalanceRow[];
  summary: {
    totalDebits: number;
    totalCredits: number;
    isBalanced: boolean;
    totalAccounts: number;
    eliminatedAccounts?: number;
    companiesConsolidated?: number;
  };
  validation?: {
    isBalanced: boolean;
    variance: number;
    errors?: string[];
    warnings?: string[];
  };
}

interface TrialBalanceTabProps {
  entityType: "group" | "company";
  groupId?: string;
  companyId?: string;
  currency: string;
  // Lifted state from parent - persists across tab switches
  trialBalanceState: TrialBalanceState;
  onStateChange: (state: TrialBalanceState) => void;
}

const ACCOUNT_TYPE_ORDER = ["Assets", "Liabilities", "Equity", "Revenue", "Expenses"];

const TrialBalanceTab: React.FC<TrialBalanceTabProps> = ({
  entityType,
  groupId,
  companyId,
  currency,
  trialBalanceState,
  onStateChange,
}) => {
  // Local UI state that doesn't need to persist
  const [showAddPeriod, setShowAddPeriod] = useState(false);
  const [newPeriod, setNewPeriod] = useState("");
  const [editingPeriod, setEditingPeriod] = useState<string | null>(null);
  const [editPeriodValue, setEditPeriodValue] = useState("");

  // Extract state from props
  const { periods, trialBalances, loading, error, expandedTypes, showEliminated } = trialBalanceState;

  // Helper to update state
  const updateState = useCallback((updates: Partial<TrialBalanceState>) => {
    onStateChange({ ...trialBalanceState, ...updates });
  }, [trialBalanceState, onStateChange]);

  // Get current period in YYYY-MM format
  function getCurrentPeriod(): string {
    const now = new Date();
    return `${now.getFullYear()}-${(now.getMonth() + 1).toString().padStart(2, "0")}`;
  }

  // Initialize periods on first render if empty
  useEffect(() => {
    if (periods.length === 0) {
      updateState({ periods: [getCurrentPeriod()] });
    }
  }, []);

  // Load trial balance data
  const loadTrialBalance = useCallback(async (periodsToLoad: string[]) => {
    if (periodsToLoad.length === 0) return;

    updateState({ loading: true, error: null });

    try {
      const entityId = entityType === "group" ? groupId : companyId;
      const periodsParam = periodsToLoad.join(",");

      const response = await fetch(
        `${API_URL}/api/fs-templates/trial-balance?entityType=${entityType}&entityId=${entityId}&periods=${periodsParam}`,
        { headers: getAuthHeaders() }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to load trial balance");
      }

      const data = await response.json();
      updateState({
        trialBalances: data.trialBalances || [],
        loading: false,
        error: null
      });
    } catch (err: any) {
      updateState({
        error: err.message || "Failed to load trial balance",
        loading: false
      });
    }
  }, [entityType, groupId, companyId, updateState]);

  // Load data when entity or periods change (but only if we don't already have data for this entity)
  useEffect(() => {
    // Only auto-load if we have periods and don't have data yet
    if (periods.length > 0 && trialBalances.length === 0 && !loading && !error) {
      loadTrialBalance(periods);
    }
  }, [entityType, groupId, companyId, periods]);

  // Add a new period
  const handleAddPeriod = () => {
    if (newPeriod && !periods.includes(newPeriod)) {
      const newPeriods = [...periods, newPeriod].sort().reverse();
      updateState({ periods: newPeriods, trialBalances: [] }); // Clear data to trigger reload
      setNewPeriod("");
      setShowAddPeriod(false);
    }
  };

  // Remove a period
  const handleRemovePeriod = (period: string) => {
    if (periods.length > 1) {
      const newPeriods = periods.filter((p) => p !== period);
      updateState({ periods: newPeriods, trialBalances: [] }); // Clear data to trigger reload
    }
  };

  // Toggle account type section
  const toggleAccountType = (type: string) => {
    const newExpanded = new Set(expandedTypes);
    if (newExpanded.has(type)) {
      newExpanded.delete(type);
    } else {
      newExpanded.add(type);
    }
    updateState({ expandedTypes: newExpanded });
  };

  // Toggle show eliminated
  const handleToggleEliminated = () => {
    updateState({ showEliminated: !showEliminated });
  };

  // Manual refresh
  const handleRefresh = () => {
    loadTrialBalance(periods);
  };

  // Start editing a period
  const handleStartEditPeriod = (period: string) => {
    setEditingPeriod(period);
    setEditPeriodValue(period);
  };

  // Save edited period
  const handleSaveEditPeriod = () => {
    if (editPeriodValue && editingPeriod) {
      if (editPeriodValue !== editingPeriod) {
        // Replace the old period with the new one
        const newPeriods = periods.map(p => p === editingPeriod ? editPeriodValue : p);
        // Sort and dedupe
        const uniqueSorted = [...new Set(newPeriods)].sort().reverse();
        updateState({ periods: uniqueSorted, trialBalances: [] }); // Clear data to trigger reload
      }
      setEditingPeriod(null);
      setEditPeriodValue("");
    }
  };

  // Cancel editing
  const handleCancelEditPeriod = () => {
    setEditingPeriod(null);
    setEditPeriodValue("");
  };

  // Group rows by account type
  const groupRowsByType = (rows: TrialBalanceRow[]) => {
    const grouped: Record<string, TrialBalanceRow[]> = {};
    ACCOUNT_TYPE_ORDER.forEach((type) => {
      grouped[type] = [];
    });

    rows.forEach((row) => {
      if (showEliminated || !row.isEliminated) {
        const type = row.accountType || "Assets";
        if (grouped[type]) {
          grouped[type].push(row);
        } else {
          grouped["Assets"].push(row);
        }
      }
    });

    return grouped;
  };

  // Get balance for a specific account and period
  const getBalanceForPeriod = (accountCode: string, periodIndex: number): number | null => {
    if (!trialBalances[periodIndex]) return null;
    const row = trialBalances[periodIndex].rows.find((r) => r.accountCode === accountCode);
    return row ? row.balance : 0;
  };

  // Get all unique accounts across all periods
  const getAllAccounts = (): TrialBalanceRow[] => {
    const accountMap = new Map<string, TrialBalanceRow>();
    trialBalances.forEach((tb) => {
      tb.rows.forEach((row) => {
        if (!accountMap.has(row.accountCode)) {
          accountMap.set(row.accountCode, row);
        }
      });
    });
    return Array.from(accountMap.values());
  };

  // Calculate subtotal for account type in a period
  const getTypeSubtotal = (type: string, periodIndex: number): number => {
    if (!trialBalances[periodIndex]) return 0;
    return trialBalances[periodIndex].rows
      .filter((r) => r.accountType === type && (showEliminated || !r.isEliminated))
      .reduce((sum, r) => sum + r.balance, 0);
  };

  // Export to Excel (placeholder)
  const handleExport = () => {
    // TODO: Implement export functionality
    alert("Export functionality coming soon!");
  };

  const allAccounts = getAllAccounts();
  const groupedAccounts = groupRowsByType(allAccounts);

  return (
    <div className="space-y-6">
      {/* Header with Period Selection */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Scale className="h-6 w-6 text-blue-600" />
          <div>
            <h3 className="text-lg font-semibold text-gray-900">Trial Balance</h3>
            <p className="text-sm text-gray-500">
              {entityType === "group" ? "Consolidated" : "Standalone"} • {currency}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleToggleEliminated}
            className={`px-3 py-1.5 text-sm rounded-lg border ${
              showEliminated
                ? "bg-purple-50 border-purple-200 text-purple-700"
                : "bg-gray-50 border-gray-200 text-gray-600"
            }`}
          >
            {showEliminated ? "Hide" : "Show"} Eliminations
          </button>
          <button
            onClick={handleRefresh}
            disabled={loading}
            className="px-3 py-1.5 text-sm bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 flex items-center gap-1 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            onClick={handleExport}
            className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 flex items-center gap-1"
          >
            <Download className="h-4 w-4" />
            Export
          </button>
        </div>
      </div>

      {/* Period Selection */}
      <div className="bg-gray-50 rounded-lg p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-gray-700">Periods:</span>
          {periods.map((period) => (
            <div key={period}>
              {editingPeriod === period ? (
                // Editing mode
                <div className="inline-flex items-center gap-2">
                  <input
                    type="month"
                    value={editPeriodValue}
                    onChange={(e) => setEditPeriodValue(e.target.value)}
                    className="px-2 py-1 border border-blue-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    autoFocus
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleSaveEditPeriod();
                      if (e.key === "Escape") handleCancelEditPeriod();
                    }}
                  />
                  <button
                    onClick={handleSaveEditPeriod}
                    className="px-2 py-1 bg-blue-600 text-white rounded text-sm hover:bg-blue-700"
                  >
                    Save
                  </button>
                  <button
                    onClick={handleCancelEditPeriod}
                    className="px-2 py-1 bg-gray-200 text-gray-700 rounded text-sm hover:bg-gray-300"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                // Display mode - clickable to edit
                <div
                  className="inline-flex items-center bg-white border border-gray-200 rounded-lg px-3 py-1.5 cursor-pointer hover:border-blue-400 hover:bg-blue-50 transition-colors group"
                  onClick={() => handleStartEditPeriod(period)}
                  title="Click to change period"
                >
                  <span className="text-sm font-medium text-gray-900 group-hover:text-blue-700">
                    {formatPeriodLabel(period)}
                  </span>
                  {periods.length > 1 && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation(); // Prevent triggering edit mode
                        handleRemovePeriod(period);
                      }}
                      className="ml-2 text-gray-400 hover:text-red-500"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}

          {showAddPeriod ? (
            <div className="inline-flex items-center gap-2">
              <input
                type="month"
                value={newPeriod}
                onChange={(e) => setNewPeriod(e.target.value)}
                className="px-2 py-1 border border-gray-300 rounded text-sm"
              />
              <button
                onClick={handleAddPeriod}
                className="px-2 py-1 bg-blue-600 text-white rounded text-sm"
              >
                Add
              </button>
              <button
                onClick={() => setShowAddPeriod(false)}
                className="px-2 py-1 bg-gray-200 text-gray-700 rounded text-sm"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              onClick={() => setShowAddPeriod(true)}
              className="inline-flex items-center px-3 py-1.5 text-sm text-blue-600 hover:bg-blue-50 rounded-lg"
            >
              <Plus className="h-4 w-4 mr-1" />
              Add Period
            </button>
          )}
        </div>
      </div>

      {/* Error Display */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-center gap-3">
          <AlertTriangle className="h-5 w-5 text-red-600" />
          <span className="text-red-700">{error}</span>
        </div>
      )}

      {/* Loading State */}
      {loading && (
        <div className="text-center py-12">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
          <p className="text-gray-500 mt-4">Generating trial balance...</p>
        </div>
      )}

      {/* Trial Balance Table */}
      {!loading && trialBalances.length > 0 && (
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-24">
                    Code
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Account Name
                  </th>
                  {periods.map((period, idx) => (
                    <th
                      key={period}
                      className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider w-40"
                    >
                      {formatPeriodLabel(period)}
                    </th>
                  ))}
                  {periods.length > 1 && (
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider w-32">
                      Change
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {ACCOUNT_TYPE_ORDER.map((type) => {
                  const typeRows = groupedAccounts[type] || [];
                  if (typeRows.length === 0) return null;

                  const isExpanded = expandedTypes.has(type);

                  return (
                    <React.Fragment key={type}>
                      {/* Account Type Header */}
                      <tr
                        className="bg-gray-100 cursor-pointer hover:bg-gray-200"
                        onClick={() => toggleAccountType(type)}
                      >
                        <td colSpan={2} className="px-4 py-2">
                          <div className="flex items-center gap-2">
                            {isExpanded ? (
                              <ChevronDown className="h-4 w-4 text-gray-500" />
                            ) : (
                              <ChevronRight className="h-4 w-4 text-gray-500" />
                            )}
                            <span className="font-semibold text-gray-900">{type}</span>
                            <span className="text-xs text-gray-500">({typeRows.length} accounts)</span>
                          </div>
                        </td>
                        {periods.map((_, idx) => (
                          <td key={idx} className="px-4 py-2 text-right font-semibold text-gray-900">
                            {formatCurrency(getTypeSubtotal(type, idx), currency)}
                          </td>
                        ))}
                        {periods.length > 1 && (
                          <td className="px-4 py-2 text-right font-semibold">
                            {formatChange(
                              getTypeSubtotal(type, 0) - getTypeSubtotal(type, 1),
                              currency
                            )}
                          </td>
                        )}
                      </tr>

                      {/* Account Rows */}
                      {isExpanded &&
                        typeRows.map((row) => (
                          <tr
                            key={row.accountCode}
                            className={`hover:bg-gray-50 ${row.isEliminated ? "opacity-50 bg-purple-50" : ""}`}
                          >
                            <td className="px-4 py-2 text-sm text-gray-600 font-mono">
                              {row.accountCode}
                            </td>
                            <td className="px-4 py-2 text-sm text-gray-900">
                              {row.accountName}
                              {row.isEliminated && (
                                <span className="ml-2 text-xs text-purple-600">
                                  (Eliminated: {row.eliminationReason})
                                </span>
                              )}
                            </td>
                            {periods.map((_, idx) => {
                              const balance = getBalanceForPeriod(row.accountCode, idx);
                              return (
                                <td key={idx} className="px-4 py-2 text-sm text-right">
                                  {balance !== null
                                    ? formatCurrency(balance, currency)
                                    : "-"}
                                </td>
                              );
                            })}
                            {periods.length > 1 && (
                              <td className="px-4 py-2 text-sm text-right">
                                {formatChange(
                                  (getBalanceForPeriod(row.accountCode, 0) || 0) -
                                    (getBalanceForPeriod(row.accountCode, 1) || 0),
                                  currency
                                )}
                              </td>
                            )}
                          </tr>
                        ))}
                    </React.Fragment>
                  );
                })}

                {/* Totals Row */}
                <tr className="bg-gray-100 font-bold border-t-2 border-gray-300">
                  <td colSpan={2} className="px-4 py-3 text-gray-900">
                    Total
                  </td>
                  {trialBalances.map((tb, idx) => (
                    <td key={idx} className="px-4 py-3 text-right text-gray-900">
                      {formatCurrency(
                        tb.rows
                          .filter((r) => showEliminated || !r.isEliminated)
                          .reduce((sum, r) => sum + r.balance, 0),
                        currency
                      )}
                    </td>
                  ))}
                  {periods.length > 1 && <td className="px-4 py-3"></td>}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Summary Cards */}
      {!loading && trialBalances.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {trialBalances.map((tb, idx) => (
            <div key={idx} className="bg-white rounded-lg border border-gray-200 p-4">
              <h4 className="text-sm font-medium text-gray-500 mb-3">
                {formatPeriodLabel(periods[idx])}
              </h4>

              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-gray-600">Total Accounts:</span>
                  <span className="font-medium">{tb.summary.totalAccounts}</span>
                </div>

                {tb.summary.companiesConsolidated && (
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Companies Consolidated:</span>
                    <span className="font-medium">{tb.summary.companiesConsolidated}</span>
                  </div>
                )}

                {tb.summary.eliminatedAccounts !== undefined && (
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Eliminations:</span>
                    <span className="font-medium">{tb.summary.eliminatedAccounts}</span>
                  </div>
                )}

                <div className="pt-2 border-t">
                  <div className="flex items-center gap-2">
                    {tb.summary.isBalanced || tb.validation?.isBalanced ? (
                      <>
                        <CheckCircle className="h-5 w-5 text-green-500" />
                        <span className="text-green-700 font-medium">Balanced</span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="h-5 w-5 text-amber-500" />
                        <span className="text-amber-700 font-medium">
                          Out of Balance: {formatCurrency(tb.validation?.variance || 0, currency)}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Empty State */}
      {!loading && trialBalances.length === 0 && !error && (
        <div className="text-center py-12">
          <Scale className="h-12 w-12 text-gray-400 mx-auto mb-4" />
          <p className="text-gray-500">No trial balance data available</p>
          <p className="text-sm text-gray-400 mt-1">
            Select a period to generate the trial balance
          </p>
        </div>
      )}
    </div>
  );
};

// Helper function to format period label
function formatPeriodLabel(period: string): string {
  // Handle YYYY-MM format
  if (/^\d{4}-\d{2}$/.test(period)) {
    const [year, month] = period.split("-");
    const date = new Date(parseInt(year), parseInt(month) - 1);
    return date.toLocaleDateString("en-US", { month: "short", year: "numeric" });
  }
  // Handle YYYY-Qn format
  if (/^\d{4}-Q[1-4]$/.test(period)) {
    return period;
  }
  // Handle YYYY format
  if (/^\d{4}$/.test(period)) {
    return `FY ${period}`;
  }
  return period;
}

// Helper function to format change with color
function formatChange(change: number, currency: string): React.ReactNode {
  const formatted = formatCurrency(Math.abs(change), currency);
  if (Math.abs(change) < 0.01) {
    return <span className="text-gray-400">-</span>;
  }
  if (change > 0) {
    return <span className="text-green-600">+{formatted}</span>;
  }
  return <span className="text-red-600">-{formatted}</span>;
}

export default TrialBalanceTab;
