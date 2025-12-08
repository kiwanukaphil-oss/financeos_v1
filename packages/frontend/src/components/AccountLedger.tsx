import React, { useState, useEffect } from "react";
import {
  FileText,
  Calendar,
  DollarSign,
  Building,
  Search,
  Filter,
  Download,
  ChevronDown,
  ChevronRight,
  AlertCircle,
  RefreshCw,
  Users,
  X,
  TrendingUp,
  TrendingDown,
} from "lucide-react";
import { formatDate } from "../utils/dateUtils";
import { API_URL, getAuthHeaders } from "../services/api";

const API_BASE = `${API_URL}/api`;

interface ConsolidationGroup {
  id: string;
  groupName: string;
  groupCode: string;
  parentCompanyId: string;
  consolidationCurrency: string;
  isActive: boolean;
}

interface Company {
  id: string;
  name: string;
  functionalCurrency: string;
  countryCode?: string;
}

interface Account {
  id: string;
  accountCode: string;
  accountName: string;
  accountType: string;
  normalBalance: string;
}

interface JournalLine {
  id: string;
  accountCode: string;
  accountName: string;
  accountType: string;
  description: string;
  debit: number;
  credit: number;
  expenseFunction?: string;
  revenueType?: string;
  department?: string;
  projectCode?: string;
}

interface JournalEntry {
  id: string;
  date: string;
  reference: string;
  description: string;
  lines: JournalLine[];
}

interface LedgerTransaction {
  lineId: string;
  transactionId: string;
  date: string;
  reference: string;
  description: string;
  debit: number;
  credit: number;
  balance: number;
  period: string;
  sourceSystem: string;
  journalEntry: JournalEntry;
}

interface LedgerResponse {
  success: boolean;
  account: Account;
  dateRange: {
    startDate: string;
    endDate: string;
  };
  openingBalance: number;
  closingBalance: number;
  transactions: LedgerTransaction[];
  summary: {
    transactionCount: number;
    totalDebits: number;
    totalCredits: number;
    netMovement: number;
  };
}

interface GroupMember {
  id: string;
  companyId: string;
  company: Company;
}

