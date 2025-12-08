// FILE: packages/frontend/src/components/entities/hooks/useEntities.ts
// Hook for managing entity data and CRUD operations

import { useState, useCallback } from "react";
import {
  Entity,
  EntityFormData,
  EntityContact,
  EntityAlias,
  EntityMappingRule,
} from "../types/entity.types";
import { API_URL, getAuthHeaders } from "../../../services/api";

const API_BASE = `${API_URL}/api`;

export const useEntities = (companyId: string | null) => {
  const [entities, setEntities] = useState<Entity[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchEntities = useCallback(
    async (options?: {
      entityType?: string;
      status?: string;
      search?: string;
      includeInactive?: boolean;
    }) => {
      if (!companyId) return;

      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({
          companyId,
          ...(options?.entityType && { entityType: options.entityType }),
          ...(options?.status && { status: options.status }),
          ...(options?.search && { search: options.search }),
          ...(options?.includeInactive && { includeInactive: "true" }),
        });

        const response = await fetch(`${API_BASE}/entities?${params}`, {
          headers: getAuthHeaders(),
        });
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Failed to fetch entities");
        }

        setEntities(data.entities || []);
      } catch (err: any) {
        console.error("Error fetching entities:", err);
        setError(err.message);
      } finally {
        setLoading(false);
      }
    },
    [companyId]
  );

  const createEntity = useCallback(
    async (formData: EntityFormData): Promise<Entity | null> => {
      if (!companyId) return null;

      try {
        const response = await fetch(`${API_BASE}/entities`, {
          method: "POST",
          headers: getAuthHeaders(),
          body: JSON.stringify({
            ...formData,
            companyId,
          }),
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Failed to create entity");
        }

        // Refresh the list
        await fetchEntities();
        return data.entity;
      } catch (err: any) {
        console.error("Error creating entity:", err);
        throw err;
      }
    },
    [companyId, fetchEntities]
  );

  const updateEntity = useCallback(
    async (entityId: string, formData: Partial<EntityFormData>): Promise<Entity | null> => {
      try {
        const response = await fetch(`${API_BASE}/entities/${entityId}`, {
          method: "PUT",
          headers: getAuthHeaders(),
          body: JSON.stringify(formData),
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Failed to update entity");
        }

        // Refresh the list
        await fetchEntities();
        return data.entity;
      } catch (err: any) {
        console.error("Error updating entity:", err);
        throw err;
      }
    },
    [fetchEntities]
  );

  const deleteEntity = useCallback(
    async (entityId: string, permanent: boolean = false): Promise<void> => {
      try {
        const params = permanent ? "?permanent=true" : "";
        const response = await fetch(`${API_BASE}/entities/${entityId}${params}`, {
          method: "DELETE",
          headers: getAuthHeaders(),
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Failed to delete entity");
        }

        // Refresh the list
        await fetchEntities();
      } catch (err: any) {
        console.error("Error deleting entity:", err);
        throw err;
      }
    },
    [fetchEntities]
  );

  const getEntity = useCallback(async (entityId: string): Promise<Entity | null> => {
    try {
      const response = await fetch(`${API_BASE}/entities/${entityId}`, {
        headers: getAuthHeaders(),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to fetch entity");
      }

      return data.entity;
    } catch (err: any) {
      console.error("Error fetching entity:", err);
      throw err;
    }
  }, []);

  // Entity Contacts
  const addContact = useCallback(
    async (entityId: string, contact: Partial<EntityContact>): Promise<EntityContact | null> => {
      try {
        const response = await fetch(`${API_BASE}/entities/${entityId}/contacts`, {
          method: "POST",
          headers: getAuthHeaders(),
          body: JSON.stringify(contact),
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Failed to add contact");
        }

        return data.contact;
      } catch (err: any) {
        console.error("Error adding contact:", err);
        throw err;
      }
    },
    []
  );

  const deleteContact = useCallback(
    async (entityId: string, contactId: string): Promise<void> => {
      try {
        const response = await fetch(
          `${API_BASE}/entities/${entityId}/contacts/${contactId}`,
          {
            method: "DELETE",
            headers: getAuthHeaders(),
          }
        );

        if (!response.ok) {
          const data = await response.json();
          throw new Error(data.error || "Failed to delete contact");
        }
      } catch (err: any) {
        console.error("Error deleting contact:", err);
        throw err;
      }
    },
    []
  );

  // Entity Aliases
  const addAlias = useCallback(
    async (
      entityId: string,
      alias: { aliasType: string; aliasValue: string; source?: string }
    ): Promise<EntityAlias | null> => {
      try {
        const response = await fetch(`${API_BASE}/entities/${entityId}/aliases`, {
          method: "POST",
          headers: getAuthHeaders(),
          body: JSON.stringify(alias),
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Failed to add alias");
        }

        return data.alias;
      } catch (err: any) {
        console.error("Error adding alias:", err);
        throw err;
      }
    },
    []
  );

  const deleteAlias = useCallback(
    async (entityId: string, aliasId: string): Promise<void> => {
      try {
        const response = await fetch(
          `${API_BASE}/entities/${entityId}/aliases/${aliasId}`,
          {
            method: "DELETE",
            headers: getAuthHeaders(),
          }
        );

        if (!response.ok) {
          const data = await response.json();
          throw new Error(data.error || "Failed to delete alias");
        }
      } catch (err: any) {
        console.error("Error deleting alias:", err);
        throw err;
      }
    },
    []
  );

  return {
    entities,
    loading,
    error,
    fetchEntities,
    createEntity,
    updateEntity,
    deleteEntity,
    getEntity,
    addContact,
    deleteContact,
    addAlias,
    deleteAlias,
  };
};

// Hook for entity statistics
export const useEntityStats = (companyId: string | null) => {
  const [stats, setStats] = useState<{
    totalEntities: number;
    byType: Record<string, number>;
    byStatus: Record<string, number>;
    withTransactions: number;
    recentlyCreated: number;
  } | null>(null);
  const [loading, setLoading] = useState(false);

  const fetchStats = useCallback(async () => {
    if (!companyId) return;

    setLoading(true);
    try {
      const response = await fetch(`${API_BASE}/entities/stats?companyId=${companyId}`, {
        headers: getAuthHeaders(),
      });
      const data = await response.json();

      if (response.ok) {
        setStats(data.stats);
      }
    } catch (err) {
      console.error("Error fetching entity stats:", err);
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  return { stats, loading, fetchStats };
};

// Hook for mapping rules
export const useMappingRules = (companyId: string | null) => {
  const [rules, setRules] = useState<EntityMappingRule[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchRules = useCallback(
    async (entityId?: string) => {
      if (!companyId) return;

      setLoading(true);
      try {
        const params = new URLSearchParams({ companyId });
        if (entityId) params.append("entityId", entityId);

        const response = await fetch(`${API_BASE}/entities/mapping-rules?${params}`, {
          headers: getAuthHeaders(),
        });
        const data = await response.json();

        if (response.ok) {
          setRules(data.rules || []);
        }
      } catch (err) {
        console.error("Error fetching mapping rules:", err);
      } finally {
        setLoading(false);
      }
    },
    [companyId]
  );

  const createRule = useCallback(
    async (rule: Partial<EntityMappingRule>): Promise<EntityMappingRule | null> => {
      if (!companyId) return null;

      try {
        const response = await fetch(`${API_BASE}/entities/mapping-rules`, {
          method: "POST",
          headers: getAuthHeaders(),
          body: JSON.stringify({ ...rule, companyId }),
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Failed to create mapping rule");
        }

        await fetchRules();
        return data.rule;
      } catch (err: any) {
        console.error("Error creating mapping rule:", err);
        throw err;
      }
    },
    [companyId, fetchRules]
  );

  const deleteRule = useCallback(
    async (ruleId: string): Promise<void> => {
      try {
        const response = await fetch(`${API_BASE}/entities/mapping-rules/${ruleId}`, {
          method: "DELETE",
          headers: getAuthHeaders(),
        });

        if (!response.ok) {
          const data = await response.json();
          throw new Error(data.error || "Failed to delete mapping rule");
        }

        await fetchRules();
      } catch (err: any) {
        console.error("Error deleting mapping rule:", err);
        throw err;
      }
    },
    [fetchRules]
  );

  return { rules, loading, fetchRules, createRule, deleteRule };
};
