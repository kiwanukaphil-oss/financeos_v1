// FILE: packages/frontend/src/components/financial-statements/tabs/BalanceSheetTab.tsx
// Balance Sheet Tab - Generate balance sheet from template

import React, { useState, useEffect } from "react";
import {
  FileSpreadsheet,
  Download,
  RefreshCw,
  AlertTriangle,
  CheckCircle,
  Settings,
} from "lucide-react";
import { API_URL, getAuthHeaders } from "../../../services/api";
import { formatCurrency } from "../../../utils/currencyUtils";

interface BalanceSheetTabProps {
  entityType: "group" | "company";
  groupId?: string;
  companyId?: string;
  currency: string;
}

interface FSTemplate {
  id: string;
  name: string;
  templateType: string;
  status: string;
}

interface StatementLine {
  code: string;
  label: string;
  lineType: string;
  indentLevel: number;
  value: number;
  comparativeValue?: number;
  isBold: boolean;
  isTotal: boolean;
}

const BalanceSheetTab: React.FC<BalanceSheetTabProps> = ({
  entityType,
  groupId,
  companyId,
  currency,
}) => {
  const [templates, setTemplates] = useState<FSTemplate[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("");
  const [period, setPeriod] = useState(getCurrentPeriod());
  const [comparativePeriod, setComparativePeriod] = useState(getPriorYearPeriod());
  const [statement, setStatement] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [loadingTemplates, setLoadingTemplates] = useState(true);
  const [error, setError] = useState<string | null>(null);

  function getCurrentPeriod(): string {
    const now = new Date();
    return `${now.getFullYear()}-${(now.getMonth() + 1).toString().padStart(2, "0")}`;
  }

  function getPriorYearPeriod(): string {
    const now = new Date();
    return `${now.getFullYear() - 1}-${(now.getMonth() + 1).toString().padStart(2, "0")}`;
  }

  // Load available templates
  useEffect(() => {
    const loadTemplates = async () => {
      try {
        const response = await fetch(
          `${API_URL}/api/fs-templates?templateType=SOFP&isActive=true`,
          { headers: getAuthHeaders() }
        );
        const data = await response.json();
        if (data.success) {
          setTemplates(data.templates || []);
          // Auto-select first completed template
          const completedTemplate = data.templates?.find((t: FSTemplate) => t.status === "COMPLETED");
          if (completedTemplate) {
            setSelectedTemplateId(completedTemplate.id);
          }
        }
      } catch (err) {
        console.error("Failed to load templates:", err);
      } finally {
        setLoadingTemplates(false);
      }
    };

    loadTemplates();
  }, []);

  // Generate statement
  const generateStatement = async () => {
    if (!selectedTemplateId) {
      setError("Please select a template");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const response = await fetch(`${API_URL}/api/fs-templates/statements/generate`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          templateId: selectedTemplateId,
          companyId: entityType === "company" ? companyId : undefined,
          consolidationGroupId: entityType === "group" ? groupId : undefined,
          periodEnd: period,
          comparativePeriod: comparativePeriod,
          includeVariance: true,
        }),
      });

      const data = await response.json();
      if (data.success) {
        setStatement(data.statement);
      } else {
        throw new Error(data.message || "Failed to generate statement");
      }
    } catch (err: any) {
      setError(err.message || "Failed to generate statement");
    } finally {
      setLoading(false);
    }
  };

  // Export to Excel
  const handleExport = () => {
    alert("Export functionality coming soon!");
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <FileSpreadsheet className="h-6 w-6 text-blue-600" />
          <div>
            <h3 className="text-lg font-semibold text-gray-900">Balance Sheet</h3>
            <p className="text-sm text-gray-500">
              Statement of Financial Position • {currency}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleExport}
            disabled={!statement}
            className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1"
          >
            <Download className="h-4 w-4" />
            Export
          </button>
        </div>
      </div>

      {/* Configuration Panel */}
      <div className="bg-gray-50 rounded-lg p-4">
        <div className="flex flex-wrap items-end gap-4">
          <div className="flex-1 min-w-[200px]">
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Template
            </label>
            <select
              value={selectedTemplateId}
              onChange={(e) => setSelectedTemplateId(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="">Select a template...</option>
              {templates.map((template) => (
                <option key={template.id} value={template.id}>
                  {template.name} {template.status === "COMPLETED" ? "(Completed)" : "(Draft)"}
                </option>
              ))}
            </select>
          </div>

          <div className="w-40">
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Period
            </label>
            <input
              type="month"
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="w-40">
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Comparative
            </label>
            <input
              type="month"
              value={comparativePeriod}
              onChange={(e) => setComparativePeriod(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <button
            onClick={generateStatement}
            disabled={loading || !selectedTemplateId}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {loading ? (
              <>
                <RefreshCw className="h-4 w-4 animate-spin" />
                Generating...
              </>
            ) : (
              <>
                <RefreshCw className="h-4 w-4" />
                Generate
              </>
            )}
          </button>
        </div>
      </div>

      {/* Error Display */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-center gap-3">
          <AlertTriangle className="h-5 w-5 text-red-600" />
          <span className="text-red-700">{error}</span>
        </div>
      )}

      {/* Statement Display */}
      {statement && (
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          {/* Statement Header */}
          <div className="bg-gray-50 p-6 text-center border-b">
            <h2 className="text-xl font-bold text-gray-900">{statement.header?.title || "BALANCE SHEET"}</h2>
            <p className="text-gray-600 mt-1">{statement.header?.subtitle || "Statement of Financial Position"}</p>
            <p className="text-sm text-gray-500 mt-2">
              As at {formatPeriodLabel(period)}
            </p>
          </div>

          {/* Statement Body */}
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Description
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase w-40">
                    {formatPeriodLabel(period)}
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase w-40">
                    {formatPeriodLabel(comparativePeriod)}
                  </th>
                </tr>
              </thead>
              <tbody>
                {statement.sections?.map((section: any, sIdx: number) => (
                  <React.Fragment key={sIdx}>
                    {/* Section Header */}
                    {section.showHeader !== false && (
                      <tr className="bg-gray-100">
                        <td
                          colSpan={3}
                          className={`px-6 py-3 font-bold text-gray-900 ${
                            section.level === 0 ? "text-base" : "text-sm"
                          }`}
                        >
                          {section.name}
                        </td>
                      </tr>
                    )}

                    {/* Line Items */}
                    {section.lineItems?.map((line: any, lIdx: number) => {
                      const indent = (line.indentLevel || 0) * 20;
                      const isTotal = line.lineType === "TOTAL" || line.lineType === "SUBTOTAL";

                      if (line.lineType === "BLANK") {
                        return <tr key={lIdx} className="h-4"><td colSpan={3}></td></tr>;
                      }

                      if (line.lineType === "HEADER") {
                        return (
                          <tr key={lIdx} className="bg-gray-50">
                            <td
                              colSpan={3}
                              className="px-6 py-2 font-semibold text-gray-900"
                              style={{ paddingLeft: `${24 + indent}px` }}
                            >
                              {line.label}
                            </td>
                          </tr>
                        );
                      }

                      return (
                        <tr
                          key={lIdx}
                          className={`${isTotal ? "border-t border-gray-300" : ""} hover:bg-gray-50`}
                        >
                          <td
                            className={`px-6 py-2 text-gray-900 ${line.isBold || isTotal ? "font-semibold" : ""}`}
                            style={{ paddingLeft: `${24 + indent}px` }}
                          >
                            {line.label}
                          </td>
                          <td
                            className={`px-6 py-2 text-right ${
                              line.isBold || isTotal ? "font-semibold" : ""
                            } ${isTotal ? "border-t border-gray-400" : ""}`}
                          >
                            {formatCurrency(line.value || 0, currency)}
                          </td>
                          <td
                            className={`px-6 py-2 text-right ${
                              line.isBold || isTotal ? "font-semibold" : ""
                            } ${isTotal ? "border-t border-gray-400" : ""}`}
                          >
                            {formatCurrency(line.comparativeValue || 0, currency)}
                          </td>
                        </tr>
                      );
                    })}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>

          {/* Validation */}
          {statement.validation && (
            <div className="p-4 border-t bg-gray-50">
              <div className="flex items-center gap-2">
                {statement.validation.isBalanced ? (
                  <>
                    <CheckCircle className="h-5 w-5 text-green-500" />
                    <span className="text-green-700 font-medium">
                      Statement is balanced (Assets = Liabilities + Equity)
                    </span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="h-5 w-5 text-amber-500" />
                    <span className="text-amber-700 font-medium">
                      Statement is out of balance by {formatCurrency(statement.validation.variance || 0, currency)}
                    </span>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Empty State */}
      {!loading && !statement && !error && (
        <div className="text-center py-12 bg-gray-50 rounded-lg">
          <FileSpreadsheet className="h-12 w-12 text-gray-400 mx-auto mb-4" />
          <p className="text-gray-500">Select a template and generate the balance sheet</p>
          <p className="text-sm text-gray-400 mt-1">
            The statement will be populated from trial balance data
          </p>
        </div>
      )}

      {/* No Templates Warning */}
      {!loadingTemplates && templates.length === 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 flex items-center gap-3">
          <AlertTriangle className="h-5 w-5 text-amber-600" />
          <div>
            <p className="text-amber-700 font-medium">No Balance Sheet templates available</p>
            <p className="text-amber-600 text-sm">
              Create a Balance Sheet template in the Templates tab first
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

function formatPeriodLabel(period: string): string {
  if (/^\d{4}-\d{2}$/.test(period)) {
    const [year, month] = period.split("-");
    const date = new Date(parseInt(year), parseInt(month) - 1);
    return date.toLocaleDateString("en-US", { month: "short", year: "numeric" });
  }
  return period;
}

export default BalanceSheetTab;
