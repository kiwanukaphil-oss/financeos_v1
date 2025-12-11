// FILE: packages/frontend/src/components/financial-statements/components/StatementViewer.tsx
// Component for viewing generated financial statements with real data

import React, { useState, useEffect } from 'react';
import {
  X,
  Download,
  Printer,
  RefreshCw,
  Calendar,
  Building2,
  AlertCircle,
  CheckCircle,
  ChevronDown,
  ChevronRight,
  Loader2,
  FileSpreadsheet,
} from 'lucide-react';
import { API_URL, getAuthHeaders } from '../../../services/api';
import { FSTemplate } from '../types/fsTypes';
import { formatCurrency } from '../../../utils/currencyUtils';

interface StatementViewerProps {
  template: FSTemplate;
  onClose: () => void;
}

interface GenerationOptions {
  periodEnd: string;
  comparativePeriod?: string;
  includeMovement?: boolean;
  includeVariance?: boolean;
  suppressZeroLines?: boolean;
}

interface RenderedLineItem {
  id: string;
  code: string;
  label: string;
  lineItemType: string;
  indentLevel: number;
  isBold: boolean;
  isItalic: boolean;
  topBorder?: string;
  bottomBorder?: string;
  amounts: {
    current: number;
    comparative?: number;
    movement?: number;
    varianceAbsolute?: number;
    variancePercentage?: number;
  };
  isHidden: boolean;
  mappedAccountCodes: string[];
}

interface RenderedSection {
  id: string;
  name: string;
  code: string;
  level: number;
  showHeader: boolean;
  headerBold: boolean;
  lineItems: RenderedLineItem[];
  sectionTotal?: number;
}

interface RenderedStatement {
  templateId: string;
  templateName: string;
  templateType: string;
  scope: string;
  targetId: string;
  targetName: string;
  periodEnd: string;
  comparativePeriod?: string;
  currency: string;
  generatedAt: string;
  sections: RenderedSection[];
  validation: {
    totalAssets?: number;
    totalLiabilities?: number;
    totalEquity?: number;
    isBalanced: boolean;
    balanceVariance: number;
  };
  debug?: {
    dataSource: string;
    accountBalanceCount: number;
    sampleBalances: { code: string; balance: number }[];
  };
}

const TEMPLATE_TYPE_NAMES: Record<string, string> = {
  SOFP: 'Balance Sheet',
  PL: 'Income Statement',
  CASH_FLOW: 'Cash Flow Statement',
  EQUITY: 'Statement of Changes in Equity',
};

