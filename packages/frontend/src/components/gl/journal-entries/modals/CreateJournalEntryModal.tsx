// FILE: packages/frontend/src/components/gl/journal-entries/modals/CreateJournalEntryModal.tsx
// Modal for creating new journal entries

import React, { useState, useEffect } from "react";
import { X, Plus, Trash2, Check } from "lucide-react";
import { API_URL, getAuthHeaders } from "../../../../services/api";
import { formatCurrency } from "../../../../utils/currencyUtils";
import { Account, JournalLine } from "../types";
import { EXPENSE_FUNCTION_OPTIONS, useDimensionValues } from "../../../../hooks/useDimensions";
import { API_BASE, parseAmount, formatAmountInput } from "../utils";
import { AccountSelector } from "../components/AccountSelector";
import { EntitySelector } from "../components/EntitySelector";
import { AttachmentManager } from "../components/AttachmentManager";

interface CreateJournalEntryModalProps {
  companyId: string;
  accounts: Account[];
  companyCurrency: string;
  onClose: () => void;
  onSuccess: () => void;
  entities?: Array<{ id: string; entityCode: string; entityName: string; entityType: string }>;
}

export const CreateJournalEntryModal: React.FC<
  CreateJournalEntryModalProps
> = ({ companyId, accounts, companyCurrency, onClose, onSuccess, entities = [] }) => {
  const [transactionDate, setTransactionDate] = useState(
    new Date().toISOString().split("T")[0]
  );
  const [referenceNumber, setReferenceNumber] = useState("");
  const [autoGenerateRef, setAutoGenerateRef] = useState(true);
  const [suggestedRefNumber, setSuggestedRefNumber] = useState("");
  const [description, setDescription] = useState("");
  const [department, setDepartment] = useState("");
  const [projectCode, setProjectCode] = useState("");
  const [lines, setLines] = useState<JournalLine[]>([
    { accountId: "", description: "", debit: "", credit: "" },
    { accountId: "", description: "", debit: "", credit: "" },
  ]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdEntryId, setCreatedEntryId] = useState<string | null>(null);
  const [attachments, setAttachments] = useState<any[]>([]);

  // Fetch revenue type dimension values for this company
  const { values: revenueTypeValues } = useDimensionValues(companyId, "revenueType");

  // Look up account details for a line
  const getAccountForLine = (line: JournalLine): Account | undefined => {
    return accounts.find((a) => a.id === line.accountId);
  };

  // Fetch next reference number when date changes or on mount
  useEffect(() => {
    if (autoGenerateRef) {
      fetchNextReferenceNumber();
    }
  }, [transactionDate, autoGenerateRef]);

  const fetchNextReferenceNumber = async () => {
    try {
      const response = await fetch(
        `${API_BASE}/journal-entries/next-number?companyId=${companyId}&date=${transactionDate}`,
        {
          headers: getAuthHeaders(),
        }
      );
      if (response.ok) {
        const data = await response.json();
        setSuggestedRefNumber(data.nextNumber);
        if (autoGenerateRef) {
          setReferenceNumber(data.nextNumber);
        }
      }
    } catch (error) {
      console.error("Error fetching next reference number:", error);
    }
  };

  const addLine = () => {
    setLines([
      ...lines,
      { accountId: "", description: "", debit: 0, credit: 0 },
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
    const newLines = [...lines];
    newLines[index] = { ...newLines[index], [field]: value };

    // Auto-populate dimension defaults when account is selected
    if (field === "accountId" && value) {
      const account = accounts.find((a) => a.id === value);
      if (account) {
        if (account.accountType === "Expense" && account.defaultExpenseFunction) {
          newLines[index].expenseFunction = account.defaultExpenseFunction;
        } else {
          newLines[index].expenseFunction = undefined;
        }
        if (account.accountType === "Revenue" && account.defaultRevenueType) {
          newLines[index].revenueType = account.defaultRevenueType;
        } else {
          newLines[index].revenueType = undefined;
        }
      }
    }

    setLines(newLines);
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

  const handleSave = async (status: "DRAFT" | "POSTED") => {
    // Validation
    if (!description) {
      setError("Description is required");
      return;
    }

    if (lines.length < 2) {
      setError("At least 2 lines are required");
      return;
    }

    if (!isBalanced()) {
      setError(
        `Journal entry is out of balance by ${Math.abs(getBalance()).toFixed(
          2
        )}`
      );
      return;
    }

    // Check all lines have accounts
    if (lines.some((line) => !line.accountId)) {
      setError("All lines must have an account selected");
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
      const response = await fetch(`${API_BASE}/journal-entries`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          companyId,
          transactionDate,
          referenceNumber,
          description,
          department,
          projectCode,
          lines: normalizedLines,
          status,
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || "Failed to create journal entry");
      }

      const data = await response.json();
      setCreatedEntryId(data.entry.id);

      // If DRAFT, allow user to add attachments before closing
      if (status === "DRAFT") {
        alert("Journal entry saved as draft. You can now add attachments.");
      } else {
        alert("Journal entry posted successfully");
        onSuccess();
      }
    } catch (error: any) {
      setError(error.message || "Failed to create journal entry");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-6xl w-full max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
          <h3 className="text-xl font-bold text-gray-900">
            New Journal Entry
          </h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X className="h-6 w-6" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {error && (
            <div className="mb-4 bg-red-50 border border-red-200 rounded-lg p-4">
              <p className="text-red-800">{error}</p>
            </div>
          )}

          {/* Header Fields */}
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
                Reference Number
              </label>
              <div className="flex items-center space-x-2">
                <input
                  type="text"
                  value={referenceNumber}
                  onChange={(e) => {
                    setReferenceNumber(e.target.value);
                    setAutoGenerateRef(false);
                  }}
                  placeholder={suggestedRefNumber || "Auto-generated"}
                  disabled={autoGenerateRef}
                  className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50 disabled:text-gray-500"
                />
                <button
                  onClick={() => {
                    setAutoGenerateRef(!autoGenerateRef);
                    if (!autoGenerateRef && suggestedRefNumber) {
                      setReferenceNumber(suggestedRefNumber);
                    }
                  }}
                  className="px-3 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50"
                  title={autoGenerateRef ? "Enter manually" : "Auto-generate"}
                >
                  {autoGenerateRef ? "Manual" : "Auto"}
                </button>
              </div>
              {autoGenerateRef && suggestedRefNumber && (
                <p className="mt-1 text-xs text-gray-500">
                  Next number: {suggestedRefNumber}
                </p>
              )}
            </div>

            <div className="col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Description *
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Enter journal entry description"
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

          {/* Line Items */}
          <div className="mb-6">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-lg font-semibold text-gray-900">
                Line Items
              </h4>
              <button
                onClick={addLine}
                className="flex items-center px-3 py-1 text-sm bg-blue-600 text-white rounded hover:bg-blue-700"
              >
                <Plus className="h-4 w-4 mr-1" />
                Add Line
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
                  {lines.map((line, index) => {
                    const lineAccount = getAccountForLine(line);
                    const isExpense = lineAccount?.accountType === "Expense";
                    const isRevenue = lineAccount?.accountType === "Revenue";
                    const showDimensions = isExpense || isRevenue;

                    return (
                      <React.Fragment key={index}>
                        <tr>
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
                              value={line.debit as string}
                              onChange={(e) => {
                                const formatted = formatAmountInput(e.target.value);
                                updateLine(index, "debit", formatted);
                              }}
                              className="w-full px-2 py-1 border border-gray-300 rounded text-sm text-right focus:outline-none focus:ring-2 focus:ring-blue-500"
                              placeholder="0.00"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={line.credit as string}
                              onChange={(e) => {
                                const formatted = formatAmountInput(e.target.value);
                                updateLine(index, "credit", formatted);
                              }}
                              className="w-full px-2 py-1 border border-gray-300 rounded text-sm text-right focus:outline-none focus:ring-2 focus:ring-blue-500"
                              placeholder="0.00"
                            />
                          </td>
                          <td className="px-3 py-2 text-center">
                            <button
                              onClick={() => removeLine(index)}
                              disabled={lines.length <= 2}
                              className="text-red-600 hover:text-red-800 disabled:opacity-30 disabled:cursor-not-allowed"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                        {showDimensions && (
                          <tr className="bg-gray-50">
                            <td colSpan={6} className="px-3 py-1.5">
                              <div className="flex items-center gap-3 pl-2">
                                {isExpense && (
                                  <div className="flex items-center gap-1.5">
                                    <label className="text-xs font-medium text-gray-500 whitespace-nowrap">
                                      Expense Function:
                                    </label>
                                    <select
                                      value={line.expenseFunction || ""}
                                      onChange={(e) =>
                                        updateLine(index, "expenseFunction", e.target.value || undefined)
                                      }
                                      className="px-2 py-0.5 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-blue-500 bg-white"
                                    >
                                      <option value="">-- Select --</option>
                                      {EXPENSE_FUNCTION_OPTIONS.map((opt) => (
                                        <option key={opt.value} value={opt.value}>
                                          {opt.label}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                )}
                                {isRevenue && (
                                  <div className="flex items-center gap-1.5">
                                    <label className="text-xs font-medium text-gray-500 whitespace-nowrap">
                                      Revenue Type:
                                    </label>
                                    <select
                                      value={line.revenueType || ""}
                                      onChange={(e) =>
                                        updateLine(index, "revenueType", e.target.value || undefined)
                                      }
                                      className="px-2 py-0.5 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-blue-500 bg-white"
                                    >
                                      <option value="">-- Select --</option>
                                      {revenueTypeValues
                                        .filter((v) => v.isActive)
                                        .map((v) => (
                                          <option key={v.id} value={v.value}>
                                            {v.value}
                                          </option>
                                        ))}
                                    </select>
                                  </div>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
                <tfoot className="bg-gray-50">
                  <tr>
                    <td colSpan={4} className="px-3 py-2 text-right font-semibold">
                      Totals:
                    </td>
                    <td className="px-3 py-2 text-right font-semibold">
                      {formatCurrency(getTotalDebits(), companyCurrency)}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold">
                      {formatCurrency(getTotalCredits(), companyCurrency)}
                    </td>
                    <td className="px-3 py-2 text-center">
                      {isBalanced() ? (
                        <Check className="h-5 w-5 text-green-600 mx-auto" />
                      ) : (
                        <X className="h-5 w-5 text-red-600 mx-auto" />
                      )}
                    </td>
                  </tr>
                  <tr>
                    <td colSpan={4} className="px-3 py-2 text-right">
                      Balance:
                    </td>
                    <td
                      colSpan={3}
                      className={`px-3 py-2 text-right font-semibold ${
                        isBalanced() ? "text-green-600" : "text-red-600"
                      }`}
                    >
                      {formatCurrency(Math.abs(getBalance()), companyCurrency)}
                      {!isBalanced() && (
                        <span className="ml-2 text-sm">
                          ({getBalance() > 0 ? "Debit heavy" : "Credit heavy"})
                        </span>
                      )}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* Attachments - Only show after entry is created */}
          {createdEntryId && (
            <div className="mt-6">
              <AttachmentManager
                journalEntryId={createdEntryId}
                attachments={attachments}
                onAttachmentsChange={setAttachments}
                readOnly={false}
                isDraft={true}
              />
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-200 flex items-center justify-end space-x-3">
          <button
            onClick={onClose}
            disabled={saving}
            className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={() => handleSave("DRAFT")}
            disabled={saving}
            className="px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save as Draft"}
          </button>
          <button
            onClick={() => handleSave("POSTED")}
            disabled={saving || !isBalanced()}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
          >
            {saving ? "Posting..." : "Post Entry"}
          </button>
        </div>
      </div>
    </div>
  );
};
