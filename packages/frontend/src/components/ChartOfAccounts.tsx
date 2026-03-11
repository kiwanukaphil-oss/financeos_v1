// FILE: packages/frontend/src/components/ChartOfAccounts.tsx
import React, { useState, useEffect } from "react";
import {
  Search,
  Edit,
  Check,
  X,
  Filter,
  Download,
  RefreshCw,
  AlertCircle,
  CheckCircle,
  XCircle,
  Plus,
  Trash2,
} from "lucide-react";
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
  isActive: boolean;
  defaultExpenseFunction: string | null;
  defaultRevenueType: string | null;
  defaultBusinessSegment: string | null;
  defaultDepartment: string | null;
  balanceSheetCategory: string | null;
  financialStatementCategory: string | null;
  cashFlowCategory: string | null;
  cashFlowLineItem: string | null;
  expenseSubCategory: string | null;
  isIntercompany: boolean;
  intercompanyType: string | null;
  intercompanyCounterparty: string | null;
  eliminateOnConsolidation: boolean;
  createdAt: string;
  updatedAt: string;
}

interface EditAccountData {
  accountCode?: string;
  accountName?: string;
  accountType: string;
  defaultExpenseFunction: string;
  defaultRevenueType: string;
  defaultBusinessSegment: string;
  defaultDepartment: string;
  balanceSheetCategory: string;
  financialStatementCategory: string;
  cashFlowCategory: string;
  cashFlowLineItem: string;
  expenseSubCategory: string;
  isActive: boolean;
  isIntercompany: boolean;
  intercompanyType: string;
  intercompanyCounterparty: string;
  eliminateOnConsolidation: boolean;
}

interface NewAccountData {
  accountCode: string;
  accountName: string;
  accountType: string;
  normalBalance?: string;
  defaultExpenseFunction?: string;
  defaultRevenueType?: string;
  defaultBusinessSegment?: string;
  defaultDepartment?: string;
  balanceSheetCategory?: string;
  financialStatementCategory?: string;
  cashFlowCategory?: string;
  cashFlowLineItem?: string;
  expenseSubCategory?: string;
}

