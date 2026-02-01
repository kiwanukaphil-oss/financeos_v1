// FILE: packages/frontend/src/components/gl/journal-entries/components/BulkJETemplateSelector.tsx
// Template selector for bulk journal entry creation with row generation

import React, { useState } from "react";
import { Calendar, Hash, Wand2 } from "lucide-react";
import { BulkJournalEntryRow } from "../types";
import { DimensionSelector } from "../../../common/DimensionSelector";

interface QuickTemplate {
  id: string;
  name: string;
  descriptionPattern: string;
  defaultDepartment?: string;
  defaultProjectCode?: string;
}

const QUICK_TEMPLATES: QuickTemplate[] = [
  {
    id: "monthly-interest",
    name: "Monthly Interest",
    descriptionPattern: "Interest expense for {MONTH} {YEAR}",
  },
  {
    id: "monthly-depreciation",
    name: "Monthly Depreciation",
    descriptionPattern: "Depreciation for {MONTH} {YEAR}",
  },
  {
    id: "monthly-rent",
    name: "Monthly Rent",
    descriptionPattern: "Rent expense for {MONTH} {YEAR}",
  },
  {
    id: "monthly-utilities",
    name: "Monthly Utilities",
    descriptionPattern: "Utilities expense for {MONTH} {YEAR}",
  },
  {
    id: "custom",
    name: "Custom",
    descriptionPattern: "",
  },
];

interface BulkJETemplateSelectorProps {
  companyId: string;
  onGenerateRows: (rows: BulkJournalEntryRow[]) => void;
}

