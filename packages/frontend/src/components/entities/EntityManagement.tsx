// FILE: packages/frontend/src/components/entities/EntityManagement.tsx
// Main Entity Management component for managing vendors, customers, and counterparties

import React, { useState, useEffect, useCallback } from "react";
import {
  Plus,
  Search,
  Filter,
  Building,
  Users,
  ShoppingCart,
  Briefcase,
  Building2,
  Landmark,
  MoreHorizontal,
  Edit,
  Trash2,
  ChevronDown,
  X,
  RefreshCw,
  FileText,
  Upload,
  Download,
  FileSpreadsheet,
  Check,
  AlertTriangle,
  ArrowRight,
} from "lucide-react";

// API utilities
import { API_URL, getAuthHeaders } from "../../services/api";

// Hooks
import { useEntities, useEntityStats } from "./hooks/useEntities";

// Components
import { EntityFormModal, DeleteConfirmModal } from "./components/EntityModals";

// Types
import {
  Entity,
  EntityFormData,
  ENTITY_TYPES,
  ENTITY_STATUSES,
} from "./types/entity.types";

interface EntityManagementProps {
  companyId: string | null;
  companyName?: string;
}

// Entity type icons
const entityTypeIcons: Record<string, React.ReactNode> = {
  VENDOR: <ShoppingCart className="w-4 h-4" />,
  CUSTOMER: <Users className="w-4 h-4" />,
  EMPLOYEE: <Briefcase className="w-4 h-4" />,
  INTERCOMPANY: <Building2 className="w-4 h-4" />,
  GOVERNMENT: <Landmark className="w-4 h-4" />,
  FINANCIAL: <Building className="w-4 h-4" />,
  OTHER: <MoreHorizontal className="w-4 h-4" />,
};

// Entity type colors
const entityTypeColors: Record<string, string> = {
  VENDOR: "bg-purple-100 text-purple-700",
  CUSTOMER: "bg-green-100 text-green-700",
  EMPLOYEE: "bg-blue-100 text-blue-700",
  INTERCOMPANY: "bg-orange-100 text-orange-700",
  GOVERNMENT: "bg-red-100 text-red-700",
  FINANCIAL: "bg-indigo-100 text-indigo-700",
  OTHER: "bg-gray-100 text-gray-700",
};

// Status colors
const statusColors: Record<string, string> = {
  ACTIVE: "bg-green-100 text-green-700",
  INACTIVE: "bg-gray-100 text-gray-500",
  BLOCKED: "bg-red-100 text-red-700",
  PENDING: "bg-yellow-100 text-yellow-700",
};

