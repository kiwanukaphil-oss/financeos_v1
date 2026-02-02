// FILE: packages/frontend/src/components/gl/journal-entries/components/EntitySelector.tsx
// Type-to-search entity selector component

import React, { useState, useRef, useEffect } from "react";
import { ChevronDown, X, Building, ShoppingCart, Users, Briefcase, Plus } from "lucide-react";

interface Entity {
  id: string;
  entityCode: string;
  entityName: string;
  entityType: string;
}

interface EntitySelectorProps {
  entities: Entity[];
  value: string | undefined;
  onChange: (entityId: string | undefined) => void;
  placeholder?: string;
  disabled?: boolean;
  allowCreate?: boolean;
  companyId?: string;
  onEntityCreated?: () => void;
}

const entityTypeIcons: Record<string, React.ReactNode> = {
  VENDOR: <ShoppingCart className="w-3 h-3" />,
  CUSTOMER: <Users className="w-3 h-3" />,
  EMPLOYEE: <Briefcase className="w-3 h-3" />,
  INTERCOMPANY: <Building className="w-3 h-3" />,
};

const entityTypeColors: Record<string, string> = {
  VENDOR: "text-purple-600",
  CUSTOMER: "text-green-600",
  EMPLOYEE: "text-blue-600",
  INTERCOMPANY: "text-orange-600",
  GOVERNMENT: "text-red-600",
  FINANCIAL: "text-indigo-600",
  OTHER: "text-gray-600",
};