export const StatementViewer: React.FC<StatementViewerProps> = ({
  template,
  onClose,
}) => {
  const [statement, setStatement] = useState<RenderedStatement | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set());

  // Generation options
  const currentMonth = new Date().toISOString().slice(0, 7);
  const lastYear = new Date();
  lastYear.setFullYear(lastYear.getFullYear() - 1);
  const comparativeMonth = lastYear.toISOString().slice(0, 7);

  const [options, setOptions] = useState<GenerationOptions>({
    periodEnd: currentMonth,
    comparativePeriod: comparativeMonth,
    includeMovement: true,
    includeVariance: true,
    suppressZeroLines: false,
  });
  const [showDebug, setShowDebug] = useState(true); // Show account mappings for debugging

  // Generate statement on mount and when options change
  const generateStatement = async () => {
    setLoading(true);
    setError(null);

    try {
      const body: any = {
        templateId: template.id,
        periodEnd: options.periodEnd,
        includeMovement: options.includeMovement,
        includeVariance: options.includeVariance,
        suppressZeroLines: options.suppressZeroLines,
      };

      if (options.comparativePeriod) {
        body.comparativePeriod = options.comparativePeriod;
      }

      // Add target based on template scope
      if (template.scope === 'COMPANY' && template.companyId) {
        body.companyId = template.companyId;
      } else if (template.scope === 'GROUP' && template.consolidationGroupId) {
        body.consolidationGroupId = template.consolidationGroupId;
      }

      const response = await fetch(`${API_URL}/api/fs-templates/statements/generate`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(body),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Failed to generate statement');
      }

      setStatement(data.statement);
      // Expand all sections by default
      setExpandedSections(new Set(data.statement.sections.map((s: RenderedSection) => s.id)));
    } catch (err: any) {
      setError(err.message || 'Failed to generate statement');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    generateStatement();
  }, []);

  // Toggle section expansion
  const toggleSection = (sectionId: string) => {
    setExpandedSections((prev) => {
      const next = new Set(prev);
      if (next.has(sectionId)) {
        next.delete(sectionId);
      } else {
        next.add(sectionId);
      }
      return next;
    });
  };

  // Format amount with proper display
  const formatAmount = (amount: number | undefined, currency: string): string => {
    if (amount === undefined) return '-';
    if (Math.abs(amount) < 0.01) return '-';
    return formatCurrency(amount, currency);
  };

  // Format percentage
  const formatPercentage = (value: number | undefined): string => {
    if (value === undefined) return '-';
    const sign = value >= 0 ? '' : '';
    return `${sign}${value.toFixed(1)}%`;
  };

  // Get row styling based on line item type
  const getRowStyle = (lineItem: RenderedLineItem): string => {
    const base = 'px-4 py-2';
    const bold = lineItem.isBold ? 'font-semibold' : '';
    const italic = lineItem.isItalic ? 'italic' : '';

    let typeStyle = '';
    switch (lineItem.lineItemType) {
      case 'HEADER':
        typeStyle = 'bg-gray-50 font-semibold text-gray-700';
        break;
      case 'TOTAL':
        typeStyle = 'bg-blue-50 font-bold border-t-2 border-gray-400';
        break;
      case 'SUBTOTAL':
        typeStyle = 'bg-gray-50 font-semibold border-t border-gray-300';
        break;
      case 'BLANK':
        typeStyle = 'h-4';
        break;
      default:
        typeStyle = '';
    }

    return `${base} ${bold} ${italic} ${typeStyle}`.trim();
  };

  // Get indent style
  const getIndentStyle = (level: number): React.CSSProperties => ({
    paddingLeft: `${level * 24 + 16}px`,
  });

  // Print functionality
  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-6xl w-full max-h-[95vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
          <div className="flex items-center gap-3">
            <FileSpreadsheet className="w-6 h-6 text-blue-600" />
            <div>
              <h2 className="text-lg font-semibold text-gray-900">
                {TEMPLATE_TYPE_NAMES[template.templateType] || template.templateType}
              </h2>
              <p className="text-sm text-gray-500">{template.name}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="p-2 text-gray-500 hover:bg-gray-100 rounded-lg"
              title="Print"
            >
              <Printer className="w-5 h-5" />
            </button>
            <button
              onClick={onClose}
              className="p-2 text-gray-400 hover:text-gray-600 rounded-lg"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Options Bar */}
        <div className="px-6 py-3 bg-gray-50 border-b border-gray-200 flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-gray-400" />
            <label className="text-sm text-gray-600">Period:</label>
            <input
              type="month"
              value={options.periodEnd}
              onChange={(e) => setOptions({ ...options, periodEnd: e.target.value })}
              className="px-2 py-1 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex items-center gap-2">
            <label className="text-sm text-gray-600">Compare to:</label>
            <input
              type="month"
              value={options.comparativePeriod || ''}
              onChange={(e) =>
                setOptions({ ...options, comparativePeriod: e.target.value || undefined })
              }
              className="px-2 py-1 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={options.includeVariance}
              onChange={(e) => setOptions({ ...options, includeVariance: e.target.checked })}
              className="rounded border-gray-300 text-blue-600"
            />
            <span className="text-gray-600">Show Variance</span>
          </label>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={options.suppressZeroLines}
              onChange={(e) => setOptions({ ...options, suppressZeroLines: e.target.checked })}
              className="rounded border-gray-300 text-blue-600"
            />
            <span className="text-gray-600">Hide Zero Lines</span>
          </label>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={showDebug}
              onChange={(e) => setShowDebug(e.target.checked)}
              className="rounded border-gray-300 text-orange-600"
            />
            <span className="text-orange-600">Show Account Codes</span>
          </label>

          <button
            onClick={generateStatement}
            disabled={loading}
            className="ml-auto flex items-center gap-2 px-3 py-1.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 text-sm"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <RefreshCw className="w-4 h-4" />
            )}
            Generate
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {loading && !statement && (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
              <span className="ml-3 text-gray-600">Generating statement...</span>
            </div>
          )}

          {error && (
            <div className="p-4 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-red-800">Generation Failed</p>
                <p className="text-sm text-red-600 mt-1">{error}</p>
              </div>
            </div>
          )}

          {statement && (
            <div className="space-y-6">
              {/* Statement Header */}
              <div className="text-center pb-4 border-b border-gray-200">
                <div className="flex items-center justify-center gap-2 text-gray-500 text-sm mb-2">
                  <Building2 className="w-4 h-4" />
                  <span>{statement.targetName}</span>
                </div>
                <h1 className="text-2xl font-bold text-gray-900">
                  {TEMPLATE_TYPE_NAMES[statement.templateType] || statement.templateType}
                </h1>
                <p className="text-gray-600 mt-1">
                  As of {new Date(statement.periodEnd + '-01').toLocaleDateString('en-US', {
                    year: 'numeric',
                    month: 'long',
                  })}
                </p>
                {statement.comparativePeriod && (
                  <p className="text-sm text-gray-500">
                    Comparative: {new Date(statement.comparativePeriod + '-01').toLocaleDateString('en-US', {
                      year: 'numeric',
                      month: 'long',
                    })}
                  </p>
                )}
                <p className="text-sm text-gray-400 mt-2">
                  Currency: {statement.currency}
                </p>
              </div>

              {/* Validation Banner */}
              {statement.templateType === 'SOFP' && (
                <div
                  className={`p-3 rounded-lg flex items-center gap-3 ${
                    statement.validation.isBalanced
                      ? 'bg-green-50 border border-green-200'
                      : 'bg-red-50 border border-red-200'
                  }`}
                >
                  {statement.validation.isBalanced ? (
                    <CheckCircle className="w-5 h-5 text-green-600" />
                  ) : (
                    <AlertCircle className="w-5 h-5 text-red-600" />
                  )}
                  <div className="flex-1">
                    <span
                      className={`font-medium ${
                        statement.validation.isBalanced ? 'text-green-800' : 'text-red-800'
                      }`}
                    >
                      {statement.validation.isBalanced
                        ? 'Balance Sheet is balanced'
                        : 'Balance Sheet is out of balance'}
                    </span>
                    {!statement.validation.isBalanced && (
                      <span className="text-sm text-red-600 ml-2">
                        (Variance: {formatCurrency(statement.validation.balanceVariance, statement.currency)})
                      </span>
                    )}
                  </div>
                  <div className="text-sm text-gray-600">
                    <span>Assets: {formatCurrency(statement.validation.totalAssets || 0, statement.currency)}</span>
                    <span className="mx-2">|</span>
                    <span>
                      L + E: {formatCurrency(
                        (statement.validation.totalLiabilities || 0) +
                          (statement.validation.totalEquity || 0),
                        statement.currency
                      )}
                    </span>
                  </div>
                </div>
              )}

              {/* Debug Panel */}
              {showDebug && statement.debug && (
                <div className="p-4 bg-orange-50 border border-orange-200 rounded-lg">
                  <h3 className="font-semibold text-orange-800 mb-2">Debug Information</h3>
                  <div className="text-sm text-orange-700 space-y-1">
                    <p><strong>Data Source:</strong> {statement.debug.dataSource}</p>
                    <p><strong>Total Account Balances:</strong> {statement.debug.accountBalanceCount}</p>
                    {statement.debug.sampleBalances.length > 0 && (
                      <details className="mt-2">
                        <summary className="cursor-pointer hover:text-orange-900">
                          Sample Balances (first 20)
                        </summary>
                        <div className="mt-2 max-h-48 overflow-y-auto">
                          <table className="text-xs w-full">
                            <thead>
                              <tr className="border-b">
                                <th className="text-left py-1">Account Code</th>
                                <th className="text-right py-1">Balance</th>
                              </tr>
                            </thead>
                            <tbody>
                              {statement.debug.sampleBalances.map((sb, idx) => (
                                <tr key={idx} className="border-b border-orange-100">
                                  <td className="py-1 font-mono">{sb.code}</td>
                                  <td className="py-1 text-right font-mono">
                                    {formatCurrency(sb.balance, statement.currency)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </details>
                    )}
                  </div>
                </div>
              )}

              {/* Statement Table */}
              <div className="border border-gray-200 rounded-lg overflow-hidden">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-100">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                        Description
                      </th>
                      <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 uppercase tracking-wider w-36">
                        {new Date(statement.periodEnd + '-01').toLocaleDateString('en-US', {
                          month: 'short',
                          year: 'numeric',
                        })}
                      </th>
                      {statement.comparativePeriod && (
                        <>
                          <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 uppercase tracking-wider w-36">
                            {new Date(statement.comparativePeriod + '-01').toLocaleDateString('en-US', {
                              month: 'short',
                              year: 'numeric',
                            })}
                          </th>
                          {options.includeVariance && (
                            <>
                              <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 uppercase tracking-wider w-32">
                                Change
                              </th>
                              <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 uppercase tracking-wider w-24">
                                %
                              </th>
                            </>
                          )}
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-100">
                    {statement.sections.map((section) => {
                      const isExpanded = expandedSections.has(section.id);

                      return (
                        <React.Fragment key={section.id}>
                          {/* Section Header */}
                          {section.showHeader && (
                            <tr
                              className="bg-blue-50 cursor-pointer hover:bg-blue-100"
                              onClick={() => toggleSection(section.id)}
                            >
                              <td
                                colSpan={statement.comparativePeriod ? (options.includeVariance ? 5 : 3) : 2}
                                className="px-4 py-3"
                              >
                                <div className="flex items-center gap-2">
                                  {isExpanded ? (
                                    <ChevronDown className="w-4 h-4 text-blue-600" />
                                  ) : (
                                    <ChevronRight className="w-4 h-4 text-blue-600" />
                                  )}
                                  <span
                                    className={`text-blue-900 ${
                                      section.headerBold ? 'font-bold' : 'font-semibold'
                                    }`}
                                  >
                                    {section.name}
                                  </span>
                                </div>
                              </td>
                            </tr>
                          )}

                          {/* Line Items */}
                          {isExpanded &&
                            section.lineItems.map((lineItem) => {
                              if (lineItem.isHidden) return null;

                              return (
                                <tr key={lineItem.id} className={getRowStyle(lineItem)}>
                                  <td style={getIndentStyle(lineItem.indentLevel)}>
                                    {lineItem.lineItemType === 'BLANK' ? (
                                      <span>&nbsp;</span>
                                    ) : (
                                      <div className="flex items-center gap-2">
                                        <span>{lineItem.label}</span>
                                        {showDebug && lineItem.lineItemType === 'DETAIL' && lineItem.mappedAccountCodes.length > 0 && (
                                          <span className="text-xs text-gray-400" title={lineItem.mappedAccountCodes.join(', ')}>
                                            [{lineItem.mappedAccountCodes.join(', ')}]
                                          </span>
                                        )}
                                        {showDebug && lineItem.lineItemType === 'DETAIL' && lineItem.mappedAccountCodes.length === 0 && (
                                          <span className="text-xs text-orange-500">[no accounts mapped]</span>
                                        )}
                                      </div>
                                    )}
                                  </td>
                                  <td className="px-4 py-2 text-right font-mono">
                                    {lineItem.lineItemType !== 'BLANK' &&
                                    lineItem.lineItemType !== 'HEADER'
                                      ? formatAmount(lineItem.amounts.current, statement.currency)
                                      : ''}
                                  </td>
                                  {statement.comparativePeriod && (
                                    <>
                                      <td className="px-4 py-2 text-right font-mono">
                                        {lineItem.lineItemType !== 'BLANK' &&
                                        lineItem.lineItemType !== 'HEADER'
                                          ? formatAmount(
                                              lineItem.amounts.comparative,
                                              statement.currency
                                            )
                                          : ''}
                                      </td>
                                      {options.includeVariance && (
                                        <>
                                          <td
                                            className={`px-4 py-2 text-right font-mono ${
                                              (lineItem.amounts.varianceAbsolute || 0) >= 0
                                                ? 'text-green-600'
                                                : 'text-red-600'
                                            }`}
                                          >
                                            {lineItem.lineItemType !== 'BLANK' &&
                                            lineItem.lineItemType !== 'HEADER'
                                              ? formatAmount(
                                                  lineItem.amounts.varianceAbsolute,
                                                  statement.currency
                                                )
                                              : ''}
                                          </td>
                                          <td
                                            className={`px-4 py-2 text-right font-mono ${
                                              (lineItem.amounts.variancePercentage || 0) >= 0
                                                ? 'text-green-600'
                                                : 'text-red-600'
                                            }`}
                                          >
                                            {lineItem.lineItemType !== 'BLANK' &&
                                            lineItem.lineItemType !== 'HEADER'
                                              ? formatPercentage(lineItem.amounts.variancePercentage)
                                              : ''}
                                          </td>
                                        </>
                                      )}
                                    </>
                                  )}
                                </tr>
                              );
                            })}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Footer */}
              <div className="text-center text-xs text-gray-400 pt-4">
                Generated at {new Date(statement.generatedAt).toLocaleString()}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-gray-50 border-t border-gray-200 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
