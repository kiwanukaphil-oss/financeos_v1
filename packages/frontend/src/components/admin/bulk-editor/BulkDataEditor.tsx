// FILE: packages/frontend/src/components/admin/bulk-editor/BulkDataEditor.tsx
// Main Bulk Data Editor page for flexible data querying and bulk updates

import React, { useState, useEffect, useCallback } from "react";
import {
  Database,
  Search,
  RefreshCw,
  CheckSquare,
  Square,
  MinusSquare,
  Edit3,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Download,
  Save,
  X,
} from "lucide-react";
import { FilterBuilder, FilterCondition, FieldDefinition } from "./FilterBuilder";
import { formatDate } from "../../../utils/dateUtils";

const API_BASE = "http://localhost:3001/api";

interface TransactionLine {
  id: string;
  transactionId: string;
  transactionDate: string;
  referenceNumber: string;
  transactionDescription: string;
  status: string;
  period: string;
  lineNumber: number;
  accountId: string;
  accountCode: string;
  accountName: string;
  accountType: string;
  description: string;
  debit: number;
  credit: number;
  entityId: string | null;
  entityCode: string;
  entityName: string;
  entityType: string;
  department: string | null;
  projectCode: string | null;
  expenseFunction: string | null;
  revenueType: string | null;
}

interface Entity {
  id: string;
  entityCode: string;
  entityName: string;
  entityType: string;
}

interface Stats {
  totalLines: number;
  blankEntityLines: number;
  blankDepartmentLines: number;
  blankProjectCodeLines: number;
  byStatus: Record<string, number>;
}

interface Company {
  id: string;
  name: string;
  currency: string;
}

// Field definitions for the filter builder
const fieldDefinitions: FieldDefinition[] = [
  { key: "description", label: "Line Description", type: "text" },
  { key: "transactionDescription", label: "Transaction Description", type: "text" },
  { key: "referenceNumber", label: "Reference Number", type: "text" },
  { key: "accountCode", label: "Account Code", type: "text" },
  { key: "accountName", label: "Account Name", type: "text" },
  { key: "entityName", label: "Entity Name", type: "text" },
  { key: "debit", label: "Debit Amount", type: "number" },
  { key: "credit", label: "Credit Amount", type: "number" },
  { key: "department", label: "Department", type: "text" },
  { key: "projectCode", label: "Project Code", type: "text" },
  { key: "expenseFunction", label: "Expense Function", type: "text" },
  { key: "revenueType", label: "Revenue Type", type: "text" },
  { key: "entityId", label: "Entity", type: "text" }, // For is_blank/is_not_blank
  {
    key: "status",
    label: "Status",
    type: "select",
    options: [
      { value: "DRAFT", label: "Draft" },
      { value: "PENDING_APPROVAL", label: "Pending Approval" },
      { value: "POSTED", label: "Posted" },
      { value: "REJECTED", label: "Rejected" },
      { value: "REVERSED", label: "Reversed" },
    ],
  },
];

// Editable fields for bulk update
const editableFields = [
  { key: "entityId", label: "Entity", type: "entity" },
  { key: "department", label: "Department", type: "text" },
  { key: "projectCode", label: "Project Code", type: "text" },
  { key: "expenseFunction", label: "Expense Function", type: "text" },
  { key: "revenueType", label: "Revenue Type", type: "text" },
  { key: "lineDescription", label: "Description", type: "text" },
];

const formatCurrency = (amount: number): string => {
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
};

