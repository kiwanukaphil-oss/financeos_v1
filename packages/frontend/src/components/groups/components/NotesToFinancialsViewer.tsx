// FILE: packages/frontend/src/components/groups/components/NotesToFinancialsViewer.tsx
// Notes to the Financial Statements Viewer Component

import React, { useState, useEffect } from "react";
import {
  FileText,
  Download,
  Printer,
  ChevronDown,
  ChevronRight,
  AlertTriangle,
  RefreshCw,
} from "lucide-react";
import { API_URL, getAuthHeaders } from "../../../services/api";
import * as XLSX from "xlsx";

interface NoteAccountDetail {
  accountCode: string;
  accountName: string;
  currentBalance: number;
  comparativeBalance?: number;
  variance?: number;
}

interface PPESubCategory {
  name: string;
  costOpening: number;
  costAdditions: number;
  costClosing: number;
  depOpening: number;
  depCharge: number;
  depClosing: number;
  nbvCurrent: number;
  nbvComparative: number;
}

interface PPEMovementSchedule {
  subCategories: PPESubCategory[];
  totalCostOpening: number;
  totalCostAdditions: number;
  totalCostClosing: number;
  totalDepOpening: number;
  totalDepCharge: number;
  totalDepClosing: number;
  totalNbvCurrent: number;
  totalNbvComparative: number;
  depreciationNarrative: string;
}

interface NoteSection {
  noteNumber: number;
  title: string;
  sectionType: "Assets" | "Liabilities" | "Equity";
  subsection?: "Current" | "Non-Current";
  narrative: string;
  accounts: NoteAccountDetail[];
  currentTotal: number;
  comparativeTotal?: number;
  variance?: number;
  noteType?: "standard" | "movement-schedule";
  movementSchedule?: PPEMovementSchedule;
}

interface NotesToFinancialsReport {
  reportTitle: string;
  asAtDate: string;
  comparativeDate?: string;
  currency: string;
  consolidationGroupName?: string;
  companyName?: string;
  notes: NoteSection[];
  generatedAt: string;
}

interface NotesToFinancialsViewerProps {
  consolidationGroupId?: string;
  companyId?: string;
  periodEnd: string;
  comparativePeriodEnd?: string;
}

