// FILE: packages/frontend/src/components/gl/journal-entries/modals/BulkJournalEntryCreator.tsx
// Main modal for creating multiple journal entries at once

import React, { useState, useEffect } from "react";
import { X, FileSpreadsheet, Check, AlertTriangle } from "lucide-react";
import { BulkJournalEntryRow, Account } from "../types";
import { BulkJEDataGrid } from "../components/BulkJEDataGrid";
import { BulkJEPreviewPanel } from "../components/BulkJEPreviewPanel";
import { BulkJETemplateSelector } from "../components/BulkJETemplateSelector";
import { BulkJEImportExport } from "../components/BulkJEImportExport";
import { AccountSelector } from "../components/AccountSelector";
import { API_URL, getAuthHeaders } from "../../../../services/api";

const API_BASE = `${API_URL}/api`;

interface BulkJournalEntryCreatorProps {
  companyId: string;
  companyCurrency: string;
  accounts: Account[];
  entities?: Array<{ id: string; entityCode: string; entityName: string; entityType: string }>;
  onClose: () => void;
  onSuccess: () => void;
}

export const BulkJournalEntryCreator: React.FC<BulkJournalEntryCreatorProps> = ({
  companyId,
  companyCurrency,
  accounts,
  entities = [],
  onClose,
  onSuccess,
}) => {
  const [debitAccountId, setDebitAccountId] = useState("");
  const [creditAccountId, setCreditAccountId] = useState("");
  const [rows, setRows] = useState<BulkJournalEntryRow[]>([
    {
      rowId: `row-${Date.now()}`,
      date: new Date().toISOString().split("T")[0],
      description: "",
      amount: "",
      isValid: false,
      validationErrors: [],
    },
  ]);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successCount, setSuccessCount] = useState<number | null>(null);

  const debitAccount = accounts.find((a) => a.id === debitAccountId);
  const creditAccount = accounts.find((a) => a.id === creditAccountId);

  const validateRow = (row: BulkJournalEntryRow): boolean => {
    if (!row.date) return false;
    if (!row.description?.trim()) return false;
    const amount = typeof row.amount === "string" ? parseFloat(row.amount) : row.amount;
    if (!amount || amount <= 0) return false;
    return true;
  };

  const allRowsValid = rows.every(validateRow);
  const canCreate = debitAccountId && creditAccountId && rows.length > 0 && allRowsValid;

  const handleCreate = async () => {
    if (!canCreate) {
      setError("Please fill in all required fields and ensure all rows are valid");
      return;
    }

    setCreating(true);
    setError(null);

    try {
      const requestBody = {
        companyId,
        entries: rows.map((row) => ({
          transactionDate: row.date,
          description: row.description,
          amount: typeof row.amount === "string" ? parseFloat(row.amount) : row.amount,
          debitAccountId,
          creditAccountId,
          department: row.department || undefined,
          projectCode: row.projectCode || undefined,
          expenseFunction: row.expenseFunction || undefined,
          revenueType: row.revenueType || undefined,
          entityId: row.entityId || undefined,
        })),
        template: {
          debitAccountId,
          creditAccountId,
        },
      };

      const response = await fetch(`${API_BASE}/journal-entries/bulk`, {
        method: "POST",
        headers: {
          ...getAuthHeaders(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify(requestBody),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to create journal entries");
      }

      const data = await response.json();
      setSuccessCount(data.created);

      // Show success message briefly, then close
      setTimeout(() => {
        onSuccess();
        onClose();
      }, 1500);
    } catch (err: any) {
      console.error("Error creating bulk journal entries:", err);
      setError(err.message || "Failed to create journal entries");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-[95vw] max-h-[95vh] flex flex-col w-full">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-200">
          <div className="flex items-center gap-3">
            <FileSpreadsheet className="w-6 h-6 text-blue-600" />
            <div>
              <h2 className="text-xl font-bold text-gray-900">Bulk Journal Entry Creator</h2>
              <p className="text-sm text-gray-500">Create multiple journal entries at once</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
            disabled={creating}
          >
            <X className="w-5 h-5 text-gray-500" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Quick Start Template */}
          <BulkJETemplateSelector companyId={companyId} onGenerateRows={setRows} />

          {/* Template Setup */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 space-y-4">
            <h3 className="text-sm font-semibold text-blue-900">Entry Template</h3>
            <p className="text-xs text-blue-700">
              Select the debit and credit accounts. All entries will use this same account structure.
            </p>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Debit Account *
                </label>
                <AccountSelector
                  accounts={accounts}
                  value={debitAccountId}
                  onChange={setDebitAccountId}
                  placeholder="Select debit account"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Credit Account *
                </label>
                <AccountSelector
                  accounts={accounts}
                  value={creditAccountId}
                  onChange={setCreditAccountId}
                  placeholder="Select credit account"
                />
              </div>
            </div>

            {debitAccount && creditAccount && (
              <div className="text-xs text-gray-600 bg-white p-2 rounded border border-blue-100">
                <span className="font-medium">Template Preview:</span> DR: {debitAccount.accountCode} - {debitAccount.accountName} | CR: {creditAccount.accountCode} - {creditAccount.accountName}
              </div>
            )}
          </div>

          {/* Excel/CSV Import & Export */}
          <BulkJEImportExport
            rows={rows}
            accounts={accounts}
            entities={entities}
            debitAccountId={debitAccountId}
            creditAccountId={creditAccountId}
            onImport={setRows}
          />

          {/* Data Grid */}
          <BulkJEDataGrid
            companyId={companyId}
            rows={rows}
            onRowsChange={setRows}
            entities={entities}
          />

          {/* Preview Panel */}
          {rows.length > 0 && debitAccount && creditAccount && (
            <BulkJEPreviewPanel
              rows={rows}
              currency={companyCurrency}
              debitAccountCode={debitAccount.accountCode}
              debitAccountName={debitAccount.accountName}
              creditAccountCode={creditAccount.accountCode}
              creditAccountName={creditAccount.accountName}
            />
          )}

          {/* Error Message */}
          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
              <div>
                <h4 className="text-sm font-semibold text-red-900">Error</h4>
                <p className="text-sm text-red-700 mt-1">{error}</p>
              </div>
            </div>
          )}

          {/* Success Message */}
          {successCount !== null && (
            <div className="bg-green-50 border border-green-200 rounded-lg p-4 flex items-start gap-3">
              <Check className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
              <div>
                <h4 className="text-sm font-semibold text-green-900">Success!</h4>
                <p className="text-sm text-green-700 mt-1">
                  Created {successCount} journal {successCount === 1 ? "entry" : "entries"} successfully.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between p-6 border-t border-gray-200 bg-gray-50">
          <div className="text-sm text-gray-600">
            {rows.length} {rows.length === 1 ? "entry" : "entries"} |
            {allRowsValid ? (
              <span className="text-green-600 ml-1">All valid</span>
            ) : (
              <span className="text-red-600 ml-1">
                {rows.filter((r) => !validateRow(r)).length} with errors
              </span>
            )}
          </div>

          <div className="flex gap-3">
            <button
              onClick={onClose}
              className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50"
              disabled={creating}
            >
              Cancel
            </button>
            <button
              onClick={handleCreate}
              disabled={!canCreate || creating}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
            >
              {creating ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Creating...
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  Create {rows.length} {rows.length === 1 ? "Entry" : "Entries"}
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
