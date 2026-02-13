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
import { PDFPreviewModal } from "../print/PDFPreviewModal";

interface DimensionalBSTabProps {
  entityType: "group" | "company";
  groupId?: string;
  companyId?: string;
  currency: string;
  entityName?: string;
  dimensionalBSState: DimensionalBSState;
  onStateChange: (state: DimensionalBSState) => void;
}

const DimensionalBSTab: React.FC<DimensionalBSTabProps> = ({
  entityType,
  groupId,
  companyId,
  currency,
  entityName = "",
  dimensionalBSState,
  onStateChange,
}) => {
  const { periodEnd, comparativePeriodEnd, report, loading, error } = dimensionalBSState;
  const [activeSubTab, setActiveSubTab] = useState<"bs" | "notes">("bs");
  // Key to force Notes refresh when BS is regenerated
  const [notesKey, setNotesKey] = useState(0);
  const [showPDFPreview, setShowPDFPreview] = useState(false);
  const [notesReport, setNotesReport] = useState<any>(null);
  const [loadingPDF, setLoadingPDF] = useState(false);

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

  const handleExportPDF = async () => {
    if (!report) return;
    setLoadingPDF(true);
    try {
      // Fetch notes data if not already loaded
      if (!notesReport) {
        const response = await fetch(
          `${API_URL}/api/fs-templates/notes-to-financials/generate`,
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
          setNotesReport(data.report);
        }
      }
      setShowPDFPreview(true);
    } catch (err) {
      console.error("Error fetching notes for PDF:", err);
      // Open PDF preview even without notes
      setShowPDFPreview(true);
    } finally {
      setLoadingPDF(false);
    }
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
      <div className="bg-white border border-gray-200 rounded-lg p-4">
        <div className="flex items-center space-x-2 mb-4">
          <FileSpreadsheet className="w-5 h-5 text-blue-600" />
          <h2 className="text-lg font-semibold text-gray-900">
            Dimensional Balance Sheet
          </h2>
        </div>

        <p className="text-sm text-gray-600 mb-4">
          View balance sheet structured by balanceSheetCategory tags with
          multi-currency consolidation using closing rates.
        </p>

        {/* Period Selection */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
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
              onClick={handleExportPDF}
              disabled={loadingPDF}
              className="flex items-center space-x-2 px-6 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50"
            >
              {loadingPDF ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Preparing...</span>
                </>
              ) : (
                <>
                  <FileText className="w-4 h-4" />
                  <span>Export PDF</span>
                </>
              )}
            </button>
          )}
        </div>

        {(!groupId && !companyId) && (
          <div className="mt-4 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" />
              <p className="text-sm text-yellow-700">
                Please select a consolidation group or company from the dropdown
                above to generate the balance sheet.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Error Display */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-red-800 font-medium">Error generating report</p>
            <p className="text-red-600 text-sm">{error}</p>
          </div>
        </div>
      )}

      {/* Sub-Tab Navigation - Only show when report exists */}
      {report && (
        <div className="bg-white rounded-lg border border-gray-200">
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

      {/* Report Footer */}
      <div className="text-center text-sm text-gray-500 pt-4">
        Accounts are grouped by balanceSheetCategory tags. Multi-currency consolidation uses closing rates per IFRS/IAS 1 & IAS 21.
      </div>

      {/* PDF Preview Modal */}
      <PDFPreviewModal
        isOpen={showPDFPreview}
        onClose={() => setShowPDFPreview(false)}
        mode="bs"
        entityName={entityName}
        entityType={entityType}
        currency={currency}
        periodEnd={periodEnd}
        comparativePeriodEnd={comparativePeriodEnd || undefined}
        bsData={{ dimensionalBS: report, notesReport }}
      />
    </div>
  );
};

export default DimensionalBSTab;
