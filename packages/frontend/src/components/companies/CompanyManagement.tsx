// FILE: packages/frontend/src/components/companies/CompanyManagement.tsx
// Ultra-clean main container - now just ~150 lines!

import React, { useState, useEffect } from "react";
import {
  Plus,
  LayoutGrid,
  List,
  Search,
  Filter,
  ChevronDown,
  Download,
  CheckSquare,
  Loader2,
  Building2,
  X,
} from "lucide-react";

// Hooks
import { useCompanies } from "./hooks/useCompanies";
import { useCompanyFilters } from "./hooks/useCompanyFilters";
import { useCompanySelection } from "./hooks/useCompanySelection";

// Components
import { CompanyTable, CompanyCards } from "./components/CompanyTable";
import {
  CompanyFormModal,
  DeleteConfirmModal,
} from "./components/CompanyModals";

// Types & Utils
import {
  ViewMode,
  CompanyFormData,
  CURRENCIES,
  COUNTRIES,
} from "./types/company.types";
import { generateCompanyCSV, downloadCSV } from "./utils/companyUtils";

const CompanyManagement = () => {
  // Data management
  const {
    companies,
    loading,
    fetchCompanies,
    createCompany,
    updateCompany,
    deleteCompany,
    bulkDeleteCompanies,
  } = useCompanies();

  // Filtering & sorting
  const {
    searchTerm,
    filters,
    showAdvancedFilters,
    filteredAndSortedCompanies,
    activeFiltersCount,
    setSearchTerm,
    setShowAdvancedFilters,
    handleSort,
    clearFilters,
    updateFilter,
  } = useCompanyFilters(companies);

  // Selection management
  const {
    showBulkActions,
    selectedCount,
    isAllSelected,
    handleSelectAll,
    handleSelectCompany,
    clearSelection,
    isSelected,
    getSelectedIds,
  } = useCompanySelection(filteredAndSortedCompanies);

  // UI state
  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingCompany, setEditingCompany] = useState(null);
  const [showDeleteModal, setShowDeleteModal] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [formData, setFormData] = useState<CompanyFormData>({
    name: "",
    functionalCurrency: "USD",
    presentationCurrency: "USD",
    defaultPayrollCurrency: "USD",
    countryCode: "US",
    reportingStandard: "IFRS",
  });

  // Effects
  useEffect(() => {
    fetchCompanies();
  }, [fetchCompanies]);

  // Form handlers
  const handleSubmit = async () => {
    setIsSubmitting(true);
    const result = editingCompany
      ? await updateCompany(editingCompany.id, formData)
      : await createCompany(formData);

    if (result.success) {
      handleCloseModal();
    }
    setIsSubmitting(false);
  };

  const handleEdit = (company) => {
    setEditingCompany(company);
    setFormData({
      name: company.name,
      functionalCurrency: company.functionalCurrency,
      presentationCurrency: company.presentationCurrency,
      defaultPayrollCurrency: company.defaultPayrollCurrency || company.functionalCurrency,
      countryCode: company.countryCode,
      reportingStandard: "IFRS",
    });
    setShowCreateModal(true);
  };

  const handleDelete = async () => {
    if (!showDeleteModal) return;
    const result = await deleteCompany(showDeleteModal.id);
    if (result.success) {
      setShowDeleteModal(null);
    }
  };

  const handleBulkDelete = async () => {
    const result = await bulkDeleteCompanies(getSelectedIds());
    if (result.success) {
      clearSelection();
    }
  };

  const handleCloseModal = () => {
    setShowCreateModal(false);
    setEditingCompany(null);
    setFormData({
      name: "",
      functionalCurrency: "USD",
      presentationCurrency: "USD",
      defaultPayrollCurrency: "USD",
      countryCode: "US",
      reportingStandard: "IFRS",
    });
  };

  const handleExport = () => {
    const csvContent = generateCompanyCSV(filteredAndSortedCompanies);
    downloadCSV(csvContent);
  };

  if (loading) {
    return (
      <div className="p-6">
        <div className="flex items-center justify-center h-64">
          <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
          <span className="ml-2 text-gray-600">Loading companies...</span>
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
            Company Management
          </h1>
          <p className="text-gray-600 mt-1">
            Manage your companies and their relationships ({companies.length}{" "}
            total)
          </p>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors shadow-sm"
        >
          <Plus className="h-4 w-4 mr-2" />
          Add Company
        </button>
      </div>

      {/* Controls */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 mb-6">
        <div className="flex flex-col space-y-4">
          {/* Search & Actions Row */}
          <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                type="text"
                placeholder="Search companies..."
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

              <div className="flex items-center border border-gray-300 rounded-lg p-1">
                <button
                  onClick={() => setViewMode("list")}
                  className={`p-1.5 rounded ${
                    viewMode === "list"
                      ? "bg-blue-600 text-white"
                      : "text-gray-600 hover:text-gray-900"
                  }`}
                >
                  <List className="h-4 w-4" />
                </button>
                <button
                  onClick={() => setViewMode("cards")}
                  className={`p-1.5 rounded ${
                    viewMode === "cards"
                      ? "bg-blue-600 text-white"
                      : "text-gray-600 hover:text-gray-900"
                  }`}
                >
                  <LayoutGrid className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Advanced Filters */}
          {showAdvancedFilters && (
            <div className="border-t pt-4">
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Company Type
                  </label>
                  <select
                    value={filters.type}
                    onChange={(e) => updateFilter("type", e.target.value)}
                    className="w-full text-sm border border-gray-300 rounded px-2 py-1 focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="all">All Types</option>
                    <option value="parent">Parent</option>
                    <option value="subsidiary">Subsidiary</option>
                    <option value="standalone">Standalone</option>
                    <option value="both">Both</option>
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
                    <option value="pending">Pending</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Country
                  </label>
                  <select
                    value={filters.country}
                    onChange={(e) => updateFilter("country", e.target.value)}
                    className="w-full text-sm border border-gray-300 rounded px-2 py-1 focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="all">All Countries</option>
                    {COUNTRIES.map((country) => (
                      <option key={country.code} value={country.code}>
                        {country.name}
                      </option>
                    ))}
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

          {/* Bulk Actions */}
          {showBulkActions && (
            <div className="border-t pt-4">
              <div className="flex items-center justify-between bg-blue-50 rounded-lg p-3">
                <div className="flex items-center">
                  <CheckSquare className="h-4 w-4 text-blue-600 mr-2" />
                  <span className="text-sm font-medium text-blue-900">
                    {selectedCount} companies selected
                  </span>
                </div>
                <div className="flex items-center space-x-2">
                  <button className="text-sm text-blue-600 hover:text-blue-800 px-3 py-1 border border-blue-300 rounded hover:bg-blue-100">
                    Change Status
                  </button>
                  <button
                    onClick={handleExport}
                    className="text-sm text-blue-600 hover:text-blue-800 px-3 py-1 border border-blue-300 rounded hover:bg-blue-100"
                  >
                    Export Selected
                  </button>
                  <button
                    onClick={handleBulkDelete}
                    className="text-sm text-red-600 hover:text-red-800 px-3 py-1 border border-red-300 rounded hover:bg-red-100"
                  >
                    Delete Selected
                  </button>
                  <button
                    onClick={clearSelection}
                    className="text-sm text-gray-600 hover:text-gray-800 px-3 py-1 border border-gray-300 rounded hover:bg-gray-100"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Company Display */}
      {viewMode === "list" ? (
        <CompanyTable
          companies={filteredAndSortedCompanies}
          selectedCompanies={new Set(getSelectedIds())}
          sorting={{ field: "name", direction: "asc" }}
          onSelectAll={handleSelectAll}
          onSelectCompany={handleSelectCompany}
          onSort={handleSort}
          onEdit={handleEdit}
          onDelete={setShowDeleteModal}
          isAllSelected={isAllSelected}
        />
      ) : (
        <CompanyCards
          companies={filteredAndSortedCompanies}
          selectedCompanies={new Set(getSelectedIds())}
          onSelectCompany={handleSelectCompany}
          onEdit={handleEdit}
          onDelete={setShowDeleteModal}
        />
      )}

      {/* Results Summary */}
      <div className="mt-4 flex items-center justify-between text-sm text-gray-600">
        <div>
          Showing {filteredAndSortedCompanies.length} of {companies.length}{" "}
          companies
          {activeFiltersCount > 0 && (
            <span className="ml-2 text-blue-600">
              ({activeFiltersCount} filter{activeFiltersCount !== 1 ? "s" : ""}{" "}
              applied)
            </span>
          )}
        </div>
        {selectedCount > 0 && (
          <div className="text-blue-600">{selectedCount} selected</div>
        )}
      </div>

      {/* Empty State */}
      {filteredAndSortedCompanies.length === 0 && (
        <div className="text-center py-12">
          <Building2 className="h-16 w-16 text-gray-300 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-900 mb-2">
            No companies found
          </h3>
          <p className="text-gray-600 mb-4">
            {searchTerm || activeFiltersCount > 0
              ? "Try adjusting your search or filter criteria."
              : "Get started by adding your first company."}
          </p>
          {!searchTerm && activeFiltersCount === 0 ? (
            <button
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              <Plus className="h-4 w-4 mr-2" />
              Add Your First Company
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

      {/* Modals */}
      <CompanyFormModal
        isOpen={showCreateModal}
        isEdit={!!editingCompany}
        formData={formData}
        onFormDataChange={setFormData}
        onSubmit={handleSubmit}
        onClose={handleCloseModal}
        isSubmitting={isSubmitting}
      />

      <DeleteConfirmModal
        isOpen={!!showDeleteModal}
        company={showDeleteModal}
        onConfirm={handleDelete}
        onCancel={() => setShowDeleteModal(null)}
      />
    </div>
  );
};

export default CompanyManagement;
