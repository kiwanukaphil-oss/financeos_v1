// FILE: packages/frontend/src/components/gl/journal-entries/modals/ReverseEntryModal.tsx
// Modal for reversing posted journal entries

import React, { useState } from "react";
import { X, RotateCcw } from "lucide-react";
import { formatCurrency } from "../../../../utils/currencyUtils";
import { formatDate } from "../../../../utils/dateUtils";
import { JournalEntry } from "../types";
import { API_BASE } from "../utils";

interface ReverseEntryModalProps {
  entry: JournalEntry;
  companyId: string;
  companyCurrency: string;
  onClose: () => void;
  onSuccess: () => void;
}

export const ReverseEntryModal: React.FC<ReverseEntryModalProps> = ({
  entry,
  companyId,
  companyCurrency,
  onClose,
  onSuccess,
}) => {
  const [reversalDate, setReversalDate] = useState(
    new Date().toISOString().split("T")[0]
  );
  const [description, setDescription] = useState("");
  const [reversing, setReversing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleReverse = async () => {
    setReversing(true);
    setError(null);

    try {
      const response = await fetch(
        `${API_BASE}/journal-entries/${entry.id}/reverse`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            reversalDate,
            description: description || undefined // Only send if provided
          }),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to reverse entry");
      }

      onSuccess();
    } catch (err: any) {
      setError(err.message || "Failed to reverse journal entry");
      setReversing(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full">
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
          <h3 className="text-xl font-bold text-gray-900">
            Reverse Journal Entry
          </h3>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600"
          >
            <X className="h-6 w-4" />
          </button>
        </div>

        <div className="p-6">
          {error && (
            <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
              {error}
            </div>
          )}

          <div className="mb-4 p-4 bg-purple-50 border border-purple-200 rounded-lg">
            <p className="text-sm text-purple-900 mb-2">
              <strong>Note:</strong> This will create a reversal entry with all
              debits and credits flipped.
            </p>
            <p className="text-sm text-purple-700">
              Both the original and reversal entries will remain in the system
              for audit trail.
            </p>
          </div>

          <div className="mb-4 p-4 bg-gray-50 rounded-lg">
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <span className="font-medium">Original Reference:</span>{" "}
                {entry.referenceNumber}
              </div>
              <div>
                <span className="font-medium">Original Date:</span>{" "}
                {formatDate(entry.transactionDate)}
              </div>
              <div className="col-span-2">
                <span className="font-medium">Description:</span>{" "}
                {entry.description}
              </div>
              <div>
                <span className="font-medium">Amount:</span>{" "}
                {formatCurrency(entry.totalAmountFunctional, companyCurrency)}
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Reversal Date *
              </label>
              <input
                type="date"
                value={reversalDate}
                onChange={(e) => setReversalDate(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <p className="mt-1 text-xs text-gray-500">
                The reversal entry will be dated on this date
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Custom Description (Optional)
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={`Reversal of ${entry.description}`}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <p className="mt-1 text-xs text-gray-500">
                Leave blank to use default: "Reversal of {entry.description}"
              </p>
            </div>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-gray-200 flex justify-end space-x-3">
          <button
            onClick={onClose}
            className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
            disabled={reversing}
          >
            Cancel
          </button>
          <button
            onClick={handleReverse}
            disabled={reversing}
            className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center"
          >
            {reversing ? (
              "Reversing..."
            ) : (
              <>
                <RotateCcw className="h-4 w-4 mr-2" />
                Create Reversal
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
