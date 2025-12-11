// FILE: packages/frontend/src/components/gl/journal-entries/modals/EditJournalEntryModal.tsx
// Modal for editing draft journal entries

import React, { useState, useEffect } from "react";
import { X, Plus, Trash2 } from "lucide-react";
import { API_URL, getAuthHeaders } from "../../../../services/api";
import { formatCurrency } from "../../../../utils/currencyUtils";
import { Account, JournalLine, JournalEntry, Entity } from "../types";
import { API_BASE, parseAmount, formatAmountInput, formatAmountForEdit } from "../utils";
import { AccountSelector } from "../components/AccountSelector";
import { EntitySelector } from "../components/EntitySelector";
import { AttachmentManager } from "../components/AttachmentManager";

interface EditJournalEntryModalProps {
  companyId: string;
  accounts: Account[];
  entities?: Entity[];
  entry: JournalEntry;
  companyCurrency: string;
  onClose: () => void;
  onSuccess: () => void;
}

export const EditJournalEntryModal: React.FC<EditJournalEntryModalProps> = ({
  companyId,
  accounts,
  entities = [],
  entry,
  companyCurrency,
  onClose,
  onSuccess,
}) => {
  console.log("EditJournalEntryModal mounted with entry:", entry);
  const [transactionDate, setTransactionDate] = useState(
    entry.transactionDate.split("T")[0]
  );
  const [referenceNumber, setReferenceNumber] = useState(entry.referenceNumber || "");
  const [description, setDescription] = useState(entry.description || "");
  const [department, setDepartment] = useState(entry.department || "");
  const [projectCode, setProjectCode] = useState(entry.projectCode || "");
  const [lines, setLines] = useState<JournalLine[]>(
    entry.lines.map((line) => ({
      accountId: line.accountId,
      description: line.description,
      debit: formatAmountForEdit(line.debit),
      credit: formatAmountForEdit(line.credit),
      entityId: line.entityId,
    }))
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attachments, setAttachments] = useState<any[]>(entry.attachments || []);

  useEffect(() => {
    setTransactionDate(entry.transactionDate.split("T")[0]);
    setReferenceNumber(entry.referenceNumber || "");
    setDescription(entry.description || "");
    setDepartment(entry.department || "");
    setProjectCode(entry.projectCode || "");
    setLines(
      entry.lines.map((line) => ({
        accountId: line.accountId,
        description: line.description,
        debit: formatAmountForEdit(line.debit),
        credit: formatAmountForEdit(line.credit),
        entityId: line.entityId,
      }))
    );
    setAttachments(entry.attachments || []);
  }, [entry]);

  const addLine = () => {
    setLines([
      ...lines,
      { accountId: "", description: "", debit: "", credit: "" },
    ]);
  };

  const removeLine = (index: number) => {
    if (lines.length <= 2) {
      alert("Minimum 2 lines required");
      return;
    }
    setLines(lines.filter((_, i) => i !== index));
  };

  const updateLine = (
    index: number,
    field: keyof JournalLine,
    value: any
  ) => {
    setLines((prevLines) => {
      const newLines = [...prevLines];
      newLines[index] = { ...newLines[index], [field]: value };
      return newLines;
    });
  };

  const handleAmountChange = (
    index: number,
    field: "debit" | "credit",
    rawValue: string
  ) => {
    updateLine(index, field, rawValue);
  };

  const handleAmountBlur = (
    index: number,
    field: "debit" | "credit",
    rawValue: string
  ) => {
    const formatted = formatAmountInput(rawValue);
    updateLine(index, field, formatted);
  };

  const getTotalDebits = () => {
    return lines.reduce((sum, line) => sum + parseAmount(line.debit), 0);
  };

  const getTotalCredits = () => {
    return lines.reduce((sum, line) => sum + parseAmount(line.credit), 0);
  };

  const getBalance = () => {
    return getTotalDebits() - getTotalCredits();
  };

  const isBalanced = () => {
    return Math.abs(getBalance()) < 0.01;
  };

  const handleSave = async () => {
    if (!description) {
      setError("Description is required");
      return;
    }

    if (lines.length < 2) {
      setError("At least 2 lines are required");
      return;
    }

    if (lines.some((line) => !line.accountId)) {
      setError("All lines must have an account selected");
      return;
    }

    if (!isBalanced()) {
      setError("Debits and credits must balance");
      return;
    }

    // Normalize debit/credit to numbers before saving
    const normalizedLines = lines.map((line) => ({
      ...line,
      debit: parseAmount(line.debit),
      credit: parseAmount(line.credit),
    }));

    setSaving(true);
    setError(null);

    try {
      const response = await fetch(`${API_BASE}/journal-entries/${entry.id}`, {
        method: "PUT",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          transactionDate,
          referenceNumber,
          description,
          department,
          projectCode,
          lines: normalizedLines,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to update journal entry");
      }

      onSuccess();
    } catch (err: any) {
      setError(err.message || "Failed to update journal entry");
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-6xl w-full max-h-[90vh] overflow-hidden flex flex-col">
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
          <h3 className="text-xl font-bold text-gray-900">
            Edit Journal Entry
          </h3>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {error && (
            <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-2 gap-4 mb-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Date *
              </label>
              <input
                type="date"
                value={transactionDate}
                onChange={(e) => setTransactionDate(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Reference Number *
              </label>
              <input
                type="text"
                value={referenceNumber}
                onChange={(e) => setReferenceNumber(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Description *
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Department
              </label>
              <input
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Project Code
              </label>
              <input
                type="text"
                value={projectCode}
                onChange={(e) => setProjectCode(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="mb-4">
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-lg font-semibold text-gray-900">
                Journal Lines
              </h4>
              <button
                onClick={addLine}
                className="px-3 py-1 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm flex items-center"
              >
                <Plus className="h-4 w-4 mr-1" /> Add Line
              </button>
            </div>

            <div className="border border-gray-200 rounded-lg overflow-hidden">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                      Account
                    </th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                      Entity
                    </th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                      Description
                    </th>
                    <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 uppercase">
                      Debit
                    </th>
                    <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 uppercase">
                      Credit
                    </th>
                    <th className="px-3 py-2 text-center text-xs font-medium text-gray-500 uppercase">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {lines.map((line, index) => (
                    <tr key={index}>
                      <td className="px-3 py-2">
                        <AccountSelector
                          accounts={accounts}
                          value={line.accountId}
                          onChange={(accountId) =>
                            updateLine(index, "accountId", accountId)
                          }
                          placeholder="Type to search accounts..."
                        />
                      </td>
                      <td className="px-3 py-2">
                        <EntitySelector
                          entities={entities}
                          value={line.entityId}
                          onChange={(entityId) =>
                            updateLine(index, "entityId", entityId)
                          }
                          placeholder="Select entity..."
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          value={line.description}
                          onChange={(e) =>
                            updateLine(index, "description", e.target.value)
                          }
                          className="w-full px-2 py-1 border border-gray-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                          placeholder="Line description"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          inputMode="decimal"
                          value={(line.debit as string) ?? ""}
                          onChange={(e) =>
                            handleAmountChange(index, "debit", e.target.value)
                          }
                          onBlur={(e) =>
                            handleAmountBlur(index, "debit", e.target.value)
                          }
                          className="w-full px-2 py-1 border border-gray-300 rounded text-sm text-right focus:outline-none focus:ring-2 focus:ring-blue-500"
                          placeholder="0.00"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          inputMode="decimal"
                          value={(line.credit as string) ?? ""}
                          onChange={(e) =>
                            handleAmountChange(index, "credit", e.target.value)
                          }
                          onBlur={(e) =>
                            handleAmountBlur(index, "credit", e.target.value)
                          }
                          className="w-full px-2 py-1 border border-gray-300 rounded text-sm text-right focus:outline-none focus:ring-2 focus:ring-blue-500"
                          placeholder="0.00"
                        />
                      </td>
                      <td className="px-3 py-2 text-center">
                        <button
                          onClick={() => removeLine(index)}
                          className="text-red-600 hover:text-red-900"
                          title="Remove line"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-gray-50">
                  <tr>
                    <td
                      colSpan={3}
                      className="px-3 py-2 text-right font-semibold"
                    >
                      Totals:
                    </td>
                    <td className="px-3 py-2 text-right font-semibold">
                      {formatCurrency(getTotalDebits(), companyCurrency)}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold">
                      {formatCurrency(getTotalCredits(), companyCurrency)}
                    </td>
                    <td className="px-3 py-2"></td>
                  </tr>
                  <tr>
                    <td
                      colSpan={3}
                      className="px-3 py-2 text-right font-semibold"
                    >
                      Balance:
                    </td>
                    <td
                      colSpan={3}
                      className={`px-3 py-2 text-right font-semibold ${
                        isBalanced() ? "text-green-600" : "text-red-600"
                      }`}
                    >
                      {formatCurrency(Math.abs(getBalance()), companyCurrency)}
                      {isBalanced() ? " (Balanced)" : " (Must be 0)"}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* Attachments */}
          <div className="mt-6">
            <AttachmentManager
              journalEntryId={entry.id}
              attachments={attachments}
              onAttachmentsChange={setAttachments}
              readOnly={false}
              isDraft={true}
            />
          </div>
        </div>

        <div className="px-6 py-4 border-t border-gray-200 flex justify-end space-x-3">
          <button
            onClick={onClose}
            className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
            disabled={saving}
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving || !isBalanced()}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {saving ? "Saving..." : "Update Entry"}
          </button>
        </div>
      </div>
    </div>
  );
};
