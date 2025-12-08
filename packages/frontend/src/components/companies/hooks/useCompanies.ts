// FILE: packages/frontend/src/components/companies/hooks/useCompanies.ts
// Hook for managing company data and CRUD operations

import { useState, useCallback } from "react";
import { API_URL, getAuthHeaders } from "../../../services/api";

const API_BASE = `${API_URL}/api`;

export interface Company {
  id: string;
  name: string;
  currency: string;
  functionalCurrency: string;
  presentationCurrency: string;
  defaultPayrollCurrency: string;
  countryCode: string;
  companyType: string;
  consolidationStatus: string;
  createdAt: string;
  parentCompanies?: number;
  subsidiaryCount?: number;
  ownershipDetails?: string;
  parentCompanyName?: string;
}

export interface CompanyFormData {
  name: string;
  functionalCurrency: string;
  presentationCurrency: string;
  countryCode: string;
  reportingStandard: string;
}

export const useCompanies = () => {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchCompanies = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch(`${API_BASE}/companies`, { headers: getAuthHeaders() });
      const data = await response.json();
      const companies = data.companies || [];

      // Fetch relationship details for each company
      const companiesWithRelationships = await Promise.all(
        companies.map(async (company) => {
          try {
            const relationshipResponse = await fetch(
              `${API_BASE}/companies/${company.id}/relationships`,
              { headers: getAuthHeaders() }
            );

            if (relationshipResponse.ok) {
              const relationshipData = await relationshipResponse.json();

              return {
                ...company,
                subsidiaryCount:
                  relationshipData.relationships?.asParent?.length || 0,
                parentCompanies:
                  relationshipData.relationships?.asSubsidiary?.length || 0,
                parentCompanyName:
                  relationshipData.relationships?.asSubsidiary?.[0]
                    ?.parentCompany?.name,
                ownershipDetails: relationshipData.relationships
                  ?.asSubsidiary?.[0]
                  ? `${relationshipData.relationships.asSubsidiary[0].ownershipPercentage}% owned`
                  : undefined,
              };
            }
          } catch (error) {
            console.error(
              `Error fetching relationships for ${company.name}:`,
              error
            );
          }

          // Return original company if relationship fetch fails
          return company;
        })
      );

      setCompanies(companiesWithRelationships);
    } catch (error) {
      console.error("Error fetching companies:", error);
    } finally {
      setLoading(false);
    }
  }, []);

  const createCompany = useCallback(
    async (formData: CompanyFormData) => {
      try {
        const response = await fetch(`${API_BASE}/companies`, {
          method: "POST",
          headers: getAuthHeaders(),
          body: JSON.stringify(formData),
        });
        if (response.ok) {
          await fetchCompanies();
          return { success: true };
        }
        return { success: false, error: "Failed to create company" };
      } catch (error) {
        console.error("Error creating company:", error);
        return { success: false, error: "Network error" };
      }
    },
    [fetchCompanies]
  );

  const updateCompany = useCallback(
    async (id: string, formData: CompanyFormData) => {
      try {
        const response = await fetch(`${API_BASE}/companies/${id}`, {
          method: "PUT",
          headers: getAuthHeaders(),
          body: JSON.stringify(formData),
        });
        if (response.ok) {
          await fetchCompanies();
          return { success: true };
        }
        return { success: false, error: "Failed to update company" };
      } catch (error) {
        console.error("Error updating company:", error);
        return { success: false, error: "Network error" };
      }
    },
    [fetchCompanies]
  );

  const deleteCompany = useCallback(
    async (id: string) => {
      try {
        const response = await fetch(`${API_BASE}/companies/${id}`, {
          method: "DELETE",
          headers: getAuthHeaders(),
        });
        if (response.ok) {
          await fetchCompanies();
          return { success: true };
        }
        return { success: false, error: "Failed to delete company" };
      } catch (error) {
        console.error("Error deleting company:", error);
        return { success: false, error: "Network error" };
      }
    },
    [fetchCompanies]
  );

  const bulkDeleteCompanies = useCallback(
    async (ids: string[]) => {
      try {
        await Promise.all(
          ids.map((id) =>
            fetch(`${API_BASE}/companies/${id}`, { method: "DELETE", headers: getAuthHeaders() })
          )
        );
        await fetchCompanies();
        return { success: true };
      } catch (error) {
        console.error("Error bulk deleting companies:", error);
        return { success: false, error: "Failed to delete companies" };
      }
    },
    [fetchCompanies]
  );

  return {
    companies,
    loading,
    fetchCompanies,
    createCompany,
    updateCompany,
    deleteCompany,
    bulkDeleteCompanies,
  };
};
