import React, { useState, useEffect } from "react";
import { X, AlertCircle, DollarSign } from "lucide-react";
import { API_URL, getAuthHeaders } from "../../../services/api";

interface ManualREEntryModalProps {
  isOpen: boolean;
  onClose: () => void;
  groupId: string;
  groupName: string;
  consolidationCurrency: string;
  onSuccess: () => void;
  apiBase?: string;
}

export const ManualREEntryModal: React.FC<ManualREEntryModalProps> = ({
  isOpen,
  onClose,
  groupId,
  groupName,
  consolidationCurrency,
  onSuccess,
  apiBase = 'group-ledger',
}) => {
  const [period, setPeriod] = useState("");
  const [entryType, setEntryType] = useState<"credit" | "debit">("credit");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [postingType, setPostingType] = useState("manual_adjustment");
  const [notes, setNotes] = useState("");
  const [currentBalance, setCurrentBalance] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && period) {
      fetchCurrentBalance();
    }
  }, [period, isOpen]);

  const fetchCurrentBalance = async () => {
    try {
      const response = await fetch(
        `${API_URL}/api/${apiBase}/re/${groupId}/balance?period=${period}`,
        { headers: getAuthHeaders() }
      );

      if (response.ok) {
        const data = await response.json();
        setCurrentBalance(data.balance);
      }
    } catch (err) {
      console.error("Error fetching balance:", err);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      // Convert amount based on entry type
      const numericAmount = parseFloat(amount);
      const signedAmount = entryType === "credit" ? numericAmount : -numericAmount;

      const response = await fetch(
        `${API_URL}/api/${apiBase}/re/${groupId}/manual-entry`,
        {
          method: "POST",
          headers: {
            ...getAuthHeaders(),
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            period,
            amount: signedAmount,
            description,
            postingType,
            notes: notes || undefined,
            createdBy: "USER", // TODO: Get from auth context
          }),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to post manual entry");
      }

      // Success
      onSuccess();
      handleClose();
    } catch (err: any) {
      console.error("Error posting manual entry:", err);
      setError(err.message || "Failed to post manual entry");
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setPeriod("");
    setEntryType("credit");
    setAmount("");
    setDescription("");
    setPostingType("manual_adjustment");
    setNotes("");
    setCurrentBalance(null);
    setError(null);
    onClose();
  };

  const getProjectedBalance = () => {
    if (currentBalance === null || !amount) return null;
    const numericAmount = parseFloat(amount);
    const signedAmount = entryType === "credit" ? numericAmount : -numericAmount;
    return currentBalance + signedAmount;
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-gray-500 bg-opacity-75 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl max-w-md w-full mx-4">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-200">
          <h3 className="text-lg font-semibold text-gray-900">
            Manual RE Entry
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
              Period <span className="text-red-500">*</span>
            </label>
            <input
              type="month"
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              required
              className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Posting Type <span className="text-red-500">*</span>
            </label>
            <select
              value={postingType}
              onChange={(e) => setPostingType(e.target.value)}
              required
              className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
            >
              <option value="manual_adjustment">Manual Adjustment</option>
              <option value="dividend">Dividend</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Entry Type <span className="text-red-500">*</span>
            </label>
            <div className="flex gap-4">
              <label className="flex items-center">
                <input
                  type="radio"
                  value="credit"
                  checked={entryType === "credit"}
                  onChange={() => setEntryType("credit")}
                  className="h-4 w-4 text-indigo-600 focus:ring-indigo-500 border-gray-300"
                />
                <span className="ml-2 text-sm text-gray-700">Credit (Increase RE)</span>
              </label>
              <label className="flex items-center">
                <input
                  type="radio"
                  value="debit"
                  checked={entryType === "debit"}
                  onChange={() => setEntryType("debit")}
                  className="h-4 w-4 text-indigo-600 focus:ring-indigo-500 border-gray-300"
                />
                <span className="ml-2 text-sm text-gray-700">Debit (Decrease RE)</span>
              </label>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Amount ({consolidationCurrency}) <span className="text-red-500">*</span>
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
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Description <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
              placeholder="e.g., Dividend declared for Q1 2024"
              className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Notes (Optional)
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              placeholder="Additional notes or explanations..."
              className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
            />
          </div>

          {/* Balance Preview */}
          {currentBalance !== null && amount && (
            <div className="bg-blue-50 rounded-lg p-4 border border-blue-200">
              <div className="flex items-center justify-between text-sm">
                <span className="text-gray-700">Current Balance:</span>
                <span className="font-mono font-semibold">
                  {currentBalance.toFixed(2)} {consolidationCurrency}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm mt-2">
                <span className="text-gray-700">Entry Amount:</span>
                <span className={`font-mono font-semibold ${entryType === 'credit' ? 'text-green-600' : 'text-red-600'}`}>
                  {entryType === 'credit' ? '+' : '-'}{parseFloat(amount).toFixed(2)} {consolidationCurrency}
                </span>
              </div>
              <div className="flex items-center justify-between text-base mt-3 pt-3 border-t border-blue-300">
                <span className="font-medium text-gray-900">Projected Balance:</span>
                <span className="font-mono font-bold text-indigo-900">
                  {getProjectedBalance()?.toFixed(2)} {consolidationCurrency}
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
              {loading ? "Posting..." : "Post Entry"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