const AccountLedger: React.FC = () => {
  // Data state
  const [groups, setGroups] = useState<ConsolidationGroup[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [groupMembers, setGroupMembers] = useState<GroupMember[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [ledgerData, setLedgerData] = useState<LedgerResponse | null>(null);

  // Selection state
  const [selectedGroup, setSelectedGroup] = useState("");
  const [selectedCompany, setSelectedCompany] = useState("");
  const [selectedAccount, setSelectedAccount] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [filter, setFilter] = useState<"all" | "debit" | "credit">("all");

  // UI state
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedTransaction, setExpandedTransaction] = useState<string | null>(
    null
  );

  // Fetch consolidation groups on mount
  useEffect(() => {
    fetchGroups();
  }, []);

  // Fetch group members when group is selected
  useEffect(() => {
    if (selectedGroup) {
      fetchGroupMembers(selectedGroup);
    } else {
      setGroupMembers([]);
      setSelectedCompany("");
    }
  }, [selectedGroup]);

  // Fetch accounts when company is selected
  useEffect(() => {
    if (selectedCompany) {
      fetchAccounts(selectedCompany);
    } else {
      setAccounts([]);
      setSelectedAccount("");
    }
  }, [selectedCompany]);

  // Set default date range to current month
  useEffect(() => {
    const today = new Date();
    const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);
    const lastDay = new Date(today.getFullYear(), today.getMonth() + 1, 0);

    setStartDate(firstDay.toISOString().split("T")[0]);
    setEndDate(lastDay.toISOString().split("T")[0]);
  }, []);

  const fetchGroups = async () => {
    try {
      const response = await fetch(`${API_BASE}/companies/consolidation-groups`, { headers: getAuthHeaders() });
      const data = await response.json();
      if (data.success) {
        setGroups(data.consolidationGroups || []);
      }
    } catch (error) {
      console.error("Error fetching groups:", error);
      setError("Failed to fetch consolidation groups");
    }
  };

  const fetchGroupMembers = async (groupId: string) => {
    try {
      const group = groups.find((g) => g.id === groupId);
      if (!group) return;

      const response = await fetch(
        `${API_BASE}/companies/${group.parentCompanyId}/relationships`,
        { headers: getAuthHeaders() }
      );
      if (response.ok) {
        const data = await response.json();
        const activeMembers = (data.relationships?.asParent || [])
          .filter((rel: any) => !rel.disposalDate)
          .map((rel: any) => ({
            id: rel.id,
            companyId: rel.subsidiaryCompany.id,
            company: rel.subsidiaryCompany,
          }));

        // Add parent company to the list
        const parentResponse = await fetch(`${API_BASE}/companies`, { headers: getAuthHeaders() });
        const companiesData = await parentResponse.json();
        const parentCompany = companiesData.companies?.find(
          (c: Company) => c.id === group.parentCompanyId
        );

        if (parentCompany) {
          setGroupMembers([
            {
              id: "parent",
              companyId: parentCompany.id,
              company: parentCompany,
            },
            ...activeMembers,
          ]);
        } else {
          setGroupMembers(activeMembers);
        }
      }
    } catch (error) {
      console.error("Error fetching group members:", error);
      setGroupMembers([]);
    }
  };

  const fetchAccounts = async (companyId: string) => {
    try {
      const response = await fetch(
        `${API_BASE}/gl-upload/companies/${companyId}/accounts`,
        { headers: getAuthHeaders() }
      );
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();
      setAccounts(data.accounts || []);
    } catch (error) {
      console.error("Error fetching accounts:", error);
      setError("Failed to fetch accounts");
    }
  };

  const fetchLedger = async () => {
    if (!selectedAccount || !selectedCompany || !startDate || !endDate) {
      setError("Please select all required fields");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams({
        companyId: selectedCompany,
        startDate,
        endDate,
        filter,
      });

      const response = await fetch(
        `${API_BASE}/gl-upload/accounts/${selectedAccount}/ledger?${params}`,
        { headers: getAuthHeaders() }
      );

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const data: LedgerResponse = await response.json();
      setLedgerData(data);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Failed to fetch ledger data"
      );
      console.error("Error fetching ledger:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleExport = () => {
    if (!ledgerData) return;

    const csvRows = [
      [
        "Date",
        "Reference",
        "Description",
        "Debit",
        "Credit",
        "Balance",
      ].join(","),
      [
        "",
        "",
        "Opening Balance",
        "",
        "",
        ledgerData.openingBalance.toFixed(2),
      ].join(","),
    ];

    ledgerData.transactions.forEach((txn) => {
      csvRows.push(
        [
          formatDate(txn.date),
          txn.reference,
          `"${txn.description.replace(/"/g, '""')}"`,
          txn.debit.toFixed(2),
          txn.credit.toFixed(2),
          txn.balance.toFixed(2),
        ].join(",")
      );
    });

    csvRows.push(
      [
        "",
        "",
        "Closing Balance",
        "",
        "",
        ledgerData.closingBalance.toFixed(2),
      ].join(",")
    );

    const csvContent = csvRows.join("\n");
    const blob = new Blob([csvContent], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Account_Ledger_${ledgerData.account.accountCode}_${startDate}_${endDate}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
  };

  const formatCurrency = (amount: number) => {
    const selectedCompanyData = groupMembers.find(
      (m) => m.companyId === selectedCompany
    )?.company;
    const currency = selectedCompanyData?.functionalCurrency || "USD";

    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency,
      minimumFractionDigits: 2,
    }).format(Math.abs(amount));
  };

  // Using formatDate from dateUtils to avoid timezone issues

  const selectedCompanyData = groupMembers.find(
    (m) => m.companyId === selectedCompany
  )?.company;

  return (
    <div className="p-6 bg-gray-50 min-h-screen">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">
            Account Ledger
          </h1>
          <p className="text-gray-600">
            View detailed transaction history for individual accounts with
            opening and closing balances
          </p>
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
                onClick={() => setError(null)}
                className="ml-auto text-red-400 hover:text-red-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>
        )}

        {/* Selection Filters */}
        <div className="bg-white rounded-lg shadow border border-gray-200 p-6 mb-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-bold text-gray-900">
              Select Account & Date Range
            </h2>
            <button
              onClick={() => setError(null)}
              className="p-2 text-gray-400 hover:text-gray-600 rounded hover:bg-gray-100"
              title="Refresh"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-4">
            {/* Consolidation Group */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                <Users className="inline h-4 w-4 mr-1" />
                Consolidation Group
              </label>
              <select
                value={selectedGroup}
                onChange={(e) => setSelectedGroup(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Select a group...</option>
                {groups.map((group) => (
                  <option key={group.id} value={group.id}>
                    {group.groupName} ({group.groupCode})
                  </option>
                ))}
              </select>
            </div>

            {/* Company */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                <Building className="inline h-4 w-4 mr-1" />
                Company
              </label>
              <select
                value={selectedCompany}
                onChange={(e) => setSelectedCompany(e.target.value)}
                disabled={!selectedGroup}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100 disabled:cursor-not-allowed"
              >
                <option value="">Select a company...</option>
                {groupMembers.map((member) => (
                  <option key={member.id} value={member.companyId}>
                    {member.company.name} ({member.company.functionalCurrency})
                  </option>
                ))}
              </select>
            </div>

            {/* Account */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                <FileText className="inline h-4 w-4 mr-1" />
                Account
              </label>
              <select
                value={selectedAccount}
                onChange={(e) => setSelectedAccount(e.target.value)}
                disabled={!selectedCompany}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100 disabled:cursor-not-allowed"
              >
                <option value="">Select an account...</option>
                {accounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.accountCode} - {account.accountName}
                  </option>
                ))}
              </select>
            </div>

            {/* Start Date */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                <Calendar className="inline h-4 w-4 mr-1" />
                Start Date
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {/* End Date */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                <Calendar className="inline h-4 w-4 mr-1" />
                End Date
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {/* Filter */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                <Filter className="inline h-4 w-4 mr-1" />
                Transaction Filter
              </label>
              <select
                value={filter}
                onChange={(e) =>
                  setFilter(e.target.value as "all" | "debit" | "credit")
                }
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="all">All Transactions</option>
                <option value="debit">Debits Only</option>
                <option value="credit">Credits Only</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              onClick={fetchLedger}
              disabled={
                loading ||
                !selectedAccount ||
                !selectedCompany ||
                !startDate ||
                !endDate
              }
              className="flex items-center px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {loading ? (
                <>
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                  Loading...
                </>
              ) : (
                <>
                  <Search className="h-4 w-4 mr-2" />
                  View Ledger
                </>
              )}
            </button>
          </div>
        </div>

        {/* Ledger Display */}
        {ledgerData && (
          <>
            {/* Account Header */}
            <div className="bg-white rounded-lg shadow border border-gray-200 p-6 mb-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-2xl font-bold text-gray-900">
                    {ledgerData.account.accountCode} -{" "}
                    {ledgerData.account.accountName}
                  </h2>
                  <p className="text-gray-600 mt-1">
                    {ledgerData.account.accountType} •{" "}
                    {ledgerData.account.normalBalance} balance • {selectedCompanyData?.name}
                  </p>
                  <p className="text-sm text-gray-500 mt-1">
                    Period: {formatDate(ledgerData.dateRange.startDate)} to{" "}
                    {formatDate(ledgerData.dateRange.endDate)}
                  </p>
                </div>
                <button
                  onClick={handleExport}
                  className="flex items-center px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  <Download className="h-4 w-4 mr-2" />
                  Export to Excel
                </button>
              </div>
            </div>

            {/* Summary Stats */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
              <div className="bg-white rounded-lg shadow border border-gray-200 p-4">
                <div className="flex items-center">
                  <TrendingUp className="h-8 w-8 text-blue-600 mr-3" />
                  <div>
                    <p className="text-sm font-medium text-gray-600">
                      Opening Balance
                    </p>
                    <p
                      className={`text-xl font-bold ${
                        ledgerData.openingBalance >= 0
                          ? "text-green-600"
                          : "text-red-600"
                      }`}
                    >
                      {formatCurrency(ledgerData.openingBalance)}
                    </p>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-lg shadow border border-gray-200 p-4">
                <div className="flex items-center">
                  <DollarSign className="h-8 w-8 text-green-600 mr-3" />
                  <div>
                    <p className="text-sm font-medium text-gray-600">
                      Total Debits
                    </p>
                    <p className="text-xl font-bold text-gray-900">
                      {formatCurrency(ledgerData.summary.totalDebits)}
                    </p>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-lg shadow border border-gray-200 p-4">
                <div className="flex items-center">
                  <DollarSign className="h-8 w-8 text-red-600 mr-3" />
                  <div>
                    <p className="text-sm font-medium text-gray-600">
                      Total Credits
                    </p>
                    <p className="text-xl font-bold text-gray-900">
                      {formatCurrency(ledgerData.summary.totalCredits)}
                    </p>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-lg shadow border border-gray-200 p-4">
                <div className="flex items-center">
                  <TrendingDown className="h-8 w-8 text-purple-600 mr-3" />
                  <div>
                    <p className="text-sm font-medium text-gray-600">
                      Closing Balance
                    </p>
                    <p
                      className={`text-xl font-bold ${
                        ledgerData.closingBalance >= 0
                          ? "text-green-600"
                          : "text-red-600"
                      }`}
                    >
                      {formatCurrency(ledgerData.closingBalance)}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Transactions Table */}
            <div className="bg-white rounded-lg shadow border border-gray-200">
              <div className="px-6 py-4 border-b border-gray-200 bg-gray-50">
                <h3 className="text-lg font-bold text-gray-900">
                  Transaction History ({ledgerData.summary.transactionCount}{" "}
                  entries)
                </h3>
              </div>

              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Date
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Reference
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Description
                      </th>
                      <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Debit
                      </th>
                      <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Credit
                      </th>
                      <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Balance
                      </th>
                      <th className="px-6 py-3"></th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {/* Opening Balance Row */}
                    <tr className="bg-blue-50">
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                        {formatDate(ledgerData.dateRange.startDate)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        —
                      </td>
                      <td className="px-6 py-4 text-sm font-medium text-gray-900">
                        Opening Balance
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-right text-gray-500">
                        —
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-right text-gray-500">
                        —
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-right font-semibold">
                        <span
                          className={
                            ledgerData.openingBalance >= 0
                              ? "text-green-600"
                              : "text-red-600"
                          }
                        >
                          {formatCurrency(ledgerData.openingBalance)}
                        </span>
                      </td>
                      <td></td>
                    </tr>

                    {/* Transactions */}
                    {ledgerData.transactions.map((txn) => (
                      <React.Fragment key={txn.lineId}>
                        <tr
                          className="hover:bg-gray-50 cursor-pointer"
                          onClick={() =>
                            setExpandedTransaction(
                              expandedTransaction === txn.lineId
                                ? null
                                : txn.lineId
                            )
                          }
                        >
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                            {formatDate(txn.date)}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 font-medium">
                            {txn.reference}
                          </td>
                          <td className="px-6 py-4 text-sm text-gray-900">
                            {txn.description}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-right font-mono">
                            {txn.debit > 0 ? (
                              <span className="text-green-600 font-semibold">
                                {formatCurrency(txn.debit)}
                              </span>
                            ) : (
                              <span className="text-gray-400">—</span>
                            )}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-right font-mono">
                            {txn.credit > 0 ? (
                              <span className="text-red-600 font-semibold">
                                {formatCurrency(txn.credit)}
                              </span>
                            ) : (
                              <span className="text-gray-400">—</span>
                            )}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-right font-semibold">
                            <span
                              className={
                                txn.balance >= 0
                                  ? "text-green-600"
                                  : "text-red-600"
                              }
                            >
                              {formatCurrency(txn.balance)}
                            </span>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-right text-sm">
                            {expandedTransaction === txn.lineId ? (
                              <ChevronDown className="h-5 w-5 text-gray-400" />
                            ) : (
                              <ChevronRight className="h-5 w-5 text-gray-400" />
                            )}
                          </td>
                        </tr>

                        {/* Expanded Journal Entry */}
                        {expandedTransaction === txn.lineId && (
                          <tr>
                            <td colSpan={7} className="px-6 py-4 bg-gray-50">
                              <div className="bg-white rounded-lg p-4 border border-gray-200">
                                <h4 className="text-sm font-semibold text-gray-900 mb-3">
                                  Complete Journal Entry
                                </h4>
                                <div className="overflow-x-auto">
                                  <table className="min-w-full">
                                    <thead>
                                      <tr className="border-b border-gray-200">
                                        <th className="text-left py-2 px-2 text-xs font-semibold text-gray-500 uppercase">
                                          Account
                                        </th>
                                        <th className="text-left py-2 px-2 text-xs font-semibold text-gray-500 uppercase">
                                          Description
                                        </th>
                                        <th className="text-right py-2 px-2 text-xs font-semibold text-gray-500 uppercase">
                                          Debit
                                        </th>
                                        <th className="text-right py-2 px-2 text-xs font-semibold text-gray-500 uppercase">
                                          Credit
                                        </th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-200">
                                      {txn.journalEntry.lines.map((line) => (
                                        <tr
                                          key={line.id}
                                          className={
                                            line.id === txn.lineId
                                              ? "bg-blue-50"
                                              : ""
                                          }
                                        >
                                          <td className="py-3 px-2">
                                            <div className="font-semibold text-gray-900">
                                              {line.accountCode}
                                            </div>
                                            <div className="text-sm text-gray-500">
                                              {line.accountName}
                                            </div>
                                          </td>
                                          <td className="py-3 px-2 text-sm text-gray-900">
                                            {line.description}
                                          </td>
                                          <td className="py-3 px-2 text-right font-mono text-sm">
                                            {line.debit > 0 ? (
                                              <span className="text-green-600 font-semibold">
                                                {formatCurrency(line.debit)}
                                              </span>
                                            ) : (
                                              <span className="text-gray-400">
                                                —
                                              </span>
                                            )}
                                          </td>
                                          <td className="py-3 px-2 text-right font-mono text-sm">
                                            {line.credit > 0 ? (
                                              <span className="text-red-600 font-semibold">
                                                {formatCurrency(line.credit)}
                                              </span>
                                            ) : (
                                              <span className="text-gray-400">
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
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    ))}

                    {/* Closing Balance Row */}
                    <tr className="bg-blue-50 font-semibold">
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {formatDate(ledgerData.dateRange.endDate)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        —
                      </td>
                      <td className="px-6 py-4 text-sm font-bold text-gray-900">
                        Closing Balance
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-right text-gray-500">
                        —
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-right text-gray-500">
                        —
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-right font-bold">
                        <span
                          className={
                            ledgerData.closingBalance >= 0
                              ? "text-green-600"
                              : "text-red-600"
                          }
                        >
                          {formatCurrency(ledgerData.closingBalance)}
                        </span>
                      </td>
                      <td></td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {/* Empty State */}
        {!ledgerData && !loading && (
          <div className="bg-white rounded-lg shadow border border-gray-200 p-12 text-center">
            <FileText className="h-16 w-16 text-gray-300 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">
              No Ledger Data
            </h3>
            <p className="text-gray-600">
              Select a consolidation group, company, account, and date range to
              view the ledger
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default AccountLedger;
