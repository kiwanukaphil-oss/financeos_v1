// FILE: packages/frontend/src/components/groups/components/NotesToPLViewer.tsx
// Notes to the Income Statement (P&L) Viewer Component

import React, { useState, useEffect } from "react";
import {
  FileText,
  Download,
  Printer,
  ChevronDown,
  ChevronRight,
  AlertTriangle,
  RefreshCw,
  Globe,
} from "lucide-react";
import { API_URL, getAuthHeaders } from "../../../services/api";
import * as XLSX from "xlsx";

interface PLNoteAccountDetail {
  accountCode: string;
  accountName: string;
  currentBalance: number;
  comparativeBalance?: number;
  variance?: number;
}

interface SubCategoryBreakdown {
  subCategory: "PERSONNEL" | "PROFESSIONAL_FEES" | "FACILITY_OPS" | "OTHER_SM" | "OTHER_RD" | "OTHER";
  subCategoryLabel: string;
  accounts: PLNoteAccountDetail[];
  currentTotal: number;
  comparativeTotal?: number;
  variance?: number;
  isCollapsible: boolean;
}

interface PLNoteSection {
  noteNumber: number;
  title: string;
  sectionType: "Revenue" | "COGS" | "Operating Expenses" | "Non-Operating" | "Tax";
  dimensionTag: "revenueType" | "expenseFunction";
  dimensionValue: string;
  narrative: string;
  accounts: PLNoteAccountDetail[];
  subCategoryBreakdown?: SubCategoryBreakdown[];
  currentTotal: number;
  comparativeTotal?: number;
  variance?: number;
  variancePercent?: number;
}

interface CategoryBreakdownItem {
  category: string;
  amount: number;
  percentOfTotal: number;
}

interface CompanySummaryItem {
  companyId: string;
  companyName: string;
  countryCode: string | null;
  currentAmount: number;
  comparativeAmount?: number;
  variance?: number;
  percentOfTotal: number;
  categoryBreakdown: CategoryBreakdownItem[];
}

interface CompanySummary {
  revenueByCompany: CompanySummaryItem[];
  expensesByCompany: CompanySummaryItem[];
  netContributionByCompany: {
    companyId: string;
    companyName: string;
    countryCode: string | null;
    revenue: number;
    expenses: number;
    netContribution: number;
    margin: number;
  }[];
  totalRevenue: number;
  totalExpenses: number;
  revenueCategoryTotals: CategoryBreakdownItem[];
  expenseCategoryTotals: CategoryBreakdownItem[];
}

interface NotesToPLReport {
  reportTitle: string;
  periodDescription: string;
  comparativePeriodDescription?: string;
  currency: string;
  consolidationGroupName?: string;
  companyName?: string;
  notes: PLNoteSection[];
  companySummary: CompanySummary;
  generatedAt: string;
}

interface NotesToPLViewerProps {
  consolidationGroupId?: string;
  companyId?: string;
  periodEnd: string;
  comparativePeriodEnd?: string;
}

