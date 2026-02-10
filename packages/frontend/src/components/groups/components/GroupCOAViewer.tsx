import React, { useState, useEffect } from "react";
import {
  FileSpreadsheet,
  RefreshCw,
  Edit,
  Download,
  Search,
  Filter,
  CheckCircle,
  XCircle,
  AlertCircle,
  Tag,
  Info,
  Tags,
  X,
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
  balanceSheetCategory?: string;
  cashFlowCategory?: string;
  cashFlowLineItem?: string;
  expenseSubCategory?: string;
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

interface PropagationResult {
  totalAccounts: number;
  totalCompanies: number;
  accountsUpdated: number;
  accountsSkipped: number;
  errors: Array<{
    accountCode: string;
    companyId: string;
    companyName: string;
    error: string;
  }>;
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
  const [propagating, setPropagating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedAccountType, setSelectedAccountType] = useState<string>("all");
  const [showRulesOnly, setShowRulesOnly] = useState(false);

  // Edit modal state
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingAccount, setEditingAccount] = useState<GroupCOAAccount | null>(null);
  const [editFormData, setEditFormData] = useState<Partial<GroupCOAAccount>>({});
  const [saving, setSaving] = useState(false);

  // Propagation result modal state
  const [showPropagationModal, setShowPropagationModal] = useState(false);
  const [propagationResult, setPropagationResult] = useState<PropagationResult | null>(null);

  // Bulk edit state
  const [selectedAccountIds, setSelectedAccountIds] = useState<Set<string>>(new Set());
  const [showBulkEditModal, setShowBulkEditModal] = useState(false);
  const [bulkEditFormData, setBulkEditFormData] = useState<{
    financialStatementCategory?: string;
    balanceSheetCategory?: string;
    cashFlowCategory?: string;
    expenseSubCategory?: string;
  }>({});
  const [bulkSaving, setBulkSaving] = useState(false);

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

  const handleEditClick = (account: GroupCOAAccount) => {
    setEditingAccount(account);
    setEditFormData({
      financialStatementCategory: account.financialStatementCategory || "",
      balanceSheetCategory: account.balanceSheetCategory || "",
      cashFlowCategory: account.cashFlowCategory || "",
      cashFlowLineItem: account.cashFlowLineItem || "",
      expenseSubCategory: account.expenseSubCategory || "",
      description: account.description || "",
    });
    setShowEditModal(true);
  };

  const handleSaveEdit = async () => {
    if (!editingAccount) return;

    setSaving(true);
    setError(null);

    try {
      const response = await fetch(
        `${API_URL}/api/companies/consolidation-groups/${groupId}/chart-of-accounts/${editingAccount.id}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            ...getAuthHeaders(),
          },
          body: JSON.stringify({
            financialStatementCategory: editFormData.financialStatementCategory || null,
            balanceSheetCategory: editFormData.balanceSheetCategory || null,
            cashFlowCategory: editFormData.cashFlowCategory || null,
            cashFlowLineItem: editFormData.cashFlowLineItem || null,
            expenseSubCategory: editFormData.expenseSubCategory || null,
            description: editFormData.description || null,
          }),
        }
      );

      if (!response.ok) {
        throw new Error("Failed to update account");
      }

      // Update local state
      setAccounts(prev =>
        prev.map(a =>
          a.id === editingAccount.id
            ? {
                ...a,
                financialStatementCategory: editFormData.financialStatementCategory || undefined,
                balanceSheetCategory: editFormData.balanceSheetCategory || undefined,
                cashFlowCategory: editFormData.cashFlowCategory || undefined,
                cashFlowLineItem: editFormData.cashFlowLineItem || undefined,
                expenseSubCategory: editFormData.expenseSubCategory || undefined,
                description: editFormData.description || undefined,
              }
            : a
        )
      );

      // Close modal
      setShowEditModal(false);
      setEditingAccount(null);
      setEditFormData({});
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update account");
    } finally {
      setSaving(false);
    }
  };

  const handlePropagateTagsClick = async () => {
    if (!confirm(
      "This will overwrite balance sheet tags in all member company accounts with Group COA values.\n\n" +
      "Group COA is the master source of truth and will always overwrite company-level tags.\n\n" +
      "Continue?"
    )) {
      return;
    }

    setPropagating(true);
    setError(null);

    try {
      const response = await fetch(
        `${API_URL}/api/companies/consolidation-groups/${groupId}/chart-of-accounts/propagate-tags`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...getAuthHeaders(),
          },
        }
      );

      if (!response.ok) {
        throw new Error("Failed to propagate tags");
      }

      const data = await response.json();

      if (data.success) {
        setPropagationResult(data.propagationResult);
        setShowPropagationModal(true);
        // Refresh Group COA data
        await fetchGroupCOA();
      } else {
        throw new Error(data.error || "Failed to propagate tags");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to propagate tags");
      alert("Failed to propagate tags: " + (err instanceof Error ? err.message : "Unknown error"));
    } finally {
      setPropagating(false);
    }
  };

  const handleSelectAccount = (accountId: string) => {
    setSelectedAccountIds(prev => {
      const newSet = new Set(prev);
      if (newSet.has(accountId)) {
        newSet.delete(accountId);
      } else {
        newSet.add(accountId);
      }
      return newSet;
    });
  };

  const handleSelectAll = () => {
    if (selectedAccountIds.size === filteredAccounts.length) {
      setSelectedAccountIds(new Set());
    } else {
      setSelectedAccountIds(new Set(filteredAccounts.map(a => a.id)));
    }
  };

  const handleBulkEditClick = () => {
    if (selectedAccountIds.size === 0) {
      alert("Please select at least one account to edit");
      return;
    }
    setBulkEditFormData({});
    setShowBulkEditModal(true);
  };

  const handleBulkSave = async () => {
    if (selectedAccountIds.size === 0) return;

    // Check if at least one field is being updated
    if (!bulkEditFormData.financialStatementCategory && !bulkEditFormData.balanceSheetCategory && !bulkEditFormData.cashFlowCategory && !bulkEditFormData.expenseSubCategory) {
      alert("Please select at least one field to update");
      return;
    }

    setBulkSaving(true);
    setError(null);

    try {
      let successCount = 0;
      let errorCount = 0;

      for (const accountId of selectedAccountIds) {
        try {
          const response = await fetch(
            `${API_URL}/api/companies/consolidation-groups/${groupId}/chart-of-accounts/${accountId}`,
            {
              method: "PUT",
              headers: {
                "Content-Type": "application/json",
                ...getAuthHeaders(),
              },
              body: JSON.stringify({
                ...(bulkEditFormData.financialStatementCategory && {
                  financialStatementCategory: bulkEditFormData.financialStatementCategory,
                }),
                ...(bulkEditFormData.balanceSheetCategory && {
                  balanceSheetCategory: bulkEditFormData.balanceSheetCategory,
                }),
                ...(bulkEditFormData.cashFlowCategory && {
                  cashFlowCategory: bulkEditFormData.cashFlowCategory,
                }),
                ...(bulkEditFormData.expenseSubCategory && {
                  expenseSubCategory: bulkEditFormData.expenseSubCategory,
                }),
              }),
            }
          );

          if (response.ok) {
            successCount++;
          } else {
            errorCount++;
          }
        } catch (err) {
          errorCount++;
        }
      }

      // Refresh data
      await fetchGroupCOA();

      // Update local state for selected accounts
      setAccounts(prev =>
        prev.map(a =>
          selectedAccountIds.has(a.id)
            ? {
                ...a,
                ...(bulkEditFormData.financialStatementCategory && {
                  financialStatementCategory: bulkEditFormData.financialStatementCategory,
                }),
                ...(bulkEditFormData.balanceSheetCategory && {
                  balanceSheetCategory: bulkEditFormData.balanceSheetCategory,
                }),
                ...(bulkEditFormData.cashFlowCategory && {
                  cashFlowCategory: bulkEditFormData.cashFlowCategory,
                }),
                ...(bulkEditFormData.expenseSubCategory && {
                  expenseSubCategory: bulkEditFormData.expenseSubCategory,
                }),
              }
            : a
        )
      );

      // Close modal and clear selection
      setShowBulkEditModal(false);
      setSelectedAccountIds(new Set());
      setBulkEditFormData({});

      // Show result
      alert(
        `Bulk update complete!\n${successCount} accounts updated successfully` +
        (errorCount > 0 ? `\n${errorCount} accounts failed to update` : "")
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to bulk update accounts");
      alert("Failed to bulk update accounts: " + (err instanceof Error ? err.message : "Unknown error"));
    } finally {
      setBulkSaving(false);
    }
  };

  // Standard IFRS Balance Sheet Categories
  const assetCategories = [
    "Cash and Cash Equivalents",
    "Trade Receivables",
    "Other Receivables",
    "Inventory",
    "Prepaid Expenses",
    "Other Current Assets",
    "Property, Plant and Equipment",
    "Intangible Assets",
    "Goodwill",
    "Investment in Associate",
    "Long-term Investments",
    "Deferred Tax Assets",
    "Other Non-Current Assets",
  ];
  const liabilityCategories = [
    "Trade Payables",
    "Accrued Liabilities",
    "Short-term Borrowings",
    "Current Portion of Long-term Debt",
    "Deferred Revenue",
    "Tax Payable",
    "Other Current Liabilities",
    "Long-term Debt",
    "Long-term Provisions",
    "Deferred Tax Liabilities",
    "Other Non-Current Liabilities",
  ];
  const equityCategories = [
    "Share Capital",
    "Share Premium",
    "Other Reserves",
    "Accumulated Other Comprehensive Income",
    "Treasury Stock",
    "Non-Controlling Interest",
  ];

  const BALANCE_SHEET_CATEGORIES = {
    Assets: assetCategories,
    Asset: assetCategories, // Support singular form
    Liabilities: liabilityCategories,
    Liability: liabilityCategories, // Support singular form
    Equity: equityCategories,
  };

  // Cash Flow Statement Categories
  const CASH_FLOW_CATEGORIES = [
    { value: "OPERATING_ADJUSTMENT", label: "Operating - Non-Cash Adjustment", description: "Depreciation, amortization, provisions" },
    { value: "WORKING_CAPITAL", label: "Working Capital", description: "Receivables, payables, inventory changes" },
    { value: "INVESTING", label: "Investing Activities", description: "PPE, intangibles, investments" },
    { value: "FINANCING", label: "Financing Activities", description: "Debt, equity, dividends" },
    { value: "CASH_EQUIVALENT", label: "Cash and Cash Equivalents", description: "Excluded from working capital movements" },
    { value: "EXCLUDED", label: "Excluded", description: "Retained earnings, OCI (flows through net income)" },
  ];

  // Cash Flow Line Items by category
  const CASH_FLOW_LINE_ITEMS: Record<string, string[]> = {
    OPERATING_ADJUSTMENT: [
      "Depreciation and Amortization",
      "Interest Expense",
      "Provision for Bad Debts",
      "Share-Based Compensation",
      "Impairment Charges",
      "Other Non-Cash Adjustments",
    ],
    WORKING_CAPITAL: [
      "(Increase)/Decrease in Trade Receivables",
      "(Increase)/Decrease in Other Receivables",
      "(Increase)/Decrease in Inventory",
      "(Increase)/Decrease in Prepaid Expenses",
      "Increase/(Decrease) in Trade Payables",
      "Increase/(Decrease) in Accrued Liabilities",
      "Increase/(Decrease) in Deferred Revenue",
      "Increase/(Decrease) in Other Current Liabilities",
    ],
    INVESTING: [
      "Purchases of Property, Plant and Equipment",
      "Proceeds from Sale of PPE",
      "Purchases of Intangible Assets",
      "Investment in Associates/Subsidiaries",
      "Proceeds from Sale of Investments",
      "Loans Made to Related Parties",
      "Repayment of Loans by Related Parties",
      "Other Investing Activities",
    ],
    FINANCING: [
      "Proceeds from Issuance of Equity",
      "Repurchase of Treasury Shares",
      "Dividends Paid",
      "Proceeds from Short-term Borrowings",
      "Repayment of Short-term Borrowings",
      "Proceeds from Long-term Debt",
      "Repayment of Long-term Debt",
      "Lease Payments",
      "Interest Paid",
      "Other Financing Activities",
    ],
    CASH_EQUIVALENT: [],
    EXCLUDED: [],
  };

  // Expense Sub-Categories (for GA, SM, RD expense functions)
  const EXPENSE_SUB_CATEGORIES = [
    { value: "PERSONNEL", label: "Personnel Costs", description: "Salaries, wages, benefits, payroll taxes" },
    { value: "PROFESSIONAL_FEES", label: "Professional Fees", description: "Legal, audit, consulting, advisory fees" },
    { value: "FACILITY_OPS", label: "Facility & Operational Costs", description: "Rent, utilities, maintenance, office supplies" },
    { value: "OTHER_SM", label: "Other S&M Costs", description: "Other Sales & Marketing costs (advertising, trade shows, commissions)" },
    { value: "OTHER_RD", label: "Other R&D Costs", description: "Other Research & Development costs (prototyping, materials, licenses)" },
    { value: "OTHER", label: "Other G&A", description: "Other administrative expenses (default for G&A)" },
  ];

  // Expense functions that can have sub-category classification
  const EXPENSE_FUNCTION_TYPES = ["GA", "SM", "RD"];

  const exportToCSV = () => {
    const headers = [
      "Account Code",
      "Account Name",
      "Account Type",
      "Normal Balance",
      "FS Classification",
      "BS Category",
      "Cash Flow Category",
      "Cash Flow Line Item",
      "Eliminate Intercompany",
      "Parent Only",
      "Description",
    ];
    const rows = accounts.map((acc) => [
      acc.accountCode,
      acc.accountName,
      acc.accountType,
      acc.normalBalance,
      acc.financialStatementCategory || "",
      acc.balanceSheetCategory || "",
      acc.cashFlowCategory || "",
      acc.cashFlowLineItem || "",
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
            {selectedAccountIds.size > 0 && (
              <button
                onClick={handleBulkEditClick}
                className="flex items-center gap-2 px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg font-medium transition-colors"
              >
                <Edit className="w-4 h-4" />
                <span>Bulk Edit ({selectedAccountIds.size})</span>
              </button>
            )}
            <button
              onClick={handleSync}
              disabled={syncing}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white rounded-lg font-medium transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${syncing ? "animate-spin" : ""}`} />
              {syncing ? "Syncing..." : "Sync from Companies"}
            </button>
            <button
              onClick={handlePropagateTagsClick}
              disabled={propagating}
              className="flex items-center gap-2 px-4 py-2 bg-purple-600 hover:bg-purple-700 disabled:bg-purple-300 text-white rounded-lg font-medium transition-colors"
            >
              {propagating ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Propagating...</span>
                </>
              ) : (
                <>
                  <Tags className="w-4 h-4" />
                  <span>Propagate Tags to Members</span>
                </>
              )}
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
                <th className="px-4 py-3 text-center">
                  <input
                    type="checkbox"
                    checked={selectedAccountIds.size === filteredAccounts.length && filteredAccounts.length > 0}
                    onChange={handleSelectAll}
                    className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                  />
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
                <th className="px-4 py-3 text-center text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  Normal Balance
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  FS Classification
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  BS Category
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  Cash Flow
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  Expense Sub-Cat
                </th>
                <th className="px-4 py-3 text-center text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  Consolidation Rules
                </th>
                <th className="px-4 py-3 text-center text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {accountTypes.map((accountType) => (
                <React.Fragment key={accountType}>
                  {/* Account Type Header */}
                  <tr className="bg-gray-100">
                    <td colSpan={11} className="px-4 py-2">
                      <h3 className="font-bold text-gray-800 text-sm uppercase">
                        {accountType}
                      </h3>
                    </td>
                  </tr>

                  {/* Account Rows */}
                  {groupedAccounts[accountType].map((account) => (
                    <tr key={account.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-4 py-3 text-center">
                        <input
                          type="checkbox"
                          checked={selectedAccountIds.has(account.id)}
                          onChange={() => handleSelectAccount(account.id)}
                          onClick={(e) => e.stopPropagation()}
                          className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                        />
                      </td>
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
                        {account.financialStatementCategory ? (
                          <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-indigo-100 text-indigo-800">
                            {account.financialStatementCategory}
                          </span>
                        ) : (
                          <span className="text-xs text-gray-400">Not set</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {account.balanceSheetCategory ? (
                          <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-teal-100 text-teal-800">
                            {account.balanceSheetCategory}
                          </span>
                        ) : (
                          <span className="text-xs text-gray-400">Not set</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {account.cashFlowCategory ? (
                          <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-orange-100 text-orange-800">
                            {CASH_FLOW_CATEGORIES.find(c => c.value === account.cashFlowCategory)?.label || account.cashFlowCategory}
                          </span>
                        ) : (
                          <span className="text-xs text-gray-400">Not set</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {account.accountType === "Expense" && account.expenseSubCategory ? (
                          <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${
                            account.expenseSubCategory === "PERSONNEL" ? "bg-violet-100 text-violet-800" :
                            account.expenseSubCategory === "PROFESSIONAL_FEES" ? "bg-cyan-100 text-cyan-800" :
                            account.expenseSubCategory === "FACILITY_OPS" ? "bg-amber-100 text-amber-800" :
                            account.expenseSubCategory === "OTHER_SM" ? "bg-rose-100 text-rose-800" :
                            account.expenseSubCategory === "OTHER_RD" ? "bg-indigo-100 text-indigo-800" :
                            "bg-gray-100 text-gray-800"
                          }`}>
                            {EXPENSE_SUB_CATEGORIES.find(c => c.value === account.expenseSubCategory)?.label || account.expenseSubCategory}
                          </span>
                        ) : account.accountType === "Expense" ? (
                          <span className="text-xs text-gray-400">Not set</span>
                        ) : (
                          <span className="text-xs text-gray-300">-</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleEliminateIntercompany(account);
                            }}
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
                      <td className="px-4 py-3 text-center">
                        <button
                          onClick={() => handleEditClick(account)}
                          className="inline-flex items-center px-3 py-1.5 bg-blue-50 text-blue-700 hover:bg-blue-100 rounded-lg text-xs font-medium transition-colors"
                          title="Edit balance sheet tags"
                        >
                          <Edit className="w-3 h-3 mr-1" />
                          Edit Tags
                        </button>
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

      {/* Edit Modal */}
      {showEditModal && editingAccount && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
              <div>
                <h3 className="text-xl font-bold text-gray-900">
                  Edit Balance Sheet Tags
                </h3>
                <p className="text-sm text-gray-600 mt-1">
                  {editingAccount.accountCode} - {editingAccount.accountName}
                </p>
              </div>
              <button
                onClick={() => {
                  setShowEditModal(false);
                  setEditingAccount(null);
                  setEditFormData({});
                }}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              {/* Financial Statement Category */}
              {(editingAccount.accountType === "Assets" ||
                editingAccount.accountType === "Asset" ||
                editingAccount.accountType === "Liabilities" ||
                editingAccount.accountType === "Liability" ||
                editingAccount.accountType === "Equity") && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Financial Statement Classification
                    </label>
                    <select
                      value={editFormData.financialStatementCategory || ""}
                      onChange={(e) =>
                        setEditFormData({
                          ...editFormData,
                          financialStatementCategory: e.target.value,
                        })
                      }
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    >
                      <option value="">-- Select Classification --</option>
                      {(editingAccount.accountType === "Assets" || editingAccount.accountType === "Asset") && (
                        <>
                          <option value="Current Assets">Current Assets</option>
                          <option value="Non-Current Assets">Non-Current Assets</option>
                        </>
                      )}
                      {(editingAccount.accountType === "Liabilities" || editingAccount.accountType === "Liability") && (
                        <>
                          <option value="Current Liabilities">Current Liabilities</option>
                          <option value="Non-Current Liabilities">Non-Current Liabilities</option>
                        </>
                      )}
                      {editingAccount.accountType === "Equity" && (
                        <option value="Equity">Equity</option>
                      )}
                    </select>
                  </div>

                  {/* Balance Sheet Category */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Balance Sheet Category
                    </label>
                    <select
                      value={editFormData.balanceSheetCategory || ""}
                      onChange={(e) =>
                        setEditFormData({
                          ...editFormData,
                          balanceSheetCategory: e.target.value,
                        })
                      }
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    >
                      <option value="">-- Select Category --</option>
                      {BALANCE_SHEET_CATEGORIES[editingAccount.accountType as keyof typeof BALANCE_SHEET_CATEGORIES]?.map(
                        (category) => (
                          <option key={category} value={category}>
                            {category}
                          </option>
                        )
                      )}
                    </select>
                    <p className="mt-2 text-xs text-gray-500">
                      These are standard IFRS balance sheet categories
                    </p>
                  </div>

                  {/* Cash Flow Category */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Cash Flow Category
                    </label>
                    <select
                      value={editFormData.cashFlowCategory || ""}
                      onChange={(e) =>
                        setEditFormData({
                          ...editFormData,
                          cashFlowCategory: e.target.value,
                          cashFlowLineItem: "", // Reset line item when category changes
                        })
                      }
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    >
                      <option value="">-- Select Category --</option>
                      {CASH_FLOW_CATEGORIES.map((cat) => (
                        <option key={cat.value} value={cat.value}>
                          {cat.label}
                        </option>
                      ))}
                    </select>
                    {editFormData.cashFlowCategory && (
                      <p className="mt-1 text-xs text-gray-500">
                        {CASH_FLOW_CATEGORIES.find(c => c.value === editFormData.cashFlowCategory)?.description}
                      </p>
                    )}
                  </div>

                  {/* Cash Flow Line Item (optional, only if category selected) */}
                  {editFormData.cashFlowCategory && CASH_FLOW_LINE_ITEMS[editFormData.cashFlowCategory]?.length > 0 && (
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Cash Flow Line Item (Optional)
                      </label>
                      <select
                        value={editFormData.cashFlowLineItem || ""}
                        onChange={(e) =>
                          setEditFormData({
                            ...editFormData,
                            cashFlowLineItem: e.target.value,
                          })
                        }
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      >
                        <option value="">-- Auto-detect from BS Category --</option>
                        {CASH_FLOW_LINE_ITEMS[editFormData.cashFlowCategory]?.map((item) => (
                          <option key={item} value={item}>
                            {item}
                          </option>
                        ))}
                      </select>
                      <p className="mt-1 text-xs text-gray-500">
                        Override the automatic line item mapping if needed
                      </p>
                    </div>
                  )}

                  {/* Description */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Description (Optional)
                    </label>
                    <textarea
                      value={editFormData.description || ""}
                      onChange={(e) =>
                        setEditFormData({
                          ...editFormData,
                          description: e.target.value,
                        })
                      }
                      rows={3}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      placeholder="Enter account description..."
                    />
                  </div>
                </>
              )}

              {/* Expense Sub-Category (only for Expense/COGS accounts) */}
              {(editingAccount?.accountType === "Expense" || editingAccount?.accountType === "Cost of Revenue") && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Expense Sub-Category
                  </label>
                  <select
                    value={editFormData.expenseSubCategory || ""}
                    onChange={(e) =>
                      setEditFormData({
                        ...editFormData,
                        expenseSubCategory: e.target.value,
                      })
                    }
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  >
                    <option value="">-- Not Set (defaults to Other) --</option>
                    {EXPENSE_SUB_CATEGORIES.map((cat) => (
                      <option key={cat.value} value={cat.value}>
                        {cat.label}
                      </option>
                    ))}
                  </select>
                  {editFormData.expenseSubCategory && (
                    <p className="mt-1 text-xs text-gray-500">
                      {EXPENSE_SUB_CATEGORIES.find(c => c.value === editFormData.expenseSubCategory)?.description}
                    </p>
                  )}
                  <p className="mt-1 text-xs text-blue-600">
                    Used to group G&A, S&M, R&D expenses in Notes to P&L
                  </p>
                </div>
              )}

              {/* Info Banner */}
              <div className="flex items-start gap-3 p-4 rounded-lg bg-purple-50 border border-purple-200">
                <Info className="w-5 h-5 text-purple-600 flex-shrink-0 mt-0.5" />
                <div className="flex-1">
                  <h4 className="font-semibold text-purple-800 mb-1">
                    Tag Propagation
                  </h4>
                  <p className="text-purple-700 text-sm">
                    After updating tags here, click "Propagate Tags to Members" to apply these
                    changes to all member company accounts with the same account code.
                  </p>
                </div>
              </div>
            </div>

            <div className="sticky bottom-0 bg-gray-50 border-t border-gray-200 px-6 py-4 flex items-center justify-end gap-3">
              <button
                onClick={() => {
                  setShowEditModal(false);
                  setEditingAccount(null);
                  setEditFormData({});
                }}
                className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 font-medium transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveEdit}
                disabled={saving}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white rounded-lg font-medium transition-colors"
              >
                {saving ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Propagation Result Modal */}
      {showPropagationModal && propagationResult && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-3xl w-full mx-4 max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
              <h3 className="text-xl font-bold text-gray-900">
                Tag Propagation Results
              </h3>
              <button
                onClick={() => {
                  setShowPropagationModal(false);
                  setPropagationResult(null);
                }}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              {/* Summary Cards */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="bg-blue-50 rounded-lg p-4 border border-blue-100">
                  <p className="text-blue-700 text-sm font-medium mb-1">Total Accounts</p>
                  <p className="text-blue-900 text-2xl font-bold">
                    {propagationResult.totalAccounts}
                  </p>
                </div>
                <div className="bg-purple-50 rounded-lg p-4 border border-purple-100">
                  <p className="text-purple-700 text-sm font-medium mb-1">Total Companies</p>
                  <p className="text-purple-900 text-2xl font-bold">
                    {propagationResult.totalCompanies}
                  </p>
                </div>
                <div className="bg-green-50 rounded-lg p-4 border border-green-100">
                  <p className="text-green-700 text-sm font-medium mb-1">Accounts Updated</p>
                  <p className="text-green-900 text-2xl font-bold">
                    {propagationResult.accountsUpdated}
                  </p>
                </div>
                <div className="bg-gray-50 rounded-lg p-4 border border-gray-100">
                  <p className="text-gray-700 text-sm font-medium mb-1">Accounts Skipped</p>
                  <p className="text-gray-900 text-2xl font-bold">
                    {propagationResult.accountsSkipped}
                  </p>
                </div>
              </div>

              {/* Success Message */}
              {propagationResult.errors.length === 0 && (
                <div className="flex items-start gap-3 p-4 rounded-lg bg-green-50 border border-green-200">
                  <CheckCircle className="w-6 h-6 text-green-600 flex-shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <h4 className="font-semibold text-green-800 mb-1">
                      Propagation Successful
                    </h4>
                    <p className="text-green-700 text-sm">
                      Successfully propagated balance sheet tags from Group COA to{" "}
                      {propagationResult.totalCompanies} member companies. {propagationResult.accountsUpdated}{" "}
                      company accounts were updated.
                    </p>
                  </div>
                </div>
              )}

              {/* Errors */}
              {propagationResult.errors.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-start gap-3 p-4 rounded-lg bg-amber-50 border border-amber-200">
                    <AlertCircle className="w-6 h-6 text-amber-600 flex-shrink-0 mt-0.5" />
                    <div className="flex-1">
                      <h4 className="font-semibold text-amber-800 mb-1">
                        Errors Encountered ({propagationResult.errors.length})
                      </h4>
                      <p className="text-amber-700 text-sm mb-3">
                        Some accounts could not be updated. See details below:
                      </p>
                      <div className="bg-white rounded-lg border border-amber-200 overflow-hidden">
                        <table className="w-full text-sm">
                          <thead className="bg-amber-100">
                            <tr>
                              <th className="px-3 py-2 text-left text-xs font-semibold text-amber-900">
                                Account Code
                              </th>
                              <th className="px-3 py-2 text-left text-xs font-semibold text-amber-900">
                                Company
                              </th>
                              <th className="px-3 py-2 text-left text-xs font-semibold text-amber-900">
                                Error
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-amber-100">
                            {propagationResult.errors.map((err, idx) => (
                              <tr key={idx} className="hover:bg-amber-50">
                                <td className="px-3 py-2 font-mono text-amber-900">
                                  {err.accountCode}
                                </td>
                                <td className="px-3 py-2 text-amber-900">
                                  {err.companyName}
                                </td>
                                <td className="px-3 py-2 text-amber-700">
                                  {err.error}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Skipped Accounts Info */}
              {propagationResult.accountsSkipped > 0 && (
                <div className="flex items-start gap-3 p-4 rounded-lg bg-gray-50 border border-gray-200">
                  <Info className="w-5 h-5 text-gray-600 flex-shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <h4 className="font-semibold text-gray-800 mb-1">
                      Skipped Accounts
                    </h4>
                    <p className="text-gray-700 text-sm">
                      {propagationResult.accountsSkipped} company accounts were skipped because they
                      don't exist in the member companies. This is normal if companies have different
                      account structures.
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="sticky bottom-0 bg-gray-50 border-t border-gray-200 px-6 py-4 flex items-center justify-end">
              <button
                onClick={() => {
                  setShowPropagationModal(false);
                  setPropagationResult(null);
                }}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Edit Modal */}
      {showBulkEditModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
              <div>
                <h3 className="text-xl font-bold text-gray-900">
                  Bulk Edit Balance Sheet Tags
                </h3>
                <p className="text-sm text-gray-600 mt-1">
                  {selectedAccountIds.size} account{selectedAccountIds.size !== 1 ? 's' : ''} selected
                </p>
              </div>
              <button
                onClick={() => {
                  setShowBulkEditModal(false);
                  setBulkEditFormData({});
                }}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              {/* Info Banner */}
              <div className="flex items-start gap-3 p-4 rounded-lg bg-blue-50 border border-blue-200">
                <Info className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="text-blue-700 text-sm">
                    Select the tags you want to apply to all {selectedAccountIds.size} selected accounts.
                    Only the fields you fill in will be updated. Leave fields empty to keep existing values.
                  </p>
                </div>
              </div>

              {/* Financial Statement Category */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Financial Statement Classification
                </label>
                <select
                  value={bulkEditFormData.financialStatementCategory || ""}
                  onChange={(e) =>
                    setBulkEditFormData({
                      ...bulkEditFormData,
                      financialStatementCategory: e.target.value,
                    })
                  }
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="">-- Leave Unchanged --</option>
                  <option value="Current Assets">Current Assets</option>
                  <option value="Non-Current Assets">Non-Current Assets</option>
                  <option value="Current Liabilities">Current Liabilities</option>
                  <option value="Non-Current Liabilities">Non-Current Liabilities</option>
                  <option value="Equity">Equity</option>
                </select>
                <p className="mt-2 text-xs text-gray-500">
                  This will be applied to all selected accounts, regardless of account type
                </p>
              </div>

              {/* Balance Sheet Category */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Balance Sheet Category
                </label>
                <select
                  value={bulkEditFormData.balanceSheetCategory || ""}
                  onChange={(e) =>
                    setBulkEditFormData({
                      ...bulkEditFormData,
                      balanceSheetCategory: e.target.value,
                    })
                  }
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="">-- Leave Unchanged --</option>
                  <optgroup label="Current Assets">
                    <option value="Cash and Cash Equivalents">Cash and Cash Equivalents</option>
                    <option value="Trade Receivables">Trade Receivables</option>
                    <option value="Other Receivables">Other Receivables</option>
                    <option value="Inventory">Inventory</option>
                    <option value="Prepaid Expenses">Prepaid Expenses</option>
                    <option value="Other Current Assets">Other Current Assets</option>
                  </optgroup>
                  <optgroup label="Non-Current Assets">
                    <option value="Property, Plant and Equipment">Property, Plant and Equipment</option>
                    <option value="Intangible Assets">Intangible Assets</option>
                    <option value="Goodwill">Goodwill</option>
                    <option value="Investment in Associate">Investment in Associate</option>
                    <option value="Long-term Investments">Long-term Investments</option>
                    <option value="Deferred Tax Assets">Deferred Tax Assets</option>
                    <option value="Other Non-Current Assets">Other Non-Current Assets</option>
                  </optgroup>
                  <optgroup label="Current Liabilities">
                    <option value="Trade Payables">Trade Payables</option>
                    <option value="Accrued Liabilities">Accrued Liabilities</option>
                    <option value="Short-term Borrowings">Short-term Borrowings</option>
                    <option value="Current Portion of Long-term Debt">Current Portion of Long-term Debt</option>
                    <option value="Deferred Revenue">Deferred Revenue</option>
                    <option value="Tax Payable">Tax Payable</option>
                    <option value="Other Current Liabilities">Other Current Liabilities</option>
                  </optgroup>
                  <optgroup label="Non-Current Liabilities">
                    <option value="Long-term Debt">Long-term Debt</option>
                    <option value="Long-term Provisions">Long-term Provisions</option>
                    <option value="Deferred Tax Liabilities">Deferred Tax Liabilities</option>
                    <option value="Other Non-Current Liabilities">Other Non-Current Liabilities</option>
                  </optgroup>
                  <optgroup label="Equity">
                    <option value="Share Capital">Share Capital</option>
                    <option value="Share Premium">Share Premium</option>
                    <option value="Other Reserves">Other Reserves</option>
                    <option value="Accumulated Other Comprehensive Income">Accumulated Other Comprehensive Income</option>
                    <option value="Treasury Stock">Treasury Stock</option>
                    <option value="Non-Controlling Interest">Non-Controlling Interest</option>
                  </optgroup>
                </select>
                <p className="mt-2 text-xs text-gray-500">
                  These are standard IFRS balance sheet categories
                </p>
              </div>

              {/* Cash Flow Category */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Cash Flow Category
                </label>
                <select
                  value={bulkEditFormData.cashFlowCategory || ""}
                  onChange={(e) =>
                    setBulkEditFormData({
                      ...bulkEditFormData,
                      cashFlowCategory: e.target.value,
                    })
                  }
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="">-- Leave Unchanged --</option>
                  {CASH_FLOW_CATEGORIES.map((cat) => (
                    <option key={cat.value} value={cat.value}>
                      {cat.label}
                    </option>
                  ))}
                </select>
                <p className="mt-2 text-xs text-gray-500">
                  Determines how this account is classified in the Cash Flow Statement
                </p>
              </div>

              {/* Expense Sub-Category */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Expense Sub-Category
                </label>
                <select
                  value={bulkEditFormData.expenseSubCategory || ""}
                  onChange={(e) =>
                    setBulkEditFormData({
                      ...bulkEditFormData,
                      expenseSubCategory: e.target.value,
                    })
                  }
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="">-- Leave Unchanged --</option>
                  {EXPENSE_SUB_CATEGORIES.map((cat) => (
                    <option key={cat.value} value={cat.value}>
                      {cat.label} - {cat.description}
                    </option>
                  ))}
                </select>
                <p className="mt-2 text-xs text-gray-500">
                  Only applies to expense accounts with G&A, S&M, or R&D expense function
                </p>
              </div>

              {/* Warning Banner */}
              <div className="flex items-start gap-3 p-4 rounded-lg bg-amber-50 border border-amber-200">
                <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="text-amber-700 text-sm">
                    <strong>Warning:</strong> This will overwrite the selected tags on all {selectedAccountIds.size} accounts.
                    After bulk updating, use "Propagate Tags to Members" to apply changes to member companies.
                  </p>
                </div>
              </div>
            </div>

            <div className="sticky bottom-0 bg-gray-50 border-t border-gray-200 px-6 py-4 flex items-center justify-end gap-3">
              <button
                onClick={() => {
                  setShowBulkEditModal(false);
                  setBulkEditFormData({});
                }}
                className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 font-medium transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleBulkSave}
                disabled={bulkSaving || (!bulkEditFormData.financialStatementCategory && !bulkEditFormData.balanceSheetCategory && !bulkEditFormData.cashFlowCategory && !bulkEditFormData.expenseSubCategory)}
                className="px-4 py-2 bg-green-600 hover:bg-green-700 disabled:bg-gray-300 text-white rounded-lg font-medium transition-colors"
              >
                {bulkSaving ? "Updating..." : `Update ${selectedAccountIds.size} Accounts`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
