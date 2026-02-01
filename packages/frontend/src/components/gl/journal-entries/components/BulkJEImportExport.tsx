// FILE: packages/frontend/src/components/gl/journal-entries/components/BulkJEImportExport.tsx
// Excel/CSV import and export for bulk journal entries

import React, { useRef, useState } from "react";
import { Download, Upload, FileSpreadsheet, AlertCircle, Check } from "lucide-react";
import { BulkJournalEntryRow, Account } from "../types";

interface BulkJEImportExportProps {
  rows: BulkJournalEntryRow[];
  accounts: Account[];
  entities: Array<{ id: string; entityCode: string; entityName: string; entityType: string }>;
  debitAccountId: string;
  creditAccountId: string;
  onImport: (rows: BulkJournalEntryRow[]) => void;
}

export const BulkJEImportExport: React.FC<BulkJEImportExportProps> = ({
  rows,
  accounts,
  entities,
  debitAccountId,
  creditAccountId,
  onImport,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState(false);

  const debitAccount = accounts.find((a) => a.id === debitAccountId);
  const creditAccount = accounts.find((a) => a.id === creditAccountId);

  // Export current grid to CSV
  const handleExport = () => {
    const headers = [
      "Row",
      "Date (YYYY-MM-DD)",
      "Description",
      "Amount",
      "Department",
      "Project",
      "Expense Function",
      "Revenue Type",
      "Entity Code",
    ];

    const csvRows = [
      headers.join(","),
      ...rows.map((row, index) => {
        const entity = entities.find((e) => e.id === row.entityId);
        return [
          index + 1,
          row.date,
          `"${row.description.replace(/"/g, '""')}"`, // Escape quotes
          row.amount || "",
          row.department || "",
          row.projectCode || "",
          row.expenseFunction || "",
          row.revenueType || "",
          entity?.entityCode || "",
        ].join(",");
      }),
    ];

    const csvContent = csvRows.join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);

    link.setAttribute("href", url);
    link.setAttribute("download", `bulk-journal-entries-${new Date().toISOString().split("T")[0]}.csv`);
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Export blank template
  const handleExportTemplate = () => {
    const headers = [
      "Row",
      "Date (YYYY-MM-DD)",
      "Description",
      "Amount",
      "Department",
      "Project",
      "Expense Function",
      "Revenue Type",
      "Entity Code",
    ];

    const sampleRows = [
      ["1", "2024-01-31", "Sample entry description", "1000.00", "", "", "", "", ""],
      ["2", "2024-02-29", "Another entry", "1500.00", "", "", "", "", ""],
    ];

    const csvRows = [
      headers.join(","),
      ...sampleRows.map((row) => row.join(",")),
    ];

    const csvContent = csvRows.join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);

    link.setAttribute("href", url);
    link.setAttribute("download", "bulk-journal-entries-template.csv");
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Parse CSV and import
  const handleImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setImporting(true);
    setImportError(null);
    setImportSuccess(false);

    try {
      const text = await file.text();
      const lines = text.split("\n").filter((line) => line.trim());

      if (lines.length < 2) {
        throw new Error("File is empty or has no data rows");
      }

      // Skip header row
      const dataLines = lines.slice(1);
      const importedRows: BulkJournalEntryRow[] = [];

      for (let i = 0; i < dataLines.length; i++) {
        const line = dataLines[i];
        // Simple CSV parsing (handles quoted fields)
        const values = line.match(/(".*?"|[^,]+)(?=\s*,|\s*$)/g) || [];
        const cleanValues = values.map((v) => v.replace(/^"|"$/g, "").trim());

        if (cleanValues.length < 4) {
          console.warn(`Skipping row ${i + 1}: insufficient columns`);
          continue;
        }

        const [, date, description, amount, department, project, expenseFunction, revenueType, entityCode] = cleanValues;

        // Find entity by code
        const entity = entityCode ? entities.find((e) => e.entityCode === entityCode) : undefined;

        // Validate date format
        if (!date || !date.match(/^\d{4}-\d{2}-\d{2}$/)) {
          throw new Error(`Row ${i + 2}: Invalid date format. Use YYYY-MM-DD.`);
        }

        // Validate amount
        const parsedAmount = parseFloat(amount);
        if (isNaN(parsedAmount) || parsedAmount <= 0) {
          throw new Error(`Row ${i + 2}: Amount must be a positive number.`);
        }

        importedRows.push({
          rowId: `row-${Date.now()}-${i}`,
          date,
          description: description || "",
          amount: parsedAmount,
          department: department || "",
          projectCode: project || "",
          expenseFunction: expenseFunction || "",
          revenueType: revenueType || "",
          entityId: entity?.id || "",
          isValid: false,
          validationErrors: [],
        });
      }

      if (importedRows.length === 0) {
        throw new Error("No valid rows found in file");
      }

      onImport(importedRows);
      setImportSuccess(true);
      setTimeout(() => setImportSuccess(false), 3000);
    } catch (err: any) {
      console.error("Import error:", err);
      setImportError(err.message || "Failed to import file");
    } finally {
      setImporting(false);
      // Reset file input
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  return (
    <div className="bg-purple-50 border border-purple-200 rounded-lg p-4 space-y-4">
      <div className="flex items-center gap-2">
        <FileSpreadsheet className="w-5 h-5 text-purple-600" />
        <h3 className="text-sm font-semibold text-purple-900">Excel/CSV Import & Export</h3>
      </div>

      <p className="text-xs text-purple-700">
        Export current entries to Excel/CSV or import from a spreadsheet file.
      </p>

      {/* Action Buttons */}
      <div className="flex flex-wrap gap-3">
        {/* Export Current Grid */}
        <button
          onClick={handleExport}
          disabled={rows.length === 0}
          className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
        >
          <Download className="w-4 h-4" />
          Export Grid ({rows.length} rows)
        </button>

        {/* Download Blank Template */}
        <button
          onClick={handleExportTemplate}
          className="px-4 py-2 border border-purple-600 text-purple-600 rounded-lg hover:bg-purple-50 flex items-center gap-2"
        >
          <FileSpreadsheet className="w-4 h-4" />
          Download Template
        </button>

        {/* Import from File */}
        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.txt"
            onChange={handleImport}
            className="hidden"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={importing || !debitAccount || !creditAccount}
            className="px-4 py-2 border border-purple-600 text-purple-600 rounded-lg hover:bg-purple-50 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            <Upload className="w-4 h-4" />
            {importing ? "Importing..." : "Import from CSV"}
          </button>
        </div>
      </div>

      {/* Account Warning */}
      {(!debitAccount || !creditAccount) && (
        <div className="bg-yellow-50 border border-yellow-200 rounded p-3 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-yellow-600 flex-shrink-0 mt-0.5" />
          <p className="text-xs text-yellow-800">
            Please select debit and credit accounts before importing.
          </p>
        </div>
      )}

      {/* Import Error */}
      {importError && (
        <div className="bg-red-50 border border-red-200 rounded p-3 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
          <p className="text-xs text-red-800">{importError}</p>
        </div>
      )}

      {/* Import Success */}
      {importSuccess && (
        <div className="bg-green-50 border border-green-200 rounded p-3 flex items-start gap-2">
          <Check className="w-4 h-4 text-green-600 flex-shrink-0 mt-0.5" />
          <p className="text-xs text-green-800">Successfully imported entries!</p>
        </div>
      )}

      {/* Template Info */}
      {debitAccount && creditAccount && (
        <div className="text-xs text-gray-600 bg-white p-2 rounded border border-purple-100">
          <span className="font-medium">Current Template:</span> DR: {debitAccount.accountCode} - {debitAccount.accountName} | CR: {creditAccount.accountCode} - {creditAccount.accountName}
        </div>
      )}
    </div>
  );
};
