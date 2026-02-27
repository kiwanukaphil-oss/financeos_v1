import React, { useState, useEffect } from "react";
import { X, AlertCircle, Lock, CheckCircle, Calculator, DollarSign, Calendar, TrendingUp, AlertTriangle } from "lucide-react";
import { API_URL, getAuthHeaders } from "../../../services/api";

interface YearEndCloseREModalProps {
  isOpen: boolean;
  onClose: () => void;
  groupId: string;
  groupName: string;
  consolidationCurrency: string;
  onSuccess: () => void;
  entityType?: 'group' | 'company';
  entityId?: string;
}

interface ExistingEntry {
  period: string;
  amount: number;
  description: string;
  createdAt: string;
  createdBy: string;
}

export const YearEndCloseREModal: React.FC<YearEndCloseREModalProps> = ({
  isOpen,
  onClose,
  groupId,
  groupName,
  consolidationCurrency,
  onSuccess,
  entityType = 'group',
  entityId,
}) => {
  const apiBase = entityType === 'company' ? 'company-ledger' : 'group-ledger';
  const resolvedEntityId = entityId || groupId;
  const [fiscalYearEndPeriod, setFiscalYearEndPeriod] = useState("");
  const [netIncome, setNetIncome] = useState<number | null>(null);
  const [currentBalance, setCurrentBalance] = useState<number | null>(null);
  const [existingEntry, setExistingEntry] = useState<ExistingEntry | null>(null);
  const [confirmOverride, setConfirmOverride] = useState(false);
  const [loading, setLoading] = useState(false);
  const [calculating, setCalculating] = useState(false);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{
    message: string;
    netIncome: number;
  } | null>(null);

  // Reset state when modal opens/closes
  useEffect(() => {
    if (!isOpen) {
      setFiscalYearEndPeriod("");
      setNetIncome(null);
      setCurrentBalance(null);
      setExistingEntry(null);
      setConfirmOverride(false);
      setError(null);
      setSuccess(null);
    }
  }, [isOpen]);

  // Fetch net income when period changes
  useEffect(() => {
    if (fiscalYearEndPeriod && isOpen) {
      calculateNetIncome();
      fetchCurrentBalance();
      checkExistingEntry();
    }
  }, [fiscalYearEndPeriod, isOpen]);

  const calculateNetIncome = async () => {
    if (!fiscalYearEndPeriod) return;

    setCalculating(true);
    setError(null);
    setNetIncome(null);

    try {
      // Calculate fiscal year period range (assuming calendar year, e.g., 2024-12 -> 2024-01:2024-12)
      const [year] = fiscalYearEndPeriod.split("-");
      const fiscalYearPeriodRange = `${year}-01:${fiscalYearEndPeriod}`;

      // Generate P&L for the full fiscal year to get net income
      // Use range format YYYY-MM:YYYY-MM which the backend supports
      const response = await fetch(
        `${API_URL}/api/fs-templates/dimensional-pl/generate`,
        {
          method: "POST",
          headers: {
            ...getAuthHeaders(),
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            ...(entityType === 'company'
              ? { companyId: resolvedEntityId }
              : { consolidationGroupId: resolvedEntityId }),
            periodEnd: fiscalYearPeriodRange, // Range format: 2024-01:2024-12
          }),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Failed to calculate net income");
      }

      // Extract net income from the P&L report
      const calculatedNetIncome = data.report.netIncome.currentAmount;
      setNetIncome(calculatedNetIncome);
    } catch (err: any) {
      console.error("Error calculating net income:", err);
      setError(err.message || "Failed to calculate net income from P&L");
    } finally {
      setCalculating(false);
    }
  };

  const fetchCurrentBalance = async () => {
    if (!fiscalYearEndPeriod) return;

    try {
      // Get balance as of the prior period (end of previous fiscal year)
      const [year, month] = fiscalYearEndPeriod.split("-").map(Number);
      const priorPeriod = month === 1
        ? `${year - 1}-12`
        : `${year}-${String(month - 1).padStart(2, "0")}`;

      const response = await fetch(
        `${API_URL}/api/${apiBase}/re/${resolvedEntityId}/balance?period=${priorPeriod}`,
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

  const checkExistingEntry = async () => {
    if (!fiscalYearEndPeriod) return;

    try {
      const response = await fetch(
        `${API_URL}/api/${apiBase}/re/${resolvedEntityId}`,
        { headers: getAuthHeaders() }
      );

      if (response.ok) {
        const data = await response.json();
        const entries = data.entries || [];

        // Check if there's a year_end_close entry for this period
        const yearEndEntry = entries.find(
          (entry: any) =>
            entry.period === fiscalYearEndPeriod &&
            entry.postingType === "year_end_close"
        );

        if (yearEndEntry) {
          setExistingEntry({
            period: yearEndEntry.period,
            amount: yearEndEntry.credit > 0 ? yearEndEntry.credit : -yearEndEntry.debit,
            description: yearEndEntry.description,
            createdAt: yearEndEntry.createdAt,
            createdBy: yearEndEntry.createdBy,
          });
        } else {
          setExistingEntry(null);
        }
      }
    } catch (err) {
      console.error("Error checking existing entry:", err);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!fiscalYearEndPeriod || netIncome === null) {
      setError("Please select a fiscal year-end period and wait for net income calculation");
      return;
    }

    // Validate override confirmation if entry exists
    if (existingEntry && !confirmOverride) {
      setError("Please confirm that you want to replace the existing entry");
      return;
    }

    setPosting(true);
    setError(null);

    try {
      const fiscalYear = fiscalYearEndPeriod.split("-")[0];

      const response = await fetch(
        `${API_URL}/api/${apiBase}/re/${resolvedEntityId}/manual-entry`,
        {
          method: "POST",
          headers: {
            ...getAuthHeaders(),
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            period: fiscalYearEndPeriod,
            amount: netIncome,
            description: `Year-end close for FY ${fiscalYear}`,
            postingType: "year_end_close",
            notes: `Posted from RE Ledger - Net Income: ${netIncome.toFixed(2)} ${consolidationCurrency}`,
            createdBy: "USER",
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to post year-end close");
      }

      // Success
      setSuccess({
        message: `Year-end close for FY ${fiscalYear} posted successfully!`,
        netIncome,
      });

      // Wait 2 seconds then close and refresh
      setTimeout(() => {
        onSuccess();
        handleClose();
      }, 2000);
    } catch (err: any) {
      console.error("Error posting year-end close:", err);
      setError(err.message || "Failed to post year-end close");
    } finally {
      setPosting(false);
    }
  };

  const handleClose = () => {
    setFiscalYearEndPeriod("");
    setNetIncome(null);
    setCurrentBalance(null);
    setExistingEntry(null);
    setConfirmOverride(false);
    setError(null);
    setSuccess(null);
    onClose();
  };

  const getProjectedBalance = () => {
    if (currentBalance === null || netIncome === null) return null;
    return currentBalance + netIncome;
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-US", {
      style: "decimal",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  };

  if (!isOpen) return null;

  const fiscalYear = fiscalYearEndPeriod ? fiscalYearEndPeriod.split("-")[0] : "";
  const isLoading = calculating || posting;

  return (
    <div className="fixed inset-0 bg-gray-500 bg-opacity-75 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-200 sticky top-0 bg-white">
          <div className="flex items-center">
            <Lock className="h-6 w-6 text-indigo-600 mr-2" />
            <div>
              <h3 className="text-lg font-semibold text-gray-900">
                Close Year-End (Retained Earnings)
              </h3>
              <p className="text-sm text-gray-500">{groupName}</p>
            </div>
          </div>
          <button
            onClick={handleClose}
            className="text-gray-400 hover:text-gray-500"
            disabled={isLoading}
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
                    {success.message}
                  </p>
                  <p className="text-sm text-green-600 mt-1">
                    Net Income Posted: {formatCurrency(success.netIncome)} {consolidationCurrency}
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
              {/* Info Box */}
              <div className="bg-indigo-50 rounded-lg p-4 border border-indigo-200">
                <h4 className="text-sm font-medium text-indigo-900 mb-2">
                  What does this do?
                </h4>
                <ul className="text-sm text-indigo-700 space-y-1 list-disc list-inside">
                  <li>Automatically calculates Net Income from the full-year P&L (Jan-Dec)</li>
                  <li>Posts Net Income to the Retained Earnings ledger</li>
                  <li>This becomes the opening RE balance for the next fiscal year</li>
                  <li>The entry will appear in the RE ledger with type "Year-End"</li>
                </ul>
              </div>

              {/* Period Selection */}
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
                  className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                />
                <p className="mt-1 text-xs text-gray-500">
                  Select the last period of your fiscal year (e.g., December for calendar year)
                </p>
              </div>

              {/* Calculating indicator */}
              {calculating && (
                <div className="rounded-md bg-blue-50 p-4 border border-blue-200">
                  <div className="flex items-center">
                    <div className="inline-block animate-spin rounded-full h-4 w-4 border-b-2 border-blue-600 mr-3"></div>
                    <div>
                      <p className="text-sm text-blue-700 font-medium">
                        Calculating Net Income...
                      </p>
                      <p className="text-xs text-blue-600">
                        Generating full-year P&L report for FY {fiscalYearEndPeriod.split("-")[0]}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Net Income Display */}
              {netIncome !== null && !calculating && (
                <div className="bg-gradient-to-r from-blue-50 to-indigo-50 rounded-lg p-4 border border-blue-200">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center">
                      <TrendingUp className={`h-5 w-5 mr-2 ${netIncome >= 0 ? 'text-green-600' : 'text-red-600'}`} />
                      <span className="text-sm font-medium text-gray-700">
                        Net Income for FY {fiscalYear}:
                      </span>
                    </div>
                    <span className={`text-lg font-bold font-mono ${netIncome >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                      {netIncome >= 0 ? '+' : ''}{formatCurrency(netIncome)} {consolidationCurrency}
                    </span>
                  </div>
                </div>
              )}

              {/* Warning if existing entry */}
              {existingEntry && !calculating && (
                <div className="rounded-md bg-yellow-50 p-4 border border-yellow-200">
                  <div className="flex">
                    <AlertTriangle className="h-5 w-5 text-yellow-400 flex-shrink-0" />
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
                            {formatCurrency(existingEntry.amount)} {consolidationCurrency}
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

              {/* Balance Preview */}
              {currentBalance !== null && netIncome !== null && !calculating && (
                <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
                  <h4 className="text-sm font-medium text-gray-700 mb-3">
                    <Calculator className="h-4 w-4 inline mr-1" />
                    Balance Preview
                  </h4>
                  <div className="space-y-2 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-gray-600">Opening RE Balance (FY {fiscalYear}):</span>
                      <span className="font-mono font-semibold">
                        {formatCurrency(currentBalance)} {consolidationCurrency}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-gray-600">Net Income (FY {fiscalYear}):</span>
                      <span className={`font-mono font-semibold ${netIncome >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                        {netIncome >= 0 ? '+' : ''}{formatCurrency(netIncome)} {consolidationCurrency}
                      </span>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-gray-300">
                      <span className="font-medium text-gray-900">
                        Projected RE Balance (FY {parseInt(fiscalYear) + 1}):
                      </span>
                      <span className="font-mono font-bold text-indigo-900">
                        {formatCurrency(getProjectedBalance()!)} {consolidationCurrency}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {/* Footer */}
          {!success && (
            <div className="flex justify-end gap-3 pt-4 border-t">
              <button
                type="button"
                onClick={handleClose}
                disabled={isLoading}
                className="px-4 py-2 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isLoading || netIncome === null || (existingEntry && !confirmOverride)}
                className="inline-flex items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:bg-gray-400 disabled:cursor-not-allowed"
              >
                {posting ? (
                  <>
                    <div className="inline-block animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                    Posting...
                  </>
                ) : calculating ? (
                  <>
                    <div className="inline-block animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                    Calculating...
                  </>
                ) : (
                  <>
                    <Lock className="h-4 w-4 mr-2" />
                    {existingEntry ? "Replace & Post Year-End" : "Post Year-End Close"}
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
