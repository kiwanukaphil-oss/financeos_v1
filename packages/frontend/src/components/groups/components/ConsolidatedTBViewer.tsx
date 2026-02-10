import React, { useState, useEffect } from "react";
import {
  ChevronDown,
  ChevronRight,
  AlertCircle,
  CheckCircle,
  XCircle,
  Filter,
  Search,
  Download,
  Eye,
  EyeOff,
} from "lucide-react";
import { API_URL, getAuthHeaders } from "../../../services/api";

interface ConsolidatedTBEntry {
  accountCode: string;
  accountName: string;
  accountType: string;
  debitBalance: number;
  creditBalance: number;
  netBalance: number;
  companyBreakdown: CompanyAccountBalance[];
  isEliminated: boolean;
  eliminationReason?: string;
}

interface CompanyAccountBalance {
  companyId: string;
  companyName: string;
  originalCurrency: string;
  originalDebit: number;
  originalCredit: number;
  exchangeRate: number;
  rateType: string;
  translatedDebit: number;
  translatedCredit: number;
}

interface ConsolidatedTBResult {
  consolidationGroupId: string;
  period: string;
  consolidationCurrency: string;
  trialBalance: ConsolidatedTBEntry[];
  summary: {
    totalDebits: number;
    totalCredits: number;
    outOfBalance: number;
    isBalanced: boolean;
    totalAccounts: number;
    eliminatedAccounts: number;
    companiesConsolidated: number;
  };
  validation: {
    isBalanced: boolean;
    variance: number;
    errors: string[];
    warnings: string[];
  };
}

interface ConsolidatedTBViewerProps {
  groupId: string;
  period: string;
  groupName: string;
  onClose?: () => void;
}

