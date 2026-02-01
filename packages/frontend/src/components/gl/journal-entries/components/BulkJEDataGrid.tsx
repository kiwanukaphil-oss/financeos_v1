// FILE: packages/frontend/src/components/gl/journal-entries/components/BulkJEDataGrid.tsx
// Spreadsheet grid for bulk journal entry creation

import React from "react";
import { Plus, Trash2, Check, AlertCircle } from "lucide-react";
import { BulkJournalEntryRow } from "../types";
import { DimensionSelector } from "../../../common/DimensionSelector";

interface BulkJEDataGridProps {
  companyId: string;
  rows: BulkJournalEntryRow[];
  onRowsChange: (rows: BulkJournalEntryRow[]) => void;
  entities: Array<{ id: string; entityCode: string; entityName: string; entityType: string }>;
}

export const BulkJEDataGrid: React.FC<BulkJEDataGridProps> = ({
  companyId,
  rows,
  onRowsChange,
  entities,
}) => {
  const addRow = () => {
    const newRow: BulkJournalEntryRow = {
      rowId: `row-${Date.now()}`,
      date: new Date().toISOString().split("T")[0],
      description: "",
      amount: "",
      department: "",
      projectCode: "",
      expenseFunction: "",
      revenueType: "",
      entityId: "",
      isValid: false,
      validationErrors: [],
    };
    onRowsChange([...rows, newRow]);
  };

  const removeRow = (rowId: string) => {
    if (rows.length <= 1) {
      alert("At least one row is required");
      return;
    }
    onRowsChange(rows.filter((row) => row.rowId !== rowId));
  };

  const updateRow = (rowId: string, field: keyof BulkJournalEntryRow, value: any) => {
    const updatedRows = rows.map((row) => {
      if (row.rowId === rowId) {
        return { ...row, [field]: value };
      }
      return row;
    });
    onRowsChange(updatedRows);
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

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-gray-700">
          Journal Entries ({rows.length})
        </h3>
        <button
          onClick={addRow}
          className="px-3 py-1 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 flex items-center gap-1"
        >
          <Plus className="w-4 h-4" />
          Add Row
        </button>
      </div>

      <div className="border border-gray-200 rounded-lg overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">#</th>
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Description</th>
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Amount</th>
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Department</th>
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Project</th>
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Expense Fn</th>
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Revenue Type</th>
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Entity</th>
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Ref# Preview</th>
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
              <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={12} className="px-3 py-8 text-center text-gray-500">
                  No entries yet. Click "Add Row" to begin.
                </td>
              </tr>
            ) : (
              rows.map((row, index) => {
                const validation = validateRow(row);
                return (
                  <tr key={row.rowId} className="hover:bg-gray-50">
                    {/* Row Number */}
                    <td className="px-3 py-2 text-sm text-gray-600">{index + 1}</td>

                    {/* Date */}
                    <td className="px-3 py-2">
                      <input
                        type="date"
                        value={row.date}
                        onChange={(e) => updateRow(row.rowId, "date", e.target.value)}
                        className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-blue-500"
                      />
                    </td>

                    {/* Description */}
                    <td className="px-3 py-2">
                      <input
                        type="text"
                        value={row.description}
                        onChange={(e) => updateRow(row.rowId, "description", e.target.value)}
                        placeholder="Entry description"
                        className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 min-w-[200px]"
                      />
                    </td>

                    {/* Amount */}
                    <td className="px-3 py-2">
                      <input
                        type="number"
                        value={row.amount}
                        onChange={(e) => updateRow(row.rowId, "amount", e.target.value)}
                        placeholder="0.00"
                        step="0.01"
                        min="0"
                        className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 min-w-[120px]"
                      />
                    </td>

                    {/* Department */}
                    <td className="px-3 py-2">
                      <DimensionSelector
                        companyId={companyId}
                        dimension="department"
                        value={row.department || ""}
                        onChange={(value) => updateRow(row.rowId, "department", value)}
                        allowCreate={true}
                      />
                    </td>

                    {/* Project Code */}
                    <td className="px-3 py-2">
                      <DimensionSelector
                        companyId={companyId}
                        dimension="projectCode"
                        value={row.projectCode || ""}
                        onChange={(value) => updateRow(row.rowId, "projectCode", value)}
                        allowCreate={true}
                      />
                    </td>

                    {/* Expense Function */}
                    <td className="px-3 py-2">
                      <DimensionSelector
                        companyId={companyId}
                        dimension="expenseFunction"
                        value={row.expenseFunction || ""}
                        onChange={(value) => updateRow(row.rowId, "expenseFunction", value)}
                        allowCreate={false}
                      />
                    </td>

                    {/* Revenue Type */}
                    <td className="px-3 py-2">
                      <DimensionSelector
                        companyId={companyId}
                        dimension="revenueType"
                        value={row.revenueType || ""}
                        onChange={(value) => updateRow(row.rowId, "revenueType", value)}
                        allowCreate={true}
                      />
                    </td>

                    {/* Entity */}
                    <td className="px-3 py-2">
                      <select
                        value={row.entityId || ""}
                        onChange={(e) => updateRow(row.rowId, "entityId", e.target.value)}
                        className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 min-w-[150px]"
                      >
                        <option value="">-- None --</option>
                        {entities.map((entity) => (
                          <option key={entity.id} value={entity.id}>
                            {entity.entityName} ({entity.entityCode})
                          </option>
                        ))}
                      </select>
                    </td>

                    {/* Reference Number Preview */}
                    <td className="px-3 py-2 text-sm text-gray-500">
                      {row.referenceNumber || "-"}
                    </td>

                    {/* Status */}
                    <td className="px-3 py-2">
                      {validation.isValid ? (
                        <div title="Valid">
                          <Check className="w-5 h-5 text-green-600" />
                        </div>
                      ) : (
                        <div title={validation.errors.join(", ")}>
                          <AlertCircle className="w-5 h-5 text-red-600" />
                        </div>
                      )}
                    </td>

                    {/* Actions */}
                    <td className="px-3 py-2">
                      <button
                        onClick={() => removeRow(row.rowId)}
                        className="p-1 text-red-600 hover:bg-red-50 rounded"
                        title="Delete row"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
