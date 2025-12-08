import React, { useState, useEffect } from "react";
import {
  FileText,
  Calendar,
  DollarSign,
  Building,
  Search,
  Filter,
  Download,
  Eye,
  ChevronDown,
  ChevronRight,
  TrendingUp,
  AlertCircle,
  BarChart3,
  RefreshCw,
  Users,
  Globe,
} from "lucide-react";
import { formatDate } from "../utils/dateUtils";
import { API_URL, getAuthHeaders } from "../services/api";

const API_BASE = `${API_URL}/api`;

interface Company {
  id: string;
  name: string;
  functionalCurrency: string;
}

interface Account {
  id: string;
  accountCode: string;
  accountName: string;
  accountType: string;
}

interface TransactionLine {
  id: string;
  accountId: string;
  account: Account;
  debitAmountFunctional: number;
  creditAmountFunctional: number;
  lineDescription: string;
  lineNumber: number;
  expenseFunction?: string;
  revenueType?: string;
  businessSegment?: string;
  department?: string;
  projectCode?: string;
  costCenter?: string;
  notes?: string;
}

interface FinancialTransaction {
  id: string;
  transactionDate: string;
  period: string;
  referenceNumber: string;
  description: string;
  totalAmountFunctional: number;
  functionalCurrency: string;
  sourceSystem: string;
  department?: string;
  projectCode?: string;
  businessSegment?: string;
  lines: TransactionLine[];
}