export const NotesToFinancialsViewer: React.FC<NotesToFinancialsViewerProps> = ({
  consolidationGroupId,
  companyId,
  periodEnd,
  comparativePeriodEnd,
}) => {
  const [report, setReport] = useState<NotesToFinancialsReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedNotes, setExpandedNotes] = useState<Set<number>>(new Set());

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
        `${API_URL}/api/fs-templates/notes-to-financials/generate`,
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
          data.report.notes.map((n: NoteSection) => n.noteNumber)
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

  const exportToExcel = () => {
    if (!report) return;

    const wb = XLSX.utils.book_new();
    const wsData: any[][] = [];

    // Header
    wsData.push([report.reportTitle]);
    wsData.push([`As at ${report.asAtDate}`]);
    if (report.consolidationGroupName) {
      wsData.push([`Group: ${report.consolidationGroupName}`]);
    }
    if (report.companyName) {
      wsData.push([`Company: ${report.companyName}`]);
    }
    wsData.push([`Currency: ${report.currency}`]);
    wsData.push([]); // Empty row

    // Group notes by section
    const assetNotes = report.notes.filter((n) => n.sectionType === "Assets");
    const liabilityNotes = report.notes.filter(
      (n) => n.sectionType === "Liabilities"
    );
    const equityNotes = report.notes.filter((n) => n.sectionType === "Equity");

    // Process each section
    const processSection = (
      sectionName: string,
      notes: NoteSection[]
    ) => {
      if (notes.length === 0) return;

      wsData.push([]);
      wsData.push([sectionName.toUpperCase()]);
      wsData.push([]);

      for (const note of notes) {
        // Note header
        wsData.push([`Note ${note.noteNumber}: ${note.title}`]);
        wsData.push([note.narrative]);
        wsData.push([]);

        // PPE Movement Schedule format
        if (note.noteType === "movement-schedule" && note.movementSchedule) {
          const ms = note.movementSchedule;
          const cats = ms.subCategories;
          const catNames = cats.map((c) => c.name);

          // Header row: blank + sub-category names + Total
          wsData.push(["", ...catNames, "Total"]);

          // Cost section
          wsData.push(["COST"]);
          wsData.push(["Opening balance", ...cats.map((c) => c.costOpening), ms.totalCostOpening]);
          wsData.push(["Additions", ...cats.map((c) => c.costAdditions), ms.totalCostAdditions]);
          wsData.push(["Closing balance", ...cats.map((c) => c.costClosing), ms.totalCostClosing]);
          wsData.push([]);

          // Accumulated Depreciation section
          wsData.push(["ACCUMULATED DEPRECIATION"]);
          wsData.push(["Opening balance", ...cats.map((c) => c.depOpening), ms.totalDepOpening]);
          wsData.push(["Depreciation expense", ...cats.map((c) => c.depCharge), ms.totalDepCharge]);
          wsData.push(["Closing balance", ...cats.map((c) => c.depClosing), ms.totalDepClosing]);
          wsData.push([]);

          // Net Book Value section
          wsData.push(["NET BOOK VALUE"]);
          wsData.push(["Current period", ...cats.map((c) => c.nbvCurrent), ms.totalNbvCurrent]);
          wsData.push(["Comparative period", ...cats.map((c) => c.nbvComparative), ms.totalNbvComparative]);
          wsData.push([]);

          if (ms.depreciationNarrative) {
            wsData.push([ms.depreciationNarrative]);
          }
          wsData.push([]);
        } else {
          // Standard account table format
          const headers = ["Account Code", "Account Name", "Current"];
          if (hasComparative) {
            headers.push("Comparative", "Variance");
          }
          wsData.push(headers);

          // Account rows
          for (const account of note.accounts) {
            const row = [
              account.accountCode,
              account.accountName,
              account.currentBalance,
            ];
            if (hasComparative) {
              row.push(account.comparativeBalance || 0, account.variance || 0);
            }
            wsData.push(row);
          }

          // Total row
          const totalRow = ["", "TOTAL", note.currentTotal];
          if (hasComparative) {
            totalRow.push(note.comparativeTotal || 0, note.variance || 0);
          }
          wsData.push(totalRow);
          wsData.push([]);
        }
      }
    };

    processSection("ASSETS", assetNotes);
    processSection("LIABILITIES", liabilityNotes);
    processSection("EQUITY", equityNotes);

    const ws = XLSX.utils.aoa_to_sheet(wsData);
    XLSX.utils.book_append_sheet(wb, ws, "Notes to FS");

    // Generate filename
    const entityName =
      report.consolidationGroupName || report.companyName || "Entity";
    const filename = `Notes_to_FS_${entityName}_${periodEnd}.xlsx`;

    XLSX.writeFile(wb, filename);
  };

  const handlePrint = () => {
    window.print();
  };

  // Loading state
  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <RefreshCw className="w-8 h-8 animate-spin text-blue-500 mr-3" />
        <span className="text-gray-600">Generating Notes to Financial Statements...</span>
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

  // Group notes by section
  const assetNotes = report.notes.filter((n) => n.sectionType === "Assets");
  const liabilityNotes = report.notes.filter(
    (n) => n.sectionType === "Liabilities"
  );
  const equityNotes = report.notes.filter((n) => n.sectionType === "Equity");

  // Fixed column widths for consistent alignment across all tables
  const columnWidths = {
    accountCode: "w-[120px]",
    accountName: "", // flexible - takes remaining space
    current: "w-[140px]",
    comparative: "w-[140px]",
    variance: "w-[140px]",
  };

  const renderPPEMovementSchedule = (schedule: PPEMovementSchedule) => {
    const cats = schedule.subCategories;
    if (cats.length === 0) {
      return <p className="text-sm text-gray-500 italic">No PPE accounts found.</p>;
    }

    const renderRow = (label: string, getValue: (c: PPESubCategory) => number, total: number, bold?: boolean) => (
      <tr className={bold ? "font-semibold bg-gray-50" : "hover:bg-gray-50"}>
        <td className={`px-3 py-1.5 text-sm ${bold ? "font-semibold" : ""}`}>{label}</td>
        {cats.map((cat, idx) => (
          <td key={idx} className="px-3 py-1.5 text-sm text-right font-mono">
            {formatCurrency(getValue(cat))}
          </td>
        ))}
        <td className="px-3 py-1.5 text-sm text-right font-mono font-semibold">
          {formatCurrency(total)}
        </td>
      </tr>
    );

    return (
      <div className="space-y-1">
        <table className="w-full border-collapse">
          <thead>
            <tr className="bg-gray-100 border-b-2 border-gray-300">
              <th className="px-3 py-2 text-left text-sm font-semibold text-gray-700 w-[200px]"></th>
              {cats.map((cat, idx) => (
                <th key={idx} className="px-3 py-2 text-right text-sm font-semibold text-gray-700">
                  {cat.name}
                </th>
              ))}
              <th className="px-3 py-2 text-right text-sm font-semibold text-gray-700">Total</th>
            </tr>
          </thead>
          <tbody>
            {/* Cost Section */}
            <tr className="bg-blue-50 border-b border-blue-200">
              <td colSpan={cats.length + 2} className="px-3 py-1.5 text-sm font-bold text-blue-800">
                Cost
              </td>
            </tr>
            {renderRow("Opening balance", c => c.costOpening, schedule.totalCostOpening)}
            {renderRow("Additions", c => c.costAdditions, schedule.totalCostAdditions)}
            {renderRow("Closing balance", c => c.costClosing, schedule.totalCostClosing, true)}

            {/* Spacer row */}
            <tr><td colSpan={cats.length + 2} className="py-1"></td></tr>

            {/* Accumulated Depreciation Section */}
            <tr className="bg-orange-50 border-b border-orange-200">
              <td colSpan={cats.length + 2} className="px-3 py-1.5 text-sm font-bold text-orange-800">
                Accumulated Depreciation
              </td>
            </tr>
            {renderRow("Opening balance", c => c.depOpening, schedule.totalDepOpening)}
            {renderRow("Depreciation expense", c => c.depCharge, schedule.totalDepCharge)}
            {renderRow("Closing balance", c => c.depClosing, schedule.totalDepClosing, true)}

            {/* Spacer row */}
            <tr><td colSpan={cats.length + 2} className="py-1"></td></tr>

            {/* Net Book Value Section */}
            <tr className="bg-green-50 border-b border-green-200">
              <td colSpan={cats.length + 2} className="px-3 py-1.5 text-sm font-bold text-green-800">
                Net Book Value
              </td>
            </tr>
            {renderRow("Current period", c => c.nbvCurrent, schedule.totalNbvCurrent, true)}
            {renderRow("Comparative period", c => c.nbvComparative, schedule.totalNbvComparative)}
          </tbody>
        </table>

        {schedule.depreciationNarrative && (
          <p className="text-sm text-gray-600 mt-3 italic">{schedule.depreciationNarrative}</p>
        )}
      </div>
    );
  };

  const renderNoteSection = (note: NoteSection) => {
    const isExpanded = expandedNotes.has(note.noteNumber);

    return (
      <div key={note.noteNumber} className="mb-4 border rounded-lg overflow-hidden">
        {/* Note Header */}
        <div
          className="flex items-center justify-between px-4 py-3 bg-gray-100 cursor-pointer hover:bg-gray-200"
          onClick={() => toggleNote(note.noteNumber)}
        >
          <div className="flex items-center">
            {isExpanded ? (
              <ChevronDown className="w-5 h-5 text-gray-500 mr-2" />
            ) : (
              <ChevronRight className="w-5 h-5 text-gray-500 mr-2" />
            )}
            <span className="font-semibold text-gray-800">
              Note {note.noteNumber}: {note.title}
            </span>
            {note.subsection && (
              <span className="ml-2 text-sm text-gray-500">
                ({note.subsection})
              </span>
            )}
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

            {/* PPE Movement Schedule */}
            {note.noteType === "movement-schedule" && note.movementSchedule ? (
              renderPPEMovementSchedule(note.movementSchedule)
            ) : note.accounts.length > 0 ? (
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

  return (
    <div className="bg-white rounded-lg shadow-sm print:shadow-none">
      {/* Report Header */}
      <div className="border-b px-6 py-4 print:border-none">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-gray-800">
              {report.reportTitle}
            </h2>
            <p className="text-sm text-gray-600">As at {report.asAtDate}</p>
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
        {/* Assets Section */}
        {assetNotes.length > 0 && (
          <div className="mb-8">
            <h3 className="text-lg font-bold text-blue-800 border-b-2 border-blue-200 pb-2 mb-4">
              ASSETS
            </h3>
            {assetNotes
              .filter((n) => n.subsection === "Current")
              .length > 0 && (
              <div className="mb-4">
                <h4 className="text-md font-semibold text-blue-700 mb-2">
                  Current Assets
                </h4>
                {assetNotes
                  .filter((n) => n.subsection === "Current")
                  .map(renderNoteSection)}
              </div>
            )}
            {assetNotes
              .filter((n) => n.subsection === "Non-Current")
              .length > 0 && (
              <div>
                <h4 className="text-md font-semibold text-blue-700 mb-2">
                  Non-Current Assets
                </h4>
                {assetNotes
                  .filter((n) => n.subsection === "Non-Current")
                  .map(renderNoteSection)}
              </div>
            )}
          </div>
        )}

        {/* Liabilities Section */}
        {liabilityNotes.length > 0 && (
          <div className="mb-8">
            <h3 className="text-lg font-bold text-green-800 border-b-2 border-green-200 pb-2 mb-4">
              LIABILITIES
            </h3>
            {liabilityNotes
              .filter((n) => n.subsection === "Current")
              .length > 0 && (
              <div className="mb-4">
                <h4 className="text-md font-semibold text-green-700 mb-2">
                  Current Liabilities
                </h4>
                {liabilityNotes
                  .filter((n) => n.subsection === "Current")
                  .map(renderNoteSection)}
              </div>
            )}
            {liabilityNotes
              .filter((n) => n.subsection === "Non-Current")
              .length > 0 && (
              <div>
                <h4 className="text-md font-semibold text-green-700 mb-2">
                  Non-Current Liabilities
                </h4>
                {liabilityNotes
                  .filter((n) => n.subsection === "Non-Current")
                  .map(renderNoteSection)}
              </div>
            )}
          </div>
        )}

        {/* Equity Section */}
        {equityNotes.length > 0 && (
          <div className="mb-8">
            <h3 className="text-lg font-bold text-purple-800 border-b-2 border-purple-200 pb-2 mb-4">
              EQUITY
            </h3>
            {equityNotes.map(renderNoteSection)}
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
      </div>

      {/* Footer */}
      <div className="border-t px-6 py-3 text-xs text-gray-500 print:hidden">
        Generated: {new Date(report.generatedAt).toLocaleString()}
      </div>
    </div>
  );
};
