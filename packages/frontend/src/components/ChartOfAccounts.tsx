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
} from "lucide-react";

const API_BASE = "http://localhost:3001/api";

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
  subType: string | null;
  isActive: boolean;
  expenseFunction: string | null;
  revenueType: string | null;
  businessSegment: string | null;
  costCenter: string | null;
  department: string | null;
  createdAt: string;
  updatedAt: string;
}

interface EditAccountData {
  accountType: string;
  subType: string;
  expenseFunction: string;
  revenueType: string;
  businessSegment: string;
  costCenter: string;
  department: string;
  isActive: boolean;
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
  const [showMissingClassifications, setShowMissingClassifications] = useState(false);

  // Edit modal state
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [editFormData, setEditFormData] = useState<EditAccountData>({
    accountType: "",
    subType: "",
    expenseFunction: "",
    revenueType: "",
    businessSegment: "",
    costCenter: "",
    department: "",
    isActive: true,
  });

  // Constants
  const accountTypes = ["Asset", "Liability", "Equity", "Revenue", "Expense", "COGS"];
  const expenseFunctions = ["R&D", "S&M", "G&A", "COGS", "Other"];
  const revenueTypes = ["Product Sales", "Service Revenue", "Other Revenue", "Interest Income"];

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
  }, [accounts, searchTerm, filterType, filterStatus, showMissingClassifications]);

  const fetchCompanies = async () => {
    try {
      const response = await fetch(`${API_BASE}/companies`);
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
      const response = await fetch(`${API_BASE}/companies/${selectedCompany}/accounts?includeInactive=true`);
      if (!response.ok) throw new Error("Failed to fetch accounts");
      const data = await response.json();
      setAccounts(data.accounts || []);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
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

    // Type filter
    if (filterType !== "all") {
      filtered = filtered.filter((acc) => acc.accountType === filterType);
    }

    // Status filter
    if (filterStatus === "active") {
      filtered = filtered.filter((acc) => acc.isActive);
    } else if (filterStatus === "inactive") {
      filtered = filtered.filter((acc) => !acc.isActive);
    }

    // Missing classifications filter
    if (showMissingClassifications) {
      filtered = filtered.filter(
        (acc) =>
          (acc.accountType === "Expense" && !acc.expenseFunction) ||
          (acc.accountType === "Revenue" && !acc.revenueType) ||
          !acc.businessSegment ||
          !acc.costCenter
      );
    }

    setFilteredAccounts(filtered);
  };

  const openEditModal = (account: Account) => {
    setEditingAccount(account);
    setEditFormData({
      accountType: account.accountType || "",
      subType: account.subType || "",
      expenseFunction: account.expenseFunction || "",
      revenueType: account.revenueType || "",
      businessSegment: account.businessSegment || "",
      costCenter: account.costCenter || "",
      department: account.department || "",
      isActive: account.isActive,
    });
  };

  const closeEditModal = () => {
    setEditingAccount(null);
    setEditFormData({
      accountType: "",
      subType: "",
      expenseFunction: "",
      revenueType: "",
      businessSegment: "",
      costCenter: "",
      department: "",
      isActive: true,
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
          headers: { "Content-Type": "application/json" },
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

  const exportToExcel = () => {
    // Convert accounts to CSV format
    const headers = [
      "Account Code",
      "Account Name",
      "Type",
      "Sub Type",
      "Expense Function",
      "Revenue Type",
      "Business Segment",
      "Cost Center",
      "Department",
      "Status",
    ];

    const rows = filteredAccounts.map((acc) => [
      acc.accountCode,
      acc.accountName,
      acc.accountType,
      acc.subType || "",
      acc.expenseFunction || "",
      acc.revenueType || "",
      acc.businessSegment || "",
      acc.costCenter || "",
      acc.department || "",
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

    if (account.accountType === "Expense" && !account.expenseFunction) {
      issues.push("Missing expense function");
    }
    if (account.accountType === "Revenue" && !account.revenueType) {
      issues.push("Missing revenue type");
    }
    if (!account.businessSegment) {
      issues.push("Missing business segment");
    }
    if (!account.costCenter) {
      issues.push("Missing cost center");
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
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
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
              <button
                onClick={fetchAccounts}
                className="flex items-center px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <RefreshCw className="h-4 w-4 mr-2" />
                Refresh
              </button>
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
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Code
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Account Name
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Type
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Function/Category
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Segment
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Status
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Warnings
                      </th>
                      <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {filteredAccounts.map((account) => {
                      const issues = getClassificationStatus(account);
                      return (
                        <tr key={account.id} className="hover:bg-gray-50">
                          <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                            {account.accountCode}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                            {account.accountName}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">
                            {account.accountType}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">
                            {account.expenseFunction || account.revenueType || (
                              <span className="text-gray-400 italic">Not set</span>
                            )}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">
                            {account.businessSegment || (
                              <span className="text-gray-400 italic">Not set</span>
                            )}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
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
                          <td className="px-6 py-4 whitespace-nowrap text-sm">
                            {issues.length > 0 ? (
                              <div className="flex items-center text-amber-600">
                                <AlertCircle className="h-4 w-4 mr-1" />
                                <span className="text-xs">{issues.length}</span>
                              </div>
                            ) : (
                              <CheckCircle className="h-4 w-4 text-green-500" />
                            )}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                            <button
                              onClick={() => openEditModal(account)}
                              className="text-blue-600 hover:text-blue-900 inline-flex items-center"
                            >
                              <Edit className="h-4 w-4 mr-1" />
                              Edit
                            </button>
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
                    value={editFormData.expenseFunction}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, expenseFunction: e.target.value })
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
                    value={editFormData.revenueType}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, revenueType: e.target.value })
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
                  value={editFormData.businessSegment}
                  onChange={(e) =>
                    setEditFormData({ ...editFormData, businessSegment: e.target.value })
                  }
                  placeholder="e.g., Corporate, North America, Product Division"
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>

              {/* Cost Center */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Cost Center
                </label>
                <input
                  type="text"
                  value={editFormData.costCenter}
                  onChange={(e) =>
                    setEditFormData({ ...editFormData, costCenter: e.target.value })
                  }
                  placeholder="e.g., CC-100, Engineering, Sales"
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
                  value={editFormData.department}
                  onChange={(e) =>
                    setEditFormData({ ...editFormData, department: e.target.value })
                  }
                  placeholder="e.g., Finance, IT, Operations"
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>

              {/* Sub Type */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Sub Type
                </label>
                <input
                  type="text"
                  value={editFormData.subType}
                  onChange={(e) =>
                    setEditFormData({ ...editFormData, subType: e.target.value })
                  }
                  placeholder="Optional sub-classification"
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>

              {/* Active Status */}
              <div className="flex items-center">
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
    </div>
  );
};

export default ChartOfAccounts;
