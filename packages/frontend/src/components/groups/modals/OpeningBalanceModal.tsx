import React, { useState } from "react";
import { X, AlertCircle, Info } from "lucide-react";
import { API_URL, getAuthHeaders } from "../../../services/api";

interface OpeningBalanceModalProps {
  isOpen: boolean;
  onClose: () => void;
  groupId: string;
  groupName: string;
  consolidationCurrency: string;
  ledgerType: "re" | "cta";
  onSuccess: () => void;
  apiBase?: string;
}

export const OpeningBalanceModal: React.FC<OpeningBalanceModalProps> = ({
  isOpen,
  onClose,
  groupId,
  groupName,
  consolidationCurrency,
  ledgerType,
  onSuccess,
  apiBase = 'group-ledger',
}) => {
  const [period, setPeriod] = useState("");
  const [amount, setAmount] = useState("");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ledgerName = ledgerType === "re" ? "Retained Earnings" : "CTA";
  const apiPath = ledgerType === "re" ? "re" : "cta";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const numericAmount = parseFloat(amount);

      const response = await fetch(
        `${API_URL}/api/${apiBase}/${apiPath}/${groupId}/opening-balance`,
        {
          method: "POST",
          headers: {
            ...getAuthHeaders(),
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            period,
            amount: numericAmount,
            notes: notes || undefined,
            createdBy: "USER", // TODO: Get from auth context
          }),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to post opening balance");
      }

      // Success
      onSuccess();
      handleClose();
    } catch (err: any) {
      console.error("Error posting opening balance:", err);
      setError(err.message || "Failed to post opening balance");
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setPeriod("");
    setAmount("");
    setNotes("");
    setError(null);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-gray-500 bg-opacity-75 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl max-w-md w-full mx-4">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-200">
          <h3 className="text-lg font-semibold text-gray-900">
            Enter Opening {ledgerName} Balance
          </h3>
          <button
            onClick={handleClose}
            className="text-gray-400 hover:text-gray-500"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="rounded-md bg-red-50 p-4">
              <div className="flex">
                <AlertCircle className="h-5 w-5 text-red-400" />
                <div className="ml-3">
                  <p className="text-sm text-red-700">{error}</p>
                </div>
              </div>
            </div>
          )}

          {/* Info Banner */}
          <div className="rounded-md bg-blue-50 p-4">
            <div className="flex">
              <Info className="h-5 w-5 text-blue-400" />
              <div className="ml-3">
                <p className="text-sm text-blue-700">
                  Opening balance should be entered once at the start of your
                  ledger. This sets the beginning {ledgerName} balance for the
                  selected period.
                </p>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Group
            </label>
            <input
              type="text"
              value={groupName}
              disabled
              className="block w-full px-3 py-2 border border-gray-300 rounded-md bg-gray-50 text-gray-500 sm:text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Opening Period <span className="text-red-500">*</span>
            </label>
            <input
              type="month"
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              required
              className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
            />
            <p className="mt-1 text-xs text-gray-500">
              Select the period when you want to start tracking {ledgerName}
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Opening Balance ({consolidationCurrency}){" "}
              <span className="text-red-500">*</span>
            </label>
            <input
              type="number"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
              placeholder="0.00"
              className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
            />
            <p className="mt-1 text-xs text-gray-500">
              {ledgerType === "re"
                ? "Positive for credit balance (typical for RE), negative for debit balance"
                : "Positive for credit balance, negative for debit balance"}
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Notes (Optional)
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              placeholder="e.g., Opening balance as per audited financial statements"
              className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
            />
          </div>

          {/* Preview */}
          {amount && (
            <div className="bg-indigo-50 rounded-lg p-4 border border-indigo-200">
              <div className="text-sm text-gray-700 mb-2">
                This will create the first entry in your {ledgerName} ledger:
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-gray-900">
                  Opening Balance ({period})
                </span>
                <span className="font-mono font-bold text-indigo-900">
                  {parseFloat(amount).toFixed(2)} {consolidationCurrency}
                </span>
              </div>
            </div>
          )}

          {/* Footer */}
          <div className="flex justify-end gap-3 pt-4">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 bg-white hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:bg-gray-400"
            >
              {loading ? "Posting..." : "Post Opening Balance"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