const ChartOfAccounts = () => {
  // State Management
  const [companies, setCompanies] = useState<Company[]>([]);
  const [selectedCompany, setSelectedCompany] = useState("");
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [filteredAccounts, setFilteredAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Filter and search state
  const [searchTerm, setSearchTerm] = useState("");
  const [filterType, setFilterType] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const [filterIntercompany, setFilterIntercompany] = useState("all");
  const [showMissingClassifications, setShowMissingClassifications] = useState(false);

  // Edit modal state
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [editFormData, setEditFormData] = useState<EditAccountData>({
    accountName: "",
    accountType: "",
    defaultExpenseFunction: "",
    defaultRevenueType: "",
    defaultBusinessSegment: "",
    defaultDepartment: "",
    balanceSheetCategory: "",
    financialStatementCategory: "",
    cashFlowCategory: "",
    cashFlowLineItem: "",
    expenseSubCategory: "",
    isActive: true,
    isIntercompany: false,
    intercompanyType: "",
    intercompanyCounterparty: "",
    eliminateOnConsolidation: true,
  });

  // Create account modal state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newAccountData, setNewAccountData] = useState<NewAccountData>({
    accountCode: "",
    accountName: "",
    accountType: "Assets",
    normalBalance: "",
    defaultExpenseFunction: "",
    defaultRevenueType: "",
    defaultBusinessSegment: "",
    defaultDepartment: "",
    balanceSheetCategory: "",
    financialStatementCategory: "",
    cashFlowCategory: "",
    cashFlowLineItem: "",
    expenseSubCategory: "",
  });

  // Delete account modal state
  const [deletingAccount, setDeletingAccount] = useState<Account | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  // Constants
  const accountTypes = ["Assets", "Liabilities", "Equity", "Revenue", "Expense", "Retained Earnings"];
  const expenseFunctions = ["R&D", "S&M", "G&A", "COGS", "SBC", "Impairment", "Disposal", "Other"];
  const revenueTypes = ["Product Sales", "Service Revenue", "Other Revenue", "Interest Income"];
  const intercompanyTypes = [
    "receivable",
    "payable",
    "revenue",
    "expense",
    "loan",
    "investment_in_subsidiary",
    "share_capital",
    "dividend",
    "management_fee"
  ];

  // Balance Sheet Categories
  const balanceSheetCategories = {
    "Current Assets": [
      "Cash and Cash Equivalents",
      "Trade Receivables",
      "Other Receivables",
      "Inventory",
      "Prepaid Expenses",
      "Other Current Assets"
    ],
    "Non-Current Assets": [
      "Property, Plant and Equipment",
      "Intangible Assets",
      "Goodwill",
      "Investment in Associate",
      "Long-term Investments",
      "Deferred Tax Assets",
      "Other Non-Current Assets"
    ],
    "Current Liabilities": [
      "Trade Payables",
      "Accrued Liabilities",
      "Short-term Borrowings",
      "Current Portion of Long-term Debt",
      "Deferred Revenue",
      "Tax Payable",
      "Other Current Liabilities"
    ],
    "Non-Current Liabilities": [
      "Long-term Debt",
      "Long-term Provisions",
      "Deferred Tax Liabilities",
      "Other Non-Current Liabilities"
    ],
    "Equity": [
      "Share Capital",
      "Share Premium",
      "Other Reserves",
      "Accumulated Other Comprehensive Income",
      "Treasury Stock",
      "Non-Controlling Interest"
    ]
  };

  // Cash Flow Categories
  const CASH_FLOW_CATEGORIES = [
    { value: "OPERATING_ADJUSTMENT", label: "Operating Adjustment" },
    { value: "WORKING_CAPITAL", label: "Working Capital" },
    { value: "INVESTING", label: "Investing" },
    { value: "FINANCING", label: "Financing" },
    { value: "CASH_EQUIVALENT", label: "Cash Equivalent" },
    { value: "EXCLUDED", label: "Excluded" },
  ];

  const CASH_FLOW_LINE_ITEMS: Record<string, string[]> = {
    OPERATING_ADJUSTMENT: ["Depreciation", "Amortization", "Share-Based Comp", "Interest Expense", "Other"],
    WORKING_CAPITAL: ["Receivables", "Inventory", "Payables", "Accrued Liabilities", "Deferred Revenue", "Prepaid Expenses", "Other"],
    INVESTING: ["PPE Purchases", "PPE Disposals", "Intangible Purchases", "Investments", "Other"],
    FINANCING: ["Debt Proceeds", "Debt Repayments", "Equity Issuance", "Dividends", "Other"],
    CASH_EQUIVALENT: ["Cash", "Short-term Investments"],
    EXCLUDED: ["Retained Earnings", "OCI", "Net Income"],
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

  // Fetch companies on mount
  useEffect(() => {
    fetchCompanies();
  }, []);

  // Fetch accounts when company changes
  useEffect(() => {
    if (selectedCompany) {
      fetchAccounts();
    }
  }, [selectedCompany]);

  // Apply filters when accounts or filters change
  useEffect(() => {
    applyFilters();
  }, [accounts, searchTerm, filterType, filterStatus, filterIntercompany, showMissingClassifications]);

  const fetchCompanies = async () => {
    try {
      const response = await fetch(`${API_BASE}/companies`, { headers: getAuthHeaders() });
      if (!response.ok) throw new Error("Failed to fetch companies");
      const data = await response.json();
      setCompanies(data.companies || []);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const fetchAccounts = async () => {
    if (!selectedCompany) return;

    setLoading(true);
    setError("");
    try {
      const response = await fetch(`${API_BASE}/companies/${selectedCompany}/accounts?includeInactive=true`, { headers: getAuthHeaders() });
      if (!response.ok) throw new Error("Failed to fetch accounts");
      const data = await response.json();
      setAccounts(data.accounts || []);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Helper function to normalize account types (handle singular/plural) - lowercase canonical
  const normalizeAccountType = (type: string): string => {
    const lower = type.toLowerCase();
    // Map both singular and plural forms to a canonical form
    const typeMap: Record<string, string> = {
      'asset': 'asset',
      'assets': 'asset',
      'liability': 'liability',
      'liabilities': 'liability',
      'equity': 'equity',
      'equities': 'equity',
      'revenue': 'revenue',
      'revenues': 'revenue',
      'expense': 'expense',
      'expenses': 'expense',
      'cogs': 'cogs',
      'retained earnings': 'retained earnings',
    };
    return typeMap[lower] || lower;
  };

  // Normalize account type to display form used in dropdowns/conditionals
  // Handles singular forms from database (e.g., "Asset" -> "Assets", "Liability" -> "Liabilities")
  const toDisplayAccountType = (type: string): string => {
    const displayMap: Record<string, string> = {
      'Asset': 'Assets',
      'asset': 'Assets',
      'Liability': 'Liabilities',
      'liability': 'Liabilities',
      'Equities': 'Equity',
      'equities': 'Equity',
      'equity': 'Equity',
      'revenue': 'Revenue',
      'expense': 'Expense',
      'expenses': 'Expense',
      'Cost of Revenue': 'COGS',
      'cogs': 'COGS',
    };
    return displayMap[type] || type;
  };

  const applyFilters = () => {
    let filtered = [...accounts];

    // Search filter
    if (searchTerm) {
      const search = searchTerm.toLowerCase();
      filtered = filtered.filter(
        (acc) =>
          acc.accountCode.toLowerCase().includes(search) ||
          acc.accountName.toLowerCase().includes(search)
      );
    }

    // Type filter - Handle both singular and plural forms
    if (filterType !== "all") {
      const normalizedFilter = normalizeAccountType(filterType);
      filtered = filtered.filter((acc) => {
        const normalizedAccType = normalizeAccountType(acc.accountType);
        return normalizedAccType === normalizedFilter;
      });
    }

    // Status filter
    if (filterStatus === "active") {
      filtered = filtered.filter((acc) => acc.isActive);
    } else if (filterStatus === "inactive") {
      filtered = filtered.filter((acc) => !acc.isActive);
    }

    // Intercompany filter
    if (filterIntercompany === "intercompany") {
      filtered = filtered.filter((acc) => acc.isIntercompany);
    } else if (filterIntercompany === "non-intercompany") {
      filtered = filtered.filter((acc) => !acc.isIntercompany);
    }

    // Missing classifications filter - Handle both singular and plural forms
    if (showMissingClassifications) {
      filtered = filtered.filter(
        (acc) => {
          const normalizedType = normalizeAccountType(acc.accountType);
          return (
            (normalizedType === "expense" && !acc.defaultExpenseFunction) ||
            (normalizedType === "revenue" && !acc.defaultRevenueType) ||
            !acc.defaultBusinessSegment ||
            !acc.defaultDepartment
          );
        }
      );
    }

    setFilteredAccounts(filtered);
  };

  const openEditModal = (account: Account) => {
    setEditingAccount(account);
    setEditFormData({
      accountCode: account.accountCode || "",
      accountName: account.accountName || "",
      accountType: toDisplayAccountType(account.accountType) || "",
      defaultExpenseFunction: account.defaultExpenseFunction || "",
      defaultRevenueType: account.defaultRevenueType || "",
      defaultBusinessSegment: account.defaultBusinessSegment || "",
      defaultDepartment: account.defaultDepartment || "",
      balanceSheetCategory: account.balanceSheetCategory || "",
      financialStatementCategory: account.financialStatementCategory || "",
      cashFlowCategory: account.cashFlowCategory || "",
      cashFlowLineItem: account.cashFlowLineItem || "",
      expenseSubCategory: account.expenseSubCategory || "",
      isActive: account.isActive,
      isIntercompany: account.isIntercompany || false,
      intercompanyType: account.intercompanyType || "",
      intercompanyCounterparty: account.intercompanyCounterparty || "",
      eliminateOnConsolidation: account.eliminateOnConsolidation !== undefined ? account.eliminateOnConsolidation : true,
    });
  };

  const closeEditModal = () => {
    setEditingAccount(null);
    setEditFormData({
      accountCode: "",
      accountName: "",
      accountType: "",
      defaultExpenseFunction: "",
      defaultRevenueType: "",
      defaultBusinessSegment: "",
      defaultDepartment: "",
      balanceSheetCategory: "",
      financialStatementCategory: "",
      cashFlowCategory: "",
      cashFlowLineItem: "",
      expenseSubCategory: "",
      isActive: true,
      isIntercompany: false,
      intercompanyType: "",
      intercompanyCounterparty: "",
      eliminateOnConsolidation: true,
    });
  };

  const openCreateModal = () => {
    setShowCreateModal(true);
    setNewAccountData({
      accountCode: "",
      accountName: "",
      accountType: "Assets",
      normalBalance: "",
      defaultExpenseFunction: "",
      defaultRevenueType: "",
      defaultBusinessSegment: "",
      defaultDepartment: "",
      balanceSheetCategory: "",
      financialStatementCategory: "",
      cashFlowCategory: "",
      cashFlowLineItem: "",
      expenseSubCategory: "",
    });
  };

  const closeCreateModal = () => {
    setShowCreateModal(false);
    setNewAccountData({
      accountCode: "",
      accountName: "",
      accountType: "Assets",
      normalBalance: "",
      defaultExpenseFunction: "",
      defaultRevenueType: "",
      defaultBusinessSegment: "",
      defaultDepartment: "",
      balanceSheetCategory: "",
      financialStatementCategory: "",
      cashFlowCategory: "",
      cashFlowLineItem: "",
      expenseSubCategory: "",
    });
  };

  const handleSaveAccount = async () => {
    if (!editingAccount) return;

    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(
        `${API_BASE}/companies/${selectedCompany}/accounts/${editingAccount.id}`,
        {
          method: "PATCH",
          headers: getAuthHeaders(),
          body: JSON.stringify(editFormData),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to update account");
      }

      setSuccess(`Account ${editingAccount.accountCode} updated successfully`);
      closeEditModal();
      fetchAccounts(); // Refresh the list
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateAccount = async () => {
    if (!selectedCompany) return;

    // Validate required fields
    if (!newAccountData.accountCode || !newAccountData.accountName || !newAccountData.accountType) {
      setError("Account code, account name, and account type are required");
      return;
    }

    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(
        `${API_BASE}/companies/${selectedCompany}/accounts`,
        {
          method: "POST",
          headers: getAuthHeaders(),
          body: JSON.stringify(newAccountData),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to create account");
      }

      const result = await response.json();
      setSuccess(`Account ${newAccountData.accountCode} created successfully`);
      closeCreateModal();
      fetchAccounts(); // Refresh the list
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!deletingAccount) return;

    setDeleteLoading(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(
        `${API_BASE}/companies/${selectedCompany}/accounts/${deletingAccount.id}`,
        {
          method: "DELETE",
          headers: getAuthHeaders(),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to delete account");
      }

      setSuccess(`Account ${deletingAccount.accountCode} - ${deletingAccount.accountName} deleted successfully`);
      setDeletingAccount(null);
      fetchAccounts(); // Refresh the list
    } catch (err: any) {
      setError(err.message);
    } finally {
      setDeleteLoading(false);
    }
  };

  const exportToExcel = () => {
    // Convert accounts to CSV format
    const headers = [
      "Account Code",
      "Account Name",
      "Type",
      "Expense Function",
      "Revenue Type",
      "Business Segment",
      "Department",
      "Intercompany",
      "IC Type",
      "Status",
    ];

    const rows = filteredAccounts.map((acc) => [
      acc.accountCode,
      acc.accountName,
      acc.accountType,
      acc.defaultExpenseFunction || "",
      acc.defaultRevenueType || "",
      acc.defaultBusinessSegment || "",
      acc.defaultDepartment || "",
      acc.isIntercompany ? "Yes" : "No",
      acc.isIntercompany ? (acc.intercompanyType || "") : "",
      acc.isActive ? "Active" : "Inactive",
    ]);

    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `chart_of_accounts_${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const getClassificationStatus = (account: Account) => {
    const issues: string[] = [];

    if (account.accountType === "Expense" && !account.defaultExpenseFunction) {
      issues.push("Missing expense function");
    }
    if (account.accountType === "Revenue" && !account.defaultRevenueType) {
      issues.push("Missing revenue type");
    }
    if (!account.defaultBusinessSegment) {
      issues.push("Missing business segment");
    }
    if (!account.defaultDepartment) {
      issues.push("Missing department");
    }

    return issues;
  };

  return (
    <div className="p-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-gray-900 mb-2">Chart of Accounts</h2>
        <p className="text-gray-600">
          Manage your account classifications, categories, and settings
        </p>
      </div>

      {/* Alerts */}
      {error && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg flex items-start">
          <AlertCircle className="h-5 w-5 text-red-600 mr-3 mt-0.5" />
          <div>
            <h3 className="text-sm font-medium text-red-800">Error</h3>
            <p className="text-sm text-red-700 mt-1">{error}</p>
          </div>
        </div>
      )}

      {success && (
        <div className="mb-4 p-4 bg-green-50 border border-green-200 rounded-lg flex items-start">
          <CheckCircle className="h-5 w-5 text-green-600 mr-3 mt-0.5" />
          <div>
            <h3 className="text-sm font-medium text-green-800">Success</h3>
            <p className="text-sm text-green-700 mt-1">{success}</p>
          </div>
        </div>
      )}

      {/* Company Selection */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-6">
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Select Company
        </label>
        <select
          value={selectedCompany}
          onChange={(e) => setSelectedCompany(e.target.value)}
          className="w-full md:w-96 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
        >
          <option value="">-- Select a company --</option>
          {companies.map((company) => (
            <option key={company.id} value={company.id}>
              {company.name} ({company.functionalCurrency})
            </option>
          ))}
        </select>
      </div>

      {selectedCompany && (
        <>
          {/* Filters and Search */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 mb-4">
              {/* Search */}
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search by code or name..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>

              {/* Type Filter */}
              <div>
                <select
                  value={filterType}
                  onChange={(e) => setFilterType(e.target.value)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="all">All Types</option>
                  {accountTypes.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </div>

              {/* Status Filter */}
              <div>
                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="all">All Status</option>
                  <option value="active">Active Only</option>
                  <option value="inactive">Inactive Only</option>
                </select>
              </div>

              {/* Intercompany Filter */}
              <div>
                <select
                  value={filterIntercompany}
                  onChange={(e) => setFilterIntercompany(e.target.value)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="all">All Accounts</option>
                  <option value="intercompany">Intercompany Only</option>
                  <option value="non-intercompany">Non-Intercompany</option>
                </select>
              </div>

              {/* Export Button */}
              <button
                onClick={exportToExcel}
                className="flex items-center justify-center px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
              >
                <Download className="h-5 w-5 mr-2" />
                Export CSV
              </button>
            </div>

            {/* Missing Classifications Toggle */}
            <div className="flex items-center">
              <input
                type="checkbox"
                id="missingClassifications"
                checked={showMissingClassifications}
                onChange={(e) => setShowMissingClassifications(e.target.checked)}
                className="h-4 w-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
              />
              <label
                htmlFor="missingClassifications"
                className="ml-2 text-sm text-gray-700"
              >
                Show only accounts with missing classifications
              </label>
            </div>
          </div>

          {/* Accounts Table */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold text-gray-900">
                  Accounts ({filteredAccounts.length})
                </h3>
                <p className="text-sm text-gray-600 mt-1">
                  {filteredAccounts.length} of {accounts.length} accounts displayed
                </p>
              </div>
              <div className="flex items-center space-x-3">
                <button
                  onClick={openCreateModal}
                  className="flex items-center px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Create Account
                </button>
                <button
                  onClick={fetchAccounts}
                  className="flex items-center px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  <RefreshCw className="h-4 w-4 mr-2" />
                  Refresh
                </button>
              </div>
            </div>

            {loading ? (
              <div className="p-12 text-center">
                <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                <p className="mt-4 text-gray-600">Loading accounts...</p>
              </div>
            ) : filteredAccounts.length === 0 ? (
              <div className="p-12 text-center">
                <Filter className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                <p className="text-gray-600">No accounts found matching your criteria</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full table-fixed divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="w-24 px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Code
                      </th>
                      <th className="w-64 px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Account Name
                      </th>
                      <th className="w-32 px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Type
                      </th>
                      <th className="w-40 px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Function/Category
                      </th>
                      <th className="w-32 px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Segment
                      </th>
                      <th className="w-36 px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        CF Category
                      </th>
                      <th className="w-32 px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        IC
                      </th>
                      <th className="w-28 px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Status
                      </th>
                      <th className="w-24 px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Warnings
                      </th>
                      <th className="w-28 px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {filteredAccounts.map((account) => {
                      const issues = getClassificationStatus(account);
                      return (
                        <tr key={account.id} className="hover:bg-gray-50">
                          <td className="px-4 py-4 whitespace-nowrap text-sm font-medium text-gray-900 truncate">
                            {account.accountCode}
                          </td>
                          <td className="px-4 py-4 text-sm text-gray-900" title={account.accountName}>
                            <div className="line-clamp-2 break-words">
                              {account.accountName}
                            </div>
                          </td>
                          <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-700 truncate">
                            {account.accountType}
                          </td>
                          <td className="px-4 py-4 text-sm text-gray-700 truncate" title={account.defaultExpenseFunction || account.defaultRevenueType || ''}>
                            {account.defaultExpenseFunction || account.defaultRevenueType || (
                              <span className="text-gray-400 italic">Not set</span>
                            )}
                          </td>
                          <td className="px-4 py-4 text-sm text-gray-700 truncate" title={account.defaultBusinessSegment || ''}>
                            {account.defaultBusinessSegment || (
                              <span className="text-gray-400 italic">Not set</span>
                            )}
                          </td>
                          <td className="px-4 py-4 text-sm text-gray-700 truncate" title={account.cashFlowCategory || ''}>
                            {account.cashFlowCategory ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-800">
                                {CASH_FLOW_CATEGORIES.find(c => c.value === account.cashFlowCategory)?.label || account.cashFlowCategory}
                              </span>
                            ) : (
                              <span className="text-gray-400 italic">Not set</span>
                            )}
                          </td>
                          <td className="px-4 py-4 whitespace-nowrap">
                            {account.isIntercompany ? (
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-purple-100 text-purple-800" title={`Intercompany ${account.intercompanyType || 'account'}${account.intercompanyCounterparty ? ' with ' + companies.find(c => c.id === account.intercompanyCounterparty)?.name : ''}`}>
                                IC
                              </span>
                            ) : (
                              <span className="text-gray-400">—</span>
                            )}
                          </td>
                          <td className="px-4 py-4 whitespace-nowrap">
                            {account.isActive ? (
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                                <Check className="h-3 w-3 mr-1" />
                                Active
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-800">
                                <X className="h-3 w-3 mr-1" />
                                Inactive
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-4 whitespace-nowrap text-sm">
                            {issues.length > 0 ? (
                              <div className="flex items-center text-amber-600">
                                <AlertCircle className="h-4 w-4 mr-1" />
                                <span className="text-xs">{issues.length}</span>
                              </div>
                            ) : (
                              <CheckCircle className="h-4 w-4 text-green-500" />
                            )}
                          </td>
                          <td className="px-4 py-4 whitespace-nowrap text-right text-sm font-medium">
                            <div className="flex items-center justify-end space-x-3">
                              <button
                                onClick={() => openEditModal(account)}
                                className="text-blue-600 hover:text-blue-900 inline-flex items-center"
                              >
                                <Edit className="h-4 w-4 mr-1" />
                                Edit
                              </button>
                              <button
                                onClick={() => setDeletingAccount(account)}
                                className="text-red-600 hover:text-red-900 inline-flex items-center"
                                title="Delete account (only if no activity)"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* Edit Account Modal */}
      {editingAccount && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between sticky top-0 bg-white">
              <div>
                <h3 className="text-lg font-semibold text-gray-900">Edit Account</h3>
                <p className="text-sm text-gray-600 mt-1">
                  {editingAccount.accountCode} - {editingAccount.accountName}
                </p>
              </div>
              <button
                onClick={closeEditModal}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="px-6 py-4 space-y-4">
              {/* Account Code */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Account Code *
                </label>
                <input
                  type="text"
                  value={editFormData.accountCode}
                  onChange={(e) =>
                    setEditFormData({ ...editFormData, accountCode: e.target.value })
                  }
                  placeholder="Enter account code"
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>

              {/* Account Name */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Account Name *
                </label>
                <input
                  type="text"
                  value={editFormData.accountName}
                  onChange={(e) =>
                    setEditFormData({ ...editFormData, accountName: e.target.value })
                  }
                  placeholder="Enter account name"
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>

              {/* Account Type */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Account Type *
                </label>
                <select
                  value={editFormData.accountType}
                  onChange={(e) =>
                    setEditFormData({ ...editFormData, accountType: e.target.value })
                  }
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  {accountTypes.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </div>

              {/* Conditional: Expense Function */}
              {(editFormData.accountType === "Expense" ||
                editFormData.accountType === "COGS") && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Expense Function
                  </label>
                  <select
                    value={editFormData.defaultExpenseFunction}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, defaultExpenseFunction: e.target.value })
                    }
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  >
                    <option value="">-- Select function --</option>
                    {expenseFunctions.map((func) => (
                      <option key={func} value={func}>
                        {func}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Conditional: Revenue Type */}
              {editFormData.accountType === "Revenue" && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Revenue Type
                  </label>
                  <select
                    value={editFormData.defaultRevenueType}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, defaultRevenueType: e.target.value })
                    }
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  >
                    <option value="">-- Select type --</option>
                    {revenueTypes.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Business Segment */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Business Segment
                </label>
                <input
                  type="text"
                  value={editFormData.defaultBusinessSegment}
                  onChange={(e) =>
                    setEditFormData({ ...editFormData, defaultBusinessSegment: e.target.value })
                  }
                  placeholder="e.g., Corporate, North America, Product Division"
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>

              {/* Department */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Department
                </label>
                <input
                  type="text"
                  value={editFormData.defaultDepartment}
                  onChange={(e) =>
                    setEditFormData({ ...editFormData, defaultDepartment: e.target.value })
                  }
                  placeholder="e.g., Finance, IT, Operations"
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>

              {/* Balance Sheet Tagging - Only for BS accounts */}
              {(editFormData.accountType === "Assets" ||
                editFormData.accountType === "Liabilities" ||
                editFormData.accountType === "Equity") && (
                <div className="pt-4 border-t border-gray-200 space-y-4">
                  <h4 className="text-sm font-semibold text-gray-900">
                    Balance Sheet Classification
                  </h4>

                  {/* Financial Statement Category Dropdown */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Classification (Current/Non-Current)
                    </label>
                    <select
                      value={editFormData.financialStatementCategory}
                      onChange={(e) =>
                        setEditFormData({ ...editFormData, financialStatementCategory: e.target.value })
                      }
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    >
                      <option value="">-- Select Classification --</option>
                      {editFormData.accountType === "Assets" && (
                        <>
                          <option value="Current Assets">Current Assets</option>
                          <option value="Non-Current Assets">Non-Current Assets</option>
                        </>
                      )}
                      {editFormData.accountType === "Liabilities" && (
                        <>
                          <option value="Current Liabilities">Current Liabilities</option>
                          <option value="Non-Current Liabilities">Non-Current Liabilities</option>
                        </>
                      )}
                      {editFormData.accountType === "Equity" && (
                        <option value="Equity">Equity</option>
                      )}
                    </select>
                    <p className="mt-1 text-xs text-gray-500">
                      Classify as Current (short-term, &lt;1 year) or Non-Current (long-term)
                    </p>
                  </div>

                  {/* Balance Sheet Category - Grouped Dropdown */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Balance Sheet Category
                    </label>
                    <select
                      value={editFormData.balanceSheetCategory}
                      onChange={(e) =>
                        setEditFormData({ ...editFormData, balanceSheetCategory: e.target.value })
                      }
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    >
                      <option value="">-- Select Category --</option>
                      {editFormData.accountType === "Assets" && (
                        <>
                          <optgroup label="Current Assets">
                            {balanceSheetCategories["Current Assets"].map((cat) => (
                              <option key={cat} value={cat}>{cat}</option>
                            ))}
                          </optgroup>
                          <optgroup label="Non-Current Assets">
                            {balanceSheetCategories["Non-Current Assets"].map((cat) => (
                              <option key={cat} value={cat}>{cat}</option>
                            ))}
                          </optgroup>
                        </>
                      )}
                      {editFormData.accountType === "Liabilities" && (
                        <>
                          <optgroup label="Current Liabilities">
                            {balanceSheetCategories["Current Liabilities"].map((cat) => (
                              <option key={cat} value={cat}>{cat}</option>
                            ))}
                          </optgroup>
                          <optgroup label="Non-Current Liabilities">
                            {balanceSheetCategories["Non-Current Liabilities"].map((cat) => (
                              <option key={cat} value={cat}>{cat}</option>
                            ))}
                          </optgroup>
                        </>
                      )}
                      {editFormData.accountType === "Equity" && (
                        <optgroup label="Equity">
                          {balanceSheetCategories["Equity"].map((cat) => (
                            <option key={cat} value={cat}>{cat}</option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                    <p className="mt-1 text-xs text-gray-500">
                      Categorize for structured balance sheet presentation (e.g., "Cash and Cash Equivalents", "Trade Receivables")
                    </p>
                  </div>
                </div>
              )}

              {/* Cash Flow Classification - Only for BS accounts */}
              {(editFormData.accountType === "Assets" ||
                editFormData.accountType === "Liabilities" ||
                editFormData.accountType === "Equity") && (
                <div className="pt-4 border-t border-gray-200 space-y-4">
                  <h4 className="text-sm font-semibold text-gray-900">
                    Cash Flow Classification
                  </h4>
                  <p className="text-xs text-gray-500">
                    Tag accounts for automatic cash flow statement generation using the indirect method.
                  </p>

                  {/* Cash Flow Category Dropdown */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Cash Flow Category
                    </label>
                    <select
                      value={editFormData.cashFlowCategory}
                      onChange={(e) =>
                        setEditFormData({ ...editFormData, cashFlowCategory: e.target.value, cashFlowLineItem: "" })
                      }
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    >
                      <option value="">-- Select Category --</option>
                      {CASH_FLOW_CATEGORIES.map((cat) => (
                        <option key={cat.value} value={cat.value}>{cat.label}</option>
                      ))}
                    </select>
                    <p className="mt-1 text-xs text-gray-500">
                      Operating Adjustment = Non-cash items (depreciation), Working Capital = Receivables/Payables, Investing = PPE/Investments, Financing = Debt/Equity
                    </p>
                  </div>

                  {/* Cash Flow Line Item Dropdown - Only show if category selected */}
                  {editFormData.cashFlowCategory && (
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Cash Flow Line Item
                      </label>
                      <select
                        value={editFormData.cashFlowLineItem}
                        onChange={(e) =>
                          setEditFormData({ ...editFormData, cashFlowLineItem: e.target.value })
                        }
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      >
                        <option value="">-- Select Line Item --</option>
                        {CASH_FLOW_LINE_ITEMS[editFormData.cashFlowCategory]?.map((item) => (
                          <option key={item} value={item}>{item}</option>
                        ))}
                      </select>
                      <p className="mt-1 text-xs text-gray-500">
                        Specific line item for cash flow statement presentation
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Expense Sub-Category - Only for Expense/COGS accounts */}
              {(editFormData.accountType === "Expense" ||
                editFormData.accountType === "COGS" ||
                editFormData.accountType === "Cost of Revenue") && (
                <div className="pt-4 border-t border-gray-200">
                  <h4 className="text-sm font-semibold text-gray-900 mb-3">
                    Expense Sub-Classification
                  </h4>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Expense Sub-Category
                    </label>
                    <select
                      value={editFormData.expenseSubCategory}
                      onChange={(e) =>
                        setEditFormData({ ...editFormData, expenseSubCategory: e.target.value })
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
                </div>
              )}

              {/* Intercompany Tagging Section */}
              <div className="pt-4 border-t border-gray-200">
                <h4 className="text-sm font-semibold text-gray-900 mb-3">
                  Intercompany Account Settings
                </h4>

                {/* Is Intercompany Checkbox */}
                <div className="flex items-center mb-4">
                  <input
                    type="checkbox"
                    id="isIntercompany"
                    checked={editFormData.isIntercompany}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, isIntercompany: e.target.checked })
                    }
                    className="h-4 w-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                  />
                  <label htmlFor="isIntercompany" className="ml-2 text-sm text-gray-700">
                    Mark as Intercompany Account (will be eliminated in consolidated reports)
                  </label>
                </div>

                {/* Conditional: Intercompany Type */}
                {editFormData.isIntercompany && (
                  <>
                    <div className="mb-4">
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Intercompany Type
                      </label>
                      <select
                        value={editFormData.intercompanyType}
                        onChange={(e) =>
                          setEditFormData({ ...editFormData, intercompanyType: e.target.value })
                        }
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      >
                        <option value="">-- Select intercompany type --</option>
                        {intercompanyTypes.map((type) => (
                          <option key={type} value={type}>
                            {type.split('_').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')}
                          </option>
                        ))}
                      </select>
                      <p className="mt-2 text-xs text-gray-500">
                        <strong>Investment in Subsidiary:</strong> Parent's investment account (eliminated against subsidiary equity)<br/>
                        <strong>Share Capital:</strong> Subsidiary's equity account (eliminated against parent investment)<br/>
                        <strong>Dividend:</strong> Intercompany dividends (eliminated in consolidation)<br/>
                        <strong>Management Fee:</strong> Fees charged between group companies
                      </p>
                    </div>

                    {/* Counterparty Company */}
                    <div className="mb-4">
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Counterparty Company (optional)
                      </label>
                      <select
                        value={editFormData.intercompanyCounterparty}
                        onChange={(e) =>
                          setEditFormData({ ...editFormData, intercompanyCounterparty: e.target.value })
                        }
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      >
                        <option value="">-- Select counterparty --</option>
                        {companies
                          .filter((c) => c.id !== selectedCompany)
                          .map((company) => (
                            <option key={company.id} value={company.id}>
                              {company.name}
                            </option>
                          ))}
                      </select>
                      <p className="mt-1 text-xs text-gray-500">
                        Specify which company this intercompany account is with
                      </p>
                    </div>

                    {/* Eliminate on Consolidation */}
                    <div className="flex items-center">
                      <input
                        type="checkbox"
                        id="eliminateOnConsolidation"
                        checked={editFormData.eliminateOnConsolidation}
                        onChange={(e) =>
                          setEditFormData({ ...editFormData, eliminateOnConsolidation: e.target.checked })
                        }
                        className="h-4 w-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                      />
                      <label htmlFor="eliminateOnConsolidation" className="ml-2 text-sm text-gray-700">
                        Eliminate this account on consolidation (recommended)
                      </label>
                    </div>
                  </>
                )}
              </div>

              {/* Active Status */}
              <div className="flex items-center pt-4 border-t border-gray-200">
                <input
                  type="checkbox"
                  id="isActive"
                  checked={editFormData.isActive}
                  onChange={(e) =>
                    setEditFormData({ ...editFormData, isActive: e.target.checked })
                  }
                  className="h-4 w-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                />
                <label htmlFor="isActive" className="ml-2 text-sm text-gray-700">
                  Account is active
                </label>
              </div>

              {/* Missing Classifications Warning */}
              {getClassificationStatus({
                ...editingAccount,
                ...editFormData,
              }).length > 0 && (
                <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg">
                  <div className="flex items-start">
                    <AlertCircle className="h-5 w-5 text-amber-600 mr-3 mt-0.5" />
                    <div>
                      <h4 className="text-sm font-medium text-amber-800">
                        Missing Classifications
                      </h4>
                      <ul className="mt-2 text-sm text-amber-700 list-disc list-inside">
                        {getClassificationStatus({
                          ...editingAccount,
                          ...editFormData,
                        }).map((issue, idx) => (
                          <li key={idx}>{issue}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-gray-200 flex justify-end space-x-3 sticky bottom-0 bg-white">
              <button
                onClick={closeEditModal}
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveAccount}
                disabled={loading}
                className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:bg-blue-400 disabled:cursor-not-allowed flex items-center"
              >
                {loading ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                    Saving...
                  </>
                ) : (
                  <>
                    <Check className="h-4 w-4 mr-2" />
                    Save Changes
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Account Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between sticky top-0 bg-white">
              <div>
                <h3 className="text-lg font-semibold text-gray-900">Create New Account</h3>
                <p className="text-sm text-gray-600 mt-1">
                  Add a new account to the chart of accounts
                </p>
              </div>
              <button
                onClick={closeCreateModal}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="px-6 py-4 space-y-4">
              {/* Account Code */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Account Code *
                </label>
                <input
                  type="text"
                  value={newAccountData.accountCode}
                  onChange={(e) =>
                    setNewAccountData({ ...newAccountData, accountCode: e.target.value })
                  }
                  placeholder="e.g., 1000, 3040, 5100"
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>

              {/* Account Name */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Account Name *
                </label>
                <input
                  type="text"
                  value={newAccountData.accountName}
                  onChange={(e) =>
                    setNewAccountData({ ...newAccountData, accountName: e.target.value })
                  }
                  placeholder="e.g., Cash, Retained Earnings, Sales Revenue"
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>

              {/* Account Type */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Account Type *
                </label>
                <select
                  value={newAccountData.accountType}
                  onChange={(e) =>
                    setNewAccountData({ ...newAccountData, accountType: e.target.value })
                  }
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  {accountTypes.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
                {newAccountData.accountType === "Retained Earnings" && (
                  <p className="mt-2 text-sm text-amber-600 flex items-start">
                    <AlertCircle className="h-4 w-4 mr-1 mt-0.5 flex-shrink-0" />
                    Only one Retained Earnings account is allowed per company. This will be blocked if one already exists.
                  </p>
                )}
              </div>

              {/* Normal Balance (optional) */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Normal Balance (optional - auto-determined if not set)
                </label>
                <select
                  value={newAccountData.normalBalance || ""}
                  onChange={(e) =>
                    setNewAccountData({ ...newAccountData, normalBalance: e.target.value })
                  }
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="">Auto-determine</option>
                  <option value="debit">Debit</option>
                  <option value="credit">Credit</option>
                </select>
              </div>

              {/* Conditional: Expense Function */}
              {(newAccountData.accountType === "Expense" ||
                newAccountData.accountType === "COGS") && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Expense Function
                  </label>
                  <select
                    value={newAccountData.defaultExpenseFunction || ""}
                    onChange={(e) =>
                      setNewAccountData({ ...newAccountData, defaultExpenseFunction: e.target.value })
                    }
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  >
                    <option value="">-- Select function --</option>
                    {expenseFunctions.map((func) => (
                      <option key={func} value={func}>
                        {func}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Conditional: Revenue Type */}
              {newAccountData.accountType === "Revenue" && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Revenue Type
                  </label>
                  <select
                    value={newAccountData.defaultRevenueType || ""}
                    onChange={(e) =>
                      setNewAccountData({ ...newAccountData, defaultRevenueType: e.target.value })
                    }
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  >
                    <option value="">-- Select type --</option>
                    {revenueTypes.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Business Segment */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Business Segment
                </label>
                <input
                  type="text"
                  value={newAccountData.defaultBusinessSegment || ""}
                  onChange={(e) =>
                    setNewAccountData({ ...newAccountData, defaultBusinessSegment: e.target.value })
                  }
                  placeholder="e.g., Corporate, North America, Product Division"
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>

              {/* Department */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Department
                </label>
                <input
                  type="text"
                  value={newAccountData.defaultDepartment || ""}
                  onChange={(e) =>
                    setNewAccountData({ ...newAccountData, defaultDepartment: e.target.value })
                  }
                  placeholder="e.g., Finance, IT, Operations"
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>

              {/* Balance Sheet Tagging - Only for BS accounts */}
              {(newAccountData.accountType === "Assets" ||
                newAccountData.accountType === "Liabilities" ||
                newAccountData.accountType === "Equity") && (
                <div className="pt-4 border-t border-gray-200 space-y-4">
                  <h4 className="text-sm font-semibold text-gray-900">
                    Balance Sheet Classification
                  </h4>

                  {/* Financial Statement Category Dropdown */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Classification (Current/Non-Current)
                    </label>
                    <select
                      value={newAccountData.financialStatementCategory || ""}
                      onChange={(e) =>
                        setNewAccountData({ ...newAccountData, financialStatementCategory: e.target.value })
                      }
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    >
                      <option value="">-- Select Classification --</option>
                      {newAccountData.accountType === "Assets" && (
                        <>
                          <option value="Current Assets">Current Assets</option>
                          <option value="Non-Current Assets">Non-Current Assets</option>
                        </>
                      )}
                      {newAccountData.accountType === "Liabilities" && (
                        <>
                          <option value="Current Liabilities">Current Liabilities</option>
                          <option value="Non-Current Liabilities">Non-Current Liabilities</option>
                        </>
                      )}
                      {newAccountData.accountType === "Equity" && (
                        <option value="Equity">Equity</option>
                      )}
                    </select>
                    <p className="mt-1 text-xs text-gray-500">
                      Classify as Current (short-term, &lt;1 year) or Non-Current (long-term)
                    </p>
                  </div>

                  {/* Balance Sheet Category - Grouped Dropdown */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Balance Sheet Category
                    </label>
                    <select
                      value={newAccountData.balanceSheetCategory || ""}
                      onChange={(e) =>
                        setNewAccountData({ ...newAccountData, balanceSheetCategory: e.target.value })
                      }
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    >
                      <option value="">-- Select Category --</option>
                      {newAccountData.accountType === "Assets" && (
                        <>
                          <optgroup label="Current Assets">
                            {balanceSheetCategories["Current Assets"].map((cat) => (
                              <option key={cat} value={cat}>{cat}</option>
                            ))}
                          </optgroup>
                          <optgroup label="Non-Current Assets">
                            {balanceSheetCategories["Non-Current Assets"].map((cat) => (
                              <option key={cat} value={cat}>{cat}</option>
                            ))}
                          </optgroup>
                        </>
                      )}
                      {newAccountData.accountType === "Liabilities" && (
                        <>
                          <optgroup label="Current Liabilities">
                            {balanceSheetCategories["Current Liabilities"].map((cat) => (
                              <option key={cat} value={cat}>{cat}</option>
                            ))}
                          </optgroup>
                          <optgroup label="Non-Current Liabilities">
                            {balanceSheetCategories["Non-Current Liabilities"].map((cat) => (
                              <option key={cat} value={cat}>{cat}</option>
                            ))}
                          </optgroup>
                        </>
                      )}
                      {newAccountData.accountType === "Equity" && (
                        <optgroup label="Equity">
                          {balanceSheetCategories["Equity"].map((cat) => (
                            <option key={cat} value={cat}>{cat}</option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                    <p className="mt-1 text-xs text-gray-500">
                      Categorize for structured balance sheet presentation (e.g., "Cash and Cash Equivalents", "Trade Receivables")
                    </p>
                  </div>
                </div>
              )}

              {/* Cash Flow Classification - Only for BS accounts */}
              {(newAccountData.accountType === "Assets" ||
                newAccountData.accountType === "Liabilities" ||
                newAccountData.accountType === "Equity") && (
                <div className="pt-4 border-t border-gray-200 space-y-4">
                  <h4 className="text-sm font-semibold text-gray-900">
                    Cash Flow Classification
                  </h4>
                  <p className="text-xs text-gray-500">
                    Tag accounts for automatic cash flow statement generation using the indirect method.
                  </p>

                  {/* Cash Flow Category Dropdown */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Cash Flow Category
                    </label>
                    <select
                      value={newAccountData.cashFlowCategory || ""}
                      onChange={(e) =>
                        setNewAccountData({ ...newAccountData, cashFlowCategory: e.target.value, cashFlowLineItem: "" })
                      }
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    >
                      <option value="">-- Select Category --</option>
                      {CASH_FLOW_CATEGORIES.map((cat) => (
                        <option key={cat.value} value={cat.value}>{cat.label}</option>
                      ))}
                    </select>
                    <p className="mt-1 text-xs text-gray-500">
                      Operating Adjustment = Non-cash items (depreciation), Working Capital = Receivables/Payables, Investing = PPE/Investments, Financing = Debt/Equity
                    </p>
                  </div>

                  {/* Cash Flow Line Item Dropdown - Only show if category selected */}
                  {newAccountData.cashFlowCategory && (
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Cash Flow Line Item
                      </label>
                      <select
                        value={newAccountData.cashFlowLineItem || ""}
                        onChange={(e) =>
                          setNewAccountData({ ...newAccountData, cashFlowLineItem: e.target.value })
                        }
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      >
                        <option value="">-- Select Line Item --</option>
                        {CASH_FLOW_LINE_ITEMS[newAccountData.cashFlowCategory]?.map((item) => (
                          <option key={item} value={item}>{item}</option>
                        ))}
                      </select>
                      <p className="mt-1 text-xs text-gray-500">
                        Specific line item for cash flow statement presentation
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Expense Sub-Category - Only for Expense/COGS accounts */}
              {(newAccountData.accountType === "Expense" ||
                newAccountData.accountType === "COGS" ||
                newAccountData.accountType === "Cost of Revenue") && (
                <div className="pt-4 border-t border-gray-200">
                  <h4 className="text-sm font-semibold text-gray-900 mb-3">
                    Expense Sub-Classification
                  </h4>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Expense Sub-Category
                    </label>
                    <select
                      value={newAccountData.expenseSubCategory || ""}
                      onChange={(e) =>
                        setNewAccountData({ ...newAccountData, expenseSubCategory: e.target.value })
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
                    {newAccountData.expenseSubCategory && (
                      <p className="mt-1 text-xs text-gray-500">
                        {EXPENSE_SUB_CATEGORIES.find(c => c.value === newAccountData.expenseSubCategory)?.description}
                      </p>
                    )}
                    <p className="mt-1 text-xs text-blue-600">
                      Used to group G&A, S&M, R&D expenses in Notes to P&L
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-gray-200 flex justify-end space-x-3 sticky bottom-0 bg-white">
              <button
                onClick={closeCreateModal}
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleCreateAccount}
                disabled={loading}
                className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:bg-blue-400 disabled:cursor-not-allowed flex items-center"
              >
                {loading ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                    Creating...
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4 mr-2" />
                    Create Account
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingAccount && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full">
            <div className="px-6 py-4 border-b border-gray-200">
              <h3 className="text-lg font-bold text-gray-900">Delete Account</h3>
            </div>

            <div className="p-6">
              <div className="flex items-center mb-4">
                <div className="flex-shrink-0 w-10 h-10 rounded-full bg-red-100 flex items-center justify-center">
                  <Trash2 className="h-5 w-5 text-red-600" />
                </div>
                <div className="ml-4">
                  <p className="text-sm text-gray-500">Are you sure you want to delete this account?</p>
                </div>
              </div>

              <div className="bg-gray-50 rounded-lg p-4 mb-4">
                <p className="font-medium text-gray-900">
                  {deletingAccount.accountCode} - {deletingAccount.accountName}
                </p>
                <p className="text-sm text-gray-500 mt-1">
                  Type: {deletingAccount.accountType}
                </p>
              </div>

              <p className="text-sm text-gray-600">
                This action cannot be undone. Only accounts with no transaction activity can be deleted.
              </p>
            </div>

            <div className="px-6 py-4 border-t border-gray-200 flex justify-end space-x-3">
              <button
                onClick={() => setDeletingAccount(null)}
                disabled={deleteLoading}
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteAccount}
                disabled={deleteLoading}
                className="px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:bg-red-400 disabled:cursor-not-allowed flex items-center"
              >
                {deleteLoading ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                    Deleting...
                  </>
                ) : (
                  <>
                    <Trash2 className="h-4 w-4 mr-2" />
                    Delete Account
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ChartOfAccounts;
