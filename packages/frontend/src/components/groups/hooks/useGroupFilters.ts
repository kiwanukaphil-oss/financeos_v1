// FILE: packages/frontend/src/components/groups/hooks/useGroupFilters.ts
// Hook for managing group filtering, sorting, and search

import { useState, useMemo, useCallback } from "react";
import {
  ConsolidationGroup,
  GroupSortField,
  SortDirection,
  GroupFilters,
} from "../types/group.types";

export interface GroupSortConfig {
  field: GroupSortField;
  direction: SortDirection;
}

const defaultFilters: GroupFilters = {
  status: "all",
  currency: "all",
  parentCompany: "all",
  dateRange: "all",
};

const defaultSorting: GroupSortConfig = {
  field: "groupName",
  direction: "asc",
};

export const useGroupFilters = (groups: ConsolidationGroup[]) => {
  const [searchTerm, setSearchTerm] = useState("");
  const [filters, setFilters] = useState<GroupFilters>(defaultFilters);
  const [sorting, setSorting] = useState<GroupSortConfig>(defaultSorting);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

  // Filtered and sorted groups
  const filteredAndSortedGroups = useMemo(() => {
    return groups
      .filter((group) => {
        // Text search
        const matchesSearch =
          group.groupName.toLowerCase().includes(searchTerm.toLowerCase()) ||
          group.groupCode.toLowerCase().includes(searchTerm.toLowerCase());

        // Advanced filters
        const matchesStatus =
          filters.status === "all" ||
          (filters.status === "active" && group.isActive) ||
          (filters.status === "inactive" && !group.isActive);

        const matchesCurrency =
          filters.currency === "all" ||
          group.consolidationCurrency === filters.currency;

        const matchesParentCompany =
          filters.parentCompany === "all" ||
          group.parentCompany?.name
            .toLowerCase()
            .includes(filters.parentCompany.toLowerCase());

        // Date range filter
        let matchesDate = true;
        if (filters.dateRange !== "all") {
          const groupDate = new Date(group.createdAt);
          const now = new Date();
          const daysAgo = filters.dateRange === "30" ? 30 : 90;
          const cutoffDate = new Date(
            now.getTime() - daysAgo * 24 * 60 * 60 * 1000
          );
          matchesDate = groupDate >= cutoffDate;
        }

        return (
          matchesSearch &&
          matchesStatus &&
          matchesCurrency &&
          matchesParentCompany &&
          matchesDate
        );
      })
      .sort((a, b) => {
        const { field, direction } = sorting;
        let aValue: string | number | boolean = a[field];
        let bValue: string | number | boolean = b[field];

        // Handle date sorting
        if (field === "createdAt") {
          aValue = new Date(aValue as string).getTime();
          bValue = new Date(bValue as string).getTime();
        } else if (field === "isActive") {
          // Boolean sorting - active first when ascending
          aValue = aValue ? 1 : 0;
          bValue = bValue ? 1 : 0;
        } else if (field === "memberCount") {
          // Number sorting
          aValue = (aValue as number) || 0;
          bValue = (bValue as number) || 0;
        } else {
          // String sorting
          aValue = (aValue as string).toLowerCase();
          bValue = (bValue as string).toLowerCase();
        }

        if (aValue < bValue) return direction === "asc" ? -1 : 1;
        if (aValue > bValue) return direction === "asc" ? 1 : -1;
        return 0;
      });
  }, [groups, searchTerm, filters, sorting]);

  // Active filters count
  const activeFiltersCount = useMemo(() => {
    return (
      Object.values(filters).filter((f) => f !== "all").length +
      (searchTerm ? 1 : 0)
    );
  }, [filters, searchTerm]);

  // Sorting handler
  const handleSort = useCallback((field: GroupSortField) => {
    setSorting((prev) => ({
      field,
      direction:
        prev.field === field && prev.direction === "asc" ? "desc" : "asc",
    }));
  }, []);

  // Clear filters
  const clearFilters = useCallback(() => {
    setFilters(defaultFilters);
    setSearchTerm("");
  }, []);

  // Update individual filter
  const updateFilter = useCallback((key: keyof GroupFilters, value: string) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  }, []);

  return {
    // State
    searchTerm,
    filters,
    sorting,
    showAdvancedFilters,

    // Computed
    filteredAndSortedGroups,
    activeFiltersCount,

    // Actions
    setSearchTerm,
    setFilters,
    setSorting,
    setShowAdvancedFilters,
    handleSort,
    clearFilters,
    updateFilter,
  };
};
