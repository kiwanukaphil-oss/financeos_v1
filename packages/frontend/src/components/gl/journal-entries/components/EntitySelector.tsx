// FILE: packages/frontend/src/components/gl/journal-entries/components/EntitySelector.tsx
// Type-to-search entity selector component

import React, { useState, useRef, useEffect } from "react";
import { ChevronDown, X, Building, ShoppingCart, Users, Briefcase } from "lucide-react";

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
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(0);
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
          {filteredEntities.length === 0 ? (
            <div className="px-3 py-2 text-sm text-gray-500">
              No entities found
            </div>
          ) : (
            filteredEntities.map((entity, index) => (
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
            ))
          )}
        </div>
      )}
    </div>
  );
};
