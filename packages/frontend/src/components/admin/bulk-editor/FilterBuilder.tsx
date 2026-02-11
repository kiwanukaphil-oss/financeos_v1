// FILE: packages/frontend/src/components/admin/bulk-editor/FilterBuilder.tsx
// Dynamic filter builder for flexible data querying

import React, { useState } from "react";
import { Plus, Trash2, X } from "lucide-react";

export type FilterOperator =
  | "equals"
  | "not_equals"
  | "contains"
  | "not_contains"
  | "starts_with"
  | "ends_with"
  | "greater_than"
  | "less_than"
  | "greater_or_equal"
  | "less_or_equal"
  | "between"
  | "is_blank"
  | "is_not_blank"
  | "in_list";

export interface FilterCondition {
  id: string;
  field: string;
  operator: FilterOperator;
  value: string;
  value2?: string; // For "between" operator
}

export interface FieldDefinition {
  key: string;
  label: string;
  type: "text" | "number" | "date" | "select";
  options?: { value: string; label: string }[];
}

interface FilterBuilderProps {
  filters: FilterCondition[];
  onFiltersChange: (filters: FilterCondition[]) => void;
  fields: FieldDefinition[];
  onSearch: () => void;
}

const operatorOptions: { value: FilterOperator; label: string; requiresValue: boolean; requiresSecondValue: boolean }[] = [
  { value: "contains", label: "Contains", requiresValue: true, requiresSecondValue: false },
  { value: "not_contains", label: "Does not contain", requiresValue: true, requiresSecondValue: false },
  { value: "equals", label: "Equals", requiresValue: true, requiresSecondValue: false },
  { value: "not_equals", label: "Does not equal", requiresValue: true, requiresSecondValue: false },
  { value: "starts_with", label: "Starts with", requiresValue: true, requiresSecondValue: false },
  { value: "ends_with", label: "Ends with", requiresValue: true, requiresSecondValue: false },
  { value: "greater_than", label: "Greater than", requiresValue: true, requiresSecondValue: false },
  { value: "less_than", label: "Less than", requiresValue: true, requiresSecondValue: false },
  { value: "greater_or_equal", label: "Greater or equal", requiresValue: true, requiresSecondValue: false },
  { value: "less_or_equal", label: "Less or equal", requiresValue: true, requiresSecondValue: false },
  { value: "between", label: "Between", requiresValue: true, requiresSecondValue: true },
  { value: "is_blank", label: "Is blank", requiresValue: false, requiresSecondValue: false },
  { value: "is_not_blank", label: "Is not blank", requiresValue: false, requiresSecondValue: false },
];

const getOperatorsForField = (fieldType: string): typeof operatorOptions => {
  if (fieldType === "number" || fieldType === "date") {
    return operatorOptions;
  }
  // Text fields - exclude numeric operators
  return operatorOptions.filter(
    (op) => !["greater_than", "less_than", "greater_or_equal", "less_or_equal", "between"].includes(op.value)
  );
};

