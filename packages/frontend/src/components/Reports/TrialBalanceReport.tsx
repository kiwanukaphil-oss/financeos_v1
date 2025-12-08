// components/Reports/TrialBalanceReport.tsx
import React, { useState, useEffect } from "react";
import {
  Loader2,
  RefreshCw,
  AlertCircle,
  FileText,
  BarChartHorizontal,
  Download,
} from "lucide-react";
import { API_URL, getAuthHeaders } from "../../services/api";

const API_BASE = `${API_URL}/api`;

// --- Interfaces ---
interface Company {
  id: string;
  name: string;
  functionalCurrency: string;
}

interface TrialBalanceRow {
  accountCode: string;
  accountName: string;
  accountType: string;
  debitBalance: string | number; // Prisma Decimal is serialized as a string or number
  creditBalance: string | number; // Prisma Decimal is serialized as a string or number
}

const TrialBalanceReport = () => {
  // --- State Management ---
  const [companies, setCompanies] = useState<Company[]>([]);
  const [selectedCompany, setSelectedCompany] = useState("");
  const [reportPeriod, setReportPeriod] = useState("");
  const [periodMode, setPeriodMode] = useState<"month" | "ytdEnd">("month");
  const [ytdEnd, setYtdEnd] = useState<string>("");
  const [reportData, setReportData] = useState<TrialBalanceRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showZero, setShowZero] = useState<boolean>(false);

  // --- Data Fetching ---
  useEffect(() => {
    // Fetch companies on initial component mount
    const fetchCompanies = async () => {
      try {
        const response = await fetch(`${API_BASE}/companies`, {
          headers: getAuthHeaders(),
        });
        const data = await response.json();
        if (data.companies && data.companies.length > 0) {
          setCompanies(data.companies);
          setSelectedCompany(data.companies[0].id);
        }
      } catch (err) {
        setError("Failed to fetch companies. Is the backend running?");
      }
    };

    fetchCompanies();

    // Set a default period for the report, e.g., the previous month
    const today = new Date();
    today.setMonth(today.getMonth() - 1);
    const month = (today.getMonth() + 1).toString().padStart(2, "0");
    const year = today.getFullYear();
    setReportPeriod(`${year}-${month}`);
    setPeriodMode("month");
  }, []);

  const generateReport = async () => {
    if (!selectedCompany || !reportPeriod) {
      setError("Please select a company and a period.");
      return;
    }
    setLoading(true);
    setError(null);
    setReportData([]);

    try {
      // Build period param based on mode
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
        `${API_BASE}/gl-upload/reports/trial-balance?period=${periodParam}&companyId=${selectedCompany}&includeZero=${showZero}`,
        {
          headers: getAuthHeaders(),
        }
      );
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to generate report.");
      }
      const data = await response.json();
      // Use trialBalance array from the response
      setReportData(data.trialBalance || data.report?.rows || []);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // --- Helper Functions ---
  const formatCurrency = (
    amount: string | number,
    currencyCode: string = "USD"
  ) => {
    const numericAmount =
      typeof amount === "string" ? parseFloat(amount) : amount;
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currencyCode,
    }).format(numericAmount);
  };

  const selectedCompanyCurrency =
    companies.find((c) => c.id === selectedCompany)?.functionalCurrency ||
    "USD";

  const calculateTotals = () => {
    const totals = reportData.reduce(
      (acc, row) => {
        const debit = typeof row.debitBalance === 'string' ? parseFloat(row.debitBalance) : row.debitBalance;
        const credit = typeof row.creditBalance === 'string' ? parseFloat(row.creditBalance) : row.creditBalance;
        acc.debits += debit || 0;
        acc.credits += credit || 0;
        return acc;
      },
      { debits: 0, credits: 0 }
    );
    return totals;
  };

  const totals =
    reportData.length > 0 ? calculateTotals() : { debits: 0, credits: 0 };
  const isBalanced = Math.abs(totals.debits - totals.credits) < 0.01;

  const exportToExcel = () => {
    if (reportData.length === 0) return;

    const selectedCompanyName =
      companies.find((c) => c.id === selectedCompany)?.name || "Unknown";

    // Format period for filename
    const periodLabel = periodMode === "ytdEnd" && ytdEnd
      ? `YTD_${ytdEnd}`
      : reportPeriod.replace("-", "_");

    // Build CSV content
    const headers = ["Account Code", "Account Name", "Debits", "Credits"];
    const csvRows = [headers.join(",")];

    // Add data rows
    reportData.forEach((row) => {
      const debit = typeof row.debitBalance === 'string' ? parseFloat(row.debitBalance) : row.debitBalance;
      const credit = typeof row.creditBalance === 'string' ? parseFloat(row.creditBalance) : row.creditBalance;

      csvRows.push([
        row.accountCode,
        `"${row.accountName.replace(/"/g, '""')}"`, // Escape quotes in account names
        debit.toFixed(2),
        credit.toFixed(2),
      ].join(","));
    });

    // Add totals row
    csvRows.push([
      "",
      '"TOTALS"',
      totals.debits.toFixed(2),
      totals.credits.toFixed(2),
    ].join(","));

    // Add balance check row if out of balance
    if (!isBalanced) {
      const difference = Math.abs(totals.debits - totals.credits);
      csvRows.push([
        "",
        '"OUT OF BALANCE"',
        "",
        difference.toFixed(2),
      ].join(","));
    }

    // Create blob and download
    const csvContent = csvRows.join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `TrialBalance_${selectedCompanyName}_${periodLabel}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // --- Render Logic ---
  return (
    <div className="p-6 bg-gray-50 min-h-screen">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-6">
          <h2 className="text-2xl font-bold text-gray-900 flex items-center">
            <BarChartHorizontal className="h-6 w-6 mr-3 text-blue-600" />
            Trial Balance Report
          </h2>
          <p className="text-gray-600 mt-1">
            View account balances for a selected company and period.
          </p>
        </div>

        {/* Controls Section */}
        <div className="bg-white rounded-lg shadow border border-gray-200 p-4 mb-6">
          <div className="flex flex-wrap items-center gap-4">
            {/* Company Selector */}
            <div className="flex-1 min-w-[200px]">
              <label
                htmlFor="company-select"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Company
              </label>
              <select
                id="company-select"
                value={selectedCompany}
                onChange={(e) => setSelectedCompany(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {companies.map((company) => (
                  <option key={company.id} value={company.id}>
                    {company.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Period Picker */}
            <div className="flex-1 min-w-[260px]">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Period
              </label>
              <div className="flex items-center gap-2">
                <select
                  aria-label="Period mode"
                  value={periodMode}
                  onChange={(e) => setPeriodMode(e.target.value as any)}
                  className="px-2 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="month">Month</option>
                  <option value="ytdEnd">End Date (YTD)</option>
                </select>
                {periodMode === "month" ? (
                  <input
                    type="month"
                    value={reportPeriod}
                    onChange={(e) => setReportPeriod(e.target.value)}
                    className="flex-1 px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                ) : (
                  <div className="flex items-center gap-2 flex-1">
                    <input
                      type="date"
                      value={ytdEnd}
                      onChange={(e) => setYtdEnd(e.target.value)}
                      className="px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-full"
                    />
                  </div>
                )}
              </div>
              <p className="text-xs text-gray-500 mt-1">
                {periodMode === "month"
                  ? "Select a month (YYYY-MM)."
                  : "Select an end date; start defaults to Jan 1 (YTD)."}
              </p>
            </div>

            {/* Show zero-balance toggle */}
            <div className="mt-auto flex items-center">
              <label className="flex items-center text-sm text-gray-700">
                <input
                  type="checkbox"
                  checked={showZero}
                  onChange={(e) => setShowZero(e.target.checked)}
                  className="rounded border-gray-300 text-blue-600 focus:ring-blue-500 mr-2"
                />
                Show zero-balance accounts
              </label>
            </div>

            {/* Generate Button */}
            <div className="mt-auto flex gap-2">
              <button
                onClick={generateReport}
                disabled={loading}
                className="flex items-center justify-center px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <RefreshCw className="h-4 w-4 mr-2" />
                )}
                Generate Report
              </button>
              <button
                onClick={exportToExcel}
                disabled={reportData.length === 0}
                className="flex items-center justify-center px-4 py-2 text-sm font-medium text-white bg-green-600 rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                title={reportData.length === 0 ? "Generate a report first to export" : "Export to Excel"}
              >
                <Download className="h-4 w-4 mr-2" />
                Export to Excel
              </button>
            </div>
          </div>
          {error && (
            <div className="mt-4 bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-700 flex items-center">
              <AlertCircle className="h-5 w-5 mr-2" />
              {error}
            </div>
          )}
        </div>

        {/* Report Display Section */}
        <div className="bg-white rounded-lg shadow border border-gray-200 overflow-hidden">
          {loading ? (
            <div className="flex items-center justify-center min-h-[400px]">
              <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
              <span className="ml-3 text-gray-600">Generating report...</span>
            </div>
          ) : reportData.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Account Code
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Account Name
                    </th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Debits
                    </th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Credits
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {reportData.map((row) => (
                    <tr key={row.accountCode}>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {row.accountCode}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                        {row.accountName}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 text-right font-mono">
                        {formatCurrency(
                          row.debitBalance,
                          selectedCompanyCurrency
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 text-right font-mono">
                        {formatCurrency(
                          row.creditBalance,
                          selectedCompanyCurrency
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-gray-100">
                  <tr>
                    <td
                      colSpan={2}
                      className="px-6 py-3 text-right text-sm font-bold text-gray-700"
                    >
                      Totals
                    </td>
                    <td
                      className={`px-6 py-3 whitespace-nowrap text-sm font-bold text-right font-mono ${
                        !isBalanced ? "text-red-600" : "text-gray-900"
                      }`}
                    >
                      {formatCurrency(totals.debits, selectedCompanyCurrency)}
                    </td>
                    <td
                      className={`px-6 py-3 whitespace-nowrap text-sm font-bold text-right font-mono ${
                        !isBalanced ? "text-red-600" : "text-gray-900"
                      }`}
                    >
                      {formatCurrency(totals.credits, selectedCompanyCurrency)}
                    </td>
                  </tr>
                  {!isBalanced && (
                    <tr>
                      <td
                        colSpan={4}
                        className="px-6 py-2 text-center text-xs text-red-700 bg-red-50"
                      >
                        The trial balance is out of balance by{" "}
                        {formatCurrency(
                          Math.abs(totals.debits - totals.credits),
                          selectedCompanyCurrency
                        )}
                        .
                      </td>
                    </tr>
                  )}
                </tfoot>
              </table>
            </div>
          ) : (
            <div className="text-center py-20 text-gray-500">
              <FileText className="h-12 w-12 text-gray-300 mx-auto mb-4" />
              <p className="font-medium">No report data</p>
              <p className="text-sm">
                Generate a report to see the trial balance.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default TrialBalanceReport;
