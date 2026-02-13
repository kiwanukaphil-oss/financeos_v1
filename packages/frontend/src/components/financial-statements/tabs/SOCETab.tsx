// FILE: packages/frontend/src/components/financial-statements/tabs/SOCETab.tsx
// Statement of Changes in Equity (SOCE) Tab

import React, { useState } from "react";
import { Download, RefreshCw, AlertTriangle, FileText } from "lucide-react";
import { API_URL, getAuthHeaders } from "../../../services/api";
import { formatCurrency } from "../../../utils/currencyUtils";
import { PDFPreviewModal } from "../print/PDFPreviewModal";

interface SOCETabProps {
  entityType: "group" | "company";
  groupId?: string;
  companyId?: string;
  currency: string;
  entityName?: string;
  soceState: SOCEState;
  onStateChange: (state: SOCEState) => void;
}

export interface SOCEState {
  fiscalYearEnd: string;
  report: SOCEResult | null;
  loading: boolean;
  error: string | null;
}

interface SOCEMovement {
  movementCode: string;
  movementName: string;
  equityInstruments: number;
  accumulatedDeficit: number;
  otherComprehensive: number;
  totalEquity: number;
}

interface SOCEYear {
  fiscalYear: number;
  openingPeriodLabel: string;
  closingPeriodLabel: string;
  movements: SOCEMovement[];
  openingBalance: {
    equityInstruments: number;
    accumulatedDeficit: number;
    otherComprehensive: number;
    totalEquity: number;
  };
  closingBalance: {
    equityInstruments: number;
    accumulatedDeficit: number;
    otherComprehensive: number;
    totalEquity: number;
  };
}

interface SOCEResult {
  consolidationGroupId?: string;
  companyId?: string;
  consolidationCurrency: string;
  generatedAt: string;
  years: SOCEYear[];
  validation: {
    errors: string[];
    warnings: string[];
  };
}