export const FilterBuilder: React.FC<FilterBuilderProps> = ({
  filters,
  onFiltersChange,
  fields,
  onSearch,
}) => {
  const generateId = () => Math.random().toString(36).substring(2, 9);

  const addFilter = () => {
    const newFilter: FilterCondition = {
      id: generateId(),
      field: fields[0]?.key || "",
      operator: "contains",
      value: "",
    };
    onFiltersChange([...filters, newFilter]);
  };

  const removeFilter = (id: string) => {
    onFiltersChange(filters.filter((f) => f.id !== id));
  };

  const updateFilter = (id: string, updates: Partial<FilterCondition>) => {
    onFiltersChange(
      filters.map((f) => {
        if (f.id !== id) return f;
        const merged = { ...f, ...updates };
        // Auto-set sensible default operator when field type changes
        if (updates.field) {
          const newFieldDef = fields.find((fd) => fd.key === updates.field);
          const currentOps = getOperatorsForField(newFieldDef?.type || "text");
          const isCurrentOpValid = currentOps.some((op) => op.value === merged.operator);
          if (!isCurrentOpValid || (newFieldDef?.type === "date" && merged.operator === "contains")) {
            merged.operator = newFieldDef?.type === "date" ? "between" : "contains";
            merged.value = "";
            merged.value2 = undefined;
          }
        }
        return merged;
      })
    );
  };

  const clearAllFilters = () => {
    onFiltersChange([]);
  };

  const getFieldDefinition = (fieldKey: string): FieldDefinition | undefined => {
    return fields.find((f) => f.key === fieldKey);
  };

  const getOperatorConfig = (operator: FilterOperator) => {
    return operatorOptions.find((o) => o.value === operator);
  };

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-4">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-gray-700">Filter Conditions</h3>
        <div className="flex items-center gap-2">
          {filters.length > 0 && (
            <button
              onClick={clearAllFilters}
              className="flex items-center gap-1 px-2 py-1 text-xs text-gray-600 hover:text-red-600"
            >
              <X className="w-3 h-3" />
              Clear All
            </button>
          )}
          <button
            onClick={addFilter}
            className="flex items-center gap-1 px-3 py-1.5 text-sm bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100"
          >
            <Plus className="w-4 h-4" />
            Add Filter
          </button>
        </div>
      </div>

      {filters.length === 0 ? (
        <div className="text-center py-6 text-gray-500 text-sm">
          No filters applied. Click "Add Filter" to start filtering data.
        </div>
      ) : (
        <div className="space-y-3">
          {filters.map((filter, index) => {
            const fieldDef = getFieldDefinition(filter.field);
            const availableOperators = getOperatorsForField(fieldDef?.type || "text");
            const operatorConfig = getOperatorConfig(filter.operator);

            return (
              <div
                key={filter.id}
                className="flex items-center gap-2 p-3 bg-gray-50 rounded-lg"
              >
                {index > 0 && (
                  <span className="text-xs font-medium text-gray-500 w-10">AND</span>
                )}
                {index === 0 && <span className="w-10" />}

                {/* Field selector */}
                <select
                  value={filter.field}
                  onChange={(e) => updateFilter(filter.id, { field: e.target.value })}
                  className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 min-w-[150px]"
                >
                  {fields.map((field) => (
                    <option key={field.key} value={field.key}>
                      {field.label}
                    </option>
                  ))}
                </select>

                {/* Operator selector */}
                <select
                  value={filter.operator}
                  onChange={(e) =>
                    updateFilter(filter.id, { operator: e.target.value as FilterOperator })
                  }
                  className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 min-w-[140px]"
                >
                  {availableOperators.map((op) => (
                    <option key={op.value} value={op.value}>
                      {op.label}
                    </option>
                  ))}
                </select>

                {/* Value input */}
                {operatorConfig?.requiresValue && (
                  <>
                    {fieldDef?.type === "select" && fieldDef.options ? (
                      <select
                        value={filter.value}
                        onChange={(e) => updateFilter(filter.id, { value: e.target.value })}
                        className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 min-w-[150px]"
                      >
                        <option value="">Select...</option>
                        {fieldDef.options.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type={fieldDef?.type === "number" ? "number" : fieldDef?.type === "date" ? "date" : "text"}
                        value={filter.value}
                        onChange={(e) => updateFilter(filter.id, { value: e.target.value })}
                        placeholder="Enter value..."
                        className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 min-w-[150px]"
                      />
                    )}

                    {/* Second value for "between" */}
                    {operatorConfig?.requiresSecondValue && (
                      <>
                        <span className="text-sm text-gray-500">and</span>
                        <input
                          type={fieldDef?.type === "number" ? "number" : fieldDef?.type === "date" ? "date" : "text"}
                          value={filter.value2 || ""}
                          onChange={(e) => updateFilter(filter.id, { value2: e.target.value })}
                          placeholder="End value..."
                          className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 min-w-[120px]"
                        />
                      </>
                    )}
                  </>
                )}

                {/* Remove button */}
                <button
                  onClick={() => removeFilter(filter.id)}
                  className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Search button */}
      <div className="mt-4 flex justify-end">
        <button
          onClick={onSearch}
          className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium"
        >
          Apply Filters & Search
        </button>
      </div>
    </div>
  );
};
