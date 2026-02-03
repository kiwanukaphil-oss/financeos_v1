// FILE: packages/frontend/src/components/groups/GroupManagement.tsx
// Ultra-clean main container for group management - ~200 lines!

import React, { useState, useEffect } from "react";
import {
  Users,
  Plus,
  Building2,
  Edit,
  Trash2,
  ChevronDown,
  ChevronRight,
  Target,
  Calendar,
  CheckCircle,
  AlertCircle,
  Loader2,
  TrendingUp,
  Search,
  Filter,
  Download,
  X,
  FileSpreadsheet,
} from "lucide-react";

// Hooks
import { useGroups } from "./hooks/useGroups";
import { useGroupFilters } from "./hooks/useGroupFilters";

// Components
import {
  CreateGroupModal,
  AddMemberModal,
  ExitMemberModal,
  DeleteConfirmModal,
  EditGroupModal,
  RunConsolidationModal,
} from "./components/GroupModals";
import { GroupFinancialSummary } from "./components/GroupFinancialSummary";
import { ConsolidationResultsViewer } from "./components/ConsolidationResultsViewer";
import { GroupCOAViewer } from "./components/GroupCOAViewer";
import { GroupRELedgerViewer } from "./components/GroupRELedgerViewer";
import { GroupCTALedgerViewer } from "./components/GroupCTALedgerViewer";
import { ManualREEntryModal } from "./modals/ManualREEntryModal";
import { OpeningBalanceModal } from "./modals/OpeningBalanceModal";

// API
import { API_URL, getAuthHeaders } from "../../services/api";

// Types & Utils
import {
  GroupFormData,
  CompanyRelationship,
  ConsolidationGroup,
  ConsolidationOptions, // ADD THIS LINE
  ConsolidationResult, // ADD THIS LINE
  CURRENCIES,
} from "./types/group.types";
import {
  formatDate,
  getCompanyById,
  getStatusColor,
  getStatusIcon,
  getStatusText,
  getCurrencyColor,
  getActiveMemberCount,
  getHistoricalMemberCount,
  generateGroupCSV,
  downloadCSV,
} from "./utils/groupUtils";