const SOCETab: React.FC<SOCETabProps> = ({
  entityType,
  groupId,
  companyId,
  currency,
  entityName = "",
  soceState,
  onStateChange,
}) => {
  const [showPDFPreview, setShowPDFPreview] = useState(false);
  const generateReport = async () => {
    onStateChange({ ...soceState, loading: true, error: null });

    try {
      const response = await fetch(`${API_URL}/api/fs-templates/soce/generate`, {
        method: "POST",
        headers: {
          ...getAuthHeaders(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          consolidationGroupId: entityType === "group" ? groupId : undefined,
          companyId: entityType === "company" ? companyId : undefined,
          fiscalYearEnd: soceState.fiscalYearEnd,
        }),
      });

      const data = await response.json();

      if (!data.success) {
        throw new Error(data.message || "Failed to generate SOCE");
      }

      onStateChange({
        ...soceState,
        report: data.report,
        loading: false,
        error: null,
      });
    } catch (error: any) {
      onStateChange({
        ...soceState,
        loading: false,
        error: error.message || "An error occurred",
      });
    }
  };

  const exportToCSV = () => {
    if (!soceState.report) return;

    const report = soceState.report;
    const rows: string[] = [];

    // Header
    rows.push("Statement of Changes in Equity");
    rows.push(`Fiscal Year End: ${soceState.fiscalYearEnd}`);
    rows.push(`Currency: ${report.consolidationCurrency}`);
    rows.push(`Generated: ${new Date(report.generatedAt).toLocaleString()}`);
    rows.push("");

    // Column headers
    rows.push(
      "Stockholders' Equity,Equity Instruments,Accumulated Deficit,Other Comprehensive,Total Equity"
    );

    // Add each fiscal year
    report.years.forEach((year) => {
      // Opening Balance
      rows.push(
        `"${year.openingPeriodLabel}",${year.openingBalance.equityInstruments.toFixed(
          2
        )},${year.openingBalance.accumulatedDeficit.toFixed(
          2
        )},${year.openingBalance.otherComprehensive.toFixed(
          2
        )},${year.openingBalance.totalEquity.toFixed(2)}`
      );

      // Movements
      year.movements.forEach((movement) => {
        rows.push(
          `"${movement.movementName}",${movement.equityInstruments.toFixed(
            2
          )},${movement.accumulatedDeficit.toFixed(
            2
          )},${movement.otherComprehensive.toFixed(
            2
          )},${movement.totalEquity.toFixed(2)}`
        );
      });

      // Closing Balance
      rows.push(
        `"${year.closingPeriodLabel}",${year.closingBalance.equityInstruments.toFixed(
          2
        )},${year.closingBalance.accumulatedDeficit.toFixed(
          2
        )},${year.closingBalance.otherComprehensive.toFixed(
          2
        )},${year.closingBalance.totalEquity.toFixed(2)}`
      );
      rows.push("");
    });

    const blob = new Blob([rows.join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `soce-${soceState.fiscalYearEnd}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const formatAmount = (amount: number) => {
    return formatCurrency(amount, currency);
  };

  const renderMovementRow = (
    label: string,
    values: {
      equityInstruments: number;
      accumulatedDeficit: number;
      otherComprehensive: number;
      totalEquity: number;
    },
    isHeader: boolean = false,
    isClosing: boolean = false
  ) => {
    const baseClass = isHeader
      ? "bg-gray-50 font-semibold"
      : isClosing
      ? "border-t-2 border-gray-300 font-bold bg-gray-50"
      : "border-b border-gray-100 hover:bg-gray-50";

    return (
      <tr key={label} className={baseClass}>
        <td className="py-2 px-3 text-gray-900">
          {label}
        </td>
        <td className="text-right py-2 px-3 font-mono whitespace-nowrap">
          {values.equityInstruments !== 0
            ? formatAmount(values.equityInstruments)
            : "-"}
        </td>
        <td className="text-right py-2 px-3 font-mono whitespace-nowrap">
          {values.accumulatedDeficit !== 0
            ? formatAmount(values.accumulatedDeficit)
            : "-"}
        </td>
        <td className="text-right py-2 px-3 font-mono whitespace-nowrap">
          {values.otherComprehensive !== 0
            ? formatAmount(values.otherComprehensive)
            : "-"}
        </td>
        <td className="text-right py-2 px-3 font-mono font-semibold whitespace-nowrap">
          {formatAmount(values.totalEquity)}
        </td>
      </tr>
    );
  };

  const renderYearSection = (year: SOCEYear, isFirst: boolean) => {
    return (
      <React.Fragment key={year.fiscalYear}>
        {/* Opening Balance */}
        {renderMovementRow(year.openingPeriodLabel, year.openingBalance, true)}

        {/* Movements */}
        {year.movements.map((movement) =>
          renderMovementRow(movement.movementName, {
            equityInstruments: movement.equityInstruments,
            accumulatedDeficit: movement.accumulatedDeficit,
            otherComprehensive: movement.otherComprehensive,
            totalEquity: movement.totalEquity,
          })
        )}

        {/* Closing Balance */}
        {renderMovementRow(
          year.closingPeriodLabel,
          year.closingBalance,
          false,
          true
        )}
      </React.Fragment>
    );
  };

  return (
    <div className="space-y-6">
      {/* Controls */}
      <div className="bg-white border border-gray-200 rounded-lg p-4">
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Fiscal Year End
            </label>
            <input
              type="month"
              value={soceState.fiscalYearEnd}
              onChange={(e) =>
                onStateChange({ ...soceState, fiscalYearEnd: e.target.value })
              }
              className="block w-40 px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
            />
            <p className="mt-1 text-xs text-gray-500">
              e.g., 2024-12 for calendar year
            </p>
          </div>

          <button
            onClick={generateReport}
            disabled={soceState.loading || !soceState.fiscalYearEnd}
            className="inline-flex items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed"
          >
            {soceState.loading ? (
              <>
                <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                Generating...
              </>
            ) : (
              <>
                <FileText className="h-4 w-4 mr-2" />
                Generate SOCE
              </>
            )}
          </button>

          {soceState.report && (
            <>
              <button
                onClick={exportToCSV}
                className="inline-flex items-center px-4 py-2 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 bg-white hover:bg-gray-50"
              >
                <Download className="h-4 w-4 mr-2" />
                Export CSV
              </button>
              <button
                onClick={() => setShowPDFPreview(true)}
                className="inline-flex items-center px-4 py-2 bg-red-600 text-white rounded-md shadow-sm text-sm font-medium hover:bg-red-700"
              >
                <FileText className="h-4 w-4 mr-2" />
                Export PDF
              </button>
            </>
          )}
        </div>
      </div>

      {/* Error Display */}
      {soceState.error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4">
          <div className="flex items-center">
            <AlertTriangle className="h-5 w-5 text-red-500 mr-2" />
            <span className="text-red-700">{soceState.error}</span>
          </div>
        </div>
      )}

      {/* Validation Warnings */}
      {soceState.report?.validation.warnings.length > 0 && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-yellow-800 font-medium">Warnings</p>
              <ul className="text-yellow-700 text-sm mt-1 list-disc list-inside">
                {soceState.report.validation.warnings.map((warning, i) => (
                  <li key={i}>{warning}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Report Display */}
      {soceState.report && (
        <div className="space-y-4">
          {/* Report Header */}
          <div className="text-center mb-6">
            <h2 className="text-xl font-bold text-gray-900">Statement of Changes in Equity</h2>
            <p className="text-gray-600">
              Fiscal Year Ending {soceState.fiscalYearEnd}
            </p>
            <p className="text-sm text-gray-500">
              ({soceState.report.consolidationCurrency})
            </p>
          </div>

          {/* SOCE Table */}
          <div className="border border-gray-200 rounded-lg overflow-hidden">
            <div className="p-4 bg-white">
              <table className="w-full table-fixed">
                <thead>
                  <tr className="border-b border-gray-200">
                    <th className="text-left py-2 px-3 text-sm font-medium text-gray-600" style={{ width: '40%' }}>
                      Stockholders' Equity
                    </th>
                    <th className="text-right py-2 px-3 text-sm font-medium text-gray-600 whitespace-nowrap" style={{ width: '15%' }}>
                      Equity Instruments
                    </th>
                    <th className="text-right py-2 px-3 text-sm font-medium text-gray-600 whitespace-nowrap" style={{ width: '15%' }}>
                      Accumulated Deficit
                    </th>
                    <th className="text-right py-2 px-3 text-sm font-medium text-gray-600 whitespace-nowrap" style={{ width: '15%' }}>
                      Other Comprehensive
                    </th>
                    <th className="text-right py-2 px-3 text-sm font-medium text-gray-600 whitespace-nowrap" style={{ width: '15%' }}>
                      Total Equity
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {soceState.report.years.map((year, index) =>
                    renderYearSection(year, index === 0)
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Report Footer */}
          <div className="text-center text-sm text-gray-500 pt-4">
            Generated at {new Date(soceState.report.generatedAt).toLocaleString()}
          </div>
        </div>
      )}

      {/* Empty State */}
      {!soceState.report && !soceState.loading && !soceState.error && (
        <div className="text-center py-12 bg-gray-50 rounded-lg border border-gray-200">
          <FileText className="w-12 h-12 text-gray-400 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-900 mb-2">
            No Report Generated
          </h3>
          <p className="text-gray-600 mb-4">
            Select a fiscal year end period and click "Generate SOCE" to create
            the statement.
          </p>
        </div>
      )}

      {/* PDF Preview Modal */}
      <PDFPreviewModal
        isOpen={showPDFPreview}
        onClose={() => setShowPDFPreview(false)}
        mode="soce"
        entityName={entityName}
        entityType={entityType}
        currency={currency}
        periodEnd={soceState.fiscalYearEnd}
        soceData={{ report: soceState.report }}
      />
    </div>
  );
};

export default SOCETab;