export const ConsolidatedTBViewer: React.FC<ConsolidatedTBViewerProps> = ({
  groupId,
  period,
  groupName,
  onClose,
}) => {
  const [tbData, setTbData] = useState<ConsolidatedTBResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedAccounts, setExpandedAccounts] = useState<Set<string>>(
    new Set(),
  );
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedAccountType, setSelectedAccountType] = useState<string>("all");
  const [showEliminated, setShowEliminated] = useState(true);
  const [hideZeroBalance, setHideZeroBalance] = useState(true); // Hide zero balance by default

  useEffect(() => {
    fetchConsolidatedTB();
  }, [groupId, period]);

  const fetchConsolidatedTB = async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch(
        `${API_URL}/api/companies/consolidation-groups/${groupId}/trial-balance?period=${period}`,
        { headers: getAuthHeaders() },
      );

      if (!response.ok) {
        throw new Error("Failed to fetch consolidated trial balance");
      }

      const data = await response.json();
      setTbData(data.trialBalance);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error occurred");
    } finally {
      setLoading(false);
    }
  };

  const toggleAccountExpansion = (accountCode: string) => {
    const newExpanded = new Set(expandedAccounts);
    if (newExpanded.has(accountCode)) {
      newExpanded.delete(accountCode);
    } else {
      newExpanded.add(accountCode);
    }
    setExpandedAccounts(newExpanded);
  };

  const formatCurrency = (amount: number, currency: string = "USD") => {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  };

  const formatNumber = (num: number) => {
    return new Intl.NumberFormat("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(num);
  };

  const filterAccounts = (accounts: ConsolidatedTBEntry[]) => {
    return accounts.filter((account) => {
      // Filter by search term
      const matchesSearch =
        account.accountCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
        account.accountName.toLowerCase().includes(searchTerm.toLowerCase());

      // Filter by account type
      const matchesType =
        selectedAccountType === "all" ||
        account.accountType.toLowerCase() === selectedAccountType.toLowerCase();

      // Filter by elimination status
      const matchesElimination = showEliminated || !account.isEliminated;

      // Filter by zero balance
      const isZeroBalance =
        Math.abs(account.debitBalance) < 0.01 &&
        Math.abs(account.creditBalance) < 0.01 &&
        Math.abs(account.netBalance) < 0.01;
      const matchesZeroBalance =
        !hideZeroBalance || !isZeroBalance || account.isEliminated;

      return (
        matchesSearch && matchesType && matchesElimination && matchesZeroBalance
      );
    });
  };

  const groupByAccountType = (accounts: ConsolidatedTBEntry[]) => {
    const groups: Record<string, ConsolidatedTBEntry[]> = {};

    accounts.forEach((account) => {
      const type = account.accountType || "Other";
      if (!groups[type]) {
        groups[type] = [];
      }
      groups[type].push(account);
    });

    // Sort accounts by account code within each group
    for (const type of Object.keys(groups)) {
      groups[type].sort((a, b) => a.accountCode.localeCompare(b.accountCode));
    }

    return groups;
  };

  // Standard financial statement order
  const getAccountTypeOrder = (type: string): number => {
    const order: Record<string, number> = {
      Assets: 1,
      Liabilities: 2,
      Equity: 3,
      "Retained Earnings": 4,
      Revenue: 5,
      Expense: 6,
      Expenses: 6, // Handle both singular and plural
      Other: 99,
    };
    return order[type] || 99;
  };

  const exportToCSV = () => {
    if (!tbData) return;

    const headers = [
      "Account Code",
      "Account Name",
      "Account Type",
      "Debit",
      "Credit",
      "Net Balance",
      "Status",
    ];
    const rows = tbData.trialBalance.map((entry) => [
      entry.accountCode,
      entry.accountName,
      entry.accountType,
      entry.debitBalance.toFixed(2),
      entry.creditBalance.toFixed(2),
      entry.netBalance.toFixed(2),
      entry.isEliminated ? "Eliminated" : "Active",
    ]);

    const csvContent = [
      headers.join(","),
      ...rows.map((row) => row.join(",")),
    ].join("\n");

    const blob = new Blob([csvContent], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `consolidated-tb-${groupName}-${period}.csv`;
    a.click();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">
            Loading consolidated trial balance...
          </p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-6">
        <div className="flex items-start">
          <XCircle className="w-6 h-6 text-red-600 mr-3 flex-shrink-0 mt-0.5" />
          <div>
            <h3 className="text-red-800 font-semibold mb-1">
              Error Loading Trial Balance
            </h3>
            <p className="text-red-700 text-sm">{error}</p>
            <button
              onClick={fetchConsolidatedTB}
              className="mt-3 text-sm text-red-600 hover:text-red-800 font-medium"
            >
              Try Again
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!tbData) {
    return (
      <div className="text-center py-12 text-gray-500">
        No trial balance data available
      </div>
    );
  }

  const filteredAccounts = filterAccounts(tbData.trialBalance);
  const groupedAccounts = groupByAccountType(filteredAccounts);
  // Sort account types in financial statement order: Assets → Liabilities → Equity → Revenue → Expenses
  const accountTypes = Object.keys(groupedAccounts).sort(
    (a, b) => getAccountTypeOrder(a) - getAccountTypeOrder(b),
  );

  return (
    <div className="space-y-6">
      {/* Header Section */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="flex items-start justify-between mb-4">
          <div>
            <h2 className="text-2xl font-bold text-gray-900">
              Consolidated Trial Balance
            </h2>
            <p className="text-gray-600 mt-1">
              {groupName} • Period: {period} • Currency:{" "}
              {tbData.consolidationCurrency}
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={exportToCSV}
              className="flex items-center gap-2 px-4 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg text-gray-700 font-medium transition-colors"
            >
              <Download className="w-4 h-4" />
              Export CSV
            </button>
            {onClose && (
              <button
                onClick={onClose}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg text-gray-700 font-medium transition-colors"
              >
                Close
              </button>
            )}
          </div>
        </div>

        {/* Validation Status */}
        <div
          className={`flex items-start gap-3 p-4 rounded-lg ${
            tbData.validation.isBalanced
              ? "bg-green-50 border border-green-200"
              : "bg-red-50 border border-red-200"
          }`}
        >
          {tbData.validation.isBalanced ? (
            <CheckCircle className="w-6 h-6 text-green-600 flex-shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-6 h-6 text-red-600 flex-shrink-0 mt-0.5" />
          )}
          <div className="flex-1">
            <h3
              className={`font-semibold mb-1 ${
                tbData.validation.isBalanced ? "text-green-800" : "text-red-800"
              }`}
            >
              {tbData.validation.isBalanced
                ? "✓ Trial Balance is Balanced"
                : "⚠ Trial Balance is Out of Balance"}
            </h3>
            {!tbData.validation.isBalanced && (
              <p className="text-red-700 text-sm">
                Variance:{" "}
                {formatCurrency(
                  tbData.validation.variance,
                  tbData.consolidationCurrency,
                )}
              </p>
            )}
            {tbData.validation.errors.length > 0 && (
              <ul className="mt-2 space-y-1">
                {tbData.validation.errors.map((error, idx) => (
                  <li key={idx} className="text-sm text-red-700">
                    • {error}
                  </li>
                ))}
              </ul>
            )}
            {tbData.validation.warnings.length > 0 && (
              <ul className="mt-2 space-y-1">
                {tbData.validation.warnings.map((warning, idx) => (
                  <li key={idx} className="text-sm text-amber-700">
                    ⚠ {warning}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mt-6">
          <div className="bg-blue-50 rounded-lg p-4 border border-blue-100">
            <p className="text-blue-700 text-sm font-medium mb-1">
              Total Debits
            </p>
            <p className="text-blue-900 text-xl font-bold">
              {formatCurrency(
                tbData.summary.totalDebits,
                tbData.consolidationCurrency,
              )}
            </p>
          </div>
          <div className="bg-purple-50 rounded-lg p-4 border border-purple-100">
            <p className="text-purple-700 text-sm font-medium mb-1">
              Total Credits
            </p>
            <p className="text-purple-900 text-xl font-bold">
              {formatCurrency(
                tbData.summary.totalCredits,
                tbData.consolidationCurrency,
              )}
            </p>
          </div>
          <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
            <p className="text-gray-700 text-sm font-medium mb-1">
              Total Accounts
            </p>
            <p className="text-gray-900 text-xl font-bold">
              {tbData.summary.totalAccounts}
            </p>
          </div>
          <div className="bg-amber-50 rounded-lg p-4 border border-amber-100">
            <p className="text-amber-700 text-sm font-medium mb-1">
              Eliminated
            </p>
            <p className="text-amber-900 text-xl font-bold">
              {tbData.summary.eliminatedAccounts}
            </p>
          </div>
          <div className="bg-green-50 rounded-lg p-4 border border-green-100">
            <p className="text-green-700 text-sm font-medium mb-1">Companies</p>
            <p className="text-green-900 text-xl font-bold">
              {tbData.summary.companiesConsolidated}
            </p>
          </div>
        </div>
      </div>

      {/* Filters Section */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {/* Search */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="text"
              placeholder="Search account code or name..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>

          {/* Account Type Filter */}
          <div className="relative">
            <Filter className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
            <select
              value={selectedAccountType}
              onChange={(e) => setSelectedAccountType(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 appearance-none"
            >
              <option value="all">All Account Types</option>
              {accountTypes.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </div>

          {/* Hide Zero Balance Toggle */}
          <div className="flex items-center">
            <button
              onClick={() => setHideZeroBalance(!hideZeroBalance)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium transition-colors ${
                hideZeroBalance
                  ? "bg-purple-100 text-purple-700 hover:bg-purple-200"
                  : "bg-gray-100 text-gray-700 hover:bg-gray-200"
              }`}
            >
              {hideZeroBalance ? (
                <EyeOff className="w-5 h-5" />
              ) : (
                <Eye className="w-5 h-5" />
              )}
              {hideZeroBalance ? "Show" : "Hide"} Zero Balance
            </button>
          </div>

          {/* Show Eliminated Toggle */}
          <div className="flex items-center">
            <button
              onClick={() => setShowEliminated(!showEliminated)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium transition-colors ${
                showEliminated
                  ? "bg-blue-100 text-blue-700 hover:bg-blue-200"
                  : "bg-gray-100 text-gray-700 hover:bg-gray-200"
              }`}
            >
              {showEliminated ? (
                <Eye className="w-5 h-5" />
              ) : (
                <EyeOff className="w-5 h-5" />
              )}
              {showEliminated ? "Hide" : "Show"} Eliminated
            </button>
          </div>
        </div>
      </div>

      {/* Trial Balance Table */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider w-8">
                  {/* Expand icon */}
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  Account Code
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  Account Name
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  Type
                </th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  Debit
                </th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  Credit
                </th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  Net Balance
                </th>
                <th className="px-4 py-3 text-center text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {accountTypes.map((accountType) => (
                <React.Fragment key={accountType}>
                  {/* Account Type Header */}
                  <tr className="bg-gray-100">
                    <td colSpan={8} className="px-4 py-2">
                      <h3 className="font-bold text-gray-800 text-sm uppercase">
                        {accountType}
                      </h3>
                    </td>
                  </tr>

                  {/* Account Rows */}
                  {groupedAccounts[accountType].map((account) => (
                    <React.Fragment key={account.accountCode}>
                      {/* Main Account Row */}
                      <tr
                        className={`hover:bg-gray-50 transition-colors ${
                          account.isEliminated ? "opacity-60" : ""
                        }`}
                      >
                        <td className="px-4 py-3">
                          {account.companyBreakdown.length > 0 && (
                            <button
                              onClick={() =>
                                toggleAccountExpansion(account.accountCode)
                              }
                              className="text-gray-500 hover:text-gray-700"
                            >
                              {expandedAccounts.has(account.accountCode) ? (
                                <ChevronDown className="w-5 h-5" />
                              ) : (
                                <ChevronRight className="w-5 h-5" />
                              )}
                            </button>
                          )}
                        </td>
                        <td className="px-4 py-3 text-sm font-mono text-gray-900">
                          {account.accountCode}
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-900">
                          {account.accountName}
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-600">
                          {account.accountType}
                        </td>
                        <td className="px-4 py-3 text-sm text-right font-mono text-gray-900">
                          {formatNumber(account.debitBalance)}
                        </td>
                        <td className="px-4 py-3 text-sm text-right font-mono text-gray-900">
                          {formatNumber(account.creditBalance)}
                        </td>
                        <td
                          className={`px-4 py-3 text-sm text-right font-mono font-semibold ${
                            account.netBalance >= 0
                              ? "text-green-700"
                              : "text-red-700"
                          }`}
                        >
                          {formatNumber(account.netBalance)}
                        </td>
                        <td className="px-4 py-3 text-center">
                          {account.isEliminated ? (
                            <span
                              className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-red-100 text-red-800"
                              title={account.eliminationReason}
                            >
                              Eliminated
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800">
                              Active
                            </span>
                          )}
                        </td>
                      </tr>

                      {/* Company Breakdown Rows (Expanded) */}
                      {expandedAccounts.has(account.accountCode) &&
                        account.companyBreakdown.map((company, idx) => (
                          <tr
                            key={`${account.accountCode}-${company.companyId}`}
                            className="bg-blue-50"
                          >
                            <td className="px-4 py-2"></td>
                            <td
                              className="px-4 py-2 text-xs text-gray-600"
                              colSpan={2}
                            >
                              <span className="ml-4 flex items-center gap-2">
                                <span className="font-semibold text-blue-700">
                                  {company.companyName}
                                </span>
                                <span className="text-gray-500">
                                  ({company.originalCurrency})
                                </span>
                                {company.rateType !== "none" && (
                                  <span className="text-gray-500">
                                    @ {formatNumber(company.exchangeRate)} (
                                    {company.rateType})
                                  </span>
                                )}
                              </span>
                            </td>
                            <td className="px-4 py-2 text-xs text-gray-600">
                              Original:
                            </td>
                            <td className="px-4 py-2 text-xs text-right font-mono text-gray-700">
                              {formatNumber(company.originalDebit)}
                            </td>
                            <td className="px-4 py-2 text-xs text-right font-mono text-gray-700">
                              {formatNumber(company.originalCredit)}
                            </td>
                            <td className="px-4 py-2 text-xs text-right font-mono text-blue-700 font-semibold">
                              Translated:{" "}
                              {formatNumber(
                                company.translatedDebit -
                                  company.translatedCredit,
                              )}
                            </td>
                            <td></td>
                          </tr>
                        ))}
                    </React.Fragment>
                  ))}

                  {/* Account Type Subtotal */}
                  <tr className="bg-gray-50 font-semibold">
                    <td colSpan={4} className="px-4 py-2 text-sm text-gray-700">
                      {accountType} Subtotal
                    </td>
                    <td className="px-4 py-2 text-sm text-right font-mono text-gray-900">
                      {formatNumber(
                        groupedAccounts[accountType].reduce(
                          (sum, acc) => sum + acc.debitBalance,
                          0,
                        ),
                      )}
                    </td>
                    <td className="px-4 py-2 text-sm text-right font-mono text-gray-900">
                      {formatNumber(
                        groupedAccounts[accountType].reduce(
                          (sum, acc) => sum + acc.creditBalance,
                          0,
                        ),
                      )}
                    </td>
                    <td className="px-4 py-2 text-sm text-right font-mono font-bold text-gray-900">
                      {formatNumber(
                        groupedAccounts[accountType].reduce(
                          (sum, acc) => sum + acc.netBalance,
                          0,
                        ),
                      )}
                    </td>
                    <td></td>
                  </tr>
                </React.Fragment>
              ))}

              {/* Grand Total */}
              <tr className="bg-gray-800 text-white font-bold">
                <td colSpan={4} className="px-4 py-3 text-sm">
                  GRAND TOTAL
                </td>
                <td className="px-4 py-3 text-sm text-right font-mono">
                  {formatNumber(tbData.summary.totalDebits)}
                </td>
                <td className="px-4 py-3 text-sm text-right font-mono">
                  {formatNumber(tbData.summary.totalCredits)}
                </td>
                <td
                  className={`px-4 py-3 text-sm text-right font-mono ${
                    tbData.summary.isBalanced
                      ? "text-green-300"
                      : "text-red-300"
                  }`}
                >
                  {formatNumber(tbData.summary.outOfBalance)}
                </td>
                <td></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* No Results Message */}
      {filteredAccounts.length === 0 && (
        <div className="bg-gray-50 rounded-lg p-12 text-center">
          <p className="text-gray-600">No accounts match your filters</p>
          <button
            onClick={() => {
              setSearchTerm("");
              setSelectedAccountType("all");
              setShowEliminated(true);
              setHideZeroBalance(true);
            }}
            className="mt-4 text-blue-600 hover:text-blue-800 font-medium"
          >
            Clear All Filters
          </button>
        </div>
      )}
    </div>
  );
};
