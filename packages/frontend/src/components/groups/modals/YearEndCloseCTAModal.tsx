import React, { useState } from "react";
import { X, AlertCircle, Lock, CheckCircle } from "lucide-react";
import { API_URL, getAuthHeaders } from "../../../services/api";

interface YearEndCloseCTAModalProps {
  isOpen: boolean;
  onClose: () => void;
  groupId: string;
  groupName: string;
  consolidationCurrency: string;
  onSuccess: () => void;
}

export const YearEndCloseCTAModal: React.FC<YearEndCloseCTAModalProps> = ({
  isOpen,
  onClose,
  groupId,
  groupName,
  consolidationCurrency,
  onSuccess,
}) => {
  const [fiscalYearEndPeriod, setFiscalYearEndPeriod] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{
    message: string;
    ctaAmount: number;
  } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccess(null);

    try {
      const response = await fetch(
        `${API_URL}/api/group-ledger/cta-year-end-close`,
        {
          method: "POST",
          headers: {
            ...getAuthHeaders(),
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            consolidationGroupId: groupId,
            fiscalYearEndPeriod,
            closedBy: "USER", // TODO: Get from auth context
          }),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || "Failed to close year-end CTA");
      }

      // Success
      setSuccess({
        message: data.message,
        ctaAmount: data.ctaAmount,
      });

      // Wait 2 seconds then close and refresh
      setTimeout(() => {
        onSuccess();
        handleClose();
      }, 2000);
    } catch (err: any) {
      console.error("Error closing year-end CTA:", err);
      setError(err.message || "Failed to close year-end CTA");
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setFiscalYearEndPeriod("");
    setError(null);
    setSuccess(null);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-gray-500 bg-opacity-75 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl max-w-md w-full mx-4">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-200">
          <div className="flex items-center">
            <Lock className="h-6 w-6 text-purple-600 mr-2" />
            <h3 className="text-lg font-semibold text-gray-900">
              Close Year-End CTA
            </h3>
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

          {success && (
            <div className="rounded-md bg-green-50 p-4">
              <div className="flex">
                <CheckCircle className="h-5 w-5 text-green-400" />
                <div className="ml-3">
                  <p className="text-sm text-green-700 font-medium">
                    Year-end CTA posted successfully!
                  </p>
                  <p className="text-sm text-green-600 mt-1">
                    Amount: {success.ctaAmount.toFixed(2)} {consolidationCurrency}
                  </p>
                  <p className="text-xs text-green-600 mt-1">
                    Closing modal...
                  </p>
                </div>
              </div>
            </div>
          )}

          {!success && (
            <>
              <div className="bg-purple-50 rounded-lg p-4 border border-purple-200">
                <h4 className="text-sm font-medium text-purple-900 mb-2">
                  What does this do?
                </h4>
                <ul className="text-sm text-purple-700 space-y-1 list-disc list-inside">
                  <li>Automatically generates TB for the fiscal year-end period</li>
                  <li>Calculates net CTA (opening + movement)</li>
                  <li>Posts net CTA to ledger</li>
                  <li>This becomes next year's opening balance</li>
                </ul>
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
                  Fiscal Year-End Period <span className="text-red-500">*</span>
                </label>
                <input
                  type="month"
                  value={fiscalYearEndPeriod}
                  onChange={(e) => setFiscalYearEndPeriod(e.target.value)}
                  required
                  placeholder="e.g., 2024-12"
                  className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-purple-500 focus:border-purple-500 sm:text-sm"
                />
                <p className="mt-1 text-xs text-gray-500">
                  Select the last period of your fiscal year (e.g., December for calendar year)
                </p>
              </div>

              <div className="rounded-md bg-yellow-50 p-4 border border-yellow-200">
                <p className="text-sm text-yellow-800">
                  <strong>Note:</strong> This will automatically generate the trial balance for the selected period and post the net CTA amount to the ledger.
                </p>
              </div>
            </>
          )}

          {/* Footer */}
          {!success && (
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
                disabled={loading}
                className="inline-flex items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-purple-600 hover:bg-purple-700 disabled:bg-gray-400"
              >
                {loading ? (
                  <>
                    <div className="inline-block animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                    Closing Year...
                  </>
                ) : (
                  <>
                    <Lock className="h-4 w-4 mr-2" />
                    Close Year-End
                  </>
                )}
              </button>
            </div>
          )}
        </form>
      </div>
    </div>
  );
};
