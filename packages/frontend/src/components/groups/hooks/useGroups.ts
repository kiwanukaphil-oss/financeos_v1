// FILE: packages/frontend/src/components/groups/hooks/useGroups.ts
// Hook for managing group data and CRUD operations

import { useState, useCallback } from "react";
import { API_URL, getAuthHeaders } from "../../../services/api";

const API_BASE = `${API_URL}/api`;

export interface ConsolidationGroup {
  id: string;
  groupName: string;
  groupCode: string;
  parentCompanyId: string;
  parentCompany?: Company;
  consolidationCurrency: string;
  isActive: boolean;
  createdAt: string;
  memberCount?: number;
}

export interface Company {
  id: string;
  name: string;
  functionalCurrency: string;
  consolidationStatus: string;
  countryCode?: string;
}

export interface GroupFormData {
  groupName: string;
  groupCode: string;
  parentCompanyId: string;
  consolidationCurrency: string;
  selectedSubsidiaries: Array<{
    companyId: string;
    ownershipPercentage: number;
    joiningDate: string;
  }>;
}

export interface GroupRelationship {
  id: string;
  subsidiaryCompany: Company;
  ownershipPercentage: number;
  acquisitionDate: string;
  relationshipStatus: string;
  disposalDate?: string;
  exitType?: string;
  exitNotes?: string;
}

