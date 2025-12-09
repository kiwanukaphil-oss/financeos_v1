import React, { useState, useEffect } from "react";
import {
  FileSpreadsheet,
  RefreshCw,
  Plus,
  Edit,
  Trash2,
  Download,
  Search,
  Filter,
  CheckCircle,
  XCircle,
  AlertCircle,
  Tag,
  Info,
} from "lucide-react";
import { API_URL, getAuthHeaders } from "../../../services/api";

interface GroupCOAAccount {
  id: string;
  consolidationGroupId: string;
  accountCode: string;
  accountName: string;
  accountType: string;
  normalBalance: string;
  financialStatementCategory?: string;
  reportingLineItem?: string;
  parentAccountCode?: string;
  accountLevel: number;
  isControlAccount: boolean;
  isActive: boolean;
  sortOrder?: number;
  description?: string;
  eliminateIntercompany: boolean;
  parentOnlyAccount: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
}

interface GroupCOAStats {
  totalAccounts: number;
  accountsByType: Record<string, number>;
  intercompanyAccounts: number;
  parentOnlyAccounts: number;
}

interface GroupCOAViewerProps {
  groupId: string;
  groupName: string;
  onClose?: () => void;
}

export const GroupCOAViewer: React.FC<GroupCOAViewerProps> = ({
  groupId,
  groupName,
  onClose,
}) => {
  const [accounts, setAccounts] = useState<GroupCOAAccount[]>([]);
  const [stats, setStats] = useState<GroupCOAStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedAccountType, setSelectedAccountType] = useState<string>("all");
  const [showRulesOnly, setShowRulesOnly] = useState(false);

  useEffect(() => {
    fetchGroupCOA();
    fetchStats();
  }, [groupId]);

  const fetchGroupCOA = async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch(
        `${API_URL}/api/companies/consolidation-groups/${groupId}/chart-of-accounts`,
        { headers: getAuthHeaders() }
      );

      if (!response.ok) {
        throw new Error("Failed to fetch Group COA");
      }

      const data = await response.json();
      setAccounts(data.accounts || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error occurred");
    } finally {
      setLoading(false);
    }
  };

  const fetchStats = async () => {
    try {
      const response = await fetch(
        `${API_URL}/api/companies/consolidation-groups/${groupId}/chart-of-accounts/stats`,
        { headers: getAuthHeaders() }
      );

      if (!response.ok) {
        throw new Error("Failed to fetch stats");
      }

      const data = await response.json();
      setStats(data.stats);
    } catch (err) {
      console.error("Error fetching stats:", err);
    }
  };

  const handleSync = async () => {
    setSyncing(true);
    setError(null);

    try {
      const response = await fetch(
        `${API_URL}/api/companies/consolidation-groups/${groupId}/chart-of-accounts/sync`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...getAuthHeaders(),
          },
        }
      );

      if (!response.ok) {
        throw new Error("Failed to sync Group COA");
      }

      const data = await response.json();

      // Refresh data after sync
      await fetchGroupCOA();
      await fetchStats();

      // Show success message
      alert(
        `Sync complete!\n${data.syncResult.newAccounts} new accounts added\n${data.syncResult.updatedAccounts} accounts updated`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sync failed");
    } finally {
      setSyncing(false);
    }
  };

  const toggleEliminateIntercompany = async (account: GroupCOAAccount) => {
    try {
      const response = await fetch(
        `${API_URL}/api/companies/consolidation-groups/${groupId}/chart-of-accounts/${account.id}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            ...getAuthHeaders(),
          },
          body: JSON.stringify({
            eliminateIntercompany: !account.eliminateIntercompany,
          }),
        }
      );

      if (!response.ok) {
        throw new Error("Failed to update account");
      }

      // Update local state
      setAccounts(prev =>
        prev.map(a =>
          a.id === account.id
            ? { ...a, eliminateIntercompany: !a.eliminateIntercompany }
            : a
        )
      );

      // Refresh stats
      await fetchStats();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update account");
    }
  };

  const exportToCSV = () => {
    const headers = [
      "Account Code",
      "Account Name",
      "Account Type",
      "Normal Balance",
      "Eliminate Intercompany",
      "Parent Only",
      "Description",
    ];
    const rows = accounts.map((acc) => [
      acc.accountCode,
      acc.accountName,
      acc.accountType,
      acc.normalBalance,
      acc.eliminateIntercompany ? "Yes" : "No",
      acc.parentOnlyAccount ? "Yes" : "No",
      acc.description || "",
    ]);

    const csvContent = [
      headers.join(","),
      ...rows.map((row) => row.map((cell) => `"${cell}"`).join(",")),
    ].join("\n");

    const blob = new Blob([csvContent], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `group-coa-${groupName}.csv`;
    a.click();
  };

  const filterAccounts = (accounts: GroupCOAAccount[]) => {
    return accounts.filter((account) => {
      // Filter by search term
      const matchesSearch =
        account.accountCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
        account.accountName.toLowerCase().includes(searchTerm.toLowerCase());

      // Filter by account type
      const matchesType =
        selectedAccountType === "all" ||
        account.accountType.toLowerCase() === selectedAccountType.toLowerCase();

      // Filter by rules (show only accounts with special rules)
      const matchesRules =
        !showRulesOnly ||
        account.eliminateIntercompany ||
        account.parentOnlyAccount;

      return matchesSearch && matchesType && matchesRules;
    });
  };

  const groupByAccountType = (accounts: GroupCOAAccount[]) => {
    const groups: Record<string, GroupCOAAccount[]> = {};

    accounts.forEach((account) => {
      const type = account.accountType || "Other";
      if (!groups[type]) {
        groups[type] = [];
      }
      groups[type].push(account);
    });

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

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading Group Chart of Accounts...</p>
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
            <h3 className="text-red-800 font-semibold mb-1">Error Loading Group COA</h3>
            <p className="text-red-700 text-sm">{error}</p>
            <button
              onClick={fetchGroupCOA}
              className="mt-3 text-sm text-red-600 hover:text-red-800 font-medium"
            >
              Try Again
            </button>
          </div>
        </div>
      </div>
    );
  }

  const filteredAccounts = filterAccounts(accounts);
  const groupedAccounts = groupByAccountType(filteredAccounts);
  // Sort account types in financial statement order: Assets → Liabilities → Equity → Revenue → Expenses
  const accountTypes = Object.keys(groupedAccounts).sort(
    (a, b) => getAccountTypeOrder(a) - getAccountTypeOrder(b)
  );

  return (
    <div className="space-y-6">
      {/* Header Section */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="flex items-start justify-between mb-4">
          <div>
            <h2 className="text-2xl font-bold text-gray-900">
              Group Chart of Accounts
            </h2>
            <p className="text-gray-600 mt-1">{groupName}</p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={handleSync}
              disabled={syncing}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white rounded-lg font-medium transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${syncing ? "animate-spin" : ""}`} />
              {syncing ? "Syncing..." : "Sync from Companies"}
            </button>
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

        {/* Info Banner */}
        <div className="flex items-start gap-3 p-4 rounded-lg bg-blue-50 border border-blue-200 mb-4">
          <Info className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
          <div className="flex-1">
            <h3 className="font-semibold text-blue-800 mb-1">About Group COA</h3>
            <p className="text-blue-700 text-sm">
              The Group Chart of Accounts is the standardized account structure used across
              all member companies in this consolidation group. Click "Sync from Companies" to
              automatically discover and add new accounts from member companies.
            </p>
          </div>
        </div>

        {/* Summary Cards */}
        {stats && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-blue-50 rounded-lg p-4 border border-blue-100">
              <p className="text-blue-700 text-sm font-medium mb-1">Total Accounts</p>
              <p className="text-blue-900 text-2xl font-bold">{stats.totalAccounts}</p>
            </div>
            <div className="bg-purple-50 rounded-lg p-4 border border-purple-100">
              <p className="text-purple-700 text-sm font-medium mb-1">
                Asset Accounts
              </p>
              <p className="text-purple-900 text-2xl font-bold">
                {stats.accountsByType["Assets"] || 0}
              </p>
            </div>
            <div className="bg-amber-50 rounded-lg p-4 border border-amber-100">
              <p className="text-amber-700 text-sm font-medium mb-1">
                Intercompany Elimination
              </p>
              <p className="text-amber-900 text-2xl font-bold">
                {stats.intercompanyAccounts}
              </p>
            </div>
            <div className="bg-green-50 rounded-lg p-4 border border-green-100">
              <p className="text-green-700 text-sm font-medium mb-1">Parent Only</p>
              <p className="text-green-900 text-2xl font-bold">
                {stats.parentOnlyAccounts}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Filters Section */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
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

          {/* Show Rules Only Toggle */}
          <div className="flex items-center">
            <button
              onClick={() => setShowRulesOnly(!showRulesOnly)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium transition-colors ${
                showRulesOnly
                  ? "bg-blue-100 text-blue-700 hover:bg-blue-200"
                  : "bg-gray-100 text-gray-700 hover:bg-gray-200"
              }`}
            >
              <Tag className="w-5 h-5" />
              {showRulesOnly ? "Showing" : "Show"} Accounts with Rules
            </button>
          </div>
        </div>
      </div>

      {/* Accounts Table */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  Account Code
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  Account Name
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  Type
                </th>
                <th className="px-4 py-3 text-center text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  Normal Balance
                </th>
                <th className="px-4 py-3 text-center text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  Consolidation Rules
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  Description
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {accountTypes.map((accountType) => (
                <React.Fragment key={accountType}>
                  {/* Account Type Header */}
                  <tr className="bg-gray-100">
                    <td colSpan={6} className="px-4 py-2">
                      <h3 className="font-bold text-gray-800 text-sm uppercase">
                        {accountType}
                      </h3>
                    </td>
                  </tr>

                  {/* Account Rows */}
                  {groupedAccounts[accountType].map((account) => (
                    <tr key={account.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-4 py-3 text-sm font-mono text-gray-900 font-medium">
                        {account.accountCode}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-900">
                        {account.accountName}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-600">
                        {account.accountType}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span
                          className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${
                            account.normalBalance === "debit"
                              ? "bg-blue-100 text-blue-800"
                              : "bg-purple-100 text-purple-800"
                          }`}
                        >
                          {account.normalBalance}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            onClick={() => toggleEliminateIntercompany(account)}
                            className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                              account.eliminateIntercompany
                                ? "bg-red-100 text-red-800 hover:bg-red-200"
                                : "bg-gray-100 text-gray-500 hover:bg-gray-200"
                            }`}
                            title={account.eliminateIntercompany
                              ? "Click to include in consolidation"
                              : "Click to mark as intercompany (eliminate)"
                            }
                          >
                            {account.eliminateIntercompany ? "IC Elim" : "Include"}
                          </button>
                          {account.parentOnlyAccount && (
                            <span
                              className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800"
                              title="Parent company only"
                            >
                              Parent Only
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-600">
                        {account.description || "-"}
                      </td>
                    </tr>
                  ))}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* No Results Message */}
      {filteredAccounts.length === 0 && (
        <div className="bg-gray-50 rounded-lg p-12 text-center">
          <FileSpreadsheet className="w-16 h-16 mx-auto mb-4 text-gray-300" />
          <p className="text-gray-600 mb-2">
            {accounts.length === 0
              ? "No accounts in Group COA yet"
              : "No accounts match your filters"}
          </p>
          {accounts.length === 0 ? (
            <button
              onClick={handleSync}
              disabled={syncing}
              className="mt-4 px-6 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white rounded-lg font-medium transition-colors"
            >
              <RefreshCw
                className={`w-4 h-4 inline mr-2 ${syncing ? "animate-spin" : ""}`}
              />
              Sync from Member Companies
            </button>
          ) : (
            <button
              onClick={() => {
                setSearchTerm("");
                setSelectedAccountType("all");
                setShowRulesOnly(false);
              }}
              className="mt-4 text-blue-600 hover:text-blue-800 font-medium"
            >
              Clear All Filters
            </button>
          )}
        </div>
      )}
    </div>
  );
};
