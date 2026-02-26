// FILE: packages/frontend/src/components/financial-statements/tabs/CashFlowTab.tsx
// Cash Flow Statement Tab - Indirect Method

import React, { useState, useEffect } from "react";
import {
  TrendingUp,
  TrendingDown,
  Download,
  RefreshCw,
  AlertTriangle,
  CheckCircle,
  ChevronDown,
  ChevronRight,
  Plus,
  DollarSign,
  FileText,
  X,
} from "lucide-react";
import { API_URL, getAuthHeaders } from "../../../services/api";
import { formatCurrency } from "../../../utils/currencyUtils";
import { PeriodSelector } from "../../common/PeriodSelector";
import { PDFPreviewModal } from "../print/PDFPreviewModal";

interface CashFlowTabProps {
  entityType: "group" | "company";
  groupId?: string;
  companyId?: string;
  currency: string;
  entityName?: string;
  cashFlowState: CashFlowState;
  onStateChange: (state: CashFlowState) => void;
}

export interface CashFlowState {
  periodEnd: string;
  comparativePeriodEnd: string;
  report: CashFlowStatementResult | null;
  loading: boolean;
  error: string | null;
  expandedSections: Set<string>;
  showAdjustmentModal: boolean;
  selectedSection: string | null;
}

interface CFSCompanyBreakdown {
  companyId: string;
  companyName: string;
  originalCurrency: string;
  beginningBalance: number;
  endingBalance: number;
  movement: number;
  exchangeRate: number;
  translatedMovement: number;
}

interface CFSLineItem {
  lineItemCode: string;
  lineItemName: string;
  currentAmount: number;
  comparativeAmount?: number;
  variance?: number;
  variancePercent?: number;
  companyBreakdown: CFSCompanyBreakdown[];
  isSubtotal?: boolean;
  isHeader?: boolean;
  isManualAdjustment?: boolean;
  indent?: number;
}

interface CFSSection {
  sectionName: "Operating Activities" | "Investing Activities" | "Financing Activities";
  lineItems: CFSLineItem[];
  sectionTotal: number;
  comparativeSectionTotal?: number;
}

interface CashReconciliation {
  netChangeInCash: number;
  beginningCashBalance: number;
  fxEffectsOnCash: number;
  endingCashBalance: number;
  calculatedEndingCash: number;
  variance: number;
  isReconciled: boolean;
  comparativeNetChangeInCash?: number;
  comparativeBeginningCash?: number;
  comparativeFxEffectsOnCash?: number;
  comparativeEndingCash?: number;
}

interface CashFlowStatementResult {
  consolidationGroupId?: string;
  companyId?: string;
  periodEnd: string;
  comparativePeriodEnd?: string;
  consolidationCurrency: string;
  generatedAt: string;
  operatingActivities: CFSSection;
  investingActivities: CFSSection;
  financingActivities: CFSSection;
  reconciliation: CashReconciliation;
  validation: {
    errors: string[];
    warnings: string[];
  };
}

