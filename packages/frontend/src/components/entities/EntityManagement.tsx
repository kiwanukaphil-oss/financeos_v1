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
} from "lucide-react";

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
      const response = await fetch(`/api/gl-upload/accounts/${companyId}`);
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
      const response = await fetch("/api/companies");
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
        <button
          onClick={() => setShowCreateModal(true)}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
        >
          <Plus className="w-5 h-5" />
          Add Entity
        </button>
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
    </div>
  );
};

export default EntityManagement;
