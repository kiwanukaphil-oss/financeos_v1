// FILE: packages/frontend/src/components/companies/hooks/useCompanyFilters.ts
// Hook for managing company filtering, sorting, and search

import { useState, useMemo, useCallback } from "react";
import { Company } from "./useCompanies";

export type SortField =
  | "name"
  | "companyType"
  | "functionalCurrency"
  | "countryCode"
  | "consolidationStatus"
  | "createdAt";
export type SortDirection = "asc" | "desc";

export interface CompanyFilters {
  type: string;
  currency: string;
  status: string;
  country: string;
  dateRange: string;
}

export interface SortConfig {
  field: SortField;
  direction: SortDirection;
}

const defaultFilters: CompanyFilters = {
  type: "all",
  currency: "all",
  status: "all",
  country: "all",
  dateRange: "all",
};

const defaultSorting: SortConfig = {
  field: "name",
  direction: "asc",
};

export const useCompanyFilters = (companies: Company[]) => {
  const [searchTerm, setSearchTerm] = useState("");
  const [filters, setFilters] = useState<CompanyFilters>(defaultFilters);
  const [sorting, setSorting] = useState<SortConfig>(defaultSorting);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

  // Filtered and sorted companies
  const filteredAndSortedCompanies = useMemo(() => {
    return companies
      .filter((company) => {
        // Text search
        const matchesSearch = company.name
          .toLowerCase()
          .includes(searchTerm.toLowerCase());

        // Advanced filters
        const matchesType =
          filters.type === "all" || company.companyType === filters.type;
        const matchesCurrency =
          filters.currency === "all" ||
          company.functionalCurrency === filters.currency;
        const matchesStatus =
          filters.status === "all" ||
          company.consolidationStatus === filters.status;
        const matchesCountry =
          filters.country === "all" || company.countryCode === filters.country;

        // Date range filter
        let matchesDate = true;
        if (filters.dateRange !== "all") {
          const companyDate = new Date(company.createdAt);
          const now = new Date();
          const daysAgo = filters.dateRange === "30" ? 30 : 90;
          const cutoffDate = new Date(
            now.getTime() - daysAgo * 24 * 60 * 60 * 1000
          );
          matchesDate = companyDate >= cutoffDate;
        }

        return (
          matchesSearch &&
          matchesType &&
          matchesCurrency &&
          matchesStatus &&
          matchesCountry &&
          matchesDate
        );
      })
      .sort((a, b) => {
        const { field, direction } = sorting;
        let aValue: string | number = a[field];
        let bValue: string | number = b[field];

        // Handle date sorting
        if (field === "createdAt") {
          aValue = new Date(aValue as string).getTime();
          bValue = new Date(bValue as string).getTime();
        } else {
          // Handle string sorting
          aValue = (aValue as string).toLowerCase();
          bValue = (bValue as string).toLowerCase();
        }

        if (aValue < bValue) return direction === "asc" ? -1 : 1;
        if (aValue > bValue) return direction === "asc" ? 1 : -1;
        return 0;
      });
  }, [companies, searchTerm, filters, sorting]);

  // Active filters count
  const activeFiltersCount = useMemo(() => {
    return (
      Object.values(filters).filter((f) => f !== "all").length +
      (searchTerm ? 1 : 0)
    );
  }, [filters, searchTerm]);

  // Sorting handler
  const handleSort = useCallback((field: SortField) => {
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
  const updateFilter = useCallback(
    (key: keyof CompanyFilters, value: string) => {
      setFilters((prev) => ({ ...prev, [key]: value }));
    },
    []
  );

  return {
    // State
    searchTerm,
    filters,
    sorting,
    showAdvancedFilters,

    // Computed
    filteredAndSortedCompanies,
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