const BulkDataEditor: React.FC = () => {
  // State
  const [companies, setCompanies] = useState<Company[]>([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>("");
  const [lines, setLines] = useState<TransactionLine[]>([]);
  const [entities, setEntities] = useState<Entity[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [filters, setFilters] = useState<FilterCondition[]>([]);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [pageSize] = useState(100);

  // Selection
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [lastSelectedIndex, setLastSelectedIndex] = useState<number | null>(null);

  // Bulk update panel
  const [showBulkUpdate, setShowBulkUpdate] = useState(false);
  const [bulkUpdateField, setBulkUpdateField] = useState<string>("entityId");
  const [bulkUpdateValue, setBulkUpdateValue] = useState<string>("");
  const [bulkUpdateReason, setBulkUpdateReason] = useState<string>("");
  const [updating, setUpdating] = useState(false);

  // Inline editing
  const [editingCell, setEditingCell] = useState<{ lineId: string; field: string } | null>(null);
  const [editingValue, setEditingValue] = useState<string>("");

  // Fetch companies on mount
  useEffect(() => {
    fetchCompanies();
  }, []);

  // Fetch data when company changes
  useEffect(() => {
    if (selectedCompanyId) {
      fetchStats();
      fetchEntities();
      fetchLines();
    }
  }, [selectedCompanyId]);

  const fetchCompanies = async () => {
    try {
      const response = await fetch(`${API_BASE}/companies`);
      const data = await response.json();
      if (data.companies) {
        setCompanies(data.companies);
        if (data.companies.length > 0 && !selectedCompanyId) {
          setSelectedCompanyId(data.companies[0].id);
        }
      }
    } catch (err) {
      console.error("Error fetching companies:", err);
    }
  };

  const fetchStats = async () => {
    if (!selectedCompanyId) return;
    try {
      const response = await fetch(
        `${API_BASE}/admin/bulk-editor/stats?companyId=${selectedCompanyId}`
      );
      const data = await response.json();
      if (data.success) {
        setStats(data.stats);
      }
    } catch (err) {
      console.error("Error fetching stats:", err);
    }
  };

  const fetchEntities = async () => {
    if (!selectedCompanyId) return;
    try {
      const response = await fetch(
        `${API_BASE}/admin/bulk-editor/entities?companyId=${selectedCompanyId}`
      );
      const data = await response.json();
      if (data.success) {
        setEntities(data.entities);
      }
    } catch (err) {
      console.error("Error fetching entities:", err);
    }
  };

  const fetchLines = useCallback(async () => {
    if (!selectedCompanyId) return;

    setLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams({
        companyId: selectedCompanyId,
        page: currentPage.toString(),
        limit: pageSize.toString(),
      });

      // Add filters
      if (filters.length > 0) {
        const filterData = filters.map((f) => ({
          field: f.field,
          operator: f.operator,
          value: f.value,
          value2: f.value2,
        }));
        params.append("filters", JSON.stringify(filterData));
      }

      const response = await fetch(
        `${API_BASE}/admin/bulk-editor/transaction-lines?${params}`
      );
      const data = await response.json();

      if (data.success) {
        setLines(data.lines);
        setTotalPages(data.pagination.totalPages);
        setTotalCount(data.pagination.total);
      } else {
        throw new Error(data.message || "Failed to fetch data");
      }
    } catch (err: any) {
      setError(err.message || "Failed to fetch transaction lines");
      console.error("Error fetching lines:", err);
    } finally {
      setLoading(false);
    }
  }, [selectedCompanyId, currentPage, pageSize, filters]);

  // Re-fetch when page changes
  useEffect(() => {
    if (selectedCompanyId) {
      fetchLines();
    }
  }, [currentPage]);

  const handleSearch = () => {
    setCurrentPage(1);
    setSelectedIds(new Set());
    fetchLines();
  };

  // Selection handlers
  const toggleSelectAll = () => {
    if (selectedIds.size === lines.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(lines.map((l) => l.id)));
    }
  };

  const toggleSelectLine = (id: string, index: number, shiftKey: boolean) => {
    const newSelected = new Set(selectedIds);

    if (shiftKey && lastSelectedIndex !== null) {
      const start = Math.min(lastSelectedIndex, index);
      const end = Math.max(lastSelectedIndex, index);
      for (let i = start; i <= end; i++) {
        newSelected.add(lines[i].id);
      }
    } else {
      if (newSelected.has(id)) {
        newSelected.delete(id);
      } else {
        newSelected.add(id);
      }
    }

    setSelectedIds(newSelected);
    setLastSelectedIndex(index);
  };

  const selectAllFiltered = async () => {
    // This would need to fetch all IDs matching the filter
    // For now, just select all visible
    setSelectedIds(new Set(lines.map((l) => l.id)));
  };

  // Bulk update handler
  const handleBulkUpdate = async () => {
    if (selectedIds.size === 0) {
      alert("No rows selected");
      return;
    }

    if (!bulkUpdateValue && bulkUpdateField !== "entityId") {
      if (!confirm("You are about to clear this field for all selected rows. Continue?")) {
        return;
      }
    }

    setUpdating(true);

    try {
      const response = await fetch(`${API_BASE}/admin/bulk-editor/transaction-lines/bulk`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lineIds: Array.from(selectedIds),
          updates: [
            {
              field: bulkUpdateField === "description" ? "lineDescription" : bulkUpdateField,
              value: bulkUpdateValue || null,
            },
          ],
          reason: bulkUpdateReason,
        }),
      });

      const data = await response.json();

      if (data.success) {
        alert(`Successfully updated ${data.updatedCount} rows`);
        setShowBulkUpdate(false);
        setBulkUpdateValue("");
        setBulkUpdateReason("");
        setSelectedIds(new Set());
        fetchLines();
        fetchStats();
      } else {
        throw new Error(data.message || "Update failed");
      }
    } catch (err: any) {
      alert(err.message || "Failed to perform bulk update");
    } finally {
      setUpdating(false);
    }
  };

  const getSelectIcon = () => {
    if (selectedIds.size === 0) return <Square className="w-4 h-4" />;
    if (selectedIds.size === lines.length) return <CheckSquare className="w-4 h-4" />;
    return <MinusSquare className="w-4 h-4" />;
  };

  // Inline editing handlers
  const startEditing = (lineId: string, field: string, currentValue: string | null) => {
    setEditingCell({ lineId, field });
    setEditingValue(currentValue || "");
  };

  const cancelEditing = () => {
    setEditingCell(null);
    setEditingValue("");
  };

  const saveInlineEdit = async () => {
    if (!editingCell) return;

    const { lineId, field } = editingCell;
    const dbField = field === "description" ? "lineDescription" : field;

    try {
      const response = await fetch(`${API_BASE}/admin/bulk-editor/transaction-lines/bulk`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lineIds: [lineId],
          updates: [{ field: dbField, value: editingValue || null }],
          reason: "Inline edit",
        }),
      });

      const data = await response.json();

      if (data.success) {
        // Update local state immediately for responsiveness
        setLines((prev) =>
          prev.map((line) =>
            line.id === lineId
              ? {
                  ...line,
                  [field]: editingValue || null,
                  // Also update entityName if we changed entityId
                  ...(field === "entityId"
                    ? {
                        entityName: entities.find((e) => e.id === editingValue)?.entityName || "",
                        entityCode: entities.find((e) => e.id === editingValue)?.entityCode || "",
                      }
                    : {}),
                }
              : line
          )
        );
        setEditingCell(null);
        setEditingValue("");
        // Refresh stats in background
        fetchStats();
      } else {
        throw new Error(data.message || "Update failed");
      }
    } catch (err: any) {
      alert(err.message || "Failed to save");
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      saveInlineEdit();
    } else if (e.key === "Escape") {
      cancelEditing();
    }
  };

  // Render editable cell
  const renderEditableCell = (
    line: TransactionLine,
    field: keyof TransactionLine,
    displayValue: React.ReactNode,
    cellClassName: string = ""
  ) => {
    const isEditing = editingCell?.lineId === line.id && editingCell?.field === field;

    if (isEditing) {
      if (field === "entityId") {
        return (
          <td className={`px-3 py-2 ${cellClassName}`}>
            <select
              value={editingValue}
              onChange={(e) => setEditingValue(e.target.value)}
              onBlur={saveInlineEdit}
              onKeyDown={handleKeyDown}
              autoFocus
              className="w-full px-2 py-1 text-sm border border-blue-500 rounded focus:ring-2 focus:ring-blue-500"
            >
              <option value="">-- None --</option>
              {entities.map((entity) => (
                <option key={entity.id} value={entity.id}>
                  {entity.entityName} ({entity.entityCode})
                </option>
              ))}
            </select>
          </td>
        );
      }

      return (
        <td className={`px-3 py-2 ${cellClassName}`}>
          <input
            type="text"
            value={editingValue}
            onChange={(e) => setEditingValue(e.target.value)}
            onBlur={saveInlineEdit}
            onKeyDown={handleKeyDown}
            autoFocus
            className="w-full px-2 py-1 text-sm border border-blue-500 rounded focus:ring-2 focus:ring-blue-500"
          />
        </td>
      );
    }

    // Not editing - show clickable cell
    const isEditable = ["entityId", "department", "projectCode", "description", "expenseFunction", "revenueType"].includes(field);

    return (
      <td
        className={`px-3 py-2 ${cellClassName} ${
          isEditable ? "cursor-pointer hover:bg-blue-50 group" : ""
        }`}
        onClick={
          isEditable
            ? () => startEditing(line.id, field, line[field] as string | null)
            : undefined
        }
      >
        <div className="flex items-center gap-1">
          {displayValue}
          {isEditable && (
            <Edit3 className="w-3 h-3 text-gray-400 opacity-0 group-hover:opacity-100 flex-shrink-0" />
          )}
        </div>
      </td>
    );
  };

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Database className="w-7 h-7 text-blue-600" />
            Bulk Data Editor
          </h1>
          <p className="text-gray-500 mt-1">
            Query and bulk update transaction data with flexible filters
          </p>
        </div>

        {/* Company selector */}
        <select
          value={selectedCompanyId}
          onChange={(e) => {
            setSelectedCompanyId(e.target.value);
            setFilters([]);
            setSelectedIds(new Set());
            setCurrentPage(1);
          }}
          className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
        >
          {companies.map((company) => (
            <option key={company.id} value={company.id}>
              {company.name}
            </option>
          ))}
        </select>
      </div>

      {/* Stats Cards */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white rounded-lg border p-4">
            <div className="text-2xl font-bold text-gray-900">
              {stats.totalLines.toLocaleString()}
            </div>
            <div className="text-sm text-gray-500">Total Transaction Lines</div>
          </div>
          <div
            className={`rounded-lg border p-4 cursor-pointer transition-colors ${
              stats.blankEntityLines > 0
                ? "bg-amber-50 border-amber-200 hover:bg-amber-100"
                : "bg-green-50 border-green-200"
            }`}
            onClick={() => {
              if (stats.blankEntityLines > 0) {
                setFilters([
                  {
                    id: "blank-entity",
                    field: "entityId",
                    operator: "is_blank",
                    value: "",
                  },
                ]);
                handleSearch();
              }
            }}
          >
            <div className="flex items-center gap-2">
              {stats.blankEntityLines > 0 && (
                <AlertTriangle className="w-5 h-5 text-amber-600" />
              )}
              <div className="text-2xl font-bold text-gray-900">
                {stats.blankEntityLines.toLocaleString()}
              </div>
            </div>
            <div className="text-sm text-gray-500">Missing Entity</div>
          </div>
          <div
            className={`rounded-lg border p-4 cursor-pointer transition-colors ${
              stats.blankDepartmentLines > 0
                ? "bg-amber-50 border-amber-200 hover:bg-amber-100"
                : "bg-green-50 border-green-200"
            }`}
            onClick={() => {
              if (stats.blankDepartmentLines > 0) {
                setFilters([
                  {
                    id: "blank-dept",
                    field: "department",
                    operator: "is_blank",
                    value: "",
                  },
                ]);
                handleSearch();
              }
            }}
          >
            <div className="text-2xl font-bold text-gray-900">
              {stats.blankDepartmentLines.toLocaleString()}
            </div>
            <div className="text-sm text-gray-500">Missing Department</div>
          </div>
          <div
            className={`rounded-lg border p-4 cursor-pointer transition-colors ${
              stats.blankProjectCodeLines > 0
                ? "bg-amber-50 border-amber-200 hover:bg-amber-100"
                : "bg-green-50 border-green-200"
            }`}
            onClick={() => {
              if (stats.blankProjectCodeLines > 0) {
                setFilters([
                  {
                    id: "blank-project",
                    field: "projectCode",
                    operator: "is_blank",
                    value: "",
                  },
                ]);
                handleSearch();
              }
            }}
          >
            <div className="text-2xl font-bold text-gray-900">
              {stats.blankProjectCodeLines.toLocaleString()}
            </div>
            <div className="text-sm text-gray-500">Missing Project Code</div>
          </div>
        </div>
      )}

      {/* Filter Builder */}
      <FilterBuilder
        filters={filters}
        onFiltersChange={setFilters}
        fields={fieldDefinitions}
        onSearch={handleSearch}
      />

      {/* Selection Actions */}
      {selectedIds.size > 0 && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <span className="font-medium text-blue-700">
              {selectedIds.size.toLocaleString()} row{selectedIds.size > 1 ? "s" : ""} selected
            </span>
            <button
              onClick={() => setSelectedIds(new Set())}
              className="text-sm text-blue-600 hover:text-blue-800"
            >
              Clear selection
            </button>
          </div>
          <button
            onClick={() => setShowBulkUpdate(true)}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
          >
            <Edit3 className="w-4 h-4" />
            Bulk Update Selected
          </button>
        </div>
      )}

      {/* Data Table */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        {/* Table Header Info */}
        <div className="px-4 py-3 bg-gray-50 border-b flex items-center justify-between">
          <div className="text-sm text-gray-600">
            Showing {lines.length.toLocaleString()} of {totalCount.toLocaleString()} results
          </div>
          <button
            onClick={fetchLines}
            className="flex items-center gap-1 text-sm text-gray-600 hover:text-gray-900"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>

        {loading ? (
          <div className="p-12 text-center">
            <RefreshCw className="w-8 h-8 animate-spin text-blue-600 mx-auto" />
            <p className="mt-2 text-gray-600">Loading data...</p>
          </div>
        ) : error ? (
          <div className="p-12 text-center text-red-600">{error}</div>
        ) : lines.length === 0 ? (
          <div className="p-12 text-center text-gray-500">
            No data found matching your filters
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-3 py-3 text-left">
                    <button onClick={toggleSelectAll} className="text-gray-500 hover:text-gray-700">
                      {getSelectIcon()}
                    </button>
                  </th>
                  <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Date
                  </th>
                  <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Reference
                  </th>
                  <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Account
                  </th>
                  <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Description
                  </th>
                  <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Entity
                  </th>
                  <th className="px-3 py-3 text-right text-xs font-medium text-gray-500 uppercase">
                    Debit
                  </th>
                  <th className="px-3 py-3 text-right text-xs font-medium text-gray-500 uppercase">
                    Credit
                  </th>
                  <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Dept
                  </th>
                  <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Project
                  </th>
                  <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {lines.map((line, index) => (
                  <tr
                    key={line.id}
                    className={`hover:bg-gray-50 ${selectedIds.has(line.id) ? "bg-blue-50" : ""}`}
                  >
                    <td className="px-3 py-2">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(line.id)}
                        onChange={() => {}}
                        onClick={(e) => toggleSelectLine(line.id, index, e.shiftKey)}
                        className="h-4 w-4 text-blue-600 border-gray-300 rounded"
                      />
                    </td>
                    <td className="px-3 py-2 text-sm text-gray-900 whitespace-nowrap">
                      {formatDate(line.transactionDate)}
                    </td>
                    <td className="px-3 py-2 text-sm text-gray-900">
                      {line.referenceNumber}
                    </td>
                    <td className="px-3 py-2 text-sm">
                      <div className="font-medium text-gray-900">{line.accountCode}</div>
                      <div className="text-xs text-gray-500 truncate max-w-[150px]">
                        {line.accountName}
                      </div>
                    </td>
                    {renderEditableCell(
                      line,
                      "description",
                      <span className="text-sm text-gray-900 max-w-[200px] truncate block">
                        {line.description || line.transactionDescription || (
                          <span className="text-gray-400 italic">No description</span>
                        )}
                      </span>
                    )}
                    {renderEditableCell(
                      line,
                      "entityId",
                      line.entityName ? (
                        <span className="text-sm text-gray-900">{line.entityName}</span>
                      ) : (
                        <span className="text-sm text-amber-600 italic">Click to set</span>
                      )
                    )}
                    <td className="px-3 py-2 text-sm text-right font-mono">
                      {line.debit > 0 ? (
                        <span className="text-green-600">{formatCurrency(line.debit)}</span>
                      ) : (
                        <span className="text-gray-400">-</span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-sm text-right font-mono">
                      {line.credit > 0 ? (
                        <span className="text-red-600">{formatCurrency(line.credit)}</span>
                      ) : (
                        <span className="text-gray-400">-</span>
                      )}
                    </td>
                    {renderEditableCell(
                      line,
                      "department",
                      <span className="text-sm text-gray-600">
                        {line.department || <span className="text-gray-400 italic">Click to set</span>}
                      </span>
                    )}
                    {renderEditableCell(
                      line,
                      "projectCode",
                      <span className="text-sm text-gray-600">
                        {line.projectCode || <span className="text-gray-400 italic">Click to set</span>}
                      </span>
                    )}
                    <td className="px-3 py-2 text-sm">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${
                          line.status === "POSTED"
                            ? "bg-blue-100 text-blue-700"
                            : line.status === "DRAFT"
                            ? "bg-gray-100 text-gray-700"
                            : line.status === "PENDING_APPROVAL"
                            ? "bg-yellow-100 text-yellow-700"
                            : "bg-gray-100 text-gray-700"
                        }`}
                      >
                        {line.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="px-4 py-3 bg-gray-50 border-t flex items-center justify-between">
            <div className="text-sm text-gray-600">
              Page {currentPage} of {totalPages}
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="p-2 rounded-lg hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="p-2 rounded-lg hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bulk Update Modal */}
      {showBulkUpdate && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          <div className="flex items-center justify-center min-h-screen px-4">
            <div className="fixed inset-0 bg-black bg-opacity-50" onClick={() => setShowBulkUpdate(false)} />
            <div className="relative bg-white rounded-lg shadow-xl max-w-lg w-full p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-gray-900">
                  Bulk Update {selectedIds.size.toLocaleString()} Rows
                </h3>
                <button
                  onClick={() => setShowBulkUpdate(false)}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4">
                {/* Field selector */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Field to Update
                  </label>
                  <select
                    value={bulkUpdateField}
                    onChange={(e) => {
                      setBulkUpdateField(e.target.value);
                      setBulkUpdateValue("");
                    }}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  >
                    {editableFields.map((field) => (
                      <option key={field.key} value={field.key}>
                        {field.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Value input */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    New Value
                  </label>
                  {bulkUpdateField === "entityId" ? (
                    <select
                      value={bulkUpdateValue}
                      onChange={(e) => setBulkUpdateValue(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="">-- Clear entity --</option>
                      {entities.map((entity) => (
                        <option key={entity.id} value={entity.id}>
                          {entity.entityName} ({entity.entityCode}) - {entity.entityType}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={bulkUpdateValue}
                      onChange={(e) => setBulkUpdateValue(e.target.value)}
                      placeholder="Enter new value (leave empty to clear)"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                    />
                  )}
                </div>

                {/* Reason (optional) */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Reason for Change (optional)
                  </label>
                  <textarea
                    value={bulkUpdateReason}
                    onChange={(e) => setBulkUpdateReason(e.target.value)}
                    placeholder="Enter reason for this bulk update..."
                    rows={2}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                {/* Warning */}
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 flex items-start gap-2">
                  <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                  <div className="text-sm text-amber-800">
                    <strong>Warning:</strong> This will update {selectedIds.size.toLocaleString()}{" "}
                    transaction lines including POSTED entries. This action cannot be undone.
                  </div>
                </div>
              </div>

              <div className="mt-6 flex justify-end gap-3">
                <button
                  onClick={() => setShowBulkUpdate(false)}
                  className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200"
                >
                  Cancel
                </button>
                <button
                  onClick={handleBulkUpdate}
                  disabled={updating}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 flex items-center gap-2"
                >
                  {updating ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      Updating...
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4" />
                      Apply Update
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default BulkDataEditor;
