// components/Reports/TrialBalanceReport.tsx
import React, { useState, useEffect } from "react";
import {
  Loader2,
  RefreshCw,
  AlertCircle,
  FileText,
  BarChartHorizontal,
} from "lucide-react";

const API_BASE = "http://localhost:3001/api";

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
  const [reportData, setReportData] = useState<TrialBalanceRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // --- Data Fetching ---
  useEffect(() => {
    // Fetch companies on initial component mount
    const fetchCompanies = async () => {
      try {
        const response = await fetch(`${API_BASE}/companies`);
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
      const response = await fetch(
        `${API_BASE}/gl-upload/reports/trial-balance?period=${reportPeriod}&companyId=${selectedCompany}`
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

            {/* Period Input */}
            <div className="flex-1 min-w-[150px]">
              <label
                htmlFor="period-input"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Period (YYYY-MM)
              </label>
              <input
                id="period-input"
                type="text"
                value={reportPeriod}
                onChange={(e) => setReportPeriod(e.target.value)}
                placeholder="YYYY-MM"
                className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {/* Generate Button */}
            <div className="mt-auto">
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