export const NotesToPLViewer: React.FC<NotesToPLViewerProps> = ({
  consolidationGroupId,
  companyId,
  periodEnd,
  comparativePeriodEnd,
}) => {
  const [report, setReport] = useState<NotesToPLReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedNotes, setExpandedNotes] = useState<Set<number>>(new Set());
  const [expandedSubCategories, setExpandedSubCategories] = useState<Set<string>>(new Set());
  const [showCompanySummary, setShowCompanySummary] = useState(true);

  const hasComparative = !!comparativePeriodEnd;

  // Fetch notes on mount or when parameters change
  useEffect(() => {
    if (periodEnd && (consolidationGroupId || companyId)) {
      fetchNotes();
    }
  }, [consolidationGroupId, companyId, periodEnd, comparativePeriodEnd]);

  const fetchNotes = async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch(
        `${API_URL}/api/fs-templates/notes-to-pl/generate`,
        {
          method: "POST",
          headers: getAuthHeaders(),
          body: JSON.stringify({
            consolidationGroupId,
            companyId,
            periodEnd,
            comparativePeriodEnd,
            includeZeroBalances: false,
          }),
        }
      );

      const data = await response.json();
      if (data.success) {
        setReport(data.report);
        // Expand all notes by default
        const allNoteNumbers = new Set<number>(
          data.report.notes.map((n: PLNoteSection) => n.noteNumber)
        );
        setExpandedNotes(allNoteNumbers);
      } else {
        setError(data.message || "Failed to generate notes");
      }
    } catch (err: any) {
      setError(err.message || "Error generating notes");
    } finally {
      setLoading(false);
    }
  };

  const toggleNote = (noteNumber: number) => {
    const newExpanded = new Set(expandedNotes);
    if (newExpanded.has(noteNumber)) {
      newExpanded.delete(noteNumber);
    } else {
      newExpanded.add(noteNumber);
    }
    setExpandedNotes(newExpanded);
  };

  const expandAll = () => {
    if (report) {
      setExpandedNotes(new Set(report.notes.map((n) => n.noteNumber)));
    }
  };

  const collapseAll = () => {
    setExpandedNotes(new Set());
  };

  const toggleSubCategory = (noteNumber: number, subCategory: string) => {
    const key = `${noteNumber}-${subCategory}`;
    const newExpanded = new Set(expandedSubCategories);
    if (newExpanded.has(key)) {
      newExpanded.delete(key);
    } else {
      newExpanded.add(key);
    }
    setExpandedSubCategories(newExpanded);
  };

  const formatCurrency = (amount: number | undefined): string => {
    if (amount === undefined || amount === null) return "-";
    const currency = report?.currency || "USD";
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);
  };

  const formatPercent = (value: number | undefined): string => {
    if (value === undefined || value === null) return "-";
    return `${value.toFixed(1)}%`;
  };

  // Convert expense function codes to shorter display names for table headers
  const getExpenseFunctionShortName = (code: string): string => {
    const shortNames: Record<string, string> = {
      COGS: "COGS",
      RD: "R&D",
      SM: "S&M",
      GA: "G&A",
      DEPR: "D&A",
      OTHER: "Other",
      INT: "Interest",
      OTHER_NONOP: "Non-Op",
      TAX: "Tax",
    };
    return shortNames[code] || code;
  };

  const exportToExcel = () => {
    if (!report) return;

    const wb = XLSX.utils.book_new();
    const wsData: any[][] = [];

    // Header
    wsData.push([report.reportTitle]);
    wsData.push([report.periodDescription]);
    if (report.consolidationGroupName) {
      wsData.push([`Group: ${report.consolidationGroupName}`]);
    }
    if (report.companyName) {
      wsData.push([`Company: ${report.companyName}`]);
    }
    wsData.push([`Currency: ${report.currency}`]);
    wsData.push([]);

    // Group notes by section type
    const sectionTypes: PLNoteSection["sectionType"][] = [
      "Revenue",
      "COGS",
      "Operating Expenses",
      "Non-Operating",
      "Tax",
    ];

    for (const sectionType of sectionTypes) {
      const sectionNotes = report.notes.filter((n) => n.sectionType === sectionType);
      if (sectionNotes.length === 0) continue;

      wsData.push([]);
      wsData.push([sectionType.toUpperCase()]);
      wsData.push([]);

      for (const note of sectionNotes) {
        wsData.push([`Note ${note.noteNumber}: ${note.title}`]);
        wsData.push([note.narrative]);
        wsData.push([]);

        // Column headers
        const headers = ["Account Code", "Account Name", "Current"];
        if (hasComparative) {
          headers.push("Comparative", "Variance");
        }
        wsData.push(headers);

        if (note.subCategoryBreakdown && note.subCategoryBreakdown.length > 0) {
          // Export with sub-category groupings
          for (const subCat of note.subCategoryBreakdown) {
            // Sub-category header row
            const subCatHeader: any[] = ["", subCat.subCategoryLabel, ""];
            if (hasComparative) {
              subCatHeader.push("", "");
            }
            wsData.push(subCatHeader);

            // Account rows under this sub-category
            for (const account of subCat.accounts) {
              const row: any[] = [
                account.accountCode,
                account.accountName,
                account.currentBalance,
              ];
              if (hasComparative) {
                row.push(account.comparativeBalance || 0, account.variance || 0);
              }
              wsData.push(row);
            }

            // Sub-category subtotal
            const subTotalRow: any[] = ["", `Subtotal: ${subCat.subCategoryLabel}`, subCat.currentTotal];
            if (hasComparative) {
              subTotalRow.push(subCat.comparativeTotal || 0, subCat.variance || 0);
            }
            wsData.push(subTotalRow);
            wsData.push([]);
          }
        } else {
          // Flat account rows (no sub-categories)
          for (const account of note.accounts) {
            const row: any[] = [
              account.accountCode,
              account.accountName,
              account.currentBalance,
            ];
            if (hasComparative) {
              row.push(account.comparativeBalance || 0, account.variance || 0);
            }
            wsData.push(row);
          }
        }

        // Total row
        const totalRow: any[] = ["", "TOTAL", note.currentTotal];
        if (hasComparative) {
          totalRow.push(note.comparativeTotal || 0, note.variance || 0);
        }
        wsData.push(totalRow);
        wsData.push([]);
      }
    }

    // Company Summary
    wsData.push([]);
    wsData.push(["COMPANY SUMMARY"]);
    wsData.push([]);

    // Revenue by Company
    wsData.push(["Revenue by Company"]);
    wsData.push(["Company", "Country", "Revenue", "% of Total"]);
    for (const item of report.companySummary.revenueByCompany) {
      wsData.push([
        item.companyName,
        item.countryCode || "-",
        item.currentAmount,
        `${item.percentOfTotal.toFixed(1)}%`,
      ]);
    }
    wsData.push(["Total", "", report.companySummary.totalRevenue, "100%"]);
    wsData.push([]);

    // Expenses by Company
    wsData.push(["Expenses by Company"]);
    wsData.push(["Company", "Country", "Expenses", "% of Total"]);
    for (const item of report.companySummary.expensesByCompany) {
      wsData.push([
        item.companyName,
        item.countryCode || "-",
        item.currentAmount,
        `${item.percentOfTotal.toFixed(1)}%`,
      ]);
    }
    wsData.push(["Total", "", report.companySummary.totalExpenses, "100%"]);
    wsData.push([]);

    // Net Contribution by Company
    wsData.push(["Net Contribution by Company"]);
    wsData.push(["Company", "Country", "Revenue", "Expenses", "Net Contribution", "Margin %"]);
    for (const item of report.companySummary.netContributionByCompany) {
      wsData.push([
        item.companyName,
        item.countryCode || "-",
        item.revenue,
        item.expenses,
        item.netContribution,
        `${item.margin.toFixed(1)}%`,
      ]);
    }

    const ws = XLSX.utils.aoa_to_sheet(wsData);
    XLSX.utils.book_append_sheet(wb, ws, "Notes to P&L");

    // Generate filename
    const entityName =
      report.consolidationGroupName || report.companyName || "Entity";
    const filename = `Notes_to_PL_${entityName}_${periodEnd}.xlsx`;

    XLSX.writeFile(wb, filename);
  };

  const handlePrint = () => {
    window.print();
  };

  // Section color configurations
  const sectionColors: Record<PLNoteSection["sectionType"], {
    headerBg: string;
    headerText: string;
    borderColor: string;
  }> = {
    "Revenue": {
      headerBg: "bg-blue-100",
      headerText: "text-blue-800",
      borderColor: "border-blue-200",
    },
    "COGS": {
      headerBg: "bg-orange-100",
      headerText: "text-orange-800",
      borderColor: "border-orange-200",
    },
    "Operating Expenses": {
      headerBg: "bg-red-100",
      headerText: "text-red-800",
      borderColor: "border-red-200",
    },
    "Non-Operating": {
      headerBg: "bg-gray-100",
      headerText: "text-gray-800",
      borderColor: "border-gray-200",
    },
    "Tax": {
      headerBg: "bg-purple-100",
      headerText: "text-purple-800",
      borderColor: "border-purple-200",
    },
  };

  // Loading state
  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <RefreshCw className="w-8 h-8 animate-spin text-blue-500 mr-3" />
        <span className="text-gray-600">Generating Notes to Income Statement...</span>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className="text-center py-12">
        <AlertTriangle className="w-12 h-12 text-red-500 mx-auto mb-4" />
        <p className="text-red-600 mb-4">{error}</p>
        <button
          onClick={fetchNotes}
          className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
        >
          Try Again
        </button>
      </div>
    );
  }

  // No data state
  if (!report) {
    return (
      <div className="text-center py-12">
        <FileText className="w-12 h-12 text-gray-400 mx-auto mb-4" />
        <p className="text-gray-600 mb-4">No notes generated yet</p>
        <button
          onClick={fetchNotes}
          className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
        >
          Generate Notes
        </button>
      </div>
    );
  }

  // Fixed column widths for consistent alignment (like BS Notes - no company column)
  const columnWidths = {
    accountCode: "w-[120px]",
    accountName: "", // flexible - takes remaining space
    current: "w-[140px]",
    comparative: "w-[140px]",
    variance: "w-[140px]",
  };

  const renderNoteSection = (note: PLNoteSection) => {
    const isExpanded = expandedNotes.has(note.noteNumber);
    const colors = sectionColors[note.sectionType];

    return (
      <div key={note.noteNumber} className="mb-4 border rounded-lg overflow-hidden">
        {/* Note Header */}
        <div
          className={`flex items-center justify-between px-4 py-3 ${colors.headerBg} cursor-pointer hover:opacity-90`}
          onClick={() => toggleNote(note.noteNumber)}
        >
          <div className="flex items-center">
            {isExpanded ? (
              <ChevronDown className="w-5 h-5 text-gray-500 mr-2" />
            ) : (
              <ChevronRight className="w-5 h-5 text-gray-500 mr-2" />
            )}
            <span className={`font-semibold ${colors.headerText}`}>
              Note {note.noteNumber}: {note.title}
            </span>
          </div>
          <span className="font-mono font-semibold text-gray-700">
            {formatCurrency(note.currentTotal)}
          </span>
        </div>

        {/* Note Content (expanded) */}
        {isExpanded && (
          <div className="px-4 py-3">
            {/* Narrative */}
            <p className="text-sm text-gray-600 mb-3 italic">{note.narrative}</p>

            {/* Sub-Category Breakdown (for GA, SM, RD expenses) */}
            {note.subCategoryBreakdown && note.subCategoryBreakdown.length > 0 ? (
              <div className="space-y-4">
                {note.subCategoryBreakdown.map((subCat) => {
                  const subCatKey = `${note.noteNumber}-${subCat.subCategory}`;
                  const isSubCatExpanded = expandedSubCategories.has(subCatKey);

                  return (
                    <div key={subCat.subCategory} className="border rounded-lg overflow-hidden">
                      {/* Sub-category Header */}
                      <div
                        className={`flex items-center justify-between px-3 py-2 ${
                          subCat.isCollapsible ? "bg-gray-100 cursor-pointer hover:bg-gray-200" : "bg-blue-50"
                        }`}
                        onClick={() => subCat.isCollapsible && toggleSubCategory(note.noteNumber, subCat.subCategory)}
                      >
                        <div className="flex items-center">
                          {subCat.isCollapsible && (
                            isSubCatExpanded ? (
                              <ChevronDown className="w-4 h-4 text-gray-500 mr-2" />
                            ) : (
                              <ChevronRight className="w-4 h-4 text-gray-500 mr-2" />
                            )
                          )}
                          <span className="font-medium text-gray-700">
                            {subCat.subCategoryLabel}
                          </span>
                          <span className="ml-2 text-xs text-gray-500">
                            ({subCat.accounts.length} accounts)
                          </span>
                        </div>
                        <span className="font-mono font-semibold text-gray-700">
                          {formatCurrency(subCat.currentTotal)}
                        </span>
                      </div>

                      {/* Sub-category accounts (always visible for non-collapsible, toggle for collapsible) */}
                      {(!subCat.isCollapsible || isSubCatExpanded) && subCat.accounts.length > 0 && (
                        <table className="w-full table-fixed border-collapse">
                          <thead>
                            <tr className="bg-gray-50 border-b">
                              <th className={`${columnWidths.accountCode} px-3 py-2 text-left text-xs font-semibold text-gray-500`}>
                                Account Code
                              </th>
                              <th className="px-3 py-2 text-left text-xs font-semibold text-gray-500">
                                Account Name
                              </th>
                              <th className={`${columnWidths.current} px-3 py-2 text-right text-xs font-semibold text-gray-500`}>
                                Current
                              </th>
                              {hasComparative && (
                                <>
                                  <th className={`${columnWidths.comparative} px-3 py-2 text-right text-xs font-semibold text-gray-500`}>
                                    Comparative
                                  </th>
                                  <th className={`${columnWidths.variance} px-3 py-2 text-right text-xs font-semibold text-gray-500`}>
                                    Variance
                                  </th>
                                </>
                              )}
                            </tr>
                          </thead>
                          <tbody>
                            {subCat.accounts.map((account, idx) => (
                              <tr key={idx} className="border-b hover:bg-gray-50">
                                <td className={`${columnWidths.accountCode} px-3 py-1 text-xs font-mono truncate`}>
                                  {account.accountCode}
                                </td>
                                <td className="px-3 py-1 text-xs truncate">{account.accountName}</td>
                                <td className={`${columnWidths.current} px-3 py-1 text-xs text-right font-mono`}>
                                  {formatCurrency(account.currentBalance)}
                                </td>
                                {hasComparative && (
                                  <>
                                    <td className={`${columnWidths.comparative} px-3 py-1 text-xs text-right font-mono text-gray-600`}>
                                      {formatCurrency(account.comparativeBalance)}
                                    </td>
                                    <td
                                      className={`${columnWidths.variance} px-3 py-1 text-xs text-right font-mono ${
                                        (account.variance || 0) > 0
                                          ? "text-green-600"
                                          : (account.variance || 0) < 0
                                          ? "text-red-600"
                                          : ""
                                      }`}
                                    >
                                      {formatCurrency(account.variance)}
                                    </td>
                                  </>
                                )}
                              </tr>
                            ))}
                          </tbody>
                          <tfoot>
                            <tr className="bg-gray-100 font-semibold">
                              <td className={`${columnWidths.accountCode} px-3 py-1 text-xs`}></td>
                              <td className="px-3 py-1 text-xs text-right">Sub-total:</td>
                              <td className={`${columnWidths.current} px-3 py-1 text-xs text-right font-mono`}>
                                {formatCurrency(subCat.currentTotal)}
                              </td>
                              {hasComparative && (
                                <>
                                  <td className={`${columnWidths.comparative} px-3 py-1 text-xs text-right font-mono text-gray-600`}>
                                    {formatCurrency(subCat.comparativeTotal)}
                                  </td>
                                  <td
                                    className={`${columnWidths.variance} px-3 py-1 text-xs text-right font-mono ${
                                      (subCat.variance || 0) > 0
                                        ? "text-green-600"
                                        : (subCat.variance || 0) < 0
                                        ? "text-red-600"
                                        : ""
                                    }`}
                                  >
                                    {formatCurrency(subCat.variance)}
                                  </td>
                                </>
                              )}
                            </tr>
                          </tfoot>
                        </table>
                      )}
                    </div>
                  );
                })}

                {/* Grand Total for note */}
                <div className="flex justify-end items-center pt-2 border-t-2 border-gray-300">
                  <span className="font-semibold text-gray-700 mr-4">Total {note.title}:</span>
                  <span className="font-mono font-bold text-gray-900">
                    {formatCurrency(note.currentTotal)}
                  </span>
                </div>
              </div>
            ) : note.accounts.length > 0 ? (
              /* Standard Accounts Table (when no sub-category breakdown) */
              <table className="w-full table-fixed border-collapse">
                <thead>
                  <tr className="bg-gray-50 border-b">
                    <th className={`${columnWidths.accountCode} px-3 py-2 text-left text-sm font-semibold text-gray-600`}>
                      Account Code
                    </th>
                    <th className="px-3 py-2 text-left text-sm font-semibold text-gray-600">
                      Account Name
                    </th>
                    <th className={`${columnWidths.current} px-3 py-2 text-right text-sm font-semibold text-gray-600`}>
                      Current
                    </th>
                    {hasComparative && (
                      <>
                        <th className={`${columnWidths.comparative} px-3 py-2 text-right text-sm font-semibold text-gray-600`}>
                          Comparative
                        </th>
                        <th className={`${columnWidths.variance} px-3 py-2 text-right text-sm font-semibold text-gray-600`}>
                          Variance
                        </th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {note.accounts.map((account, idx) => (
                    <tr key={idx} className="border-b hover:bg-gray-50">
                      <td className={`${columnWidths.accountCode} px-3 py-2 text-sm font-mono truncate`}>
                        {account.accountCode}
                      </td>
                      <td className="px-3 py-2 text-sm truncate">{account.accountName}</td>
                      <td className={`${columnWidths.current} px-3 py-2 text-sm text-right font-mono`}>
                        {formatCurrency(account.currentBalance)}
                      </td>
                      {hasComparative && (
                        <>
                          <td className={`${columnWidths.comparative} px-3 py-2 text-sm text-right font-mono text-gray-600`}>
                            {formatCurrency(account.comparativeBalance)}
                          </td>
                          <td
                            className={`${columnWidths.variance} px-3 py-2 text-sm text-right font-mono ${
                              (account.variance || 0) > 0
                                ? "text-green-600"
                                : (account.variance || 0) < 0
                                ? "text-red-600"
                                : ""
                            }`}
                          >
                            {formatCurrency(account.variance)}
                          </td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-gray-100 font-semibold border-t-2 border-gray-300">
                    <td className={`${columnWidths.accountCode} px-3 py-2 text-sm`}></td>
                    <td className="px-3 py-2 text-sm text-right">Total:</td>
                    <td className={`${columnWidths.current} px-3 py-2 text-sm text-right font-mono`}>
                      {formatCurrency(note.currentTotal)}
                    </td>
                    {hasComparative && (
                      <>
                        <td className={`${columnWidths.comparative} px-3 py-2 text-sm text-right font-mono text-gray-600`}>
                            {formatCurrency(note.comparativeTotal)}
                          </td>
                          <td
                            className={`${columnWidths.variance} px-3 py-2 text-sm text-right font-mono ${
                              (note.variance || 0) > 0
                                ? "text-green-600"
                                : (note.variance || 0) < 0
                                ? "text-red-600"
                                : ""
                            }`}
                          >
                            {formatCurrency(note.variance)}
                          </td>
                        </>
                      )}
                    </tr>
                  </tfoot>
                </table>
            ) : (
              <p className="text-sm text-gray-500 italic">
                No accounts in this category.
              </p>
            )}
          </div>
        )}
      </div>
    );
  };

  // Group notes by section type
  const revenueNotes = report.notes.filter((n) => n.sectionType === "Revenue");
  const cogsNotes = report.notes.filter((n) => n.sectionType === "COGS");
  const opexNotes = report.notes.filter((n) => n.sectionType === "Operating Expenses");
  const nonOpNotes = report.notes.filter((n) => n.sectionType === "Non-Operating");
  const taxNotes = report.notes.filter((n) => n.sectionType === "Tax");

  return (
    <div className="bg-white rounded-lg shadow-sm print:shadow-none">
      {/* Report Header */}
      <div className="border-b px-6 py-4 print:border-none">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-gray-800">
              {report.reportTitle}
            </h2>
            <p className="text-sm text-gray-600">{report.periodDescription}</p>
            {report.consolidationGroupName && (
              <p className="text-sm text-gray-600">
                Group: {report.consolidationGroupName}
              </p>
            )}
            {report.companyName && (
              <p className="text-sm text-gray-600">
                Company: {report.companyName}
              </p>
            )}
            <p className="text-sm text-gray-500">Currency: {report.currency}</p>
          </div>
          <div className="flex items-center space-x-2 print:hidden">
            <button
              onClick={expandAll}
              className="px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-100 rounded"
            >
              Expand All
            </button>
            <button
              onClick={collapseAll}
              className="px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-100 rounded"
            >
              Collapse All
            </button>
            <button
              onClick={exportToExcel}
              className="flex items-center px-3 py-1.5 text-sm bg-green-600 text-white rounded hover:bg-green-700"
            >
              <Download className="w-4 h-4 mr-1" />
              Excel
            </button>
            <button
              onClick={handlePrint}
              className="flex items-center px-3 py-1.5 text-sm bg-gray-600 text-white rounded hover:bg-gray-700"
            >
              <Printer className="w-4 h-4 mr-1" />
              Print
            </button>
            <button
              onClick={fetchNotes}
              className="flex items-center px-3 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700"
            >
              <RefreshCw className="w-4 h-4 mr-1" />
              Refresh
            </button>
          </div>
        </div>
      </div>

      {/* Notes Content */}
      <div className="p-6">
        {/* Revenue Section */}
        {revenueNotes.length > 0 && (
          <div className="mb-8">
            <h3 className="text-lg font-bold text-blue-800 border-b-2 border-blue-200 pb-2 mb-4">
              REVENUE
            </h3>
            {revenueNotes.map(renderNoteSection)}
          </div>
        )}

        {/* Cost of Revenue Section */}
        {cogsNotes.length > 0 && (
          <div className="mb-8">
            <h3 className="text-lg font-bold text-orange-800 border-b-2 border-orange-200 pb-2 mb-4">
              COST OF REVENUE
            </h3>
            {cogsNotes.map(renderNoteSection)}
          </div>
        )}

        {/* Operating Expenses Section */}
        {opexNotes.length > 0 && (
          <div className="mb-8">
            <h3 className="text-lg font-bold text-red-800 border-b-2 border-red-200 pb-2 mb-4">
              OPERATING EXPENSES
            </h3>
            {opexNotes.map(renderNoteSection)}
          </div>
        )}

        {/* Non-Operating Section */}
        {nonOpNotes.length > 0 && (
          <div className="mb-8">
            <h3 className="text-lg font-bold text-gray-700 border-b-2 border-gray-200 pb-2 mb-4">
              NON-OPERATING ITEMS
            </h3>
            {nonOpNotes.map(renderNoteSection)}
          </div>
        )}

        {/* Tax Section */}
        {taxNotes.length > 0 && (
          <div className="mb-8">
            <h3 className="text-lg font-bold text-purple-800 border-b-2 border-purple-200 pb-2 mb-4">
              INCOME TAX
            </h3>
            {taxNotes.map(renderNoteSection)}
          </div>
        )}

        {/* No notes message */}
        {report.notes.length === 0 && (
          <div className="text-center py-8">
            <FileText className="w-12 h-12 text-gray-400 mx-auto mb-4" />
            <p className="text-gray-600">
              No notes with balances found for this period.
            </p>
          </div>
        )}

        {/* Company Summary Section */}
        {report.companySummary && report.companySummary.revenueByCompany.length > 0 && (
          <div className="mt-8">
            <div
              className="flex items-center justify-between cursor-pointer bg-green-50 border-2 border-green-200 rounded-lg px-4 py-3 mb-4"
              onClick={() => setShowCompanySummary(!showCompanySummary)}
            >
              <div className="flex items-center">
                {showCompanySummary ? (
                  <ChevronDown className="w-5 h-5 text-green-600 mr-2" />
                ) : (
                  <ChevronRight className="w-5 h-5 text-green-600 mr-2" />
                )}
                <Globe className="w-5 h-5 text-green-600 mr-2" />
                <h3 className="text-lg font-bold text-green-800">
                  COMPANY SUMMARY
                </h3>
              </div>
            </div>

            {showCompanySummary && (
              <div className="space-y-6">
                {/* Revenue by Company with Category Breakdown */}
                <div className="border rounded-lg overflow-hidden">
                  <div className="bg-blue-50 px-4 py-2 border-b">
                    <h4 className="font-semibold text-blue-800">Revenue by Company</h4>
                    <p className="text-xs text-blue-600">Breakdown by revenue type</p>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[600px]">
                      <thead>
                        <tr className="bg-gray-50 border-b">
                          <th className="px-3 py-2 text-left text-sm font-semibold text-gray-600 sticky left-0 bg-gray-50">
                            Company
                          </th>
                          {report.companySummary.revenueCategoryTotals?.map((cat, idx) => (
                            <th key={idx} className="px-3 py-2 text-right text-sm font-semibold text-gray-600 whitespace-nowrap">
                              {cat.category}
                            </th>
                          ))}
                          <th className="px-3 py-2 text-right text-sm font-semibold text-blue-700 bg-blue-50">
                            Total
                          </th>
                          <th className="px-3 py-2 text-right text-sm font-semibold text-gray-600">
                            %
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.companySummary.revenueByCompany.map((item, idx) => (
                          <tr key={idx} className="border-b hover:bg-gray-50">
                            <td className="px-3 py-2 text-sm sticky left-0 bg-white">
                              <span className="font-medium">{item.companyName}</span>
                              {item.countryCode && (
                                <span className="text-gray-400 text-xs ml-1">({item.countryCode})</span>
                              )}
                            </td>
                            {report.companySummary.revenueCategoryTotals?.map((catTotal, catIdx) => {
                              const catAmount = item.categoryBreakdown?.find(
                                (c) => c.category === catTotal.category
                              )?.amount || 0;
                              return (
                                <td key={catIdx} className="px-3 py-2 text-sm text-right font-mono">
                                  {Math.abs(catAmount) > 0.01 ? formatCurrency(catAmount) : "-"}
                                </td>
                              );
                            })}
                            <td className="px-3 py-2 text-sm text-right font-mono font-semibold bg-blue-50">
                              {formatCurrency(item.currentAmount)}
                            </td>
                            <td className="px-3 py-2 text-sm text-right font-mono">
                              {formatPercent(item.percentOfTotal)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="bg-blue-100 font-semibold">
                          <td className="px-3 py-2 text-sm sticky left-0 bg-blue-100">Total</td>
                          {report.companySummary.revenueCategoryTotals?.map((cat, idx) => (
                            <td key={idx} className="px-3 py-2 text-sm text-right font-mono">
                              {formatCurrency(cat.amount)}
                            </td>
                          ))}
                          <td className="px-3 py-2 text-sm text-right font-mono bg-blue-200">
                            {formatCurrency(report.companySummary.totalRevenue)}
                          </td>
                          <td className="px-3 py-2 text-sm text-right font-mono">100%</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>

                {/* Expenses by Company with Category Breakdown */}
                <div className="border rounded-lg overflow-hidden">
                  <div className="bg-red-50 px-4 py-2 border-b">
                    <h4 className="font-semibold text-red-800">Expenses by Company</h4>
                    <p className="text-xs text-red-600">Breakdown by expense function</p>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[600px]">
                      <thead>
                        <tr className="bg-gray-50 border-b">
                          <th className="px-3 py-2 text-left text-sm font-semibold text-gray-600 sticky left-0 bg-gray-50">
                            Company
                          </th>
                          {report.companySummary.expenseCategoryTotals?.map((cat, idx) => (
                            <th key={idx} className="px-3 py-2 text-right text-sm font-semibold text-gray-600 whitespace-nowrap">
                              {getExpenseFunctionShortName(cat.category)}
                            </th>
                          ))}
                          <th className="px-3 py-2 text-right text-sm font-semibold text-red-700 bg-red-50">
                            Total
                          </th>
                          <th className="px-3 py-2 text-right text-sm font-semibold text-gray-600">
                            %
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.companySummary.expensesByCompany.map((item, idx) => (
                          <tr key={idx} className="border-b hover:bg-gray-50">
                            <td className="px-3 py-2 text-sm sticky left-0 bg-white">
                              <span className="font-medium">{item.companyName}</span>
                              {item.countryCode && (
                                <span className="text-gray-400 text-xs ml-1">({item.countryCode})</span>
                              )}
                            </td>
                            {report.companySummary.expenseCategoryTotals?.map((catTotal, catIdx) => {
                              const catAmount = item.categoryBreakdown?.find(
                                (c) => c.category === catTotal.category
                              )?.amount || 0;
                              return (
                                <td key={catIdx} className="px-3 py-2 text-sm text-right font-mono">
                                  {Math.abs(catAmount) > 0.01 ? formatCurrency(catAmount) : "-"}
                                </td>
                              );
                            })}
                            <td className="px-3 py-2 text-sm text-right font-mono font-semibold bg-red-50">
                              {formatCurrency(item.currentAmount)}
                            </td>
                            <td className="px-3 py-2 text-sm text-right font-mono">
                              {formatPercent(item.percentOfTotal)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="bg-red-100 font-semibold">
                          <td className="px-3 py-2 text-sm sticky left-0 bg-red-100">Total</td>
                          {report.companySummary.expenseCategoryTotals?.map((cat, idx) => (
                            <td key={idx} className="px-3 py-2 text-sm text-right font-mono">
                              {formatCurrency(cat.amount)}
                            </td>
                          ))}
                          <td className="px-3 py-2 text-sm text-right font-mono bg-red-200">
                            {formatCurrency(report.companySummary.totalExpenses)}
                          </td>
                          <td className="px-3 py-2 text-sm text-right font-mono">100%</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>

                {/* Net Contribution by Company */}
                <div className="border rounded-lg overflow-hidden">
                  <div className="bg-green-50 px-4 py-2 border-b">
                    <h4 className="font-semibold text-green-800">Net Contribution by Company</h4>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="bg-gray-50 border-b">
                          <th className="px-4 py-2 text-left text-sm font-semibold text-gray-600">
                            Company
                          </th>
                          <th className="px-4 py-2 text-right text-sm font-semibold text-gray-600">
                            Revenue
                          </th>
                          <th className="px-4 py-2 text-right text-sm font-semibold text-gray-600">
                            Expenses
                          </th>
                          <th className="px-4 py-2 text-right text-sm font-semibold text-gray-600">
                            Net Contribution
                          </th>
                          <th className="px-4 py-2 text-right text-sm font-semibold text-gray-600">
                            Margin %
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.companySummary.netContributionByCompany.map((item, idx) => (
                          <tr key={idx} className="border-b hover:bg-gray-50">
                            <td className="px-4 py-2 text-sm">
                              <span className="font-medium">{item.companyName}</span>
                              {item.countryCode && (
                                <span className="text-gray-400 ml-1">({item.countryCode})</span>
                              )}
                            </td>
                            <td className="px-4 py-2 text-sm text-right font-mono text-blue-600">
                              {formatCurrency(item.revenue)}
                            </td>
                            <td className="px-4 py-2 text-sm text-right font-mono text-red-600">
                              {formatCurrency(item.expenses)}
                            </td>
                            <td
                              className={`px-4 py-2 text-sm text-right font-mono font-semibold ${
                                item.netContribution >= 0 ? "text-green-600" : "text-red-600"
                              }`}
                            >
                              {formatCurrency(item.netContribution)}
                            </td>
                            <td
                              className={`px-4 py-2 text-sm text-right font-mono ${
                                item.margin >= 0 ? "text-green-600" : "text-red-600"
                              }`}
                            >
                              {formatPercent(item.margin)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="bg-green-50 font-semibold">
                          <td className="px-4 py-2 text-sm">Total</td>
                          <td className="px-4 py-2 text-sm text-right font-mono text-blue-700">
                            {formatCurrency(report.companySummary.totalRevenue)}
                          </td>
                          <td className="px-4 py-2 text-sm text-right font-mono text-red-700">
                            {formatCurrency(report.companySummary.totalExpenses)}
                          </td>
                          <td
                            className={`px-4 py-2 text-sm text-right font-mono ${
                              report.companySummary.totalRevenue - report.companySummary.totalExpenses >= 0
                                ? "text-green-700"
                                : "text-red-700"
                            }`}
                          >
                            {formatCurrency(
                              report.companySummary.totalRevenue - report.companySummary.totalExpenses
                            )}
                          </td>
                          <td
                            className={`px-4 py-2 text-sm text-right font-mono ${
                              report.companySummary.totalRevenue > 0 &&
                              (report.companySummary.totalRevenue - report.companySummary.totalExpenses) /
                                report.companySummary.totalRevenue >=
                                0
                                ? "text-green-700"
                                : "text-red-700"
                            }`}
                          >
                            {report.companySummary.totalRevenue > 0
                              ? formatPercent(
                                  ((report.companySummary.totalRevenue - report.companySummary.totalExpenses) /
                                    report.companySummary.totalRevenue) *
                                    100
                                )
                              : "-"}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="border-t px-6 py-3 text-xs text-gray-500 print:hidden">
        Generated: {new Date(report.generatedAt).toLocaleString()}
      </div>
    </div>
  );
};