const CashFlowTab: React.FC<CashFlowTabProps> = ({
  entityType,
  groupId,
  companyId,
  currency,
  entityName = "",
  cashFlowState,
  onStateChange,
}) => {
  const [expandedLineItems, setExpandedLineItems] = useState<Set<string>>(new Set());
  const [showPDFPreview, setShowPDFPreview] = useState(false);
  const [warningsDismissed, setWarningsDismissed] = useState(false);

  // Reset dismissed state when a new report is generated
  useEffect(() => setWarningsDismissed(false), [cashFlowState.report]);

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

  const generateReport = async () => {
    onStateChange({ ...cashFlowState, loading: true, error: null });

    try {
      const response = await fetch(
        `${API_URL}/api/fs-templates/cash-flow-statement/generate`,
        {
          method: "POST",
          headers: {
            ...getAuthHeaders(),
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            consolidationGroupId: entityType === "group" ? groupId : undefined,
            companyId: entityType === "company" ? companyId : undefined,
            periodEnd: cashFlowState.periodEnd,
            comparativePeriodEnd: cashFlowState.comparativePeriodEnd || undefined,
          }),
        }
      );

      const data = await response.json();

      if (!data.success) {
        throw new Error(data.message || "Failed to generate cash flow statement");
      }

      onStateChange({
        ...cashFlowState,
        report: data.report,
        loading: false,
        error: null,
      });
    } catch (error: any) {
      onStateChange({
        ...cashFlowState,
        loading: false,
        error: error.message || "An error occurred",
      });
    }
  };

  const toggleSection = (sectionName: string) => {
    const newExpanded = new Set(cashFlowState.expandedSections);
    if (newExpanded.has(sectionName)) {
      newExpanded.delete(sectionName);
    } else {
      newExpanded.add(sectionName);
    }
    onStateChange({ ...cashFlowState, expandedSections: newExpanded });
  };

  const toggleLineItemExpand = (lineItemCode: string) => {
    const newExpanded = new Set(expandedLineItems);
    if (newExpanded.has(lineItemCode)) {
      newExpanded.delete(lineItemCode);
    } else {
      newExpanded.add(lineItemCode);
    }
    setExpandedLineItems(newExpanded);
  };

  const exportToCSV = () => {
    if (!cashFlowState.report) return;

    const report = cashFlowState.report;
    const rec = report.reconciliation;
    const hasComparative = !!cashFlowState.comparativePeriodEnd;
    const rows: string[] = [];

    // Header
    rows.push("Statement of Cash Flows");
    rows.push(`Period Ending: ${report.periodEnd}`);
    if (hasComparative) {
      rows.push(`Comparative Period: ${cashFlowState.comparativePeriodEnd}`);
    }
    rows.push(`Currency: ${report.consolidationCurrency}`);
    rows.push(`Generated: ${new Date(report.generatedAt).toLocaleString()}`);
    rows.push("");

    // Column headers
    if (hasComparative) {
      rows.push("Line Item,Current Period,Prior Period,Variance");
    } else {
      rows.push("Line Item,Amount");
    }

    const addSection = (section: CFSSection) => {
      // Section header
      if (hasComparative) {
        rows.push(`"${section.sectionName}",,,`);
      } else {
        rows.push(`"${section.sectionName}",`);
      }

      // Line items
      section.lineItems.forEach((item) => {
        const name = item.indent ? `${"  ".repeat(item.indent)}${item.lineItemName}` : item.lineItemName;
        if (hasComparative) {
          rows.push(
            `"${name}",${item.currentAmount.toFixed(2)},${
              item.comparativeAmount?.toFixed(2) || "0.00"
            },${item.variance?.toFixed(2) || "0.00"}`
          );
        } else {
          rows.push(`"${name}",${item.currentAmount.toFixed(2)}`);
        }
      });

      // Section total
      if (hasComparative) {
        const sectionVariance = section.sectionTotal - (section.comparativeSectionTotal || 0);
        rows.push(
          `"Net Cash from ${section.sectionName}",${section.sectionTotal.toFixed(2)},${
            section.comparativeSectionTotal?.toFixed(2) || "0.00"
          },${sectionVariance.toFixed(2)}`
        );
      } else {
        rows.push(`"Net Cash from ${section.sectionName}",${section.sectionTotal.toFixed(2)}`);
      }
      rows.push("");
    };

    // Add all sections
    addSection(report.operatingActivities);
    addSection(report.investingActivities);
    addSection(report.financingActivities);

    // Cash Reconciliation
    if (hasComparative) {
      rows.push("Cash Reconciliation,,,");
      rows.push(
        `"Net Change in Cash",${rec.netChangeInCash.toFixed(2)},${
          rec.comparativeNetChangeInCash?.toFixed(2) || "0.00"
        },${(rec.netChangeInCash - (rec.comparativeNetChangeInCash || 0)).toFixed(2)}`
      );
      rows.push(
        `"Cash and Cash Equivalents at Beginning",${rec.beginningCashBalance.toFixed(2)},${
          rec.comparativeBeginningCash?.toFixed(2) || "0.00"
        },${(rec.beginningCashBalance - (rec.comparativeBeginningCash || 0)).toFixed(2)}`
      );
      rows.push(
        `"Effect of Exchange Rate Changes on Cash",${rec.fxEffectsOnCash.toFixed(2)},${
          rec.comparativeFxEffectsOnCash?.toFixed(2) || "0.00"
        },${(rec.fxEffectsOnCash - (rec.comparativeFxEffectsOnCash || 0)).toFixed(2)}`
      );
      rows.push(
        `"Cash and Cash Equivalents at End of Period",${rec.endingCashBalance.toFixed(2)},${
          rec.comparativeEndingCash?.toFixed(2) || "0.00"
        },${(rec.endingCashBalance - (rec.comparativeEndingCash || 0)).toFixed(2)}`
      );
    } else {
      rows.push("Cash Reconciliation,");
      rows.push(`"Net Change in Cash",${rec.netChangeInCash.toFixed(2)}`);
      rows.push(`"Cash and Cash Equivalents at Beginning",${rec.beginningCashBalance.toFixed(2)}`);
      rows.push(`"Effect of Exchange Rate Changes on Cash",${rec.fxEffectsOnCash.toFixed(2)}`);
      rows.push(`"Cash and Cash Equivalents at End of Period",${rec.endingCashBalance.toFixed(2)}`);
    }

    // Reconciliation status
    rows.push("");
    if (!rec.isReconciled) {
      rows.push(`"Reconciliation Variance",${rec.variance.toFixed(2)}`);
    }

    const blob = new Blob([rows.join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cash-flow-statement-${report.periodEnd}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderSection = (section: CFSSection, icon: React.ReactNode, colorClass: string) => {
    const isExpanded = cashFlowState.expandedSections.has(section.sectionName);

    return (
      <div className="border border-gray-200 rounded-lg mb-6 overflow-hidden">
        {/* Section Header - uses same column structure as table for alignment */}
        <div
          className={`cursor-pointer ${colorClass} hover:opacity-90`}
          onClick={() => toggleSection(section.sectionName)}
        >
          <div className="flex items-center w-full">
            {/* Section Name - matches Line Item column width */}
            <div
              className="flex items-center gap-3 p-4"
              style={{ width: cashFlowState.comparativePeriodEnd ? '50%' : '70%' }}
            >
              {isExpanded ? <ChevronDown className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
              {icon}
              <span className="font-semibold text-lg">{section.sectionName}</span>
            </div>
            {/* Current Total - matches Current column width */}
            <div
              className="text-right p-4"
              style={{ width: cashFlowState.comparativePeriodEnd ? '16%' : '30%' }}
            >
              <div className="text-xs text-gray-500 uppercase">Current</div>
              <span className={`font-bold text-lg ${section.sectionTotal >= 0 ? "text-green-700" : "text-red-700"}`}>
                {formatCurrency(section.sectionTotal, currency)}
              </span>
            </div>
            {/* Prior Total - matches Prior column width */}
            {cashFlowState.comparativePeriodEnd && (
              <div className="text-right p-4" style={{ width: '17%' }}>
                <div className="text-xs text-gray-500 uppercase">Prior</div>
                <span className="font-bold text-lg text-gray-600">
                  {section.comparativeSectionTotal !== undefined
                    ? formatCurrency(section.comparativeSectionTotal, currency)
                    : ""}
                </span>
              </div>
            )}
            {/* Empty space for Variance column */}
            {cashFlowState.comparativePeriodEnd && (
              <div className="p-4" style={{ width: '17%' }}></div>
            )}
          </div>
        </div>

        {/* Section Content */}
        {isExpanded && (
          <div className="p-4 bg-white">
            <table className="w-full table-fixed">
              <thead>
                <tr className="border-b border-gray-200">
                  <th
                    className="text-left py-2 px-3 text-sm font-medium text-gray-600"
                    style={{ width: cashFlowState.comparativePeriodEnd ? '50%' : '70%' }}
                  >
                    Line Item
                  </th>
                  <th
                    className="text-right py-2 px-3 text-sm font-medium text-gray-600 whitespace-nowrap"
                    style={{ width: cashFlowState.comparativePeriodEnd ? '16%' : '30%' }}
                  >
                    Current
                  </th>
                  {cashFlowState.comparativePeriodEnd && (
                    <>
                      <th className="text-right py-2 px-3 text-sm font-medium text-gray-600 whitespace-nowrap" style={{ width: '17%' }}>Prior</th>
                      <th className="text-right py-2 px-3 text-sm font-medium text-gray-600 whitespace-nowrap" style={{ width: '17%' }}>Variance</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {section.lineItems.map((item) => (
                  <React.Fragment key={item.lineItemCode}>
                    <tr
                      className={`border-b border-gray-100 hover:bg-gray-50 ${
                        item.isHeader ? "bg-gray-50 font-semibold" : ""
                      } ${item.isManualAdjustment ? "bg-yellow-50" : ""}`}
                    >
                      <td className="py-2 px-3">
                        <div className="flex items-center gap-2">
                          {item.companyBreakdown.length > 0 && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleLineItemExpand(item.lineItemCode);
                              }}
                              className="text-gray-400 hover:text-gray-600"
                            >
                              {expandedLineItems.has(item.lineItemCode) ? (
                                <ChevronDown className="w-4 h-4" />
                              ) : (
                                <ChevronRight className="w-4 h-4" />
                              )}
                            </button>
                          )}
                          <span style={{ paddingLeft: `${(item.indent || 0) * 16}px` }}>
                            {item.lineItemName}
                          </span>
                          {item.isManualAdjustment && (
                            <span className="text-xs bg-yellow-200 text-yellow-800 px-1 rounded">adj</span>
                          )}
                        </div>
                      </td>
                      <td className="text-right py-2 px-3 font-mono whitespace-nowrap">
                        {item.isHeader ? "" : formatCurrency(item.currentAmount, currency)}
                      </td>
                      {cashFlowState.comparativePeriodEnd && (
                        <>
                          <td className="text-right py-2 px-3 font-mono text-gray-500 whitespace-nowrap">
                            {item.comparativeAmount !== undefined
                              ? formatCurrency(item.comparativeAmount, currency)
                              : ""}
                          </td>
                          <td
                            className={`text-right py-2 px-3 font-mono whitespace-nowrap ${
                              item.variance && item.variance > 0
                                ? "text-green-600"
                                : item.variance && item.variance < 0
                                ? "text-red-600"
                                : ""
                            }`}
                          >
                            {item.variance !== undefined ? formatCurrency(item.variance, currency) : ""}
                          </td>
                        </>
                      )}
                    </tr>
                    {/* Company Breakdown */}
                    {expandedLineItems.has(item.lineItemCode) &&
                      item.companyBreakdown.map((breakdown) => (
                        <tr key={breakdown.companyId} className="bg-blue-50 text-sm">
                          <td className="py-1 px-3 pl-12 text-gray-600">
                            {breakdown.companyName} ({breakdown.originalCurrency})
                          </td>
                          <td className="text-right py-1 px-3 font-mono text-gray-600 whitespace-nowrap">
                            {formatCurrency(breakdown.translatedMovement, currency)}
                          </td>
                          {cashFlowState.comparativePeriodEnd && (
                            <>
                              <td className="text-right py-1 px-3 whitespace-nowrap"></td>
                              <td className="text-right py-1 px-3 whitespace-nowrap"></td>
                            </>
                          )}
                        </tr>
                      ))}
                  </React.Fragment>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-gray-300 font-bold bg-gray-50">
                  <td className="py-3 px-3">Net Cash from {section.sectionName}</td>
                  <td
                    className={`text-right py-3 px-3 font-mono whitespace-nowrap ${
                      section.sectionTotal >= 0 ? "text-green-700" : "text-red-700"
                    }`}
                  >
                    {formatCurrency(section.sectionTotal, currency)}
                  </td>
                  {cashFlowState.comparativePeriodEnd && (
                    <>
                      <td className="text-right py-3 px-3 font-mono text-gray-500 whitespace-nowrap">
                        {section.comparativeSectionTotal !== undefined
                          ? formatCurrency(section.comparativeSectionTotal, currency)
                          : ""}
                      </td>
                      <td className="text-right py-3 px-3 whitespace-nowrap">
                        {section.comparativeSectionTotal !== undefined
                          ? formatCurrency(section.sectionTotal - section.comparativeSectionTotal, currency)
                          : ""}
                      </td>
                    </>
                  )}
                </tr>
              </tfoot>
            </table>

            {/* Add Adjustment Button */}
            {(section.sectionName === "Investing Activities" ||
              section.sectionName === "Financing Activities") && (
              <button
                onClick={() =>
                  onStateChange({
                    ...cashFlowState,
                    showAdjustmentModal: true,
                    selectedSection: section.sectionName.split(" ")[0],
                  })
                }
                className="mt-3 flex items-center gap-2 text-sm text-blue-600 hover:text-blue-800"
              >
                <Plus className="w-4 h-4" />
                Add Manual Adjustment
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderReconciliation = () => {
    if (!cashFlowState.report) return null;

    const rec = cashFlowState.report.reconciliation;
    const hasComparative = !!cashFlowState.comparativePeriodEnd;

    return (
      <div className="border border-gray-200 rounded-lg overflow-hidden">
        <div className="bg-gray-50 px-4 py-3">
          <div className="flex items-center gap-3">
            <span className="font-semibold text-lg text-gray-900">Cash Reconciliation</span>
            {rec.isReconciled ? (
              <CheckCircle className="w-5 h-5 text-green-600" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-yellow-600" />
            )}
          </div>
        </div>
        <div className="p-4 bg-white">
          <table className="w-full table-fixed">
            {/* Header row - matches main table column widths */}
            <thead>
              <tr className="border-b border-gray-200">
                <th
                  className="text-left py-2 px-3 text-sm font-medium text-gray-600"
                  style={{ width: hasComparative ? '50%' : '70%' }}
                ></th>
                <th
                  className="text-right py-2 px-3 text-sm font-medium text-gray-600 whitespace-nowrap"
                  style={{ width: hasComparative ? '16%' : '30%' }}
                >
                  Current
                </th>
                {hasComparative && (
                  <>
                    <th
                      className="text-right py-2 px-3 text-sm font-medium text-gray-600 whitespace-nowrap"
                      style={{ width: '17%' }}
                    >
                      Prior
                    </th>
                    <th
                      className="text-right py-2 px-3 text-sm font-medium text-gray-600 whitespace-nowrap"
                      style={{ width: '17%' }}
                    >
                      Variance
                    </th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-gray-100">
                <td className="py-2 px-3 text-gray-700">Net Change in Cash</td>
                <td
                  className={`text-right py-2 px-3 font-mono font-semibold whitespace-nowrap ${
                    rec.netChangeInCash >= 0 ? "text-green-700" : "text-red-700"
                  }`}
                >
                  {formatCurrency(rec.netChangeInCash, currency)}
                </td>
                {hasComparative && (
                  <>
                    <td className="text-right py-2 px-3 font-mono text-gray-500 whitespace-nowrap">
                      {rec.comparativeNetChangeInCash !== undefined
                        ? formatCurrency(rec.comparativeNetChangeInCash, currency)
                        : ""}
                    </td>
                    <td className="text-right py-2 px-3 font-mono whitespace-nowrap">
                      {rec.comparativeNetChangeInCash !== undefined
                        ? formatCurrency(rec.netChangeInCash - rec.comparativeNetChangeInCash, currency)
                        : ""}
                    </td>
                  </>
                )}
              </tr>
              <tr className="border-b border-gray-100">
                <td className="py-2 px-3 text-gray-700">Cash and Cash Equivalents at Beginning</td>
                <td className="text-right py-2 px-3 font-mono whitespace-nowrap">
                  {formatCurrency(rec.beginningCashBalance, currency)}
                </td>
                {hasComparative && (
                  <>
                    <td className="text-right py-2 px-3 font-mono text-gray-500 whitespace-nowrap">
                      {rec.comparativeBeginningCash !== undefined
                        ? formatCurrency(rec.comparativeBeginningCash, currency)
                        : ""}
                    </td>
                    <td className="text-right py-2 px-3 font-mono whitespace-nowrap">
                      {rec.comparativeBeginningCash !== undefined
                        ? formatCurrency(rec.beginningCashBalance - rec.comparativeBeginningCash, currency)
                        : ""}
                    </td>
                  </>
                )}
              </tr>
              <tr className="border-b border-gray-100">
                <td className="py-2 px-3 text-gray-700">Effect of Exchange Rate Changes on Cash</td>
                <td
                  className={`text-right py-2 px-3 font-mono whitespace-nowrap ${
                    rec.fxEffectsOnCash !== 0
                      ? rec.fxEffectsOnCash > 0
                        ? "text-green-600"
                        : "text-red-600"
                      : ""
                  }`}
                >
                  {formatCurrency(rec.fxEffectsOnCash, currency)}
                </td>
                {hasComparative && (
                  <>
                    <td className="text-right py-2 px-3 font-mono text-gray-500 whitespace-nowrap">
                      {rec.comparativeFxEffectsOnCash !== undefined
                        ? formatCurrency(rec.comparativeFxEffectsOnCash, currency)
                        : ""}
                    </td>
                    <td className="text-right py-2 px-3 font-mono whitespace-nowrap">
                      {rec.comparativeFxEffectsOnCash !== undefined
                        ? formatCurrency(rec.fxEffectsOnCash - rec.comparativeFxEffectsOnCash, currency)
                        : ""}
                    </td>
                  </>
                )}
              </tr>
              <tr className="border-t-2 border-gray-300 font-bold bg-gray-50">
                <td className="py-3 px-3 text-gray-900">Cash and Cash Equivalents at End of Period</td>
                <td className="text-right py-3 px-3 font-mono text-lg whitespace-nowrap">
                  {formatCurrency(rec.endingCashBalance, currency)}
                </td>
                {hasComparative && (
                  <>
                    <td className="text-right py-3 px-3 font-mono text-gray-500 whitespace-nowrap">
                      {rec.comparativeEndingCash !== undefined
                        ? formatCurrency(rec.comparativeEndingCash, currency)
                        : ""}
                    </td>
                    <td className="text-right py-3 px-3 font-mono whitespace-nowrap">
                      {rec.comparativeEndingCash !== undefined
                        ? formatCurrency(rec.endingCashBalance - rec.comparativeEndingCash, currency)
                        : ""}
                    </td>
                  </>
                )}
              </tr>
              {!rec.isReconciled && (
                <tr className="bg-yellow-50">
                  <td className="py-2 px-3 text-yellow-800">
                    <span className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4" />
                      Variance (calculated - actual)
                    </span>
                  </td>
                  <td className="text-right py-2 px-3 font-mono text-yellow-800 whitespace-nowrap">
                    {formatCurrency(rec.variance, currency)}
                  </td>
                  {hasComparative && (
                    <>
                      <td className="text-right py-2 px-3"></td>
                      <td className="text-right py-2 px-3"></td>
                    </>
                  )}
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Configuration Panel */}
      <div className="bg-white border border-gray-200 rounded-lg p-4">
        <div className="flex items-center space-x-2 mb-4">
          <DollarSign className="w-5 h-5 text-blue-600" />
          <h2 className="text-lg font-semibold text-gray-900">Cash Flow Statement</h2>
        </div>

        <div className="grid grid-cols-3 gap-4 mb-4">
          <div>
            <PeriodSelector
              label="Period"
              value={cashFlowState.periodEnd}
              onChange={(newPeriod) => {
                onStateChange({
                  ...cashFlowState,
                  periodEnd: newPeriod,
                  comparativePeriodEnd: getPriorYearPeriod(newPeriod),
                });
              }}
            />
          </div>
          <div>
            <PeriodSelector
              label="Comparative Period (Optional)"
              value={cashFlowState.comparativePeriodEnd}
              onChange={(newComparativePeriod) =>
                onStateChange({
                  ...cashFlowState,
                  comparativePeriodEnd: newComparativePeriod,
                })
              }
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={generateReport}
            disabled={cashFlowState.loading}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {cashFlowState.loading ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <RefreshCw className="w-4 h-4" />
            )}
            Generate
          </button>

          {cashFlowState.report && (
            <>
              <button
                onClick={exportToCSV}
                className="flex items-center gap-2 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50"
              >
                <Download className="w-4 h-4" />
                Export
              </button>
              <button
                onClick={() => setShowPDFPreview(true)}
                className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700"
              >
                <FileText className="w-4 h-4" />
                Export PDF
              </button>
            </>
          )}
        </div>
      </div>

      {/* Error Message */}
      {cashFlowState.error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-red-800 font-medium">Error generating report</p>
            <p className="text-red-600 text-sm">{cashFlowState.error}</p>
          </div>
        </div>
      )}

      {/* Validation Warnings (dismissible) */}
      {!warningsDismissed && cashFlowState.report?.validation.warnings.length > 0 && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="text-yellow-800 font-medium">Warnings</p>
              <ul className="text-yellow-700 text-sm mt-1 list-disc list-inside">
                {cashFlowState.report.validation.warnings.map((warning, i) => (
                  <li key={i}>{warning}</li>
                ))}
              </ul>
            </div>
            <button
              onClick={() => setWarningsDismissed(true)}
              className="text-yellow-600 hover:text-yellow-800 flex-shrink-0"
              title="Dismiss warnings"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Report Content */}
      {cashFlowState.report && (
        <div className="space-y-4">
          {/* Report Header */}
          <div className="text-center mb-6">
            <h2 className="text-xl font-bold text-gray-900">Statement of Cash Flows</h2>
            <p className="text-gray-600">
              For the period ending {cashFlowState.report.periodEnd}
            </p>
            <p className="text-sm text-gray-500">
              ({cashFlowState.report.consolidationCurrency})
            </p>
          </div>

          {/* Operating Activities */}
          {renderSection(
            cashFlowState.report.operatingActivities,
            <TrendingUp className="w-5 h-5 text-blue-600" />,
            "bg-blue-50"
          )}

          {/* Investing Activities */}
          {renderSection(
            cashFlowState.report.investingActivities,
            <TrendingDown className="w-5 h-5 text-orange-600" />,
            "bg-orange-50"
          )}

          {/* Financing Activities */}
          {renderSection(
            cashFlowState.report.financingActivities,
            <DollarSign className="w-5 h-5 text-green-600" />,
            "bg-green-50"
          )}

          {/* Cash Reconciliation */}
          {renderReconciliation()}

          {/* Report Footer */}
          <div className="text-center text-sm text-gray-500 pt-4">
            Generated at {new Date(cashFlowState.report.generatedAt).toLocaleString()}
          </div>
        </div>
      )}

      {/* Empty State */}
      {!cashFlowState.report && !cashFlowState.loading && !cashFlowState.error && (
        <div className="text-center py-12 bg-gray-50 rounded-lg border border-gray-200">
          <DollarSign className="w-12 h-12 text-gray-400 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-900 mb-2">No Report Generated</h3>
          <p className="text-gray-600 mb-4">
            Select a period and click "Generate" to create a cash flow statement.
          </p>
        </div>
      )}

      {/* PDF Preview Modal */}
      <PDFPreviewModal
        isOpen={showPDFPreview}
        onClose={() => setShowPDFPreview(false)}
        mode="cfs"
        entityName={entityName}
        entityType={entityType}
        currency={currency}
        periodEnd={cashFlowState.periodEnd}
        comparativePeriodEnd={cashFlowState.comparativePeriodEnd || undefined}
        cfsData={{ report: cashFlowState.report }}
      />
    </div>
  );
};

export default CashFlowTab;