const EntityManagement: React.FC<EntityManagementProps> = ({
  companyId,
  companyName,
}) => {
  // Data hooks
  const {
    entities,
    loading,
    error,
    fetchEntities,
    createEntity,
    updateEntity,
    deleteEntity,
  } = useEntities(companyId);

  const { stats, fetchStats } = useEntityStats(companyId);

  // Filter state
  const [searchTerm, setSearchTerm] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [showFilters, setShowFilters] = useState(false);

  // Modal state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingEntity, setEditingEntity] = useState<Entity | null>(null);
  const [deletingEntity, setDeletingEntity] = useState<Entity | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Import modal state
  const [showImportModal, setShowImportModal] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importPreview, setImportPreview] = useState<any | null>(null);
  const [importLoading, setImportLoading] = useState(false);

  // Accounts for default account selector
  const [accounts, setAccounts] = useState<
    { id: string; accountCode: string; accountName: string }[]
  >([]);
  const [companies, setCompanies] = useState<{ id: string; name: string }[]>([]);

  // Fetch initial data
  useEffect(() => {
    if (companyId) {
      fetchEntities({
        entityType: typeFilter !== "all" ? typeFilter : undefined,
        status: statusFilter !== "all" ? statusFilter : undefined,
        search: searchTerm || undefined,
      });
      fetchStats();
      fetchAccounts();
      fetchCompanies();
    }
  }, [companyId, typeFilter, statusFilter]);

  // Debounced search
  useEffect(() => {
    const timer = setTimeout(() => {
      if (companyId) {
        fetchEntities({
          entityType: typeFilter !== "all" ? typeFilter : undefined,
          status: statusFilter !== "all" ? statusFilter : undefined,
          search: searchTerm || undefined,
        });
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const fetchAccounts = async () => {
    if (!companyId) return;
    try {
      const response = await fetch(`${API_URL}/api/companies/${companyId}/accounts`, {
        headers: getAuthHeaders(),
      });
      const data = await response.json();
      if (data.accounts) {
        setAccounts(
          data.accounts.map((a: any) => ({
            id: a.id,
            accountCode: a.accountCode,
            accountName: a.accountName,
          }))
        );
      }
    } catch (err) {
      console.error("Error fetching accounts:", err);
    }
  };

  const fetchCompanies = async () => {
    try {
      const response = await fetch(`${API_URL}/api/companies`, {
        headers: getAuthHeaders(),
      });
      const data = await response.json();
      if (data.companies) {
        setCompanies(
          data.companies.map((c: any) => ({ id: c.id, name: c.name }))
        );
      }
    } catch (err) {
      console.error("Error fetching companies:", err);
    }
  };

  const handleCreateEntity = async (formData: EntityFormData) => {
    setIsSubmitting(true);
    try {
      await createEntity(formData);
      setShowCreateModal(false);
      fetchStats();
    } catch (err: any) {
      alert(err.message || "Failed to create entity");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateEntity = async (formData: EntityFormData) => {
    if (!editingEntity) return;
    setIsSubmitting(true);
    try {
      await updateEntity(editingEntity.id, formData);
      setEditingEntity(null);
      fetchStats();
    } catch (err: any) {
      alert(err.message || "Failed to update entity");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteEntity = async () => {
    if (!deletingEntity) return;
    setIsSubmitting(true);
    try {
      await deleteEntity(deletingEntity.id, false);
      setDeletingEntity(null);
      fetchStats();
    } catch (err: any) {
      alert(err.message || "Failed to delete entity");
    } finally {
      setIsSubmitting(false);
    }
  };

  const clearFilters = () => {
    setSearchTerm("");
    setTypeFilter("all");
    setStatusFilter("all");
  };

  // Import handlers
  const handleDownloadTemplate = async () => {
    try {
      const response = await fetch(`${API_URL}/api/entities/import/template`, {
        headers: getAuthHeaders(),
      });
      if (!response.ok) {
        throw new Error("Failed to download template");
      }
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "entity-import-template.xlsx";
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err: any) {
      alert(err.message || "Failed to download template");
    }
  };

  const handleImportPreview = async () => {
    if (!importFile || !companyId) return;

    setImportLoading(true);
    try {
      const formData = new FormData();
      formData.append("file", importFile);
      formData.append("companyId", companyId);

      const headers = getAuthHeaders();
      delete (headers as any)["Content-Type"]; // Let browser set Content-Type for FormData

      const response = await fetch(`${API_URL}/api/entities/import/preview`, {
        method: "POST",
        headers,
        body: formData,
      });

      const data = await response.json();

      if (data.success) {
        setImportPreview(data.preview);
      } else {
        throw new Error(data.error || "Preview failed");
      }
    } catch (err: any) {
      alert(err.message || "Failed to preview import");
    } finally {
      setImportLoading(false);
    }
  };

  const handleImportApply = async () => {
    if (!importFile || !companyId) return;

    setImportLoading(true);
    try {
      const formData = new FormData();
      formData.append("file", importFile);
      formData.append("companyId", companyId);

      const headers = getAuthHeaders();
      delete (headers as any)["Content-Type"]; // Let browser set Content-Type for FormData

      const response = await fetch(`${API_URL}/api/entities/import/apply`, {
        method: "POST",
        headers,
        body: formData,
      });

      const data = await response.json();

      if (data.success) {
        alert(`Successfully created ${data.createdCount} entities`);
        setShowImportModal(false);
        setImportFile(null);
        setImportPreview(null);
        fetchEntities();
        fetchStats();
      } else {
        throw new Error(data.error || "Import failed");
      }
    } catch (err: any) {
      alert(err.message || "Failed to apply import");
    } finally {
      setImportLoading(false);
    }
  };

  const closeImportModal = () => {
    setShowImportModal(false);
    setImportFile(null);
    setImportPreview(null);
  };

  if (!companyId) {
    return (
      <div className="flex items-center justify-center h-64 text-gray-500">
        Please select a company to manage entities
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Entity Management</h2>
          <p className="text-gray-500 mt-1">
            Manage vendors, customers, and counterparties for {companyName}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowImportModal(true)}
            className="flex items-center gap-2 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors"
          >
            <Upload className="w-5 h-5" />
            Import Excel
          </button>
          <button
            onClick={() => setShowCreateModal(true)}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            <Plus className="w-5 h-5" />
            Add Entity
          </button>
        </div>
      </div>

      {/* Stats Cards */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
          <div className="bg-white rounded-lg border p-4">
            <div className="text-2xl font-bold text-gray-900">
              {stats.totalEntities}
            </div>
            <div className="text-sm text-gray-500">Total Entities</div>
          </div>
          {Object.entries(stats.byType).map(([type, count]) => (
            <div key={type} className="bg-white rounded-lg border p-4">
              <div className="flex items-center gap-2 mb-1">
                <span className={`p-1.5 rounded ${entityTypeColors[type]}`}>
                  {entityTypeIcons[type]}
                </span>
              </div>
              <div className="text-2xl font-bold text-gray-900">{count}</div>
              <div className="text-sm text-gray-500">
                {ENTITY_TYPES.find((t) => t.value === type)?.label || type}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Filters */}
      <div className="bg-white rounded-lg border p-4">
        <div className="flex flex-wrap items-center gap-4">
          {/* Search */}
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search entities..."
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>

          {/* Type filter */}
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">All Types</option>
            {ENTITY_TYPES.map((type) => (
              <option key={type.value} value={type.value}>
                {type.label}
              </option>
            ))}
          </select>

          {/* Status filter */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">All Statuses</option>
            {ENTITY_STATUSES.map((status) => (
              <option key={status.value} value={status.value}>
                {status.label}
              </option>
            ))}
          </select>

          {/* Clear filters */}
          {(searchTerm || typeFilter !== "all" || statusFilter !== "all") && (
            <button
              onClick={clearFilters}
              className="flex items-center gap-1 px-3 py-2 text-gray-600 hover:text-gray-900"
            >
              <X className="w-4 h-4" />
              Clear
            </button>
          )}

          {/* Refresh */}
          <button
            onClick={() => fetchEntities()}
            className="p-2 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg"
            title="Refresh"
          >
            <RefreshCw className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Entity List */}
      <div className="bg-white rounded-lg border overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center h-48">
            <RefreshCw className="w-6 h-6 animate-spin text-blue-600" />
          </div>
        ) : error ? (
          <div className="flex items-center justify-center h-48 text-red-600">
            {error}
          </div>
        ) : entities.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-48 text-gray-500">
            <Building className="w-12 h-12 mb-2 opacity-50" />
            <p>No entities found</p>
            <button
              onClick={() => setShowCreateModal(true)}
              className="mt-2 text-blue-600 hover:underline"
            >
              Create your first entity
            </button>
          </div>
        ) : (
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Entity
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Type
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Status
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Contact
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Transactions
                </th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {entities.map((entity) => (
                <tr key={entity.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div
                        className={`p-2 rounded-lg ${
                          entityTypeColors[entity.entityType]
                        }`}
                      >
                        {entityTypeIcons[entity.entityType]}
                      </div>
                      <div>
                        <div className="font-medium text-gray-900">
                          {entity.entityName}
                        </div>
                        <div className="text-sm text-gray-500">
                          {entity.entityCode}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${
                        entityTypeColors[entity.entityType]
                      }`}
                    >
                      {
                        ENTITY_TYPES.find((t) => t.value === entity.entityType)
                          ?.label
                      }
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex px-2 py-1 rounded-full text-xs font-medium ${
                        statusColors[entity.status]
                      }`}
                    >
                      {entity.status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {entity.contactName || entity.email ? (
                      <div>
                        <div className="text-sm text-gray-900">
                          {entity.contactName}
                        </div>
                        <div className="text-sm text-gray-500">
                          {entity.email}
                        </div>
                      </div>
                    ) : (
                      <span className="text-gray-400">-</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1 text-sm text-gray-600">
                      <FileText className="w-4 h-4" />
                      {entity._count?.transactionLines || 0}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        onClick={() => setEditingEntity(entity)}
                        className="p-1.5 text-gray-600 hover:text-blue-600 hover:bg-blue-50 rounded"
                        title="Edit"
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setDeletingEntity(entity)}
                        className="p-1.5 text-gray-600 hover:text-red-600 hover:bg-red-50 rounded"
                        title="Delete"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Modals */}
      <EntityFormModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onSubmit={handleCreateEntity}
        accounts={accounts}
        companies={companies}
        isSubmitting={isSubmitting}
      />

      <EntityFormModal
        isOpen={!!editingEntity}
        onClose={() => setEditingEntity(null)}
        onSubmit={handleUpdateEntity}
        entity={editingEntity}
        accounts={accounts}
        companies={companies}
        isSubmitting={isSubmitting}
      />

      <DeleteConfirmModal
        isOpen={!!deletingEntity}
        onClose={() => setDeletingEntity(null)}
        onConfirm={handleDeleteEntity}
        entityName={deletingEntity?.entityName || ""}
        hasTransactions={(deletingEntity?._count?.transactionLines || 0) > 0}
        isDeleting={isSubmitting}
      />

      {/* Import Modal */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          <div className="flex items-center justify-center min-h-screen px-4">
            <div className="fixed inset-0 bg-black bg-opacity-50" onClick={closeImportModal} />
            <div className="relative bg-white rounded-lg shadow-xl max-w-4xl w-full p-6 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                  <FileSpreadsheet className="w-5 h-5 text-purple-600" />
                  Import Entities from Excel
                </h3>
                <button
                  onClick={closeImportModal}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {!importPreview ? (
                // Step 1: File Upload
                <div className="space-y-4">
                  <div className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center">
                    <input
                      type="file"
                      accept=".xlsx,.xls"
                      onChange={(e) => setImportFile(e.target.files?.[0] || null)}
                      className="hidden"
                      id="entity-import-file"
                    />
                    <label
                      htmlFor="entity-import-file"
                      className="cursor-pointer"
                    >
                      <Upload className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                      <p className="text-gray-600 mb-2">
                        {importFile ? (
                          <span className="text-purple-600 font-medium">{importFile.name}</span>
                        ) : (
                          "Click to select an Excel file"
                        )}
                      </p>
                      <p className="text-sm text-gray-500">
                        Use the template for best results
                      </p>
                    </label>
                  </div>

                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                    <h4 className="font-medium text-blue-900 mb-2">Instructions</h4>
                    <ol className="text-sm text-blue-800 space-y-1 list-decimal list-inside">
                      <li>Download the template using the button below</li>
                      <li>Fill in the entity details (Entity Code, Name, and Type are required)</li>
                      <li>Save the file and upload it here</li>
                      <li>Review the preview and click "Import Entities"</li>
                    </ol>
                  </div>

                  <div className="flex justify-between">
                    <button
                      onClick={handleDownloadTemplate}
                      className="flex items-center gap-2 px-4 py-2 text-purple-600 border border-purple-600 rounded-lg hover:bg-purple-50"
                    >
                      <Download className="w-4 h-4" />
                      Download Template
                    </button>
                    <div className="flex gap-3">
                      <button
                        onClick={closeImportModal}
                        className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={handleImportPreview}
                        disabled={!importFile || importLoading}
                        className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50 flex items-center gap-2"
                      >
                        {importLoading ? (
                          <>
                            <RefreshCw className="w-4 h-4 animate-spin" />
                            Processing...
                          </>
                        ) : (
                          <>
                            <ArrowRight className="w-4 h-4" />
                            Preview Import
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                // Step 2: Preview
                <div className="space-y-4">
                  {/* Summary Stats */}
                  <div className="grid grid-cols-4 gap-4">
                    <div className="bg-gray-50 rounded-lg p-3 text-center">
                      <div className="text-2xl font-bold text-gray-900">
                        {importPreview.totalRows}
                      </div>
                      <div className="text-sm text-gray-500">Total Rows</div>
                    </div>
                    <div className="bg-green-50 rounded-lg p-3 text-center">
                      <div className="text-2xl font-bold text-green-600">
                        {importPreview.validCount}
                      </div>
                      <div className="text-sm text-gray-500">Valid</div>
                    </div>
                    <div className={`rounded-lg p-3 text-center ${importPreview.duplicateCount > 0 ? "bg-yellow-50" : "bg-gray-50"}`}>
                      <div className={`text-2xl font-bold ${importPreview.duplicateCount > 0 ? "text-yellow-600" : "text-gray-600"}`}>
                        {importPreview.duplicateCount}
                      </div>
                      <div className="text-sm text-gray-500">Duplicates</div>
                    </div>
                    <div className={`rounded-lg p-3 text-center ${importPreview.errorCount > 0 ? "bg-red-50" : "bg-gray-50"}`}>
                      <div className={`text-2xl font-bold ${importPreview.errorCount > 0 ? "text-red-600" : "text-gray-600"}`}>
                        {importPreview.errorCount}
                      </div>
                      <div className="text-sm text-gray-500">Errors</div>
                    </div>
                  </div>

                  {/* Errors */}
                  {importPreview.errors?.length > 0 && (
                    <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                      <h4 className="font-medium text-red-900 mb-2 flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4" />
                        Validation Errors (rows will be skipped)
                      </h4>
                      <ul className="text-sm text-red-800 space-y-1">
                        {importPreview.errors.map((error: string, idx: number) => (
                          <li key={idx}>• {error}</li>
                        ))}
                        {importPreview.errorCount > importPreview.errors.length && (
                          <li className="text-red-600">...and {importPreview.errorCount - importPreview.errors.length} more errors</li>
                        )}
                      </ul>
                    </div>
                  )}

                  {/* Duplicates */}
                  {importPreview.duplicates?.length > 0 && (
                    <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                      <h4 className="font-medium text-yellow-900 mb-2">
                        Duplicate Entity Codes (rows will be skipped)
                      </h4>
                      <ul className="text-sm text-yellow-800 space-y-1">
                        {importPreview.duplicates.map((dup: string, idx: number) => (
                          <li key={idx}>• {dup}</li>
                        ))}
                        {importPreview.duplicateCount > importPreview.duplicates.length && (
                          <li className="text-yellow-600">...and {importPreview.duplicateCount - importPreview.duplicates.length} more duplicates</li>
                        )}
                      </ul>
                    </div>
                  )}

                  {/* Valid Rows Preview */}
                  {importPreview.validCount > 0 && (
                    <div className="border rounded-lg overflow-hidden">
                      <div className="bg-gray-50 px-4 py-2 border-b">
                        <h4 className="font-medium text-gray-900">
                          Entities to Import ({importPreview.validCount})
                        </h4>
                      </div>
                      <div className="max-h-[250px] overflow-y-auto">
                        <table className="min-w-full divide-y divide-gray-200">
                          <thead className="bg-gray-50 sticky top-0">
                            <tr>
                              <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Code</th>
                              <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Name</th>
                              <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Type</th>
                              <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Contact</th>
                              <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Email</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-200">
                            {importPreview.validRows.map((row: any, idx: number) => (
                              <tr key={idx} className="hover:bg-gray-50">
                                <td className="px-4 py-2 text-sm font-medium text-gray-900">{row.entityCode}</td>
                                <td className="px-4 py-2 text-sm text-gray-600">{row.entityName}</td>
                                <td className="px-4 py-2">
                                  <span className={`inline-flex px-2 py-1 rounded-full text-xs font-medium ${entityTypeColors[row.entityType]}`}>
                                    {row.entityType}
                                  </span>
                                </td>
                                <td className="px-4 py-2 text-sm text-gray-600">{row.contactName || "-"}</td>
                                <td className="px-4 py-2 text-sm text-gray-600">{row.email || "-"}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        {importPreview.validCount > importPreview.validRows.length && (
                          <div className="px-4 py-2 bg-gray-50 text-sm text-gray-600 text-center">
                            ...and {importPreview.validCount - importPreview.validRows.length} more entities
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {importPreview.validCount === 0 && (
                    <div className="bg-gray-50 rounded-lg p-8 text-center">
                      <AlertTriangle className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                      <p className="text-gray-600">No valid entities to import.</p>
                      <p className="text-sm text-gray-500 mt-1">Please fix the errors and try again.</p>
                    </div>
                  )}

                  <div className="flex justify-between">
                    <button
                      onClick={() => {
                        setImportPreview(null);
                        setImportFile(null);
                      }}
                      className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200"
                    >
                      ← Back
                    </button>
                    <div className="flex gap-3">
                      <button
                        onClick={closeImportModal}
                        className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={handleImportApply}
                        disabled={importLoading || importPreview.validCount === 0}
                        className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 flex items-center gap-2"
                      >
                        {importLoading ? (
                          <>
                            <RefreshCw className="w-4 h-4 animate-spin" />
                            Importing...
                          </>
                        ) : (
                          <>
                            <Check className="w-4 h-4" />
                            Import {importPreview.validCount} Entities
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default EntityManagement;