export const useGroups = () => {
  const [groups, setGroups] = useState<ConsolidationGroup[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());
  const [groupRelationships, setGroupRelationships] = useState<
    Record<string, GroupRelationship[]>
  >({});

  const fetchInitialData = useCallback(async () => {
    setLoading(true);
    try {
      await Promise.all([fetchGroups(), fetchCompanies()]);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchGroups = useCallback(async () => {
    try {
      const response = await fetch(
        `${API_BASE}/companies/consolidation-groups`,
        { headers: getAuthHeaders() }
      );
      const data = await response.json();
      if (data.success) {
        setGroups(data.consolidationGroups || []);
      }
    } catch (error) {
      console.error("Error fetching groups:", error);
    }
  }, []);

  const fetchCompanies = useCallback(async () => {
    try {
      const response = await fetch(`${API_BASE}/companies`, { headers: getAuthHeaders() });
      const data = await response.json();
      if (data.success) {
        setCompanies(data.companies || []);
      }
    } catch (error) {
      console.error("Error fetching companies:", error);
    }
  }, []);

  const fetchGroupRelationships = useCallback(
    async (groupId: string) => {
      try {
        const group = groups.find((g) => g.id === groupId);
        if (!group) return;

        const response = await fetch(
          `${API_BASE}/companies/${group.parentCompanyId}/relationships`,
          { headers: getAuthHeaders() }
        );
        if (response.ok) {
          const data = await response.json();
          setGroupRelationships((prev) => ({
            ...prev,
            [groupId]: data.relationships?.asParent || [],
          }));
        }
      } catch (error) {
        console.error("Error fetching group relationships:", error);
        setGroupRelationships((prev) => ({
          ...prev,
          [groupId]: [],
        }));
      }
    },
    [groups]
  );

  const createGroup = useCallback(
    async (formData: GroupFormData) => {
      try {
        // First create the group
        const groupResponse = await fetch(
          `${API_BASE}/companies/consolidation-groups`,
          {
            method: "POST",
            headers: getAuthHeaders(),
            body: JSON.stringify({
              groupName: formData.groupName,
              groupCode: formData.groupCode,
              parentCompanyId: formData.parentCompanyId,
              consolidationCurrency: formData.consolidationCurrency,
            }),
          }
        );

        if (groupResponse.ok) {
          // Then create relationships for each subsidiary
          for (const subsidiary of formData.selectedSubsidiaries) {
            if (subsidiary.companyId) {
              await fetch(
                `${API_BASE}/companies/${formData.parentCompanyId}/subsidiaries`,
                {
                  method: "POST",
                  headers: getAuthHeaders(),
                  body: JSON.stringify({
                    subsidiaryCompanyId: subsidiary.companyId,
                    ownershipPercentage: subsidiary.ownershipPercentage,
                    acquisitionDate: subsidiary.joiningDate,
                  }),
                }
              );
            }
          }

          await fetchGroups();
          return { success: true };
        }
        return { success: false, error: "Failed to create group" };
      } catch (error) {
        console.error("Error creating group:", error);
        return { success: false, error: "Network error" };
      }
    },
    [fetchGroups]
  );

  const addMember = useCallback(
    async (
      groupId: string,
      subsidiaryId: string,
      ownershipPercentage: number,
      acquisitionDate: string
    ) => {
      try {
        const group = groups.find((g) => g.id === groupId);
        if (!group) return { success: false, error: "Group not found" };

        const response = await fetch(
          `${API_BASE}/companies/${group.parentCompanyId}/subsidiaries`,
          {
            method: "POST",
            headers: getAuthHeaders(),
            body: JSON.stringify({
              subsidiaryCompanyId: subsidiaryId,
              ownershipPercentage: ownershipPercentage,
              acquisitionDate: acquisitionDate,
            }),
          }
        );

        if (response.ok) {
          await fetchGroupRelationships(groupId);
          return { success: true };
        }
        return { success: false, error: "Failed to add member" };
      } catch (error) {
        console.error("Error adding member:", error);
        return { success: false, error: "Network error" };
      }
    },
    [groups, fetchGroupRelationships]
  );

  const exitMember = useCallback(
    async (
      relationshipId: string,
      exitDate: string,
      exitType: string,
      exitNotes: string
    ) => {
      try {
        const response = await fetch(
          `${API_BASE}/companies/relationships/${relationshipId}/exit`,
          {
            method: "PUT",
            headers: getAuthHeaders(),
            body: JSON.stringify({
              exitDate,
              exitType,
              exitNotes,
            }),
          }
        );

        if (response.ok) {
          // Refresh all group relationships
          Object.keys(groupRelationships).forEach((groupId) => {
            fetchGroupRelationships(groupId);
          });
          return { success: true };
        }
        return { success: false, error: "Failed to process exit" };
      } catch (error) {
        console.error("Error processing exit:", error);
        return { success: false, error: "Network error" };
      }
    },
    [groupRelationships, fetchGroupRelationships]
  );

  const deleteRelationship = useCallback(
    async (relationshipId: string) => {
      try {
        const response = await fetch(
          `${API_BASE}/companies/relationships/${relationshipId}`,
          {
            method: "DELETE",
            headers: getAuthHeaders(),
          }
        );

        if (response.ok) {
          // Refresh all group relationships
          Object.keys(groupRelationships).forEach((groupId) => {
            fetchGroupRelationships(groupId);
          });
          return { success: true };
        }
        return { success: false, error: "Failed to delete relationship" };
      } catch (error) {
        console.error("Error deleting relationship:", error);
        return { success: false, error: "Network error" };
      }
    },
    [groupRelationships, fetchGroupRelationships]
  );

  const toggleGroupExpansion = useCallback(
    (groupId: string) => {
      const newExpanded = new Set(expandedGroups);
      if (newExpanded.has(groupId)) {
        newExpanded.delete(groupId);
      } else {
        newExpanded.add(groupId);
        // Fetch relationships when expanding
        fetchGroupRelationships(groupId);
      }
      setExpandedGroups(newExpanded);
    },
    [expandedGroups, fetchGroupRelationships]
  );

  return {
    // State
    groups,
    companies,
    loading,
    expandedGroups,
    groupRelationships,

    // Actions
    fetchInitialData,
    fetchGroups,
    fetchCompanies,
    fetchGroupRelationships,
    createGroup,
    addMember,
    exitMember,
    deleteRelationship,
    toggleGroupExpansion,
  };
};
