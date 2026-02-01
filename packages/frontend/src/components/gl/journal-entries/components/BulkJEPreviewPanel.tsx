// FILE: packages/frontend/src/components/gl/journal-entries/components/BulkJEPreviewPanel.tsx
// Preview panel showing summary and validation status for bulk journal entries

import React, { useState } from "react";
import { Check, AlertCircle, ChevronDown, ChevronRight } from "lucide-react";
import { BulkJournalEntryRow } from "../types";
import { formatCurrency } from "../../../../utils/currencyUtils";

interface BulkJEPreviewPanelProps {
  rows: BulkJournalEntryRow[];
  currency: string;
  debitAccountCode?: string;
  debitAccountName?: string;
  creditAccountCode?: string;
  creditAccountName?: string;
}

export const BulkJEPreviewPanel: React.FC<BulkJEPreviewPanelProps> = ({
  rows,
  currency,
  debitAccountCode,
  debitAccountName,
  creditAccountCode,
  creditAccountName,
}) => {
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());

  const toggleRowExpanded = (rowId: string) => {
    const newExpanded = new Set(expandedRows);
    if (newExpanded.has(rowId)) {
      newExpanded.delete(rowId);
    } else {
      newExpanded.add(rowId);
    }
    setExpandedRows(newExpanded);
  };

  const validateRow = (row: BulkJournalEntryRow): { isValid: boolean; errors: string[] } => {
    const errors: string[] = [];

    if (!row.date) {
      errors.push("Date is required");
    }
    if (!row.description?.trim()) {
      errors.push("Description is required");
    }
    const amount = typeof row.amount === "string" ? parseFloat(row.amount) : row.amount;
    if (!amount || amount <= 0) {
      errors.push("Amount must be greater than 0");
    }

    return { isValid: errors.length === 0, errors };
  };

  const validRows = rows.filter((row) => validateRow(row).isValid);
  const invalidRows = rows.filter((row) => !validateRow(row).isValid);

  const totalAmount = rows.reduce((sum, row) => {
    const amount = typeof row.amount === "string" ? parseFloat(row.amount) : row.amount;
    return sum + (isNaN(amount) ? 0 : amount);
  }, 0);

  const dateRange = rows.length > 0 ? {
    start: rows.reduce((min, row) => row.date < min ? row.date : min, rows[0].date),
    end: rows.reduce((max, row) => row.date > max ? row.date : max, rows[0].date),
  } : null;

  const firstRef = rows[0]?.referenceNumber;
  const lastRef = rows[rows.length - 1]?.referenceNumber;

  return (
    <div className="bg-gray-50 border border-gray-200 rounded-lg p-4 space-y-4">
      <h3 className="text-lg font-semibold text-gray-900">Bulk Entry Summary</h3>

      {/* Summary Stats */}
      <div className="grid grid-cols-2 gap-4">
        <div className="bg-white p-3 rounded-lg border border-gray-200">
          <div className="text-sm text-gray-600">Total Entries</div>
          <div className="text-2xl font-bold text-gray-900">{rows.length}</div>
        </div>

        <div className="bg-white p-3 rounded-lg border border-gray-200">
          <div className="text-sm text-gray-600">Total Amount</div>
          <div className="text-2xl font-bold text-gray-900">
            {formatCurrency(totalAmount, currency)}
          </div>
        </div>

        {dateRange && (
          <div className="bg-white p-3 rounded-lg border border-gray-200">
            <div className="text-sm text-gray-600">Date Range</div>
            <div className="text-sm font-medium text-gray-900">
              {dateRange.start === dateRange.end
                ? dateRange.start
                : `${dateRange.start} to ${dateRange.end}`}
            </div>
          </div>
        )}

        {firstRef && lastRef && (
          <div className="bg-white p-3 rounded-lg border border-gray-200">
            <div className="text-sm text-gray-600">Reference Numbers</div>
            <div className="text-sm font-medium text-gray-900">
              {firstRef === lastRef ? firstRef : `${firstRef} to ${lastRef}`}
            </div>
          </div>
        )}
      </div>

      {/* Validation Status */}
      <div className="space-y-2">
        <div className="text-sm font-medium text-gray-700">Validation Status</div>
        <div className="flex gap-4">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-green-600" />
            <span className="text-sm text-gray-600">
              Valid: <span className="font-semibold text-green-600">{validRows.length}</span>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-600" />
            <span className="text-sm text-gray-600">
              Errors: <span className="font-semibold text-red-600">{invalidRows.length}</span>
            </span>
          </div>
        </div>
      </div>

      {/* Entry List */}
      {rows.length > 0 && (
        <div className="space-y-2">
          <div className="text-sm font-medium text-gray-700">Entry Details</div>
          <div className="space-y-1 max-h-64 overflow-y-auto">
            {rows.map((row, index) => {
              const validation = validateRow(row);
              const isExpanded = expandedRows.has(row.rowId);
              const amount = typeof row.amount === "string" ? parseFloat(row.amount) : row.amount;

              return (
                <div key={row.rowId} className="bg-white border border-gray-200 rounded">
                  {/* Header Row */}
                  <div
                    className="flex items-center justify-between p-2 cursor-pointer hover:bg-gray-50"
                    onClick={() => toggleRowExpanded(row.rowId)}
                  >
                    <div className="flex items-center gap-2 flex-1">
                      {isExpanded ? (
                        <ChevronDown className="w-4 h-4 text-gray-400" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-gray-400" />
                      )}
                      <span className="text-sm font-medium text-gray-700">
                        Entry {index + 1}:
                      </span>
                      <span className="text-sm text-gray-600">{row.referenceNumber || "TBD"}</span>
                      <span className="text-sm text-gray-400">|</span>
                      <span className="text-sm text-gray-600">{row.date}</span>
                      <span className="text-sm text-gray-400">|</span>
                      <span className="text-sm font-medium text-gray-900">
                        {formatCurrency(isNaN(amount) ? 0 : amount, currency)}
                      </span>
                    </div>
                    <div>
                      {validation.isValid ? (
                        <Check className="w-4 h-4 text-green-600" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-red-600" />
                      )}
                    </div>
                  </div>

                  {/* Expanded Details */}
                  {isExpanded && (
                    <div className="px-4 pb-3 pt-1 space-y-2 border-t border-gray-100">
                      <div className="text-xs text-gray-600">
                        <span className="font-medium">Description:</span> {row.description || "-"}
                      </div>

                      {/* Journal Lines Preview */}
                      <div className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-gray-600">
                            DR: {debitAccountCode} - {debitAccountName}
                          </span>
                          <span className="font-medium text-gray-900">
                            {formatCurrency(isNaN(amount) ? 0 : amount, currency)}
                          </span>
                        </div>
                        <div className="flex justify-between text-xs">
                          <span className="text-gray-600">
                            CR: {creditAccountCode} - {creditAccountName}
                          </span>
                          <span className="font-medium text-gray-900">
                            {formatCurrency(isNaN(amount) ? 0 : amount, currency)}
                          </span>
                        </div>
                      </div>

                      {/* Dimensions */}
                      {(row.department || row.projectCode || row.expenseFunction || row.revenueType || row.entityId) && (
                        <div className="text-xs text-gray-600">
                          <span className="font-medium">Dimensions:</span>{" "}
                          {[
                            row.department && `Dept: ${row.department}`,
                            row.projectCode && `Project: ${row.projectCode}`,
                            row.expenseFunction && `Expense: ${row.expenseFunction}`,
                            row.revenueType && `Revenue: ${row.revenueType}`,
                          ]
                            .filter(Boolean)
                            .join(", ") || "-"}
                        </div>
                      )}

                      {/* Validation Errors */}
                      {!validation.isValid && (
                        <div className="text-xs text-red-600">
                          <span className="font-medium">Errors:</span> {validation.errors.join(", ")}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
