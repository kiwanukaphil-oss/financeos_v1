// FILE: packages/frontend/src/pages/admin/DimensionManagement.tsx
// Admin page for managing dimension values (Department, Revenue Type, Project Code)

import React, { useState, useEffect } from "react";
import {
  TrendingUp,
  Plus,
  Edit2,
  Trash2,
  Search,
  RotateCcw,
  GitMerge,
  Check,
  X,
  AlertCircle,
  ArrowUpDown,
  Copy,
} from "lucide-react";
import axios from "axios";
import {
  useDimensionValues,
  useCreateDimensionValue,
  useUpdateDimensionValue,
  useDeactivateDimensionValue,
  useReactivateDimensionValue,
  useMergeDimensionValues,
  useCopyDimensionValues,
  getDimensionLabel,
  DimensionType,
} from "../../hooks/useDimensions";

const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:3001/api";

interface Company {
  id: string;
  name: string;
  currency: string;
}

const DIMENSION_TYPES: DimensionType[] = ["department", "revenueType", "projectCode"];

export const DimensionManagement: React.FC = () => {
  // Company selection state
  const [companies, setCompanies] = useState<Company[]>([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>("");

  // State for selected dimension type
  const [selectedType, setSelectedType] = useState<DimensionType>("department");
  const [showInactive, setShowInactive] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  // State for add new value
  const [newValue, setNewValue] = useState("");
  const [addError, setAddError] = useState<string | null>(null);

  // State for editing
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState("");

  // State for merge tool
  const [mergeMode, setMergeMode] = useState(false);
  const [selectedForMerge, setSelectedForMerge] = useState<string[]>([]);
  const [mergeTargetId, setMergeTargetId] = useState<string | null>(null);

  // State for copy from company
  const [showCopyModal, setShowCopyModal] = useState(false);
  const [copySourceCompanyId, setCopySourceCompanyId] = useState<string>("");
  const [copyResult, setCopyResult] = useState<{
    total: number;
    copied: number;
    skipped: number;
    skippedValues: string[];
  } | null>(null);

  // Sort state
  const [sortBy, setSortBy] = useState<"value" | "usageCount" | "createdAt">("value");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");

  // Fetch dimension values
  const { values, loading, error, refetch } = useDimensionValues(selectedCompanyId, selectedType);
  const { createValue, creating } = useCreateDimensionValue();
  const { updateValue, updating } = useUpdateDimensionValue();
  const { deactivateValue, deactivating } = useDeactivateDimensionValue();
  const { reactivateValue, reactivating } = useReactivateDimensionValue();
  const { mergeValues, merging } = useMergeDimensionValues();
  const { copyValues, copying } = useCopyDimensionValues();

  // Filter and sort values
  const filteredValues = values
    .filter((v) => (showInactive ? true : v.isActive))
    .filter((v) => v.value.toLowerCase().includes(searchTerm.toLowerCase()))
    .sort((a, b) => {
      let comparison = 0;
      switch (sortBy) {
        case "value":
          comparison = a.value.localeCompare(b.value);
          break;
        case "usageCount":
          comparison = a.usageCount - b.usageCount;
          break;
        case "createdAt":
          comparison = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
          break;
      }
      return sortOrder === "asc" ? comparison : -comparison;
    });

  const activeValues = filteredValues.filter((v) => v.isActive);
  const inactiveValues = filteredValues.filter((v) => !v.isActive);

  // Fetch companies on mount
  useEffect(() => {
    const fetchCompanies = async () => {
      try {
        const response = await axios.get(`${API_BASE_URL}/companies`, {
          headers: {
            "X-Dev-Bypass-Auth": "true",
          },
        });
        const companiesList = response.data.companies || [];
        setCompanies(companiesList);

        // Set default to first company if available
        if (companiesList.length > 0 && !selectedCompanyId) {
          setSelectedCompanyId(companiesList[0].id);
        }
      } catch (error) {
        console.error("Error fetching companies:", error);
      }
    };

    fetchCompanies();
  }, []);

  // Reset state when dimension type changes
  useEffect(() => {
    setSearchTerm("");
    setNewValue("");
    setAddError(null);
    setEditingId(null);
    setMergeMode(false);
    setSelectedForMerge([]);
    setMergeTargetId(null);
  }, [selectedType]);

  // Handlers
  const handleAddValue = async () => {
    if (!newValue.trim()) return;

    setAddError(null);

    // Check for duplicates
    const duplicate = values.find(
      (v) => v.value.toLowerCase() === newValue.trim().toLowerCase() && v.isActive
    );
    if (duplicate) {
      setAddError("This value already exists");
      return;
    }

    const result = await createValue(selectedCompanyId, selectedType, newValue.trim());
    if (result) {
      setNewValue("");
      refetch();
    }
  };

  const handleEditValue = async (id: string) => {
    if (!editingValue.trim() || editingValue === values.find((v) => v.id === id)?.value) {
      setEditingId(null);
      return;
    }

    const result = await updateValue(selectedCompanyId, selectedType, id, editingValue.trim());
    if (result) {
      setEditingId(null);
      refetch();
    }
  };

  const handleDeactivate = async (id: string) => {
    if (!confirm("Are you sure you want to deactivate this dimension value?")) return;

    const result = await deactivateValue(selectedCompanyId, selectedType, id);
    if (result) {
      refetch();
    }
  };

  const handleReactivate = async (id: string) => {
    const result = await reactivateValue(selectedCompanyId, selectedType, id);
    if (result) {
      refetch();
    }
  };

  const handleMerge = async () => {
    if (!mergeTargetId || selectedForMerge.length === 0) return;

    if (
      !confirm(
        `Merge ${selectedForMerge.length} value(s) into the target? This will update all associated transaction lines.`
      )
    ) {
      return;
    }

    const result = await mergeValues(selectedCompanyId, selectedType, mergeTargetId, selectedForMerge);
    if (result) {
      setMergeMode(false);
      setSelectedForMerge([]);
      setMergeTargetId(null);
      refetch();
    }
  };

  const toggleSort = (field: typeof sortBy) => {
    if (sortBy === field) {
      setSortOrder(sortOrder === "asc" ? "desc" : "asc");
    } else {
      setSortBy(field);
      setSortOrder("asc");
    }
  };

  const toggleMergeSelection = (id: string) => {
    setSelectedForMerge((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleCopyFromCompany = async () => {
    if (!copySourceCompanyId || copySourceCompanyId === selectedCompanyId) {
      return;
    }

    const result = await copyValues(selectedCompanyId, copySourceCompanyId, selectedType);
    if (result) {
      setCopyResult(result);
      refetch();
    }
  };

  const handleCloseCopyModal = () => {
    setShowCopyModal(false);
    setCopySourceCompanyId("");
    setCopyResult(null);
  };

  // Get available companies for copy (exclude current company)
  const availableCompanies = companies.filter((c) => c.id !== selectedCompanyId);

  return (
    <div className="max-w-7xl mx-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Dimension Management</h1>
          <p className="text-gray-600 mt-1">
            Manage dimension values for departments, revenue types, and project codes
          </p>
        </div>
        <div className="w-64">
          <label className="block text-sm font-medium text-gray-700 mb-1">Company</label>
          <select
            value={selectedCompanyId}
            onChange={(e) => setSelectedCompanyId(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          >
            {companies.length === 0 ? (
              <option value="">Loading companies...</option>
            ) : (
              companies.map((company) => (
                <option key={company.id} value={company.id}>
                  {company.name}
                </option>
              ))
            )}
          </select>
        </div>
      </div>

      {/* Dimension Type Tabs */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200">
        <div className="border-b border-gray-200">
          <nav className="flex -mb-px">
            {DIMENSION_TYPES.map((type) => (
              <button
                key={type}
                onClick={() => setSelectedType(type)}
                className={`px-6 py-3 text-sm font-medium border-b-2 transition-colors ${
                  selectedType === type
                    ? "border-blue-500 text-blue-600"
                    : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                }`}
              >
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-4 h-4" />
                  {getDimensionLabel(type)}
                </div>
              </button>
            ))}
          </nav>
        </div>

        <div className="p-6 space-y-6">
          {/* Add New Value Section */}
          <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
            <h3 className="text-sm font-semibold text-gray-700 mb-3">Add New Value</h3>
            <div className="flex gap-3">
              <input
                type="text"
                value={newValue}
                onChange={(e) => {
                  setNewValue(e.target.value);
                  setAddError(null);
                }}
                onKeyDown={(e) => e.key === "Enter" && handleAddValue()}
                placeholder={`Enter new ${getDimensionLabel(selectedType).toLowerCase()}...`}
                className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                disabled={creating}
              />
              <button
                onClick={handleAddValue}
                disabled={!newValue.trim() || creating}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                <Plus className="w-4 h-4" />
                Add
              </button>
            </div>
            {addError && (
              <div className="mt-2 flex items-center gap-2 text-sm text-red-600">
                <AlertCircle className="w-4 h-4" />
                {addError}
              </div>
            )}
          </div>

          {/* Search and Controls */}
          <div className="flex items-center gap-4">
            <div className="flex-1 relative">
              <Search className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search dimension values..."
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>

            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={showInactive}
                onChange={(e) => setShowInactive(e.target.checked)}
                className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
              />
              Show Inactive
            </label>

            <button
              onClick={() => setMergeMode(!mergeMode)}
              className={`px-4 py-2 rounded-lg border flex items-center gap-2 transition-colors ${
                mergeMode
                  ? "bg-purple-50 border-purple-300 text-purple-700"
                  : "bg-white border-gray-300 text-gray-700 hover:bg-gray-50"
              }`}
            >
              <GitMerge className="w-4 h-4" />
              {mergeMode ? "Cancel Merge" : "Merge Tool"}
            </button>

            <button
              onClick={() => setShowCopyModal(true)}
              disabled={!selectedCompanyId || availableCompanies.length === 0}
              className="px-4 py-2 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Copy className="w-4 h-4" />
              Copy from Company
            </button>
          </div>

          {/* Merge Mode Instructions */}
          {mergeMode && (
            <div className="bg-purple-50 border border-purple-200 rounded-lg p-4">
              <h4 className="font-semibold text-purple-900 mb-2">Merge Mode Active</h4>
              <p className="text-sm text-purple-700 mb-3">
                Select values to merge (check boxes), then click "Set as Target" on the value you
                want to keep. All transaction lines using the selected values will be updated.
              </p>
              {selectedForMerge.length > 0 && mergeTargetId && (
                <button
                  onClick={handleMerge}
                  disabled={merging}
                  className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50"
                >
                  {merging
                    ? "Merging..."
                    : `Merge ${selectedForMerge.length} value(s) into target`}
                </button>
              )}
            </div>
          )}

          {/* Error/Loading States */}
          {loading && (
            <div className="text-center py-8 text-gray-500">Loading dimension values...</div>
          )}
          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-700">
              <AlertCircle className="w-5 h-5 inline mr-2" />
              Error loading dimension values: {error}
            </div>
          )}

          {/* Active Values Table */}
          {!loading && !error && (
            <>
              <div>
                <h3 className="text-lg font-semibold text-gray-900 mb-3">
                  Active Values ({activeValues.length})
                </h3>
                {activeValues.length === 0 ? (
                  <div className="text-center py-8 text-gray-500 bg-gray-50 rounded-lg border border-gray-200">
                    No active values found. Add one above to get started.
                  </div>
                ) : (
                  <div className="border border-gray-200 rounded-lg overflow-hidden">
                    <table className="w-full">
                      <thead className="bg-gray-50 border-b border-gray-200">
                        <tr>
                          {mergeMode && <th className="w-12 px-4 py-3"></th>}
                          <th
                            className="text-left px-4 py-3 text-sm font-semibold text-gray-700 cursor-pointer hover:bg-gray-100"
                            onClick={() => toggleSort("value")}
                          >
                            <div className="flex items-center gap-2">
                              Value
                              <ArrowUpDown className="w-4 h-4" />
                            </div>
                          </th>
                          <th
                            className="text-left px-4 py-3 text-sm font-semibold text-gray-700 cursor-pointer hover:bg-gray-100"
                            onClick={() => toggleSort("usageCount")}
                          >
                            <div className="flex items-center gap-2">
                              Usage Count
                              <ArrowUpDown className="w-4 h-4" />
                            </div>
                          </th>
                          <th
                            className="text-left px-4 py-3 text-sm font-semibold text-gray-700 cursor-pointer hover:bg-gray-100"
                            onClick={() => toggleSort("createdAt")}
                          >
                            <div className="flex items-center gap-2">
                              Created
                              <ArrowUpDown className="w-4 h-4" />
                            </div>
                          </th>
                          <th className="text-right px-4 py-3 text-sm font-semibold text-gray-700">
                            Actions
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-200">
                        {activeValues.map((value) => (
                          <tr key={value.id} className="hover:bg-gray-50">
                            {mergeMode && (
                              <td className="px-4 py-3">
                                <input
                                  type="checkbox"
                                  checked={selectedForMerge.includes(value.id)}
                                  onChange={() => toggleMergeSelection(value.id)}
                                  className="rounded border-gray-300 text-purple-600 focus:ring-purple-500"
                                />
                              </td>
                            )}
                            <td className="px-4 py-3">
                              {editingId === value.id ? (
                                <div className="flex items-center gap-2">
                                  <input
                                    type="text"
                                    value={editingValue}
                                    onChange={(e) => setEditingValue(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") handleEditValue(value.id);
                                      if (e.key === "Escape") setEditingId(null);
                                    }}
                                    className="px-2 py-1 border border-blue-500 rounded focus:ring-2 focus:ring-blue-500"
                                    autoFocus
                                  />
                                  <button
                                    onClick={() => handleEditValue(value.id)}
                                    className="p-1 text-green-600 hover:bg-green-50 rounded"
                                  >
                                    <Check className="w-4 h-4" />
                                  </button>
                                  <button
                                    onClick={() => setEditingId(null)}
                                    className="p-1 text-red-600 hover:bg-red-50 rounded"
                                  >
                                    <X className="w-4 h-4" />
                                  </button>
                                </div>
                              ) : (
                                <span className="font-medium text-gray-900">{value.value}</span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-gray-600">
                              {value.usageCount > 0 ? (
                                <span className="inline-flex items-center px-2 py-1 rounded-full bg-blue-100 text-blue-700 text-xs font-medium">
                                  {value.usageCount} uses
                                </span>
                              ) : (
                                <span className="text-gray-400 text-sm">Not used</span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-sm text-gray-600">
                              {new Date(value.createdAt).toLocaleDateString()}
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center justify-end gap-2">
                                {mergeMode && (
                                  <button
                                    onClick={() => setMergeTargetId(value.id)}
                                    disabled={selectedForMerge.includes(value.id)}
                                    className={`px-3 py-1 rounded text-sm font-medium ${
                                      mergeTargetId === value.id
                                        ? "bg-purple-600 text-white"
                                        : "bg-purple-100 text-purple-700 hover:bg-purple-200"
                                    } disabled:opacity-50 disabled:cursor-not-allowed`}
                                  >
                                    {mergeTargetId === value.id ? "Target" : "Set as Target"}
                                  </button>
                                )}
                                {!mergeMode && (
                                  <>
                                    <button
                                      onClick={() => {
                                        setEditingId(value.id);
                                        setEditingValue(value.value);
                                      }}
                                      className="p-2 text-blue-600 hover:bg-blue-50 rounded"
                                      title="Edit"
                                    >
                                      <Edit2 className="w-4 h-4" />
                                    </button>
                                    <button
                                      onClick={() => handleDeactivate(value.id)}
                                      disabled={deactivating}
                                      className="p-2 text-red-600 hover:bg-red-50 rounded disabled:opacity-50"
                                      title="Deactivate"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Inactive Values Table */}
              {showInactive && inactiveValues.length > 0 && (
                <div>
                  <h3 className="text-lg font-semibold text-gray-900 mb-3">
                    Inactive Values ({inactiveValues.length})
                  </h3>
                  <div className="border border-gray-200 rounded-lg overflow-hidden bg-gray-50">
                    <table className="w-full">
                      <thead className="bg-gray-100 border-b border-gray-200">
                        <tr>
                          <th className="text-left px-4 py-3 text-sm font-semibold text-gray-700">
                            Value
                          </th>
                          <th className="text-left px-4 py-3 text-sm font-semibold text-gray-700">
                            Usage Count
                          </th>
                          <th className="text-left px-4 py-3 text-sm font-semibold text-gray-700">
                            Created
                          </th>
                          <th className="text-right px-4 py-3 text-sm font-semibold text-gray-700">
                            Actions
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-200">
                        {inactiveValues.map((value) => (
                          <tr key={value.id} className="opacity-60 hover:opacity-100">
                            <td className="px-4 py-3">
                              <span className="font-medium text-gray-600 line-through">
                                {value.value}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-gray-500">{value.usageCount} uses</td>
                            <td className="px-4 py-3 text-sm text-gray-500">
                              {new Date(value.createdAt).toLocaleDateString()}
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center justify-end">
                                <button
                                  onClick={() => handleReactivate(value.id)}
                                  disabled={reactivating}
                                  className="p-2 text-green-600 hover:bg-green-50 rounded disabled:opacity-50"
                                  title="Reactivate"
                                >
                                  <RotateCcw className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Copy from Company Modal */}
      {showCopyModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full mx-4">
            <div className="p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-gray-900">
                  Copy {getDimensionLabel(selectedType)} Values
                </h3>
                <button
                  onClick={handleCloseCopyModal}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {!copyResult ? (
                <>
                  <p className="text-sm text-gray-600 mb-4">
                    Copy all active {getDimensionLabel(selectedType).toLowerCase()} values from
                    another company to{" "}
                    <strong>{companies.find((c) => c.id === selectedCompanyId)?.name}</strong>.
                    Duplicate values will be skipped.
                  </p>

                  <div className="mb-4">
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Source Company
                    </label>
                    <select
                      value={copySourceCompanyId}
                      onChange={(e) => setCopySourceCompanyId(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      disabled={copying}
                    >
                      <option value="">Select a company...</option>
                      {availableCompanies.map((company) => (
                        <option key={company.id} value={company.id}>
                          {company.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex gap-3 justify-end">
                    <button
                      onClick={handleCloseCopyModal}
                      disabled={copying}
                      className="px-4 py-2 text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleCopyFromCompany}
                      disabled={!copySourceCompanyId || copying}
                      className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                    >
                      <Copy className="w-4 h-4" />
                      {copying ? "Copying..." : "Copy Values"}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="mb-4">
                    <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-3">
                      <h4 className="font-semibold text-green-900 mb-2">Copy Completed!</h4>
                      <div className="text-sm text-green-700 space-y-1">
                        <p>
                          <strong>{copyResult.copied}</strong> value(s) copied successfully
                        </p>
                        <p>
                          <strong>{copyResult.skipped}</strong> value(s) skipped (already exist)
                        </p>
                        <p>
                          <strong>{copyResult.total}</strong> total value(s) in source company
                        </p>
                      </div>
                    </div>

                    {copyResult.skippedValues.length > 0 && (
                      <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
                        <h5 className="text-xs font-semibold text-gray-700 mb-2">
                          Skipped Values (already exist):
                        </h5>
                        <div className="text-xs text-gray-600 max-h-32 overflow-y-auto">
                          {copyResult.skippedValues.map((value, idx) => (
                            <div key={idx} className="py-0.5">
                              • {value}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex justify-end">
                    <button
                      onClick={handleCloseCopyModal}
                      className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                    >
                      Close
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DimensionManagement;
