// FILE: packages/frontend/src/components/common/DimensionSelector.tsx
// Reusable dimension value selector with dropdown and autocomplete

import React, { useState, useRef, useEffect } from "react";
import { ChevronDown, X, Plus, TrendingUp } from "lucide-react";
import {
  useDimensionValues,
  useCreateDimensionValue,
  DimensionType,
  ExpenseFunction,
  CashFlowTag,
  EXPENSE_FUNCTION_OPTIONS,
  CASH_FLOW_TAG_OPTIONS,
} from "../../hooks/useDimensions";

interface DimensionSelectorProps {
  companyId: string;
  dimension: "expenseFunction" | "cashFlowTag" | DimensionType;
  value: string | null | undefined;
  onChange: (value: string | null) => void;
  placeholder?: string;
  disabled?: boolean;
  allowCreate?: boolean; // Allow creating new dimension values inline
}

export const DimensionSelector: React.FC<DimensionSelectorProps> = ({
  companyId,
  dimension,
  value,
  onChange,
  placeholder,
  disabled = false,
  allowCreate = true,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [showCreateOption, setShowCreateOption] = useState(false);
  const [dropdownPosition, setDropdownPosition] = useState<{ top?: number; bottom?: number; left: number; width: number }>({ left: 0, width: 0 });
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // For expense function and cashFlowTag, use hardcoded options
  const isExpenseFunction = dimension === "expenseFunction";
  const isCashFlowTag = dimension === "cashFlowTag";
  const isHardcodedEnum = isExpenseFunction || isCashFlowTag;

  // Fetch dimension values from API (skip for hardcoded enums)
  const {
    values: dimensionValues,
    loading,
    refetch,
  } = useDimensionValues(
    companyId,
    isHardcodedEnum ? "department" : (dimension as DimensionType)
  );

  const { createValue, creating } = useCreateDimensionValue();

  // Get available options based on dimension type
  const getOptions = () => {
    if (isExpenseFunction) {
      return EXPENSE_FUNCTION_OPTIONS.map((opt) => ({
        id: opt.value,
        value: opt.value,
        label: opt.label,
      }));
    }

    if (isCashFlowTag) {
      return CASH_FLOW_TAG_OPTIONS.map((opt) => ({
        id: opt.value,
        value: opt.value,
        label: opt.label,
      }));
    }

    return dimensionValues.map((dv) => ({
      id: dv.id,
      value: dv.value,
      label: dv.value,
      usageCount: dv.usageCount,
    }));
  };

  const options = getOptions();
  const selectedOption = options.find((opt) => opt.value === value);

  // Filter options based on search
  const filteredOptions = options.filter((opt) =>
    opt.label.toLowerCase().includes(searchTerm.toLowerCase())
  );

  // Check if search term is new (doesn't match any existing values)
  useEffect(() => {
    if (!isHardcodedEnum && allowCreate && searchTerm.trim()) {
      const exactMatch = options.find(
        (opt) => opt.value.toLowerCase() === searchTerm.trim().toLowerCase()
      );
      setShowCreateOption(!exactMatch && searchTerm.trim().length > 0);
    } else {
      setShowCreateOption(false);
    }
  }, [searchTerm, options, isHardcodedEnum, allowCreate]);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
        setSearchTerm("");
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Reset highlighted index when search changes
  useEffect(() => {
    setHighlightedIndex(0);
  }, [searchTerm]);

  // Calculate dropdown position when opened
  useEffect(() => {
    const calculatePosition = () => {
      if (isOpen && containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        const viewportHeight = window.innerHeight;
        const spaceBelow = viewportHeight - rect.bottom;
        const spaceAbove = rect.top;
        const dropdownHeight = 240; // max-h-60 = 240px
        const gap = 4; // 4px gap (mt-1 = 0.25rem = 4px)

        // Calculate position
        const position: { top?: number; bottom?: number; left: number; width: number } = {
          left: rect.left,
          width: rect.width,
        };

        // Open upwards if not enough space below and more space above
        if (spaceBelow < dropdownHeight && spaceAbove > spaceBelow) {
          position.bottom = viewportHeight - rect.top + gap;
        } else {
          position.top = rect.bottom + gap;
        }

        setDropdownPosition(position);
      }
    };

    calculatePosition();

    // Update position on scroll or resize
    if (isOpen) {
      window.addEventListener('scroll', calculatePosition, true);
      window.addEventListener('resize', calculatePosition);
      return () => {
        window.removeEventListener('scroll', calculatePosition, true);
        window.removeEventListener('resize', calculatePosition);
      };
    }
  }, [isOpen]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isOpen) {
      if (e.key === "ArrowDown" || e.key === "Enter") {
        setIsOpen(true);
        e.preventDefault();
      }
      return;
    }

    const totalOptions = filteredOptions.length + (showCreateOption ? 1 : 0);

    switch (e.key) {
      case "ArrowDown":
        setHighlightedIndex((prev) => Math.min(prev + 1, totalOptions - 1));
        e.preventDefault();
        break;
      case "ArrowUp":
        setHighlightedIndex((prev) => Math.max(prev - 1, 0));
        e.preventDefault();
        break;
      case "Enter":
        if (showCreateOption && highlightedIndex === filteredOptions.length) {
          handleCreateNew();
        } else if (filteredOptions[highlightedIndex]) {
          handleSelect(filteredOptions[highlightedIndex].value);
        }
        e.preventDefault();
        break;
      case "Escape":
        setSearchTerm("");
        setIsOpen(false);
        e.preventDefault();
        break;
      case "Tab":
        setIsOpen(false);
        break;
    }
  };

  const handleSelect = (selectedValue: string) => {
    onChange(selectedValue);
    setSearchTerm("");
    setIsOpen(false);
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange(null);
    setSearchTerm("");
  };

  const handleCreateNew = async () => {
    if (!searchTerm.trim() || isHardcodedEnum || creating) return;

    const newValue = await createValue(
      companyId,
      dimension as DimensionType,
      searchTerm.trim()
    );

    if (newValue) {
      onChange(newValue.value);
      setSearchTerm("");
      setIsOpen(false);
      refetch(); // Refresh the list
    }
  };

  const getPlaceholder = () => {
    if (placeholder) return placeholder;

    switch (dimension) {
      case "expenseFunction":
        return "Select expense function...";
      case "cashFlowTag":
        return "Select cash flow tag...";
      case "revenueType":
        return "Select revenue type...";
      case "department":
        return "Select department...";
      case "projectCode":
        return "Select project code...";
      default:
        return "Select value...";
    }
  };

  return (
    <div ref={containerRef} className="relative w-full">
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
            placeholder={getPlaceholder()}
            autoFocus
            disabled={loading}
          />
        ) : selectedOption ? (
          <div className="flex items-center flex-1 min-w-0 gap-1">
            <TrendingUp className="w-3 h-3 text-blue-500" />
            <span className="truncate">{selectedOption.label}</span>
          </div>
        ) : (
          <span className="text-gray-400 flex-1">{getPlaceholder()}</span>
        )}

        {selectedOption && !disabled && (
          <button
            onClick={handleClear}
            className="ml-1 p-0.5 text-gray-400 hover:text-gray-600"
            type="button"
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
      {isOpen && !disabled && (
        <div
          ref={dropdownRef}
          className="fixed z-50 bg-white border border-gray-200 rounded-lg shadow-lg max-h-60 overflow-y-auto"
          style={{
            top: dropdownPosition.top,
            bottom: dropdownPosition.bottom,
            left: dropdownPosition.left,
            width: dropdownPosition.width,
          }}
        >
          {loading ? (
            <div className="px-3 py-2 text-sm text-gray-500">Loading...</div>
          ) : filteredOptions.length === 0 && !showCreateOption ? (
            <div className="px-3 py-2 text-sm text-gray-500">
              {searchTerm ? "No matching values found" : "No values available"}
            </div>
          ) : (
            <>
              {/* Existing options */}
              {filteredOptions.map((option, index) => (
                <div
                  key={option.id}
                  onClick={() => handleSelect(option.value)}
                  onMouseEnter={() => setHighlightedIndex(index)}
                  className={`px-3 py-2 cursor-pointer flex items-center justify-between ${
                    index === highlightedIndex ? "bg-blue-50" : "hover:bg-gray-50"
                  } ${option.value === value ? "bg-blue-100" : ""}`}
                >
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    <TrendingUp className="w-3 h-3 text-blue-500 flex-shrink-0" />
                    <span className="text-sm truncate">{option.label}</span>
                  </div>
                  {"usageCount" in option && option.usageCount > 0 && (
                    <span className="text-xs text-gray-400 ml-2">
                      {option.usageCount} uses
                    </span>
                  )}
                </div>
              ))}

              {/* Create new option */}
              {showCreateOption && allowCreate && (
                <div
                  onClick={handleCreateNew}
                  onMouseEnter={() => setHighlightedIndex(filteredOptions.length)}
                  className={`px-3 py-2 cursor-pointer flex items-center gap-2 border-t border-gray-200 ${
                    highlightedIndex === filteredOptions.length
                      ? "bg-green-50"
                      : "hover:bg-gray-50"
                  }`}
                >
                  <Plus className="w-3 h-3 text-green-600" />
                  <span className="text-sm text-green-600 font-medium">
                    Create "{searchTerm.trim()}"
                  </span>
                  {creating && (
                    <span className="text-xs text-gray-500 ml-auto">Creating...</span>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