export const BulkJETemplateSelector: React.FC<BulkJETemplateSelectorProps> = ({
  companyId,
  onGenerateRows,
}) => {
  const [selectedTemplate, setSelectedTemplate] = useState<string>("");
  const [showGenerateDialog, setShowGenerateDialog] = useState(false);
  const [startDate, setStartDate] = useState(new Date().toISOString().split("T")[0]);
  const [monthCount, setMonthCount] = useState(12);
  const [customDescription, setCustomDescription] = useState("");
  const [expenseFunction, setExpenseFunction] = useState("");

  const template = QUICK_TEMPLATES.find((t) => t.id === selectedTemplate);

  const formatDescription = (pattern: string, date: Date): string => {
    const monthNames = [
      "January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December"
    ];

    const month = monthNames[date.getMonth()];
    const year = date.getFullYear();

    // If pattern doesn't contain {MONTH} or {YEAR}, auto-append "for {MONTH} {YEAR}"
    let finalPattern = pattern;
    if (!pattern.includes("{MONTH}") && !pattern.includes("{YEAR}")) {
      finalPattern = `${pattern} for {MONTH} {YEAR}`;
    }

    return finalPattern
      .replace("{MONTH}", month)
      .replace("{YEAR}", year.toString());
  };

  const addMonths = (date: Date, months: number): Date => {
    // Normalize to 1st of month to avoid date overflow issues
    const result = new Date(date.getFullYear(), date.getMonth(), 1);
    result.setMonth(result.getMonth() + months);
    return result;
  };

  const getMonthEndDate = (year: number, month: number): Date => {
    // month is 0-indexed (0 = January)
    return new Date(year, month + 1, 0);
  };

  const formatLocalDate = (date: Date): string => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const handleGenerateRows = () => {
    // Use custom description if provided, otherwise use template pattern
    const descriptionPattern = customDescription.trim() || template?.descriptionPattern || "";

    if (!descriptionPattern) {
      alert("Please enter a description or select a template");
      return;
    }

    const rows: BulkJournalEntryRow[] = [];
    const start = new Date(startDate);

    for (let i = 0; i < monthCount; i++) {
      const entryDate = addMonths(start, i);
      // Use last day of the month for the entry date
      const monthEnd = getMonthEndDate(entryDate.getFullYear(), entryDate.getMonth());

      rows.push({
        rowId: `row-${Date.now()}-${i}`,
        date: formatLocalDate(monthEnd),
        description: formatDescription(descriptionPattern, entryDate),
        amount: "",
        department: template?.defaultDepartment || "",
        projectCode: template?.defaultProjectCode || "",
        expenseFunction: expenseFunction.trim() || "",
        revenueType: "",
        entityId: "",
        isValid: false,
        validationErrors: [],
      });
    }

    onGenerateRows(rows);
    setShowGenerateDialog(false);
    // Reset custom fields
    setCustomDescription("");
    setExpenseFunction("");
  };

  return (
    <div className="bg-green-50 border border-green-200 rounded-lg p-4 space-y-4">
      <div className="flex items-center gap-2">
        <Wand2 className="w-5 h-5 text-green-600" />
        <h3 className="text-sm font-semibold text-green-900">Quick Start Template</h3>
      </div>

      <p className="text-xs text-green-700">
        Use a template to automatically generate multiple entries with pre-filled dates and descriptions.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Template Selection */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Template Type
          </label>
          <select
            value={selectedTemplate}
            onChange={(e) => setSelectedTemplate(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500"
          >
            <option value="">-- Select Template --</option>
            {QUICK_TEMPLATES.map((tmpl) => (
              <option key={tmpl.id} value={tmpl.id}>
                {tmpl.name}
              </option>
            ))}
          </select>
        </div>

        {/* Generate Button */}
        <div className="flex items-end">
          <button
            onClick={() => setShowGenerateDialog(true)}
            disabled={!selectedTemplate}
            className="w-full px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            <Calendar className="w-4 h-4" />
            Generate Rows
          </button>
        </div>
      </div>

      {/* Template Preview */}
      {template && template.descriptionPattern && (
        <div className="text-xs text-gray-600 bg-white p-2 rounded border border-green-100">
          <span className="font-medium">Description Pattern:</span> {template.descriptionPattern}
          <div className="mt-1 text-gray-500">
            Example: {formatDescription(template.descriptionPattern, new Date())}
          </div>
        </div>
      )}

      {/* Generate Dialog */}
      {showGenerateDialog && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl p-6 max-w-md w-full mx-4">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">
              Generate Rows
            </h3>

            <div className="space-y-4">
              {/* Custom Description (optional) */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Custom Description (Optional)
                </label>
                <input
                  type="text"
                  value={customDescription}
                  onChange={(e) => setCustomDescription(e.target.value)}
                  placeholder="e.g., Electricity expense"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
                />
                <p className="text-xs text-gray-500 mt-1">
                  Will auto-add "for {"{MONTH}"} {"{YEAR}"}" if not included
                </p>
              </div>

              {/* Expense Function (optional) */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Expense Function (Optional)
                </label>
                <DimensionSelector
                  companyId={companyId}
                  dimension="expenseFunction"
                  value={expenseFunction}
                  onChange={setExpenseFunction}
                  allowCreate={false}
                />
                <p className="text-xs text-gray-500 mt-1">
                  Will be applied to all generated rows
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Start Date
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
                />
                <p className="text-xs text-gray-500 mt-1">
                  First entry will be for this month
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Number of Months
                </label>
                <input
                  type="number"
                  min="1"
                  max="100"
                  value={monthCount}
                  onChange={(e) => setMonthCount(parseInt(e.target.value) || 1)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
                />
                <p className="text-xs text-gray-500 mt-1">
                  Generate entries for the next {monthCount} months
                </p>
              </div>

              <div className="bg-green-50 border border-green-200 rounded p-3">
                <p className="text-sm text-green-800">
                  <span className="font-medium">Preview:</span> This will generate {monthCount} rows
                  with dates from {new Date(startDate).toLocaleDateString()}
                  {monthCount > 1 && ` to ${addMonths(new Date(startDate), monthCount - 1).toLocaleDateString()}`}.
                  Each entry will be dated at the end of its month.
                </p>
                {(customDescription || expenseFunction) && (
                  <div className="mt-2 pt-2 border-t border-green-300">
                    <p className="text-xs text-green-700">
                      {customDescription && (
                        <span className="block">
                          <span className="font-medium">Description example:</span>{" "}
                          {formatDescription(customDescription, new Date(startDate))}
                        </span>
                      )}
                      {expenseFunction && (
                        <span className="block mt-1">
                          <span className="font-medium">Expense Function:</span> {expenseFunction}
                        </span>
                      )}
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="flex gap-3 mt-6">
              <button
                onClick={() => setShowGenerateDialog(false)}
                className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleGenerateRows}
                className="flex-1 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
              >
                Generate {monthCount} Rows
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