export const EntitySelector: React.FC<EntitySelectorProps> = ({
  entities,
  value,
  onChange,
  placeholder = "Select entity (optional)...",
  disabled = false,
  allowCreate = false,
  companyId,
  onEntityCreated,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createForm, setCreateForm] = useState({
    entityName: "",
    entityCode: "",
    entityType: "VENDOR",
  });
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selectedEntity = entities.find((e) => e.id === value);

  // Filter entities based on search
  const filteredEntities = entities.filter(
    (entity) =>
      entity.entityName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      entity.entityCode.toLowerCase().includes(searchTerm.toLowerCase())
  );

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Reset highlighted index when search changes
  useEffect(() => {
    setHighlightedIndex(0);
  }, [searchTerm]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isOpen) {
      if (e.key === "ArrowDown" || e.key === "Enter") {
        setIsOpen(true);
        e.preventDefault();
      }
      return;
    }

    switch (e.key) {
      case "ArrowDown":
        setHighlightedIndex((prev) =>
          Math.min(prev + 1, filteredEntities.length - 1)
        );
        e.preventDefault();
        break;
      case "ArrowUp":
        setHighlightedIndex((prev) => Math.max(prev - 1, 0));
        e.preventDefault();
        break;
      case "Enter":
        if (filteredEntities[highlightedIndex]) {
          onChange(filteredEntities[highlightedIndex].id);
          setSearchTerm("");
          setIsOpen(false);
        }
        e.preventDefault();
        break;
      case "Escape":
        setSearchTerm("");
        setIsOpen(false);
        e.preventDefault();
        break;
    }
  };

  const handleSelect = (entityId: string) => {
    onChange(entityId);
    setSearchTerm("");
    setIsOpen(false);
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange(undefined);
    setSearchTerm("");
  };

  const handleCreateEntity = async () => {
    if (!companyId || !createForm.entityName || !createForm.entityCode) {
      alert("Please fill in all required fields");
      return;
    }

    setCreating(true);
    try {
      const response = await fetch(`${process.env.REACT_APP_API_URL || "http://localhost:3001"}/api/entities`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...JSON.parse(localStorage.getItem("authHeaders") || "{}"),
        },
        body: JSON.stringify({
          ...createForm,
          companyId,
          status: "ACTIVE",
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to create entity");
      }

      // Close modal and reset form
      setShowCreateModal(false);
      setCreateForm({ entityName: "", entityCode: "", entityType: "VENDOR" });
      setSearchTerm("");
      setIsOpen(false);

      // Refresh entities if callback provided
      if (onEntityCreated) {
        onEntityCreated();
      }

      // Select the newly created entity
      onChange(data.entity.id);
    } catch (err: any) {
      alert(err.message || "Failed to create entity");
    } finally {
      setCreating(false);
    }
  };

  const openCreateModal = () => {
    setCreateForm({
      entityName: searchTerm,
      entityCode: "",
      entityType: "VENDOR",
    });
    setShowCreateModal(true);
    setIsOpen(false);
  };

  const showCreateOption = allowCreate && searchTerm.trim().length > 0 && filteredEntities.length === 0;

  return (
    <div ref={containerRef} className="relative">
      <div
        className={`flex items-center border rounded px-2 py-1 text-sm ${
          disabled
            ? "bg-gray-100 cursor-not-allowed"
            : "bg-white cursor-pointer hover:border-blue-400"
        } ${isOpen ? "ring-2 ring-blue-500 border-blue-500" : "border-gray-300"}`}
        onClick={() => !disabled && setIsOpen(true)}
      >
        {isOpen ? (
          <input
            ref={inputRef}
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            onKeyDown={handleKeyDown}
            className="flex-1 outline-none min-w-0"
            placeholder={placeholder}
            autoFocus
          />
        ) : selectedEntity ? (
          <div className="flex items-center flex-1 min-w-0 gap-1">
            <span className={entityTypeColors[selectedEntity.entityType]}>
              {entityTypeIcons[selectedEntity.entityType] || (
                <Building className="w-3 h-3" />
              )}
            </span>
            <span className="truncate">{selectedEntity.entityName}</span>
          </div>
        ) : (
          <span className="text-gray-400 flex-1">{placeholder}</span>
        )}

        {selectedEntity && !disabled && (
          <button
            onClick={handleClear}
            className="ml-1 p-0.5 text-gray-400 hover:text-gray-600"
          >
            <X className="w-3 h-3" />
          </button>
        )}

        <ChevronDown
          className={`w-4 h-4 text-gray-400 ml-1 transition-transform ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </div>

      {/* Dropdown */}
      {isOpen && (
        <div className="absolute z-50 w-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg max-h-48 overflow-y-auto">
          {filteredEntities.length === 0 && !showCreateOption ? (
            <div className="px-3 py-2 text-sm text-gray-500">
              No entities found
            </div>
          ) : (
            <>
              {filteredEntities.map((entity, index) => (
                <div
                  key={entity.id}
                  onClick={() => handleSelect(entity.id)}
                  onMouseEnter={() => setHighlightedIndex(index)}
                  className={`px-3 py-2 cursor-pointer flex items-center gap-2 ${
                    index === highlightedIndex
                      ? "bg-blue-50"
                      : "hover:bg-gray-50"
                  } ${entity.id === value ? "bg-blue-100" : ""}`}
                >
                  <span className={entityTypeColors[entity.entityType]}>
                    {entityTypeIcons[entity.entityType] || (
                      <Building className="w-3 h-3" />
                    )}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium truncate">
                      {entity.entityName}
                    </div>
                    <div className="text-xs text-gray-500">
                      {entity.entityCode} • {entity.entityType}
                    </div>
                  </div>
                </div>
              ))}
              {showCreateOption && (
                <div
                  onClick={openCreateModal}
                  className="px-3 py-2 cursor-pointer flex items-center gap-2 hover:bg-green-50 border-t border-gray-200"
                >
                  <Plus className="w-4 h-4 text-green-600" />
                  <div className="flex-1">
                    <div className="text-sm font-medium text-green-600">
                      Create new entity "{searchTerm}"
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Create Entity Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black bg-opacity-50">
          <div className="bg-white rounded-lg shadow-xl p-6 max-w-md w-full mx-4">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">
              Create New Entity
            </h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Entity Name *
                </label>
                <input
                  type="text"
                  value={createForm.entityName}
                  onChange={(e) => setCreateForm({ ...createForm, entityName: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  placeholder="e.g., ABC Corporation"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Entity Code *
                </label>
                <input
                  type="text"
                  value={createForm.entityCode}
                  onChange={(e) => setCreateForm({ ...createForm, entityCode: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  placeholder="e.g., ABC001"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Entity Type *
                </label>
                <select
                  value={createForm.entityType}
                  onChange={(e) => setCreateForm({ ...createForm, entityType: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                >
                  <option value="VENDOR">Vendor</option>
                  <option value="CUSTOMER">Customer</option>
                  <option value="EMPLOYEE">Employee</option>
                  <option value="INTERCOMPANY">Intercompany</option>
                  <option value="GOVERNMENT">Government</option>
                  <option value="FINANCIAL">Financial</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <button
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200"
                disabled={creating}
              >
                Cancel
              </button>
              <button
                onClick={handleCreateEntity}
                disabled={creating || !createForm.entityName || !createForm.entityCode}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 flex items-center gap-2"
              >
                {creating ? "Creating..." : "Create Entity"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
