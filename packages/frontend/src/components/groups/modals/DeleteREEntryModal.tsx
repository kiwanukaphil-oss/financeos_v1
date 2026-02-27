import React, { useState } from "react";
import { X, AlertTriangle } from "lucide-react";
import { API_URL, getAuthHeaders } from "../../../services/api";

interface DeleteREEntryModalProps {
  isOpen: boolean;
  onClose: () => void;
  entry: {
    id: string;
    period: string;
    description: string;
    debit: number;
    credit: number;
    runningBalance: number;
  };
  consolidationCurrency: string;
  onSuccess: () => void;
  apiBase?: string;
}

export const DeleteREEntryModal: React.FC<DeleteREEntryModalProps> = ({
  isOpen,
  onClose,
  entry,
  consolidationCurrency,
  onSuccess,
  apiBase = 'group-ledger',
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleDelete = async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch(
        `${API_URL}/api/${apiBase}/re/entry/${entry.id}`,
        {
          method: "DELETE",
          headers: getAuthHeaders(),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to delete entry");
      }

      // Success
      onSuccess();
      onClose();
    } catch (err: any) {
      console.error("Error deleting entry:", err);
      setError(err.message || "Failed to delete entry");
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-gray-500 bg-opacity-75 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl max-w-md w-full mx-4">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-200">
          <div className="flex items-center">
            <AlertTriangle className="h-6 w-6 text-red-600 mr-2" />
            <h3 className="text-lg font-semibold text-gray-900">
              Delete Ledger Entry
            </h3>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-500"
            disabled={loading}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6">
          {error && (
            <div className="mb-4 rounded-md bg-red-50 p-4">
              <div className="flex">
                <AlertTriangle className="h-5 w-5 text-red-400" />
                <div className="ml-3">
                  <p className="text-sm text-red-700">{error}</p>
                </div>
              </div>
            </div>
          )}

          <div className="mb-4">
            <p className="text-sm text-gray-600">
              Are you sure you want to delete this ledger entry? This action cannot be undone, and running balances will be recalculated.
            </p>
          </div>

          {/* Entry Details */}
          <div className="bg-gray-50 rounded-lg p-4 mb-4">
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="font-medium text-gray-700">Period:</span>
                <span className="text-gray-900">{entry.period}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-medium text-gray-700">Description:</span>
                <span className="text-gray-900">{entry.description}</span>
              </div>
              {entry.debit > 0 && (
                <div className="flex justify-between">
                  <span className="font-medium text-gray-700">Debit:</span>
                  <span className="text-red-600 font-mono">
                    {entry.debit.toFixed(2)} {consolidationCurrency}
                  </span>
                </div>
              )}
              {entry.credit > 0 && (
                <div className="flex justify-between">
                  <span className="font-medium text-gray-700">Credit:</span>
                  <span className="text-green-600 font-mono">
                    {entry.credit.toFixed(2)} {consolidationCurrency}
                  </span>
                </div>
              )}
              <div className="flex justify-between pt-2 border-t border-gray-200">
                <span className="font-medium text-gray-700">Running Balance:</span>
                <span className="text-gray-900 font-mono font-semibold">
                  {entry.runningBalance.toFixed(2)} {consolidationCurrency}
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-md bg-yellow-50 p-4 border border-yellow-200">
            <p className="text-sm text-yellow-800">
              <strong>Warning:</strong> Deleting this entry will automatically recalculate all subsequent running balances.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-200 flex justify-end gap-3">
          <button
            onClick={onClose}
            disabled={loading}
            className="px-4 py-2 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={handleDelete}
            disabled={loading}
            className="px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-red-600 hover:bg-red-700 disabled:bg-gray-400"
          >
            {loading ? "Deleting..." : "Delete Entry"}
          </button>
        </div>
      </div>
    </div>
  );
};
