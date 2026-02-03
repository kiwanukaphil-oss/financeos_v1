import React, { useState, useEffect } from "react";
import { X, AlertTriangle, DollarSign, Calendar, TrendingUp } from "lucide-react";
import { API_URL, getAuthHeaders } from "../../../services/api";

interface YearEndCloseModalProps {
  isOpen: boolean;
  onClose: () => void;
  netIncome: number;
  periodEnd: string; // e.g., "2024-12"
  groupId: string;
  groupName: string;
  currency: string;
  onSuccess: () => void;
}

interface ExistingEntry {
  period: string;
  amount: number;
  description: string;
  createdAt: string;
  createdBy: string;
}

export const YearEndCloseModal: React.FC<YearEndCloseModalProps> = ({
  isOpen,
  onClose,
  netIncome,
  periodEnd,
  groupId,
  groupName,
  currency,
  onSuccess,
}) => {
  const [currentBalance, setCurrentBalance] = useState<number | null>(null);
  const [existingEntry, setExistingEntry] = useState<ExistingEntry | null>(null);
  const [confirmOverride, setConfirmOverride] = useState(false);
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fiscalYear = periodEnd.split("-")[0];

  useEffect(() => {
    if (isOpen) {
      checkExistingEntry();
      fetchCurrentBalance();
    } else {
      // Reset state when modal closes
      setExistingEntry(null);
      setConfirmOverride(false);
      setError(null);
    }
  }, [isOpen, periodEnd]);

  const checkExistingEntry = async () => {
    setChecking(true);
    try {
      const response = await fetch(
        `${API_URL}/api/group-ledger/re/${groupId}`,
        { headers: getAuthHeaders() }
      );

      if (response.ok) {
        const data = await response.json();
        const entries = data.entries || [];

        // Check if there's a year_end_close entry for this period
        const yearEndEntry = entries.find(
          (entry: any) =>
            entry.period === periodEnd &&
            entry.postingType === "year_end_close"
        );

        if (yearEndEntry) {
          setExistingEntry({
            period: yearEndEntry.period,
            amount: yearEndEntry.amount,
            description: yearEndEntry.description,
            createdAt: yearEndEntry.createdAt,
            createdBy: yearEndEntry.createdBy,
          });
        }
      }
    } catch (err) {
      console.error("Error checking existing entry:", err);
    } finally {
      setChecking(false);
    }
  };

  const fetchCurrentBalance = async () => {
    try {
      // Get balance as of the prior period (end of previous fiscal year)
      const [year, month] = periodEnd.split("-").map(Number);
      const priorPeriod = month === 1
        ? `${year - 1}-12`
        : `${year}-${String(month - 1).padStart(2, "0")}`;

      const response = await fetch(
        `${API_URL}/api/group-ledger/re/${groupId}/balance?period=${priorPeriod}`,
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

    // Validate override confirmation if entry exists
    if (existingEntry && !confirmOverride) {
      setError("Please confirm that you want to replace the existing entry");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const response = await fetch(
        `${API_URL}/api/group-ledger/re/${groupId}/manual-entry`,
        {
          method: "POST",
          headers: {
            ...getAuthHeaders(),
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            period: periodEnd,
            amount: netIncome,
            description: `Year-end close for FY ${fiscalYear}`,
            postingType: "year_end_close",
            notes: `Posted from Dimensional P&L report`,
            createdBy: "USER", // TODO: Get from auth context
          }),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to post year-end close");
      }

      // Success
      onSuccess();
      handleClose();
    } catch (err: any) {
      console.error("Error posting year-end close:", err);
      setError(err.message || "Failed to post year-end close");
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setConfirmOverride(false);
    setError(null);
    onClose();
  };

  const getProjectedBalance = () => {
    if (currentBalance === null) return null;
    return currentBalance + netIncome;
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-gray-500 bg-opacity-75 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full mx-4">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-200">
          <div>
            <h3 className="text-lg font-semibold text-gray-900">
              Year-End Close
            </h3>
            <p className="mt-1 text-sm text-gray-500">
              Post {fiscalYear} net income to Retained Earnings
            </p>
          </div>
          <button
            onClick={handleClose}
            className="text-gray-400 hover:text-gray-500"
            disabled={loading}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {checking && (
            <div className="rounded-md bg-blue-50 p-4">
              <p className="text-sm text-blue-700">Checking for existing entries...</p>
            </div>
          )}

          {error && (
            <div className="rounded-md bg-red-50 p-4">
              <div className="flex">
                <AlertTriangle className="h-5 w-5 text-red-400" />
                <div className="ml-3">
                  <p className="text-sm text-red-700">{error}</p>
                </div>
              </div>
            </div>
          )}

          {/* Warning if existing entry */}
          {existingEntry && !checking && (
            <div className="rounded-md bg-yellow-50 p-4 border border-yellow-200">
              <div className="flex">
                <AlertTriangle className="h-5 w-5 text-yellow-400" />
                <div className="ml-3">
                  <h4 className="text-sm font-medium text-yellow-800">
                    Existing Year-End Entry Found
                  </h4>
                  <div className="mt-2 text-sm text-yellow-700 space-y-1">
                    <p>
                      A year-end close entry already exists for period{" "}
                      <strong>{existingEntry.period}</strong>
                    </p>
                    <p>
                      Amount:{" "}
                      <strong className="font-mono">
                        {(existingEntry.amount || 0).toFixed(2)} {currency}
                      </strong>
                    </p>
                    <p className="text-xs">
                      Posted on {new Date(existingEntry.createdAt).toLocaleDateString()} by{" "}
                      {existingEntry.createdBy}
                    </p>
                  </div>
                  <div className="mt-3">
                    <label className="flex items-center">
                      <input
                        type="checkbox"
                        checked={confirmOverride}
                        onChange={(e) => setConfirmOverride(e.target.checked)}
                        className="h-4 w-4 text-indigo-600 focus:ring-indigo-500 border-gray-300 rounded"
                      />
                      <span className="ml-2 text-sm font-medium text-yellow-800">
                        I understand this will replace the existing entry
                      </span>
                    </label>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Group Info */}
          <div className="bg-gray-50 rounded-lg p-4">
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <span className="font-medium text-gray-700">Consolidation Group:</span>
                <p className="mt-1 text-gray-900">{groupName}</p>
              </div>
              <div>
                <span className="font-medium text-gray-700">Fiscal Year End:</span>
                <p className="mt-1 text-gray-900 flex items-center">
                  <Calendar className="h-4 w-4 mr-1" />
                  {periodEnd}
                </p>
              </div>
            </div>
          </div>

          {/* Net Income Display */}
          <div className="bg-gradient-to-r from-blue-50 to-indigo-50 rounded-lg p-4 border border-blue-200">
            <div className="flex items-center justify-between">
              <div className="flex items-center">
                <TrendingUp className={`h-5 w-5 mr-2 ${netIncome >= 0 ? 'text-green-600' : 'text-red-600'}`} />
                <span className="text-sm font-medium text-gray-700">
                  Net Income for FY {fiscalYear}:
                </span>
              </div>
              <span className={`text-lg font-bold font-mono ${netIncome >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                {netIncome >= 0 ? '+' : ''}{netIncome.toFixed(2)} {currency}
              </span>
            </div>
          </div>

          {/* Balance Preview */}
          {currentBalance !== null && (
            <div className="bg-blue-50 rounded-lg p-4 border border-blue-200">
              <div className="flex items-center justify-between text-sm">
                <span className="text-gray-700">Opening RE Balance (FY {fiscalYear}):</span>
                <span className="font-mono font-semibold">
                  {currentBalance.toFixed(2)} {currency}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm mt-2">
                <span className="text-gray-700">Net Income (FY {fiscalYear}):</span>
                <span className={`font-mono font-semibold ${netIncome >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                  {netIncome >= 0 ? '+' : ''}{netIncome.toFixed(2)} {currency}
                </span>
              </div>
              <div className="flex items-center justify-between text-base mt-3 pt-3 border-t border-blue-300">
                <span className="font-medium text-gray-900">
                  Projected RE Balance (FY {parseInt(fiscalYear) + 1}):
                </span>
                <span className="font-mono font-bold text-indigo-900">
                  {getProjectedBalance()?.toFixed(2)} {currency}
                </span>
              </div>
            </div>
          )}

          {/* Info Notice */}
          <div className="rounded-md bg-purple-50 p-4 border border-purple-200">
            <div className="flex">
              <DollarSign className="h-5 w-5 text-purple-400" />
              <div className="ml-3">
                <h4 className="text-sm font-medium text-purple-800">
                  What happens when you confirm?
                </h4>
                <div className="mt-2 text-sm text-purple-700">
                  <ul className="list-disc list-inside space-y-1">
                    <li>Net income will be posted to the RE ledger for period {periodEnd}</li>
                    <li>This becomes the opening RE balance for FY {parseInt(fiscalYear) + 1}</li>
                    <li>The entry will be visible in the RE Ledger tab</li>
                    <li>Trial balances for {parseInt(fiscalYear) + 1} will reflect the new balance</li>
                  </ul>
                </div>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="flex justify-end gap-3 pt-4">
            <button
              type="button"
              onClick={handleClose}
              disabled={loading}
              className="px-4 py-2 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || checking || (existingEntry && !confirmOverride)}
              className="px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:bg-gray-400 disabled:cursor-not-allowed"
            >
              {loading ? "Posting..." : existingEntry ? "Replace & Confirm" : "Confirm Year-End Close"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
