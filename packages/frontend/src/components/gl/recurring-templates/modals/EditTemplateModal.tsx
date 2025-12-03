// FILE: packages/frontend/src/components/gl/recurring-templates/modals/EditTemplateModal.tsx
// Modal for editing recurring journal entry templates

import React, { useState } from "react";
import { X, Plus, Trash2, AlertCircle } from "lucide-react";
import { formatCurrency } from "../../../../utils/currencyUtils";
import { RecurringFrequency, FREQUENCY_OPTIONS, RecurringTemplate, TemplateLine } from "../types";
import { parseAmount, formatAmountInput, formatAmountForEdit } from "../../../gl/journal-entries/utils";
import { AccountSelector } from "../../journal-entries/components/AccountSelector";

interface Account {
  id: string;
  accountCode: string;
  accountName: string;
  accountType: string;
  normalBalance: string;
}

interface EditTemplateModalProps {
  template: RecurringTemplate;
  accounts: Account[];
  companyCurrency: string;
  onClose: () => void;
  onSuccess: () => void;
}

const API_BASE = "http://localhost:3001/api";

export const EditTemplateModal: React.FC<EditTemplateModalProps> = ({
  template,
  accounts,
  companyCurrency,
  onClose,
  onSuccess,
}) => {
  const [templateName, setTemplateName] = useState(template.templateName);
  const [description, setDescription] = useState(template.description || "");
  const [frequency, setFrequency] = useState<RecurringFrequency>(template.frequency);
  const [startDate, setStartDate] = useState(
    template.startDate.split("T")[0]
  );
  const [endDate, setEndDate] = useState(
    template.endDate ? template.endDate.split("T")[0] : ""
  );
  const [referencePrefix, setReferencePrefix] = useState(template.referencePrefix);
  const [templateDescription, setTemplateDescription] = useState(
    template.templateDescription
  );
  const [department, setDepartment] = useState(template.department || "");
  const [projectCode, setProjectCode] = useState(template.projectCode || "");
  const [lines, setLines] = useState<TemplateLine[]>(
    template.templateLines.map((line) => ({
      accountId: line.accountId,
      description: line.description,
      debit: formatAmountForEdit(line.debit),
      credit: formatAmountForEdit(line.credit),
    }))
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const addLine = () => {
    setLines([...lines, { accountId: "", description: "", debit: "", credit: "" }]);
  };

  const removeLine = (index: number) => {
    if (lines.length <= 2) {
      alert("Minimum 2 lines required");
      return;
    }
    setLines(lines.filter((_, i) => i !== index));
  };

  const updateLine = (index: number, field: string, value: any) => {
    const newLines = [...lines];
    (newLines[index] as any)[field] = value;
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

  const handleSave = async () => {
    // Validation
    if (!templateName) {
      setError("Template name is required");
      return;
    }

    if (!referencePrefix) {
      setError("Reference prefix is required");
      return;
    }

    if (!templateDescription) {
      setError("Template description is required");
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

    // Normalize lines to numbers before saving
    const normalizedLines = lines.map((line) => ({
      accountId: line.accountId,
      description: line.description,
      debit: parseAmount(line.debit),
      credit: parseAmount(line.credit),
    }));

    setSaving(true);
    setError(null);

    try {
      const response = await fetch(`${API_BASE}/recurring-templates/${template.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          templateName,
          description: description || undefined,
          frequency,
          startDate,
          endDate: endDate || undefined,
          referencePrefix,
          templateDescription,
          department: department || undefined,
          projectCode: projectCode || undefined,
          templateLines: normalizedLines,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to update template");
      }

      alert("Template updated successfully. Changes will apply to future entries.");
      onSuccess();
    } catch (err: any) {
      setError(err.message || "Failed to update template");
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-6xl w-full max-h-[90vh] overflow-hidden flex flex-col">
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
          <h3 className="text-xl font-bold text-gray-900">Edit Recurring Template</h3>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {/* Warning */}
          <div className="mb-4 p-4 bg-yellow-50 border border-yellow-200 rounded-lg flex items-start">
            <AlertCircle className="h-5 w-5 text-yellow-600 mr-3 mt-0.5" />
            <div className="text-sm text-yellow-800">
              <p className="font-medium">Changes affect future entries only</p>
              <p className="mt-1">
                Previously generated entries will not be modified. Only new entries
                created after this update will use the new template.
              </p>
            </div>
          </div>

          {error && (
            <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
              {error}
            </div>
          )}

          {/* Same form fields as CreateTemplateModal */}
          <div className="mb-6">
            <h4 className="text-lg font-semibold text-gray-900 mb-4">
              Template Information
            </h4>
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Template Name *
                </label>
                <input
                  type="text"
                  value={templateName}
                  onChange={(e) => setTemplateName(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Template Notes (Optional)
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          </div>

          <div className="mb-6">
            <h4 className="text-lg font-semibold text-gray-900 mb-4">Schedule</h4>
            <div className="grid grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Frequency *
                </label>
                <select
                  value={frequency}
                  onChange={(e) => setFrequency(e.target.value as RecurringFrequency)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {FREQUENCY_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Start Date *
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  End Date (Optional)
                </label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          </div>

          <div className="mb-6">
            <h4 className="text-lg font-semibold text-gray-900 mb-4">
              Generated Entry Details
            </h4>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Reference Prefix *
                </label>
                <input
                  type="text"
                  value={referencePrefix}
                  onChange={(e) => setReferencePrefix(e.target.value.toUpperCase())}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  maxLength={10}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Description *
                </label>
                <input
                  type="text"
                  value={templateDescription}
                  onChange={(e) => setTemplateDescription(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Department (Optional)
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
                  Project Code (Optional)
                </label>
                <input
                  type="text"
                  value={projectCode}
                  onChange={(e) => setProjectCode(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          </div>

          <div className="mb-4">
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-lg font-semibold text-gray-900">Template Lines</h4>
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
                        <input
                          type="text"
                          value={line.description}
                          onChange={(e) =>
                            updateLine(index, "description", e.target.value)
                          }
                          className="w-full px-2 py-1 border border-gray-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          value={line.debit as string}
                          onChange={(e) => {
                            const formatted = formatAmountInput(e.target.value);
                            if (formatted === null) return;
                            updateLine(index, "debit", formatted);
                          }}
                          className="w-full px-2 py-1 border border-gray-300 rounded text-sm text-right focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          value={line.credit as string}
                          onChange={(e) => {
                            const formatted = formatAmountInput(e.target.value);
                            if (formatted === null) return;
                            updateLine(index, "credit", formatted);
                          }}
                          className="w-full px-2 py-1 border border-gray-300 rounded text-sm text-right focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </td>
                      <td className="px-3 py-2 text-center">
                        <button
                          onClick={() => removeLine(index)}
                          className="text-red-600 hover:text-red-900"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-gray-50">
                  <tr>
                    <td colSpan={2} className="px-3 py-2 text-right font-semibold">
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
                    <td colSpan={2} className="px-3 py-2 text-right font-semibold">
                      Balance:
                    </td>
                    <td
                      colSpan={3}
                      className={`px-3 py-2 text-right font-semibold ${
                        isBalanced() ? "text-green-600" : "text-red-600"
                      }`}
                    >
                      {formatCurrency(Math.abs(getBalance()), companyCurrency)}
                      {isBalanced() ? " ✓" : " ✗ (Must be 0)"}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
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
            {saving ? "Saving..." : "Update Template"}
          </button>
        </div>
      </div>
    </div>
  );
};
