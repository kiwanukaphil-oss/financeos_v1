// FILE: packages/frontend/src/components/financial-statements/tabs/DimensionalBSTab.tsx
// Dimensional Balance Sheet Tab - BS by balanceSheetCategory tags

import React, { useState } from "react";
import {
  FileSpreadsheet,
  Download,
  RefreshCw,
  AlertTriangle,
  FileText,
} from "lucide-react";
import { API_URL, getAuthHeaders } from "../../../services/api";
import { StructuredBSViewer } from "../../groups/components/StructuredBSViewer";
import { NotesToFinancialsViewer } from "../../groups/components/NotesToFinancialsViewer";
import { DimensionalBSState } from "../FinancialStatementsPage";

interface DimensionalBSTabProps {
  entityType: "group" | "company";
  groupId?: string;
  companyId?: string;
  currency: string;
  dimensionalBSState: DimensionalBSState;
  onStateChange: (state: DimensionalBSState) => void;
}

const DimensionalBSTab: React.FC<DimensionalBSTabProps> = ({
  entityType,
  groupId,
  companyId,
  currency,
  dimensionalBSState,
  onStateChange,
}) => {
  const { periodEnd, comparativePeriodEnd, report, loading, error } = dimensionalBSState;
  const [activeSubTab, setActiveSubTab] = useState<"bs" | "notes">("bs");
  // Key to force Notes refresh when BS is regenerated
  const [notesKey, setNotesKey] = useState(0);

  const generateReport = async () => {
    if (!groupId && !companyId) {
      onStateChange({
        ...dimensionalBSState,
        error: "Please select a consolidation group or company",
      });
      return;
    }

    onStateChange({
      ...dimensionalBSState,
      loading: true,
      error: null,
    });

    try {
      const response = await fetch(
        `${API_URL}/api/fs-templates/dimensional-bs/generate`,
        {
          method: "POST",
          headers: getAuthHeaders(),
          body: JSON.stringify({
            consolidationGroupId: entityType === "group" ? groupId : undefined,
            companyId: entityType === "company" ? companyId : undefined,
            periodEnd,
            comparativePeriodEnd: comparativePeriodEnd || undefined,
          }),
        }
      );

      const data = await response.json();

      if (data.success) {
        onStateChange({
          ...dimensionalBSState,
          report: data.report,
          error: null,
          loading: false,
        });
        // Increment key to refresh Notes when BS is regenerated
        setNotesKey((prev) => prev + 1);
      } else {
        onStateChange({
          ...dimensionalBSState,
          error: data.message || "Failed to generate balance sheet",
          report: null,
          loading: false,
        });
      }
    } catch (err: any) {
      console.error("Error generating balance sheet:", err);
      onStateChange({
        ...dimensionalBSState,
        error: err.message || "Failed to generate balance sheet",
        report: null,
        loading: false,
      });
    }
  };

  const formatPeriod = (period: string): string => {
    const [year, month] = period.split("-");
    const date = new Date(parseInt(year), parseInt(month) - 1);
    return date.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  };

  // Calculate previous year same period (e.g., 2025-12 -> 2024-12)
  const getPreviousYearSamePeriod = (period: string): string => {
    const [year, month] = period.split("-");
    return `${parseInt(year) - 1}-${month}`;
  };

  // Handle period change - auto-set comparative to previous year
  const handlePeriodChange = (newPeriod: string) => {
    const previousYearPeriod = getPreviousYearSamePeriod(newPeriod);
    onStateChange({
      ...dimensionalBSState,
      periodEnd: newPeriod,
      comparativePeriodEnd: previousYearPeriod,
    });
  };

  return (
    <div className="space-y-6">
      {/* Configuration Panel */}
      <div className="bg-white rounded-lg shadow p-6">
        <div className="flex items-center space-x-2 mb-4">
          <FileSpreadsheet className="w-6 h-6 text-blue-600" />
          <h2 className="text-xl font-bold">
            Dimensional Balance Sheet
          </h2>
        </div>

        <p className="text-sm text-gray-600 mb-6">
          View balance sheet structured by balanceSheetCategory tags with
          multi-currency consolidation using closing rates. Accounts are grouped by
          categories like Cash and Cash Equivalents, Trade Receivables, PPE, etc.
        </p>

        {/* Period Selection */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Period End (As at)
            </label>
            <input
              type="month"
              value={periodEnd}
              onChange={(e) => handlePeriodChange(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <p className="text-xs text-gray-500 mt-1">
              As at {formatPeriod(periodEnd)}
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Comparative Period End (Optional)
            </label>
            <input
              type="month"
              value={comparativePeriodEnd}
              onChange={(e) =>
                onStateChange({
                  ...dimensionalBSState,
                  comparativePeriodEnd: e.target.value,
                })
              }
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            {comparativePeriodEnd && (
              <p className="text-xs text-gray-500 mt-1">
                As at {formatPeriod(comparativePeriodEnd)}
              </p>
            )}
          </div>
        </div>

        {/* Generate Button */}
        <div className="flex items-center space-x-4">
          <button
            onClick={generateReport}
            disabled={loading || (!groupId && !companyId)}
            className="flex items-center space-x-2 px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed"
          >
            {loading ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Generating...</span>
              </>
            ) : (
              <>
                <FileSpreadsheet className="w-4 h-4" />
                <span>Generate Balance Sheet</span>
              </>
            )}
          </button>

          {report && (
            <button
              onClick={() => {
                // TODO: Implement export functionality
                alert("Export functionality coming soon");
              }}
              className="flex items-center space-x-2 px-6 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
            >
              <Download className="w-4 h-4" />
              <span>Export</span>
            </button>
          )}
        </div>

        {(!groupId && !companyId) && (
          <div className="mt-4 p-4 bg-yellow-50 border-l-4 border-yellow-400">
            <div className="flex">
              <AlertTriangle className="h-5 w-5 text-yellow-400" />
              <div className="ml-3">
                <p className="text-sm text-yellow-700">
                  Please select a consolidation group or company from the dropdown
                  above to generate the balance sheet.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Error Display */}
      {error && (
        <div className="bg-red-50 border-l-4 border-red-400 p-4">
          <div className="flex">
            <AlertTriangle className="h-5 w-5 text-red-400" />
            <div className="ml-3">
              <h3 className="text-sm font-medium text-red-800">Error</h3>
              <p className="text-sm text-red-700 mt-1">{error}</p>
            </div>
          </div>
        </div>
      )}

      {/* Sub-Tab Navigation - Only show when report exists */}
      {report && (
        <div className="bg-white rounded-lg shadow">
          <div className="border-b border-gray-200">
            <nav className="flex -mb-px">
              <button
                onClick={() => setActiveSubTab("bs")}
                className={`px-6 py-3 text-sm font-medium border-b-2 ${
                  activeSubTab === "bs"
                    ? "border-blue-500 text-blue-600"
                    : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                }`}
              >
                <div className="flex items-center space-x-2">
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>Balance Sheet</span>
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
        <div className={activeSubTab === "bs" ? "" : "hidden"}>
          <StructuredBSViewer dimensionalBS={report} />
        </div>
      )}

      {/* Notes to Financials - Persists when switching tabs, refreshes when BS regenerated */}
      {report && (
        <div className={activeSubTab === "notes" ? "" : "hidden"}>
          <NotesToFinancialsViewer
            key={notesKey}
            consolidationGroupId={entityType === "group" ? groupId : undefined}
            companyId={entityType === "company" ? companyId : undefined}
            periodEnd={periodEnd}
            comparativePeriodEnd={comparativePeriodEnd || undefined}
          />
        </div>
      )}

      {/* Help Section */}
      <div className="bg-blue-50 border-l-4 border-blue-400 p-4">
        <div className="flex">
          <div className="flex-shrink-0">
            <svg
              className="h-5 w-5 text-blue-400"
              viewBox="0 0 20 20"
              fill="currentColor"
            >
              <path
                fillRule="evenodd"
                d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z"
                clipRule="evenodd"
              />
            </svg>
          </div>
          <div className="ml-3 flex-1">
            <p className="text-sm text-blue-700">
              <strong>About Dimensional Balance Sheet:</strong> This report groups
              balance sheet accounts by their balanceSheetCategory tags (e.g., "Cash
              and Cash Equivalents", "Trade Receivables", "PPE"). Multi-currency
              consolidation uses closing rates (period-end spot rates) per IFRS/IAS 1
              & IAS 21. Accounts without category tags are shown as "Unclassified" -
              click to view details and tag them appropriately.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DimensionalBSTab;