const GroupManagement = () => {
  // Data management
  const {
    groups,
    companies,
    loading,
    expandedGroups,
    groupRelationships,
    fetchInitialData,
    createGroup,
    addMember,
    exitMember,
    deleteRelationship,
    toggleGroupExpansion,
  } = useGroups();

  // Filtering & search
  const {
    searchTerm,
    filters,
    showAdvancedFilters,
    filteredAndSortedGroups,
    activeFiltersCount,
    setSearchTerm,
    setShowAdvancedFilters,
    clearFilters,
    updateFilter,
  } = useGroupFilters(groups);

  // UI state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showAddMemberModal, setShowAddMemberModal] = useState<string | null>(
    null
  );
  const [showExitModal, setShowExitModal] =
    useState<CompanyRelationship | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] =
    useState<CompanyRelationship | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [formData, setFormData] = useState<GroupFormData>({
    groupName: "",
    groupCode: "",
    parentCompanyId: "",
    consolidationCurrency: "USD",
    selectedSubsidiaries: [],
  });
  const [showEditModal, setShowEditModal] = useState<ConsolidationGroup | null>(
    null
  );
  const [showConsolidationModal, setShowConsolidationModal] =
    useState<ConsolidationGroup | null>(null);
  const [consolidationResults, setConsolidationResults] =
    useState<ConsolidationResult | null>(null);
  const [showResultsViewer, setShowResultsViewer] = useState(false);
  const [showGroupCOA, setShowGroupCOA] = useState<ConsolidationGroup | null>(null);

  // Ledger state
  const [activeTab, setActiveTab] = useState<Record<string, string>>({});
  const [showREOpeningBalanceModal, setShowREOpeningBalanceModal] = useState<ConsolidationGroup | null>(null);
  const [showCTAOpeningBalanceModal, setShowCTAOpeningBalanceModal] = useState<ConsolidationGroup | null>(null);
  const [showREManualEntryModal, setShowREManualEntryModal] = useState<ConsolidationGroup | null>(null);
  const [ledgerRefreshTrigger, setLedgerRefreshTrigger] = useState(0);

  // Effects
  useEffect(() => {
    fetchInitialData();
  }, [fetchInitialData]);

  // Handlers
  const handleCreateGroup = async () => {
    setIsSubmitting(true);
    const result = await createGroup(formData);
    if (result.success) {
      setShowCreateModal(false);
      resetForm();
    }
    setIsSubmitting(false);
  };

  const handleAddMember = async (
    subsidiaryId: string,
    ownershipPercentage: number,
    acquisitionDate: string
  ) => {
    if (!showAddMemberModal) return;
    setIsSubmitting(true);
    const result = await addMember(
      showAddMemberModal,
      subsidiaryId,
      ownershipPercentage,
      acquisitionDate
    );
    if (result.success) {
      setShowAddMemberModal(null);
    }
    setIsSubmitting(false);
  };

  const handleExitMember = async (
    relationshipId: string,
    exitDate: string,
    exitType: string,
    exitNotes: string
  ) => {
    setIsSubmitting(true);
    const result = await exitMember(
      relationshipId,
      exitDate,
      exitType,
      exitNotes
    );
    if (result.success) {
      setShowExitModal(null);
    }
    setIsSubmitting(false);
  };

  const handleDeleteRelationship = async () => {
    if (!showDeleteConfirm) return;
    setIsSubmitting(true);
    const result = await deleteRelationship(showDeleteConfirm.id);
    if (result.success) {
      setShowDeleteConfirm(null);
    }
    setIsSubmitting(false);
  };

  const handleEditGroup = async (groupData: Partial<ConsolidationGroup>) => {
    if (!showEditModal) return;

    setIsSubmitting(true);
    try {
      const response = await fetch(
        `${API_URL}/api/companies/consolidation-groups/${showEditModal.id}`,
        {
          method: "PUT",
          headers: getAuthHeaders(),
          body: JSON.stringify(groupData),
        }
      );

      if (!response.ok) {
        throw new Error("Failed to update group");
      }

      const updatedGroup = await response.json();

      // Refresh the groups data by calling fetchInitialData
      await fetchInitialData();

      setShowEditModal(null);
      console.log("Group updated successfully");
    } catch (error) {
      console.error("Error updating group:", error);
      // You might want to show an error message here
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRunConsolidation = async (
    period: string,
    options: ConsolidationOptions
  ) => {
    if (!showConsolidationModal) return;

    setIsSubmitting(true);
    try {
      const response = await fetch(
        `${API_URL}/api/companies/consolidation-groups/${showConsolidationModal.id}/consolidate`,
        {
          method: "POST",
          headers: getAuthHeaders(),
          body: JSON.stringify({
            period,
            asOfDate: options.asOfDate,
            includeCurrencyTranslation: options.includeCurrencyTranslation,
            includeEliminations: options.includeEliminations,
            reportingCurrency: options.reportingCurrency,
          }),
        }
      );

      if (!response.ok) {
        throw new Error("Failed to run consolidation");
      }

      const result = await response.json();

      // Also generate dimensional P&L for the same period
      console.log("📊 Generating dimensional P&L...");
      console.log("   Group ID:", showConsolidationModal.id);
      console.log("   Period:", period);

      // Convert period to YYYY-MM format for dimensional P&L API
      let periodEnd = period;
      if (/^\d{4}$/.test(period)) {
        // Yearly format "2025" -> "2025-12" (December)
        periodEnd = `${period}-12`;
      } else if (/^\d{4}-Q[1-4]$/.test(period)) {
        // Quarterly format "2025-Q4" -> last month of quarter
        const [year, qStr] = period.split("-");
        const quarter = parseInt(qStr.substring(1));
        const lastMonth = quarter * 3;
        periodEnd = `${year}-${lastMonth.toString().padStart(2, "0")}`;
      }
      // else: already in YYYY-MM format or will be validated by API

      console.log("   Period End (converted):", periodEnd);

      let dimensionalPL = null;
      try {
        const plResponse = await fetch(
          `${API_URL}/api/fs-templates/dimensional-pl/generate`,
          {
            method: "POST",
            headers: getAuthHeaders(),
            body: JSON.stringify({
              consolidationGroupId: showConsolidationModal.id,
              periodEnd: periodEnd,
            }),
          }
        );

        console.log("   P&L Response status:", plResponse.status);

        if (plResponse.ok) {
          const plData = await plResponse.json();
          console.log("   P&L Data received:", plData);
          if (plData.success) {
            dimensionalPL = plData.report;
            console.log("✅ Dimensional P&L generated successfully");
            console.log("   P&L Report:", dimensionalPL);
          } else {
            console.warn("⚠️ P&L generation failed:", plData.message);
          }
        } else {
          const errorText = await plResponse.text();
          console.error("⚠️ P&L API error:", plResponse.status, errorText);
        }
      } catch (plError) {
        console.error("⚠️ Failed to generate dimensional P&L:", plError);
        // Continue even if P&L fails - don't block consolidation results
      }

      // Store the consolidation results with group ID for matching
      const consolidationResult: ConsolidationResult = {
        groupId: showConsolidationModal.id,
        period,
        timestamp: new Date().toISOString(),
        status: "completed",
        consolidatedFinancials: {
          totalAssets: result.consolidation?.consolidatedFinancials?.totalAssets || 0,
          totalLiabilities: result.consolidation?.consolidatedFinancials?.totalLiabilities || 0,
          totalEquity: result.consolidation?.consolidatedFinancials?.totalEquity || 0,
          revenue: result.consolidation?.consolidatedFinancials?.totalRevenue || 0,
          totalExpenses: result.consolidation?.consolidatedFinancials?.totalExpenses || 0,
          netIncome: result.consolidation?.consolidatedFinancials?.netIncome || 0,
        },
        participatingCompanies: result.consolidation?.companyBreakdown || [],
        eliminationEntries: result.consolidation?.eliminationEntries || [],
        currencyTranslations: result.consolidation?.exchangeRateUsed || [],
        dimensionalPL: dimensionalPL, // Add dimensional P&L to results
        dimensionalBS: result.consolidation?.dimensionalBS, // Add dimensional BS to results
        warnings: result.warnings || [],
        errors: result.errors || [],
      };

      console.log("📦 Consolidation Result created:");
      console.log("   - dimensionalPL:", !!dimensionalPL);
      console.log("   - dimensionalBS:", !!result.consolidation?.dimensionalBS);
      console.log("📦 Full consolidation result:", consolidationResult);

      setConsolidationResults(consolidationResult);
      setShowConsolidationModal(null);

      // Show the results viewer instead of alert
      setShowResultsViewer(true);

      console.log("Consolidation Results:", consolidationResult);
    } catch (error) {
      console.error("Error running consolidation:", error);

      // Create error result
      const errorResult: ConsolidationResult = {
        groupId: showConsolidationModal.id,
        period,
        timestamp: new Date().toISOString(),
        status: "failed",
        participatingCompanies: [],
        errors: [error.message],
      };

      setConsolidationResults(errorResult);
      alert(`❌ Consolidation failed: ${error.message}`);
    } finally {
      setIsSubmitting(false);
    }
  };


  const resetForm = () => {
    setFormData({
      groupName: "",
      groupCode: "",
      parentCompanyId: "",
      consolidationCurrency: "USD",
      selectedSubsidiaries: [],
    });
  };

  const handleExport = () => {
    const csvContent = generateGroupCSV(filteredAndSortedGroups);
    downloadCSV(csvContent);
  };

  // Tab management
  const getActiveTab = (groupId: string) => {
    return activeTab[groupId] || "summary";
  };

  const setGroupTab = (groupId: string, tab: string) => {
    setActiveTab((prev) => ({ ...prev, [groupId]: tab }));
  };

  // Ledger success handlers
  const handleLedgerSuccess = () => {
    setLedgerRefreshTrigger((prev) => prev + 1);
  };

  if (loading) {
    return (
      <div className="p-6">
        <div className="flex items-center justify-center h-64">
          <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
          <span className="ml-2 text-gray-600">Loading groups...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 space-y-4 sm:space-y-0">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">
            Consolidation Groups
          </h1>
          <p className="text-gray-600 mt-1">
            Manage company groups for consolidated financial reporting (
            {groups.length} groups)
          </p>
        </div>

        <div className="flex space-x-3">
          <button
            onClick={() => setShowCreateModal(true)}
            className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors shadow-sm"
          >
            <Plus className="h-4 w-4 mr-2" />
            Create Group
          </button>
        </div>
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="flex items-center">
            <Users className="h-8 w-8 text-blue-600 mr-3" />
            <div>
              <p className="text-sm font-medium text-gray-600">Total Groups</p>
              <p className="text-2xl font-bold text-gray-900">
                {groups.length}
              </p>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="flex items-center">
            <Building2 className="h-8 w-8 text-green-600 mr-3" />
            <div>
              <p className="text-sm font-medium text-gray-600">
                Total Companies
              </p>
              <p className="text-2xl font-bold text-gray-900">
                {companies.length}
              </p>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="flex items-center">
            <CheckCircle className="h-8 w-8 text-purple-600 mr-3" />
            <div>
              <p className="text-sm font-medium text-gray-600">Active Groups</p>
              <p className="text-2xl font-bold text-gray-900">
                {groups.filter((g) => g.isActive).length}
              </p>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="flex items-center">
            <Target className="h-8 w-8 text-orange-600 mr-3" />
            <div>
              <p className="text-sm font-medium text-gray-600">
                Avg Companies/Group
              </p>
              <p className="text-2xl font-bold text-gray-900">
                {groups.length > 0
                  ? Math.round(companies.length / groups.length)
                  : 0}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Enhanced Controls */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 mb-6">
        <div className="flex flex-col space-y-4">
          {/* Search & Actions Row */}
          <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                type="text"
                placeholder="Search groups..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>

            <div className="flex items-center space-x-2">
              <button
                onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
                className={`flex items-center px-3 py-2 border rounded-lg text-sm font-medium transition-colors ${
                  showAdvancedFilters || activeFiltersCount > 0
                    ? "border-blue-500 bg-blue-50 text-blue-700"
                    : "border-gray-300 text-gray-700 hover:bg-gray-50"
                }`}
              >
                <Filter className="h-4 w-4 mr-1" />
                Filters
                {activeFiltersCount > 0 && (
                  <span className="ml-1 px-1.5 py-0.5 bg-blue-600 text-white text-xs rounded-full">
                    {activeFiltersCount}
                  </span>
                )}
                <ChevronDown
                  className={`h-4 w-4 ml-1 transition-transform ${
                    showAdvancedFilters ? "rotate-180" : ""
                  }`}
                />
              </button>

              <button
                onClick={handleExport}
                className="flex items-center px-3 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                <Download className="h-4 w-4 mr-1" />
                Export
              </button>
            </div>
          </div>

          {/* Advanced Filters */}
          {showAdvancedFilters && (
            <div className="border-t pt-4">
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Status
                  </label>
                  <select
                    value={filters.status}
                    onChange={(e) => updateFilter("status", e.target.value)}
                    className="w-full text-sm border border-gray-300 rounded px-2 py-1 focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="all">All Status</option>
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Currency
                  </label>
                  <select
                    value={filters.currency}
                    onChange={(e) => updateFilter("currency", e.target.value)}
                    className="w-full text-sm border border-gray-300 rounded px-2 py-1 focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="all">All Currencies</option>
                    {CURRENCIES.map((curr) => (
                      <option key={curr} value={curr}>
                        {curr}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Parent Company
                  </label>
                  <select
                    value={filters.parentCompany}
                    onChange={(e) =>
                      updateFilter("parentCompany", e.target.value)
                    }
                    className="w-full text-sm border border-gray-300 rounded px-2 py-1 focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="all">All Parents</option>
                    {Array.from(new Set(companies.map((c) => c.name))).map(
                      (name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      )
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Created
                  </label>
                  <select
                    value={filters.dateRange}
                    onChange={(e) => updateFilter("dateRange", e.target.value)}
                    className="w-full text-sm border border-gray-300 rounded px-2 py-1 focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="all">All Time</option>
                    <option value="30">Last 30 days</option>
                    <option value="90">Last 90 days</option>
                  </select>
                </div>

                <div className="flex items-end">
                  <button
                    onClick={clearFilters}
                    className="w-full text-sm text-gray-600 border border-gray-300 rounded px-2 py-1 hover:bg-gray-50"
                  >
                    Clear All
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Groups Display */}
      <div className="space-y-4">
        {filteredAndSortedGroups.length > 0 ? (
          filteredAndSortedGroups.map((group) => {
            const isExpanded = expandedGroups.has(group.id);
            const parentCompany = getCompanyById(
              companies,
              group.parentCompanyId
            );
            const relationships = groupRelationships[group.id] || [];
            const activeMemberCount = getActiveMemberCount(
              groupRelationships,
              group.id
            );
            const historicalMemberCount = getHistoricalMemberCount(
              groupRelationships,
              group.id
            );

            return (
              <div
                key={group.id}
                className={`bg-white rounded-lg shadow-sm border transition-all duration-200 ${
                  isExpanded
                    ? "border-blue-500 shadow-lg ring-2 ring-blue-100 bg-blue-50/30"
                    : "border-gray-200 hover:border-gray-300 hover:shadow-md"
                }`}
              >
                {/* Group Header */}
                <div
                  className={`p-6 transition-colors duration-200 ${
                    isExpanded ? "bg-gradient-to-r from-blue-50 to-white" : ""
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-4">
                      <button
                        onClick={() => toggleGroupExpansion(group.id)}
                        className={`flex items-center space-x-3 text-left transition-all duration-200 ${
                          isExpanded
                            ? "transform scale-105"
                            : "hover:transform hover:scale-102"
                        }`}
                      >
                        {isExpanded ? (
                          <ChevronDown
                            className={`h-5 w-5 transition-colors duration-200 ${
                              isExpanded ? "text-blue-600" : "text-gray-400"
                            }`}
                          />
                        ) : (
                          <ChevronRight
                            className={`h-5 w-5 transition-colors duration-200 ${
                              isExpanded ? "text-blue-600" : "text-gray-400"
                            }`}
                          />
                        )}
                        <div className="flex items-center">
                          <Users
                            className={`h-8 w-8 mr-3 transition-colors duration-200 ${
                              isExpanded ? "text-blue-700" : "text-blue-600"
                            }`}
                          />
                          <div>
                            <h3
                              className={`text-lg font-semibold transition-colors duration-200 ${
                                isExpanded ? "text-blue-900" : "text-gray-900"
                              }`}
                            >
                              {group.groupName}
                            </h3>
                            <div className="flex items-center space-x-4 mt-1">
                              <span className="text-sm text-gray-600">
                                Code: {group.groupCode}
                              </span>
                              <span
                                className={`text-sm font-medium px-2 py-1 rounded-full ${getCurrencyColor(
                                  group.consolidationCurrency
                                )}`}
                              >
                                {group.consolidationCurrency}
                              </span>
                              <span
                                className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(
                                  group.isActive
                                )}`}
                              >
                                {getStatusText(group.isActive)}
                              </span>
                            </div>
                          </div>
                        </div>
                      </button>
                    </div>

                    <div className="flex items-center space-x-2">
                      <button
                        onClick={() => setShowGroupCOA(group)}
                        className="p-2 text-gray-400 hover:text-purple-600 rounded-lg hover:bg-purple-50"
                        title="View Group Chart of Accounts"
                      >
                        <FileSpreadsheet className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => setShowConsolidationModal(group)}
                        className="p-2 text-gray-400 hover:text-green-600 rounded-lg hover:bg-green-50"
                        title="Run Consolidation"
                      >
                        <TrendingUp className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => setShowEditModal(group)}
                        className="p-2 text-gray-400 hover:text-blue-600 rounded-lg hover:bg-blue-50"
                        title="Edit Group"
                      >
                        <Edit className="h-4 w-4" />
                      </button>
                      <button
                        className="p-2 text-gray-400 hover:text-red-600 rounded-lg hover:bg-red-50"
                        title="Delete Group"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Quick Overview */}
                  <div className="mt-4 flex items-center space-x-6 text-sm text-gray-600">
                    <div className="flex items-center">
                      <Building2 className="h-4 w-4 mr-1" />
                      <span>Parent: {parentCompany?.name || "Unknown"}</span>
                    </div>
                    <div className="flex items-center">
                      <Users className="h-4 w-4 mr-1" />
                      <span>
                        {activeMemberCount} active, {historicalMemberCount}{" "}
                        historical
                      </span>
                    </div>
                    <div className="flex items-center">
                      <Calendar className="h-4 w-4 mr-1" />
                      <span>Created: {formatDate(group.createdAt)}</span>
                    </div>
                  </div>
                </div>

                {/* Expanded Details */}
                {isExpanded && (
                  <div className="border-t border-blue-200 bg-gradient-to-b from-blue-50/50 to-gray-50">
                    <div className="p-6">
                      {/* Tab Navigation */}
                      <div className="flex border-b border-gray-200 mb-6">
                        <button
                          onClick={() => setGroupTab(group.id, "summary")}
                          className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
                            getActiveTab(group.id) === "summary"
                              ? "border-blue-600 text-blue-600"
                              : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                          }`}
                        >
                          Summary
                        </button>
                        <button
                          onClick={() => setGroupTab(group.id, "members")}
                          className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
                            getActiveTab(group.id) === "members"
                              ? "border-blue-600 text-blue-600"
                              : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                          }`}
                        >
                          Members
                        </button>
                        <button
                          onClick={() => setGroupTab(group.id, "re-ledger")}
                          className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
                            getActiveTab(group.id) === "re-ledger"
                              ? "border-indigo-600 text-indigo-600"
                              : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                          }`}
                        >
                          RE Ledger
                        </button>
                        <button
                          onClick={() => setGroupTab(group.id, "cta-ledger")}
                          className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
                            getActiveTab(group.id) === "cta-ledger"
                              ? "border-purple-600 text-purple-600"
                              : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                          }`}
                        >
                          CTA Ledger
                        </button>
                      </div>

                      {/* Summary Tab */}
                      {getActiveTab(group.id) === "summary" && (
                        <>
                          {/* Latest Consolidation Results */}
                          {consolidationResults &&
                            consolidationResults.groupId === group.id && (
                              <div className="mt-4 p-4 bg-green-50 border border-green-200 rounded-lg mb-4">
                            <div className="flex items-start justify-between">
                              <div className="flex items-start">
                                <CheckCircle className="h-5 w-5 text-green-600 mt-0.5 mr-3 flex-shrink-0" />
                                <div>
                                  <h4 className="text-sm font-medium text-green-900 mb-1">
                                    Latest Consolidation
                                  </h4>
                                  <p className="text-sm text-green-800">
                                    Period: {consolidationResults.period} |
                                    Completed:{" "}
                                    {new Date(
                                      consolidationResults.timestamp
                                    ).toLocaleString()}
                                  </p>
                                </div>
                              </div>
                              <button
                                onClick={() => setShowResultsViewer(true)}
                                className="px-3 py-1.5 text-sm font-medium text-green-700 bg-green-100 rounded-md hover:bg-green-200 transition-colors flex items-center"
                              >
                                <TrendingUp className="h-4 w-4 mr-1" />
                                View Results
                              </button>
                            </div>
                          </div>
                        )}

                      {/* Group Financial Summary */}
                      <div className="mb-6">
                        <GroupFinancialSummary
                          group={group}
                          consolidationResult={
                            consolidationResults &&
                            consolidationResults.groupId === group.id
                              ? consolidationResults
                              : null
                          }
                          memberCount={activeMemberCount}
                          isLoading={false}
                        />
                      </div>

                      {/* Parent Company */}
                      <div className="mb-4">
                        <div className="flex items-center p-4 bg-white rounded-lg border-2 border-blue-200">
                          <Building2 className="h-6 w-6 text-blue-600 mr-3" />
                          <div className="flex-1">
                            <div className="flex items-center justify-between">
                              <div>
                                <p className="font-medium text-gray-900">
                                  {parentCompany?.name || "Unknown Parent"}
                                </p>
                                <p className="text-sm text-gray-600">
                                  {parentCompany?.functionalCurrency} •{" "}
                                  {parentCompany?.countryCode}
                                </p>
                              </div>
                              <div className="text-right">
                                <span className="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium bg-blue-100 text-blue-800">
                                  Parent Company
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                        </>
                      )}

                      {/* Members Tab */}
                      {getActiveTab(group.id) === "members" && (
                        <>
                          {/* Active and Historical Members */}
                          <div className="space-y-4">
                        {/* Active Members */}
                        {relationships.filter((r) => !r.disposalDate).length >
                          0 && (
                          <div>
                            <h5 className="text-sm font-medium text-green-700 mb-3 flex items-center">
                              <div className="w-3 h-3 bg-green-400 rounded-full mr-2"></div>
                              Active Members (
                              {
                                relationships.filter((r) => !r.disposalDate)
                                  .length
                              }
                              )
                            </h5>
                            <div className="space-y-3">
                              {relationships
                                .filter((r) => !r.disposalDate)
                                .map((relationship) => (
                                  <div
                                    key={relationship.id}
                                    className="flex items-center p-4 bg-white rounded-lg border border-gray-200 ml-6 hover:shadow-sm transition-shadow"
                                  >
                                    <div className="w-6 h-6 mr-3 flex items-center justify-center">
                                      <div className="w-3 h-3 bg-green-400 rounded-full"></div>
                                    </div>
                                    <Building2 className="h-5 w-5 text-green-600 mr-3" />
                                    <div className="flex-1">
                                      <div className="flex items-center justify-between">
                                        <div>
                                          <p className="font-medium text-gray-900">
                                            {
                                              relationship.subsidiaryCompany
                                                .name
                                            }
                                          </p>
                                          <p className="text-sm text-gray-600">
                                            {
                                              relationship.subsidiaryCompany
                                                .functionalCurrency
                                            }{" "}
                                            • Joined:{" "}
                                            {formatDate(
                                              relationship.acquisitionDate
                                            )}
                                          </p>
                                        </div>
                                        <div className="flex items-center space-x-3">
                                          <div className="flex items-center bg-yellow-50 px-3 py-1 rounded-full">
                                            <span className="text-sm font-medium text-yellow-800">
                                              {relationship.ownershipPercentage}
                                              % owned
                                            </span>
                                          </div>
                                          <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800">
                                            Active
                                          </span>
                                          {/* Action Buttons */}
                                          <div className="flex items-center space-x-1">
                                            <button
                                              onClick={() =>
                                                setShowExitModal(relationship)
                                              }
                                              className="p-1.5 text-orange-600 hover:bg-orange-50 rounded-md"
                                              title="Process Exit"
                                            >
                                              <Calendar className="h-4 w-4" />
                                            </button>
                                            <button
                                              onClick={() =>
                                                setShowDeleteConfirm(
                                                  relationship
                                                )
                                              }
                                              className="p-1.5 text-red-600 hover:bg-red-50 rounded-md"
                                              title="Delete (Error Correction)"
                                            >
                                              <Trash2 className="h-4 w-4" />
                                            </button>
                                          </div>
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                ))}
                            </div>
                          </div>
                        )}

                        {/* Historical Members */}
                        {relationships.filter((r) => r.disposalDate).length >
                          0 && (
                          <div>
                            <h5 className="text-sm font-medium text-gray-600 mb-3 flex items-center">
                              <div className="w-3 h-3 bg-gray-400 rounded-full mr-2"></div>
                              Historical Members (
                              {
                                relationships.filter((r) => r.disposalDate)
                                  .length
                              }
                              )
                            </h5>
                            <div className="space-y-3">
                              {relationships
                                .filter((r) => r.disposalDate)
                                .map((relationship) => (
                                  <div
                                    key={relationship.id}
                                    className="flex items-center p-4 bg-gray-50 rounded-lg border border-gray-200 ml-6"
                                  >
                                    <div className="w-6 h-6 mr-3 flex items-center justify-center">
                                      <div className="w-3 h-3 bg-gray-400 rounded-full"></div>
                                    </div>
                                    <Building2 className="h-5 w-5 text-gray-500 mr-3" />
                                    <div className="flex-1">
                                      <div className="flex items-center justify-between">
                                        <div>
                                          <p className="font-medium text-gray-700">
                                            {
                                              relationship.subsidiaryCompany
                                                .name
                                            }
                                          </p>
                                          <p className="text-sm text-gray-500">
                                            {formatDate(
                                              relationship.acquisitionDate
                                            )}{" "}
                                            -{" "}
                                            {formatDate(
                                              relationship.disposalDate!
                                            )}
                                            {relationship.exitNotes && (
                                              <span className="ml-2 italic">
                                                • {relationship.exitNotes}
                                              </span>
                                            )}
                                          </p>
                                        </div>
                                        <div className="flex items-center space-x-3">
                                          <div className="flex items-center bg-gray-100 px-3 py-1 rounded-full">
                                            <span className="text-sm font-medium text-gray-600">
                                              {relationship.ownershipPercentage}
                                              % owned
                                            </span>
                                          </div>
                                          <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-gray-200 text-gray-700">
                                            Exited
                                          </span>
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                ))}
                            </div>
                          </div>
                        )}

                        {/* No Members Message */}
                        {relationships.length === 0 && (
                          <div className="text-center py-8 text-gray-500 bg-white rounded-lg border border-gray-200">
                            <AlertCircle className="h-8 w-8 text-gray-300 mx-auto mb-2" />
                            <p className="text-sm font-medium">
                              No companies in this group yet
                            </p>
                            <p className="text-xs mt-1">
                              Add companies to this group to start building your
                              consolidation structure
                            </p>
                          </div>
                        )}
                      </div>

                          {/* Action Buttons */}
                          <div className="mt-6 flex items-center space-x-3">
                            <button
                              onClick={() => setShowAddMemberModal(group.id)}
                              className="flex items-center px-3 py-2 text-sm text-blue-600 bg-blue-50 rounded-lg hover:bg-blue-100 transition-colors"
                            >
                              <Plus className="h-4 w-4 mr-1" />
                              Add Member
                            </button>
                            <button className="flex items-center px-3 py-2 text-sm text-green-600 bg-green-50 rounded-lg hover:bg-green-100 transition-colors">
                              <TrendingUp className="h-4 w-4 mr-1" />
                              Run Consolidation
                            </button>
                          </div>
                        </>
                      )}

                      {/* RE Ledger Tab */}
                      {getActiveTab(group.id) === "re-ledger" && (
                        <GroupRELedgerViewer
                          key={`re-${group.id}-${ledgerRefreshTrigger}`}
                          groupId={group.id}
                          groupName={group.groupName}
                          consolidationCurrency={group.consolidationCurrency}
                          onOpeningBalanceClick={() => setShowREOpeningBalanceModal(group)}
                          onManualEntryClick={() => setShowREManualEntryModal(group)}
                        />
                      )}

                      {/* CTA Ledger Tab */}
                      {getActiveTab(group.id) === "cta-ledger" && (
                        <GroupCTALedgerViewer
                          key={`cta-${group.id}-${ledgerRefreshTrigger}`}
                          groupId={group.id}
                          groupName={group.groupName}
                          consolidationCurrency={group.consolidationCurrency}
                          onOpeningBalanceClick={() => setShowCTAOpeningBalanceModal(group)}
                          onManualEntryClick={() => {}}
                        />
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        ) : (
          /* Empty State */
          <div className="text-center py-12 bg-white rounded-lg border border-gray-200">
            <Users className="h-16 w-16 text-gray-300 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">
              No consolidation groups found
            </h3>
            <p className="text-gray-600 mb-6 max-w-md mx-auto">
              {searchTerm || activeFiltersCount > 0
                ? "Try adjusting your search or filter criteria."
                : "Create your first consolidation group by selecting a parent company and adding subsidiaries for group financial reporting."}
            </p>
            {!searchTerm && activeFiltersCount === 0 ? (
              <button
                onClick={() => setShowCreateModal(true)}
                className="inline-flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
              >
                <Plus className="h-4 w-4 mr-2" />
                Create Your First Group
              </button>
            ) : (
              <button
                onClick={clearFilters}
                className="inline-flex items-center px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
              >
                <X className="h-4 w-4 mr-2" />
                Clear Filters
              </button>
            )}
          </div>
        )}
      </div>

      {/* Results Summary */}
      <div className="mt-4 flex items-center justify-between text-sm text-gray-600">
        <div>
          Showing {filteredAndSortedGroups.length} of {groups.length} groups
          {activeFiltersCount > 0 && (
            <span className="ml-2 text-blue-600">
              ({activeFiltersCount} filter{activeFiltersCount !== 1 ? "s" : ""}{" "}
              applied)
            </span>
          )}
        </div>
      </div>

      {/* Modals */}
      <CreateGroupModal
        isOpen={showCreateModal}
        companies={companies}
        formData={formData}
        onFormDataChange={setFormData}
        onSubmit={handleCreateGroup}
        onClose={() => setShowCreateModal(false)}
        isSubmitting={isSubmitting}
      />

      <AddMemberModal
        isOpen={!!showAddMemberModal}
        companies={companies}
        onAdd={handleAddMember}
        onClose={() => setShowAddMemberModal(null)}
        isSubmitting={isSubmitting}
      />

      <ExitMemberModal
        isOpen={!!showExitModal}
        relationship={showExitModal}
        onExit={handleExitMember}
        onClose={() => setShowExitModal(null)}
        isSubmitting={isSubmitting}
      />

      <DeleteConfirmModal
        isOpen={!!showDeleteConfirm}
        relationship={showDeleteConfirm}
        onDelete={handleDeleteRelationship}
        onClose={() => setShowDeleteConfirm(null)}
        isSubmitting={isSubmitting}
      />

      <EditGroupModal
        isOpen={!!showEditModal}
        group={showEditModal}
        companies={companies}
        onUpdate={handleEditGroup}
        onClose={() => setShowEditModal(null)}
        isSubmitting={isSubmitting}
      />
      <RunConsolidationModal
        isOpen={!!showConsolidationModal}
        group={showConsolidationModal}
        onRunConsolidation={handleRunConsolidation}
        onClose={() => setShowConsolidationModal(null)}
        isSubmitting={isSubmitting}
      />

      {/* Consolidation Results Viewer */}
      {showResultsViewer && consolidationResults && (
        <ConsolidationResultsViewer
          result={consolidationResults}
          currency={
            groups.find((g) => g.id === consolidationResults.groupId)
              ?.consolidationCurrency || "USD"
          }
          onClose={() => setShowResultsViewer(false)}
        />
      )}

      {/* Group Chart of Accounts Viewer */}
      {showGroupCOA && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg w-full max-w-7xl max-h-[95vh] overflow-hidden flex flex-col">
            <div className="flex-1 overflow-y-auto p-6">
              <GroupCOAViewer
                groupId={showGroupCOA.id}
                groupName={showGroupCOA.groupName}
                onClose={() => setShowGroupCOA(null)}
              />
            </div>
          </div>
        </div>
      )}

      {/* RE Ledger Modals */}
      {showREOpeningBalanceModal && (
        <OpeningBalanceModal
          isOpen={true}
          onClose={() => setShowREOpeningBalanceModal(null)}
          groupId={showREOpeningBalanceModal.id}
          groupName={showREOpeningBalanceModal.groupName}
          consolidationCurrency={showREOpeningBalanceModal.consolidationCurrency}
          ledgerType="re"
          onSuccess={handleLedgerSuccess}
        />
      )}

      {showREManualEntryModal && (
        <ManualREEntryModal
          isOpen={true}
          onClose={() => setShowREManualEntryModal(null)}
          groupId={showREManualEntryModal.id}
          groupName={showREManualEntryModal.groupName}
          consolidationCurrency={showREManualEntryModal.consolidationCurrency}
          onSuccess={handleLedgerSuccess}
        />
      )}

      {/* CTA Ledger Modals */}
      {showCTAOpeningBalanceModal && (
        <OpeningBalanceModal
          isOpen={true}
          onClose={() => setShowCTAOpeningBalanceModal(null)}
          groupId={showCTAOpeningBalanceModal.id}
          groupName={showCTAOpeningBalanceModal.groupName}
          consolidationCurrency={showCTAOpeningBalanceModal.consolidationCurrency}
          ledgerType="cta"
          onSuccess={handleLedgerSuccess}
        />
      )}
    </div>
  );
};

export default GroupManagement;
