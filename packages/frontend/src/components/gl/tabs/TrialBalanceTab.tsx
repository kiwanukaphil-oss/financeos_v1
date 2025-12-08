// FILE: packages/frontend/src/components/gl/tabs/TrialBalanceTab.tsx
// Trial Balance - Account balances summary (Using accurate reconciled endpoint)
import React, { useState, useEffect } from "react";
import {
  Calendar,
  Download,
  RefreshCw,
  AlertCircle,
  CheckCircle,
  XCircle,
} from "lucide-react";
import { formatCurrency as formatCurrencyUtil } from "../../../utils/currencyUtils";
import { API_URL, getAuthHeaders } from "../../../services/api";

const API_BASE = `${API_URL}/api`;

interface TrialBalanceTabProps {
  selectedCompanyId: string;
  onDrillDownToLedger?: (accountId: string, startDate: string, endDate: string) => void;
}

interface TrialBalanceRow {
  accountId?: string;
  accountCode: string;
  accountName: string;
  accountType: string;
  debitBalance: string | number;
  creditBalance: string | number;
}

const TrialBalanceTab: React.FC<TrialBalanceTabProps> = ({
  selectedCompanyId,
  onDrillDownToLedger
}) => {
  const [reportPeriod, setReportPeriod] = useState("");
  const [periodMode, setPeriodMode] = useState<"month" | "ytdEnd">("month");
  const [ytdEnd, setYtdEnd] = useState("");
  const [showZero, setShowZero] = useState(false);
  const [data, setData] = useState<TrialBalanceRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [companyCurrency, setCompanyCurrency] = useState<string>("USD");

  useEffect(() => {
    // Set default to previous month
    const today = new Date();
    today.setMonth(today.getMonth() - 1);
    const month = (today.getMonth() + 1).toString().padStart(2, "0");
    const year = today.getFullYear();
    setReportPeriod(`${year}-${month}`);
  }, []);

  // Fetch company currency when company changes
  useEffect(() => {
    if (selectedCompanyId) {
      fetchCompanyCurrency();
    }
  }, [selectedCompanyId]);

  const fetchCompanyCurrency = async () => {
    try {
      const response = await fetch(
        `${API_BASE}/gl-upload/companies/${selectedCompanyId}`,
        { headers: getAuthHeaders() }
      );
      if (!response.ok) throw new Error("Failed to fetch company");
      const data = await response.json();
      setCompanyCurrency(data.company?.currency || data.company?.presentationCurrency || "USD");
    } catch (error) {
      console.error("Error fetching company currency:", error);
      setCompanyCurrency("USD"); // Fallback to USD
    }
  };

  const fetchTrialBalance = async () => {
    if (!selectedCompanyId || !reportPeriod) {
      setError("Please select a period");
      return;
    }

    setLoading(true);
    setError(null);
    setData([]);

    try {
      // Build period param based on mode (same logic as Reports/TrialBalanceReport.tsx)
      const periodParam = (() => {
        if (periodMode === "ytdEnd" && ytdEnd) {
          const d = new Date(ytdEnd);
          const year = d.getFullYear();
          const start = `${year}-01-01`;
          return `${start}:${ytdEnd}`;
        }
        return reportPeriod;
      })();

      const response = await fetch(
        `${API_BASE}/gl-upload/reports/trial-balance?period=${periodParam}&companyId=${selectedCompanyId}&includeZero=${showZero}`,
        { headers: getAuthHeaders() }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to generate report");
      }

      const result = await response.json();
      const rows = result.trialBalance || result.report?.rows || [];

      // Map the data to ensure accountId is included for drill-down
      const mappedData = rows.map((row: any) => ({
        ...row,
        accountId: row.accountId || row.id, // Ensure accountId is present
      }));

      setData(mappedData);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch trial balance");
    } finally {
      setLoading(false);
    }
  };

  const handleExport = () => {
    if (!data || data.length === 0) return;

    const csvRows = [
      ["Account Code", "Account Name", "Account Type", "Debit", "Credit"].join(","),
    ];

    data.forEach((acc) => {
      const debit = typeof acc.debitBalance === 'string' ? parseFloat(acc.debitBalance) : acc.debitBalance;
      const credit = typeof acc.creditBalance === 'string' ? parseFloat(acc.creditBalance) : acc.creditBalance;

      csvRows.push(
        [
          acc.accountCode,
          `"${acc.accountName}"`,
          acc.accountType,
          debit.toFixed(2),
          credit.toFixed(2),
        ].join(",")
      );
    });

    const totalDebits = data.reduce((sum, acc) => {
      const val = typeof acc.debitBalance === 'string' ? parseFloat(acc.debitBalance) : acc.debitBalance;
      return sum + val;
    }, 0);

    const totalCredits = data.reduce((sum, acc) => {
      const val = typeof acc.creditBalance === 'string' ? parseFloat(acc.creditBalance) : acc.creditBalance;
      return sum + val;
    }, 0);

    csvRows.push(
      ["", "TOTALS", "", totalDebits.toFixed(2), totalCredits.toFixed(2)].join(",")
    );

    const blob = new Blob([csvRows.join("\n")], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Trial_Balance_${reportPeriod}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
  };

  const formatCurrency = (amount: string | number) => {
    const numericAmount = typeof amount === "string" ? parseFloat(amount) : amount;
    return formatCurrencyUtil(numericAmount, companyCurrency);
  };

  // Handle clicking on a row to drill down to Account Ledger
  const handleRowClick = (account: TrialBalanceRow) => {
    if (!onDrillDownToLedger || !account.accountId) return;

    // Calculate the date range based on period mode
    let startDate: string;
    let endDate: string;

    if (periodMode === "ytdEnd" && ytdEnd) {
      const d = new Date(ytdEnd);
      const year = d.getFullYear();
      startDate = `${year}-01-01`;
      endDate = ytdEnd;
    } else {
      // Monthly mode - use beginning of year to end of selected month
      const [year, month] = reportPeriod.split("-");
      startDate = `${year}-01-01`;
      // Last day of selected month
      const lastDay = new Date(parseInt(year), parseInt(month), 0).getDate();
      endDate = `${year}-${month}-${lastDay.toString().padStart(2, "0")}`;
    }

    onDrillDownToLedger(account.accountId, startDate, endDate);
  };

  // Calculate totals and check balance
  const totalDebits = data.reduce((sum, acc) => {
    const val = typeof acc.debitBalance === 'string' ? parseFloat(acc.debitBalance) : acc.debitBalance;
    return sum + val;
  }, 0);

  const totalCredits = data.reduce((sum, acc) => {
    const val = typeof acc.creditBalance === 'string' ? parseFloat(acc.creditBalance) : acc.creditBalance;
    return sum + val;
  }, 0);

  const difference = totalDebits - totalCredits;
  const inBalance = Math.abs(difference) < 0.01;

  return (
    <div className="space-y-6">
      {/* Controls */}
      <div className="bg-gray-50 rounded-lg border border-gray-200 p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Trial Balance Settings</h3>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
          {/* Period Mode */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Period Type
            </label>
            <select
              value={periodMode}
              onChange={(e) => setPeriodMode(e.target.value as "month" | "ytdEnd")}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="month">Monthly</option>
              <option value="ytdEnd">Year-to-Date</option>
            </select>
          </div>

          {/* Period Selection */}
          {periodMode === "month" ? (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                <Calendar className="inline h-4 w-4 mr-1" />
                Period (YYYY-MM)
              </label>
              <input
                type="month"
                value={reportPeriod}
                onChange={(e) => setReportPeriod(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          ) : (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                <Calendar className="inline h-4 w-4 mr-1" />
                YTD End Date
              </label>
              <input
                type="date"
                value={ytdEnd}
                onChange={(e) => setYtdEnd(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          )}

          {/* Show Zero Balances */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Options
            </label>
            <label className="flex items-center px-3 py-2 border border-gray-300 rounded-md bg-white cursor-pointer hover:bg-gray-50">
              <input
                type="checkbox"
                checked={showZero}
                onChange={(e) => setShowZero(e.target.checked)}
                className="mr-2"
              />
              <span className="text-sm text-gray-700">Show zero balances</span>
            </label>
          </div>

          {/* Generate Button */}
          <div className="flex items-end">
            <button
              onClick={fetchTrialBalance}
              disabled={loading || !reportPeriod || (periodMode === "ytdEnd" && !ytdEnd)}
              className="w-full px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
            >
              {loading ? (
                <>
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                  Loading...
                </>
              ) : (
                <>
                  <RefreshCw className="h-4 w-4 mr-2" />
                  Generate
                </>
              )}
            </button>
          </div>
        </div>

        {data.length > 0 && (
          <div className="flex justify-end">
            <button
              onClick={handleExport}
              className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 flex items-center text-sm"
            >
              <Download className="h-4 w-4 mr-2" />
              Export CSV
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-center">
          <AlertCircle className="h-5 w-5 text-red-400 mr-3" />
          <div className="flex-1">
            <p className="text-red-800 font-medium">Error</p>
            <p className="text-red-700 text-sm">{error}</p>
          </div>
          <button
            onClick={() => setError(null)}
            className="ml-auto text-red-400 hover:text-red-600"
          >
            <XCircle className="h-5 w-5" />
          </button>
        </div>
      )}

      {data.length > 0 && (
        <>
          {/* Summary */}
          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xl font-bold text-gray-900">Trial Balance</h3>
                <p className="text-sm text-gray-600 mt-1">
                  {periodMode === "month"
                    ? `Period: ${reportPeriod}`
                    : `YTD ending ${ytdEnd}`
                  } • {data.length} accounts
                </p>
              </div>
              <div className={`flex items-center px-4 py-2 rounded-lg ${
                inBalance ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"
              }`}>
                {inBalance ? (
                  <>
                    <CheckCircle className="h-5 w-5 mr-2" />
                    In Balance
                  </>
                ) : (
                  <>
                    <XCircle className="h-5 w-5 mr-2" />
                    Out of Balance: {formatCurrency(difference)}
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Accounts Table */}
          <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      Account Code
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      Account Name
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      Type
                    </th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">
                      Debit
                    </th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">
                      Credit
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {data.map((account, index) => {
                    const debit = typeof account.debitBalance === 'string'
                      ? parseFloat(account.debitBalance)
                      : account.debitBalance;
                    const credit = typeof account.creditBalance === 'string'
                      ? parseFloat(account.creditBalance)
                      : account.creditBalance;

                    const isClickable = onDrillDownToLedger && account.accountId;

                    return (
                      <tr
                        key={`${account.accountCode}-${index}`}
                        onClick={() => isClickable && handleRowClick(account)}
                        className={`${isClickable ? "cursor-pointer hover:bg-blue-50 transition-colors" : "hover:bg-gray-50"}`}
                        title={isClickable ? "Click to view account ledger" : ""}
                      >
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                          {account.accountCode}
                        </td>
                        <td className={`px-6 py-4 text-sm ${isClickable ? "text-blue-600 font-medium" : "text-gray-900"}`}>
                          {account.accountName}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                          {account.accountType}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-right font-mono">
                          {debit > 0 ? (
                            <span className="text-green-600 font-semibold">
                              {formatCurrency(debit)}
                            </span>
                          ) : (
                            <span className="text-gray-400">—</span>
                          )}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-right font-mono">
                          {credit > 0 ? (
                            <span className="text-red-600 font-semibold">
                              {formatCurrency(credit)}
                            </span>
                          ) : (
                            <span className="text-gray-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {/* Totals Row */}
                  <tr className="bg-gray-100 font-bold">
                    <td colSpan={3} className="px-6 py-4 text-sm text-gray-900">
                      TOTALS
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-right text-green-600">
                      {formatCurrency(totalDebits)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-right text-red-600">
                      {formatCurrency(totalCredits)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {!data.length && !loading && (
        <div className="bg-white rounded-lg border border-gray-200 p-12 text-center">
          <Calendar className="h-16 w-16 text-gray-300 mx-auto mb-4" />
          <h4 className="text-lg font-medium text-gray-900 mb-2">No Trial Balance Generated</h4>
          <p className="text-gray-600">Select a period and click Generate to view the trial balance</p>
        </div>
      )}
    </div>
  );
};

export default TrialBalanceTab;
