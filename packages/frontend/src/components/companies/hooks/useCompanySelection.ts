// FILE: packages/frontend/src/components/companies/hooks/useCompanySelection.ts
// Hook for managing company selection and bulk actions

import { useState, useCallback, useMemo } from "react";
import { Company } from "./useCompanies";

export const useCompanySelection = (companies: Company[]) => {
  const [selectedCompanies, setSelectedCompanies] = useState<Set<string>>(
    new Set()
  );

  // Computed properties
  const showBulkActions = useMemo(
    () => selectedCompanies.size > 0,
    [selectedCompanies]
  );

  const selectedCount = useMemo(
    () => selectedCompanies.size,
    [selectedCompanies]
  );

  const isAllSelected = useMemo(() => {
    return companies.length > 0 && selectedCompanies.size === companies.length;
  }, [companies.length, selectedCompanies.size]);

  const isIndeterminate = useMemo(() => {
    return (
      selectedCompanies.size > 0 && selectedCompanies.size < companies.length
    );
  }, [companies.length, selectedCompanies.size]);

  // Selection handlers
  const handleSelectAll = useCallback(() => {
    if (selectedCompanies.size === companies.length) {
      setSelectedCompanies(new Set());
    } else {
      setSelectedCompanies(new Set(companies.map((c) => c.id)));
    }
  }, [companies, selectedCompanies.size]);

  const handleSelectCompany = useCallback(
    (companyId: string) => {
      const newSelected = new Set(selectedCompanies);
      if (newSelected.has(companyId)) {
        newSelected.delete(companyId);
      } else {
        newSelected.add(companyId);
      }
      setSelectedCompanies(newSelected);
    },
    [selectedCompanies]
  );

  const clearSelection = useCallback(() => {
    setSelectedCompanies(new Set());
  }, []);

  const selectCompanies = useCallback((companyIds: string[]) => {
    setSelectedCompanies(new Set(companyIds));
  }, []);

  const isSelected = useCallback(
    (companyId: string) => {
      return selectedCompanies.has(companyId);
    },
    [selectedCompanies]
  );

  const getSelectedCompanies = useCallback(() => {
    return companies.filter((company) => selectedCompanies.has(company.id));
  }, [companies, selectedCompanies]);

  const getSelectedIds = useCallback(() => {
    return Array.from(selectedCompanies);
  }, [selectedCompanies]);

  return {
    // State
    selectedCompanies,

    // Computed
    showBulkActions,
    selectedCount,
    isAllSelected,
    isIndeterminate,

    // Actions
    handleSelectAll,
    handleSelectCompany,
    clearSelection,
    selectCompanies,
    isSelected,
    getSelectedCompanies,
    getSelectedIds,
  };
};