const GLViewer: React.FC = () => {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [selectedCompany, setSelectedCompany] = useState("");
  const [transactions, setTransactions] = useState<FinancialTransaction[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedPeriod, setSelectedPeriod] = useState("");
  const [expandedTransactions, setExpandedTransactions] = useState<Set<string>>(
    new Set()
  );
  const [filterAccount, setFilterAccount] = useState("");
  const [accounts, setAccounts] = useState<Account[]>([]);

  // Summary statistics
  const [summary, setSummary] = useState({
    totalTransactions: 0,
    totalDebits: 0,
    totalCredits: 0,
    uniqueAccounts: 0,
    dateRange: { start: "", end: "" },
  });

  useEffect(() => {
    fetchCompanies();
  }, []);

  useEffect(() => {
    if (selectedCompany) {
      fetchAccounts();
      fetchTransactions();
    }
  }, [selectedCompany, selectedPeriod]);

  const fetchCompanies = async () => {
    try {
      const response = await fetch(`${API_BASE}/companies`, { headers: getAuthHeaders() });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();
      const companies = data.companies || [];
      setCompanies(companies);

      if (companies.length > 0) {
        setSelectedCompany(companies[0].id);
      }
    } catch (error) {
      setError("Failed to fetch companies");
      console.error("Error fetching companies:", error);
    }
  };

  const fetchAccounts = async () => {
    try {
      const response = await fetch(
        `${API_BASE}/companies/${selectedCompany}/accounts`,
        { headers: getAuthHeaders() }
      );
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();
      setAccounts(data.accounts || []);
    } catch (error) {
      console.error("Error fetching accounts:", error);
    }
  };

  const fetchTransactions = async () => {
    if (!selectedCompany) return;

    setLoading(true);
    setError(null);

    try {
      let url = `${API_BASE}/companies/${selectedCompany}/transactions`;
      const params = new URLSearchParams();

      if (selectedPeriod) {
        params.append("period", selectedPeriod);
      }
      if (searchTerm) {
        params.append("search", searchTerm);
      }
      if (filterAccount) {
        params.append("accountId", filterAccount);
      }

      if (params.toString()) {
        url += `?${params.toString()}`;
      }

      const response = await fetch(url, { headers: getAuthHeaders() });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();
      const transactionData = data.transactions || [];

      setTransactions(transactionData);
      calculateSummary(transactionData);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Failed to fetch transactions"
      );
      console.error("Error fetching transactions:", error);
    } finally {
      setLoading(false);
    }
  };

  const calculateSummary = (transactionData: FinancialTransaction[]) => {
    if (!transactionData || transactionData.length === 0) {
      setSummary({
        totalTransactions: 0,
        totalDebits: 0,
        totalCredits: 0,
        uniqueAccounts: 0,
        dateRange: { start: "", end: "" },
      });
      return;
    }

    const totalDebits = transactionData.reduce(
      (sum, txn) =>
        sum +
        (txn.lines || []).reduce(
          (lineSum, line) => lineSum + (line.debitAmountFunctional || 0),
          0
        ),
      0
    );

    const totalCredits = transactionData.reduce(
      (sum, txn) =>
        sum +
        (txn.lines || []).reduce(
          (lineSum, line) => lineSum + (line.creditAmountFunctional || 0),
          0
        ),
      0
    );

    const uniqueAccountIds = new Set();
    transactionData.forEach((txn) =>
      (txn.lines || []).forEach((line) => uniqueAccountIds.add(line.accountId))
    );

    const dates = transactionData
      .map((txn) => new Date(txn.transactionDate))
      .sort();

    setSummary({
      totalTransactions: transactionData.length,
      totalDebits,
      totalCredits,
      uniqueAccounts: uniqueAccountIds.size,
      dateRange: {
        start: dates.length > 0 ? formatDate(dates[0].toISOString()) : "",
        end: dates.length > 0 ? formatDate(dates[dates.length - 1].toISOString()) : "",
      },
    });
  };

  const toggleTransaction = (transactionId: string) => {
    const newExpanded = new Set(expandedTransactions);
    if (newExpanded.has(transactionId)) {
      newExpanded.delete(transactionId);
    } else {
      newExpanded.add(transactionId);
    }
    setExpandedTransactions(newExpanded);
  };

  const formatCurrency = (amount: number, currency = "USD") => {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(Math.abs(amount));
  };

  // Using formatDate from dateUtils to avoid timezone issues

  const isBalanced =
    Math.abs(summary.totalDebits - summary.totalCredits) < 0.01;
  const selectedCompanyData = companies.find((c) => c.id === selectedCompany);

  if (companies.length === 0) {
    return (
      <div className="p-6">
        <div className="flex items-center justify-center min-h-96">
          <div className="text-center">
            <Building className="h-16 w-16 text-gray-300 mx-auto mb-4" />
            <p className="text-lg font-medium text-gray-900 mb-2">
              No Companies Found
            </p>
            <p className="text-gray-600 mb-6">
              Please add companies to view GL transactions
            </p>
            <button className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg">
              Add Company
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 bg-gray-50 min-h-screen">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">
            Transaction Report
          </h1>
          <p className="text-gray-600">
            View and analyze GL transactions{selectedCompanyData ? ` for ${selectedCompanyData.name}` : ""}
          </p>
          <div className="mt-2 flex items-center space-x-4 text-sm text-gray-500">
            <span
              className={`inline-flex items-center ${
                error ? "text-red-500" : "text-green-500"
              }`}
            >
              <div
                className={`w-2 h-2 rounded-full mr-2 ${
                  error ? "bg-red-500" : "bg-green-500"
                }`}
              ></div>
              {error ? "Connection Error" : "System Connected"}
            </span>
            <span>📊 Real-time Data</span>
            <span>⚡ Live Analysis</span>
          </div>
        </div>

        {/* Error Alert */}
        {error && (
          <div className="mb-6 bg-red-50 border border-red-200 rounded-lg p-4">
            <div className="flex items-center">
              <AlertCircle className="h-5 w-5 text-red-400 mr-3" />
              <div>
                <p className="text-red-800 font-medium">Error</p>
                <p className="text-red-700 text-sm">{error}</p>
              </div>
              <button
                onClick={fetchTransactions}
                className="ml-auto bg-red-100 hover:bg-red-200 text-red-800 px-3 py-1 rounded text-sm"
              >
                Retry
              </button>
            </div>
          </div>
        )}

        {/* Stats Overview */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          <div className="bg-white rounded-lg shadow p-6 border-l-4 border-blue-500">
            <div className="flex items-center">
              <FileText className="h-8 w-8 text-blue-600" />
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">
                  Total Transactions
                </p>
                <p className="text-2xl font-bold text-gray-900">
                  {summary.totalTransactions}
                </p>
                <p className="text-xs text-gray-500 mt-1">
                  {summary.dateRange.start && summary.dateRange.end
                    ? `${summary.dateRange.start} - ${summary.dateRange.end}`
                    : "No date range"}
                </p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-6 border-l-4 border-green-500">
            <div className="flex items-center">
              <TrendingUp className="h-8 w-8 text-green-600" />
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">
                  Total Debits
                </p>
                <p className="text-2xl font-bold text-gray-900">
                  {formatCurrency(
                    summary.totalDebits,
                    selectedCompanyData?.functionalCurrency
                  )}
                </p>
                <p className="text-xs text-gray-500 mt-1">All debit entries</p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-6 border-l-4 border-yellow-500">
            <div className="flex items-center">
              <DollarSign className="h-8 w-8 text-yellow-600" />
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">
                  Total Credits
                </p>
                <p className="text-2xl font-bold text-gray-900">
                  {formatCurrency(
                    summary.totalCredits,
                    selectedCompanyData?.functionalCurrency
                  )}
                </p>
                <p className="text-xs text-gray-500 mt-1">All credit entries</p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-6 border-l-4 border-purple-500">
            <div className="flex items-center">
              <Building className="h-8 w-8 text-purple-600" />
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">
                  Unique Accounts
                </p>
                <p className="text-2xl font-bold text-gray-900">
                  {summary.uniqueAccounts}
                </p>
                <p
                  className={`text-xs mt-1 ${
                    isBalanced ? "text-green-600" : "text-red-600"
                  }`}
                >
                  {isBalanced ? "✓ Balanced" : "⚠ Unbalanced"}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="bg-white rounded-lg shadow border border-gray-200 p-6 mb-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-bold text-gray-900">
              Filters & Search
            </h2>
            <button
              onClick={fetchTransactions}
              className="p-2 text-gray-400 hover:text-gray-600 rounded hover:bg-gray-100"
              title="Refresh data"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Company Selection */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                <Building className="inline h-4 w-4 mr-1" />
                Company
              </label>
              <select
                value={selectedCompany}
                onChange={(e) => setSelectedCompany(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                {companies.map((company) => (
                  <option key={company.id} value={company.id}>
                    {company.name} ({company.functionalCurrency})
                  </option>
                ))}
              </select>
            </div>

            {/* Period Filter */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                <Calendar className="inline h-4 w-4 mr-1" />
                Period (YYYY-MM)
              </label>
              <input
                type="text"
                value={selectedPeriod}
                onChange={(e) => setSelectedPeriod(e.target.value)}
                placeholder="2024-08"
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>

            {/* Account Filter */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                <BarChart3 className="inline h-4 w-4 mr-1" />
                Account
              </label>
              <select
                value={filterAccount}
                onChange={(e) => setFilterAccount(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                <option value="">All Accounts ({accounts.length})</option>
                {accounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.accountCode} - {account.accountName}
                  </option>
                ))}
              </select>
            </div>

            {/* Search */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                <Search className="inline h-4 w-4 mr-1" />
                Search
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Reference, description..."
                  className="w-full px-3 py-2 pl-10 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
                <Search className="h-4 w-4 text-gray-400 absolute left-3 top-3" />
              </div>
            </div>
          </div>

          <div className="flex justify-end mt-6">
            <button
              onClick={fetchTransactions}
              disabled={loading}
              className="flex items-center px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {loading ? (
                <>
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                  Loading...
                </>
              ) : (
                <>
                  <Filter className="h-4 w-4 mr-2" />
                  Apply Filters
                </>
              )}
            </button>
          </div>
        </div>

        {/* Transactions List */}
        <div className="bg-white rounded-lg shadow border border-gray-200">
          <div className="px-6 py-4 border-b border-gray-200 bg-gray-50">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-gray-900">
                Transaction History
                {transactions.length > 0 && (
                  <span className="ml-2 text-sm font-normal text-gray-600">
                    ({transactions.length} transactions)
                  </span>
                )}
              </h2>
              <div className="flex items-center space-x-4">
                {!isBalanced && transactions.length > 0 && (
                  <div className="flex items-center text-red-600 text-sm">
                    <AlertCircle className="h-4 w-4 mr-1" />
                    Trial Balance Issue
                  </div>
                )}
                <button className="flex items-center px-3 py-1 text-sm bg-gray-100 hover:bg-gray-200 text-gray-700 rounded">
                  <Download className="h-4 w-4 mr-1" />
                  Export
                </button>
              </div>
            </div>
          </div>

          <div className="divide-y divide-gray-200">
            {loading ? (
              <div className="p-12 text-center">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
                <p className="text-gray-600 text-lg">Loading transactions...</p>
                <p className="text-gray-500 text-sm mt-2">
                  Analyzing financial data...
                </p>
              </div>
            ) : transactions.length === 0 ? (
              <div className="p-12 text-center text-gray-500">
                <FileText className="h-16 w-16 text-gray-300 mx-auto mb-4" />
                <p className="text-xl font-medium mb-2">
                  No transactions found
                </p>
                <p className="text-gray-400 mb-6">
                  Try adjusting your filters or upload some GL data to get
                  started
                </p>
                <button className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg">
                  Upload GL Data
                </button>
              </div>
            ) : (
              transactions.map((transaction) => (
                <div
                  key={transaction.id}
                  className="hover:bg-gray-50 transition-colors"
                >
                  {/* Transaction Header */}
                  <div
                    className="flex items-center justify-between cursor-pointer p-6"
                    onClick={() => toggleTransaction(transaction.id)}
                  >
                    <div className="flex items-center space-x-4">
                      <div className="flex-shrink-0">
                        {expandedTransactions.has(transaction.id) ? (
                          <ChevronDown className="h-5 w-5 text-gray-400" />
                        ) : (
                          <ChevronRight className="h-5 w-5 text-gray-400" />
                        )}
                      </div>

                      <div className="flex-shrink-0">
                        <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
                          <FileText className="h-5 w-5 text-blue-600" />
                        </div>
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center space-x-3">
                          <h3 className="text-lg font-semibold text-gray-900">
                            {transaction.referenceNumber}
                          </h3>
                          <span className="px-3 py-1 text-xs font-medium bg-blue-100 text-blue-800 rounded-full">
                            {transaction.sourceSystem}
                          </span>
                          <span className="text-sm text-gray-500">
                            {transaction.period}
                          </span>
                        </div>
                        <p className="text-gray-600 mt-1 truncate">
                          {transaction.description}
                        </p>
                        <p className="text-xs text-gray-500 mt-1">
                          {(transaction.lines || []).length} line items
                        </p>
                      </div>
                    </div>

                    <div className="text-right flex-shrink-0">
                      <p className="text-sm text-gray-500 mb-1">
                        {formatDate(transaction.transactionDate)}
                      </p>
                      <p className="text-xl font-bold text-gray-900">
                        {formatCurrency(
                          transaction.totalAmountFunctional,
                          transaction.functionalCurrency
                        )}
                      </p>
                      <p className="text-xs text-gray-500">
                        {transaction.functionalCurrency}
                      </p>
                    </div>
                  </div>

                  {/* Transaction Lines */}
                  {expandedTransactions.has(transaction.id) && (
                    <div className="px-6 pb-6">
                      <div className="bg-gray-50 rounded-lg p-6 border border-gray-200">
                        <div className="flex items-center justify-between mb-4">
                          <h4 className="text-lg font-semibold text-gray-900">
                            Transaction Details
                          </h4>
                          <span className="text-sm text-gray-500">
                            {(transaction.lines || []).length} entries
                          </span>
                        </div>

                        <div className="overflow-x-auto">
                          <table className="min-w-full">
                            <thead>
                              <tr className="border-b border-gray-200">
                                <th className="text-left py-3 px-2 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                                  Account
                                </th>
                                <th className="text-left py-3 px-2 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                                  Description
                                </th>
                                <th className="text-right py-3 px-2 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                                  Debit
                                </th>
                                <th className="text-right py-3 px-2 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                                  Credit
                                </th>
                                <th className="text-left py-3 px-2 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                                  Classification
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-200">
                              {(transaction.lines || []).map((line, index) => (
                                <tr
                                  key={line.id}
                                  className={
                                    index % 2 === 0 ? "bg-white" : "bg-gray-50"
                                  }
                                >
                                  <td className="py-4 px-2">
                                    <div>
                                      <div className="font-semibold text-gray-900">
                                        {line.account.accountCode}
                                      </div>
                                      <div className="text-sm text-gray-500 mt-1">
                                        {line.account.accountName}
                                      </div>
                                      <div className="text-xs text-gray-400 mt-1">
                                        {line.account.accountType}
                                      </div>
                                    </div>
                                  </td>
                                  <td className="py-4 px-2 text-gray-900">
                                    {line.lineDescription ||
                                      transaction.description}
                                  </td>
                                  <td className="py-4 px-2 text-right font-mono">
                                    {line.debitAmountFunctional > 0 ? (
                                      <span className="text-green-600 font-semibold">
                                        {formatCurrency(
                                          line.debitAmountFunctional,
                                          transaction.functionalCurrency
                                        )}
                                      </span>
                                    ) : (
                                      <span className="text-gray-400">—</span>
                                    )}
                                  </td>
                                  <td className="py-4 px-2 text-right font-mono">
                                    {line.creditAmountFunctional > 0 ? (
                                      <span className="text-red-600 font-semibold">
                                        {formatCurrency(
                                          line.creditAmountFunctional,
                                          transaction.functionalCurrency
                                        )}
                                      </span>
                                    ) : (
                                      <span className="text-gray-400">—</span>
                                    )}
                                  </td>
                                  <td className="py-4 px-2">
                                    {line.expenseFunction ||
                                    line.revenueType ? (
                                      <span className="px-2 py-1 text-xs font-medium bg-purple-100 text-purple-800 rounded-full">
                                        {line.expenseFunction ||
                                          line.revenueType}
                                      </span>
                                    ) : (
                                      <span className="text-gray-400 text-sm">
                                        —
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default GLViewer;
