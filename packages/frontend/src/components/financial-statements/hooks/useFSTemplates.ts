// FILE: packages/frontend/src/components/financial-statements/hooks/useFSTemplates.ts
// Hook for managing Financial Statement templates

import { useState, useCallback } from 'react';
import {
  FSTemplate,
  FSTemplateCreateInput,
  FSSectionCreateInput,
  FSLineItemCreateInput,
  FSTemplateType,
  FSTemplateScope,
  ValidationResult,
} from '../types/fsTypes';
import { API_URL, getAuthHeaders } from '../../../services/api';

const API_BASE = `${API_URL}/api`;

interface UseTemplatesReturn {
  templates: FSTemplate[];
  currentTemplate: FSTemplate | null;
  loading: boolean;
  error: string | null;
  fetchTemplates: (filters?: TemplateFilters) => Promise<void>;
  fetchTemplate: (id: string) => Promise<FSTemplate | null>;
  createTemplate: (data: FSTemplateCreateInput) => Promise<FSTemplate | null>;
  updateTemplate: (id: string, data: Partial<FSTemplateCreateInput>) => Promise<FSTemplate | null>;
  deleteTemplate: (id: string) => Promise<boolean>;
  cloneTemplate: (id: string, newName: string) => Promise<FSTemplate | null>;
  validateTemplate: (id: string) => Promise<ValidationResult | null>;
  createSection: (data: FSSectionCreateInput) => Promise<boolean>;
  updateSection: (templateId: string, sectionId: string, data: Partial<FSSectionCreateInput>) => Promise<boolean>;
  deleteSection: (templateId: string, sectionId: string) => Promise<boolean>;
  reorderSections: (templateId: string, sectionIds: string[]) => Promise<boolean>;
  createLineItem: (sectionId: string, data: FSLineItemCreateInput, insertAfterLineItemId?: string) => Promise<boolean>;
  updateLineItem: (lineItemId: string, data: Partial<FSLineItemCreateInput>) => Promise<boolean>;
  deleteLineItem: (lineItemId: string) => Promise<boolean>;
  reorderLineItems: (sectionId: string, lineItemIds: string[]) => Promise<boolean>;
  createAccountMapping: (lineItemId: string, mapping: AccountMappingInput) => Promise<boolean>;
  deleteAccountMapping: (mappingId: string) => Promise<boolean>;
  getUnmappedAccounts: (templateId: string, options?: { excludeEliminated?: boolean }) => Promise<UnmappedAccount[]>;
  setCurrentTemplate: (template: FSTemplate | null) => void;
  clearError: () => void;
}

interface TemplateFilters {
  templateType?: FSTemplateType;
  scope?: FSTemplateScope;
  companyId?: string;
  consolidationGroupId?: string;
  isActive?: boolean;
}

interface AccountMappingInput {
  accountId?: string;
  consolidatedAccountId?: string;
  accountCodePattern?: string;
  aggregationWeight?: number;
}

interface UnmappedAccount {
  id: string;
  accountCode: string;
  accountName: string;
  accountType: string;
  normalBalance?: string;
  eliminateIntercompany?: boolean;
  isIntercompany?: boolean;
  parentOnlyAccount?: boolean;
}

export function useFSTemplates(): UseTemplatesReturn {
  const [templates, setTemplates] = useState<FSTemplate[]>([]);
  const [currentTemplate, setCurrentTemplate] = useState<FSTemplate | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clearError = useCallback(() => setError(null), []);

  const fetchTemplates = useCallback(async (filters?: TemplateFilters) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (filters?.templateType) params.append('templateType', filters.templateType);
      if (filters?.scope) params.append('scope', filters.scope);
      if (filters?.companyId) params.append('companyId', filters.companyId);
      if (filters?.consolidationGroupId) params.append('consolidationGroupId', filters.consolidationGroupId);
      if (filters?.isActive !== undefined) params.append('isActive', String(filters.isActive));

      const url = `${API_BASE}/fs-templates${params.toString() ? `?${params}` : ''}`;
      const response = await fetch(url, {
        headers: getAuthHeaders(),
      });
      const data = await response.json();

      if (data.success) {
        setTemplates(data.templates);
      } else {
        setError(data.message || 'Failed to fetch templates');
      }
    } catch (err) {
      setError('Network error fetching templates');
      console.error('Error fetching templates:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchTemplate = useCallback(async (id: string): Promise<FSTemplate | null> => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`${API_BASE}/fs-templates/${id}`, {
        headers: getAuthHeaders(),
      });
      const data = await response.json();

      if (data.success) {
        setCurrentTemplate(data.template);
        return data.template;
      } else {
        setError(data.message || 'Failed to fetch template');
        return null;
      }
    } catch (err) {
      setError('Network error fetching template');
      console.error('Error fetching template:', err);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const createTemplate = useCallback(async (data: FSTemplateCreateInput): Promise<FSTemplate | null> => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`${API_BASE}/fs-templates`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(data),
      });
      const result = await response.json();

      if (result.success) {
        setTemplates(prev => [...prev, result.template]);
        return result.template;
      } else {
        setError(result.message || 'Failed to create template');
        return null;
      }
    } catch (err) {
      setError('Network error creating template');
      console.error('Error creating template:', err);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const updateTemplate = useCallback(async (id: string, data: Partial<FSTemplateCreateInput>): Promise<FSTemplate | null> => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`${API_BASE}/fs-templates/${id}`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify(data),
      });
      const result = await response.json();

      if (result.success) {
        setTemplates(prev => prev.map(t => t.id === id ? result.template : t));
        if (currentTemplate?.id === id) {
          setCurrentTemplate(result.template);
        }
        return result.template;
      } else {
        setError(result.message || 'Failed to update template');
        return null;
      }
    } catch (err) {
      setError('Network error updating template');
      console.error('Error updating template:', err);
      return null;
    } finally {
      setLoading(false);
    }
  }, [currentTemplate]);

  const deleteTemplate = useCallback(async (id: string): Promise<boolean> => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`${API_BASE}/fs-templates/${id}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });
      const result = await response.json();

      if (result.success) {
        setTemplates(prev => prev.filter(t => t.id !== id));
        if (currentTemplate?.id === id) {
          setCurrentTemplate(null);
        }
        return true;
      } else {
        setError(result.message || 'Failed to delete template');
        return false;
      }
    } catch (err) {
      setError('Network error deleting template');
      console.error('Error deleting template:', err);
      return false;
    } finally {
      setLoading(false);
    }
  }, [currentTemplate]);

  const cloneTemplate = useCallback(async (id: string, newName: string): Promise<FSTemplate | null> => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`${API_BASE}/fs-templates/${id}/clone`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ newName }),
      });
      const result = await response.json();

      if (result.success) {
        setTemplates(prev => [...prev, result.template]);
        return result.template;
      } else {
        setError(result.message || 'Failed to clone template');
        return null;
      }
    } catch (err) {
      setError('Network error cloning template');
      console.error('Error cloning template:', err);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const validateTemplate = useCallback(async (id: string): Promise<ValidationResult | null> => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`${API_BASE}/fs-templates/${id}/validate`, {
        method: 'POST',
        headers: getAuthHeaders(),
      });
      const result = await response.json();

      if (result.success) {
        return result.validation;
      } else {
        setError(result.message || 'Failed to validate template');
        return null;
      }
    } catch (err) {
      setError('Network error validating template');
      console.error('Error validating template:', err);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  // Section operations
  const createSection = useCallback(async (data: FSSectionCreateInput): Promise<boolean> => {
    setError(null);
    try {
      const response = await fetch(`${API_BASE}/fs-templates/${data.templateId}/sections`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(data),
      });
      const result = await response.json();

      if (result.success) {
        // Refresh the current template
        if (currentTemplate?.id === data.templateId) {
          await fetchTemplate(data.templateId);
        }
        return true;
      } else {
        setError(result.message || 'Failed to create section');
        return false;
      }
    } catch (err) {
      setError('Network error creating section');
      console.error('Error creating section:', err);
      return false;
    }
  }, [currentTemplate, fetchTemplate]);

  const updateSection = useCallback(async (templateId: string, sectionId: string, data: Partial<FSSectionCreateInput>): Promise<boolean> => {
    setError(null);
    try {
      const response = await fetch(`${API_BASE}/fs-templates/${templateId}/sections/${sectionId}`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify(data),
      });
      const result = await response.json();

      if (result.success) {
        if (currentTemplate?.id === templateId) {
          await fetchTemplate(templateId);
        }
        return true;
      } else {
        setError(result.message || 'Failed to update section');
        return false;
      }
    } catch (err) {
      setError('Network error updating section');
      console.error('Error updating section:', err);
      return false;
    }
  }, [currentTemplate, fetchTemplate]);

  const deleteSection = useCallback(async (templateId: string, sectionId: string): Promise<boolean> => {
    setError(null);
    try {
      const response = await fetch(`${API_BASE}/fs-templates/${templateId}/sections/${sectionId}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });
      const result = await response.json();

      if (result.success) {
        if (currentTemplate?.id === templateId) {
          await fetchTemplate(templateId);
        }
        return true;
      } else {
        setError(result.message || 'Failed to delete section');
        return false;
      }
    } catch (err) {
      setError('Network error deleting section');
      console.error('Error deleting section:', err);
      return false;
    }
  }, [currentTemplate, fetchTemplate]);

  const reorderSections = useCallback(async (templateId: string, sectionIds: string[]): Promise<boolean> => {
    setError(null);
    try {
      const response = await fetch(`${API_BASE}/fs-templates/${templateId}/sections/reorder`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({ sectionIds }),
      });
      const result = await response.json();

      if (result.success) {
        if (currentTemplate?.id === templateId) {
          await fetchTemplate(templateId);
        }
        return true;
      } else {
        setError(result.message || 'Failed to reorder sections');
        return false;
      }
    } catch (err) {
      setError('Network error reordering sections');
      console.error('Error reordering sections:', err);
      return false;
    }
  }, [currentTemplate, fetchTemplate]);

  // Line item operations
  const createLineItem = useCallback(async (
    sectionId: string,
    data: FSLineItemCreateInput,
    insertAfterLineItemId?: string
  ): Promise<boolean> => {
    setError(null);
    try {
      const response = await fetch(`${API_BASE}/fs-templates/sections/${sectionId}/line-items`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ ...data, sectionId, insertAfterLineItemId }),
      });
      const result = await response.json();

      if (result.success) {
        if (currentTemplate) {
          await fetchTemplate(currentTemplate.id);
        }
        return true;
      } else {
        setError(result.message || 'Failed to create line item');
        return false;
      }
    } catch (err) {
      setError('Network error creating line item');
      console.error('Error creating line item:', err);
      return false;
    }
  }, [currentTemplate, fetchTemplate]);

  const updateLineItem = useCallback(async (lineItemId: string, data: Partial<FSLineItemCreateInput>): Promise<boolean> => {
    setError(null);
    try {
      const response = await fetch(`${API_BASE}/fs-templates/line-items/${lineItemId}`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify(data),
      });
      const result = await response.json();

      if (result.success) {
        if (currentTemplate) {
          await fetchTemplate(currentTemplate.id);
        }
        return true;
      } else {
        setError(result.message || 'Failed to update line item');
        return false;
      }
    } catch (err) {
      setError('Network error updating line item');
      console.error('Error updating line item:', err);
      return false;
    }
  }, [currentTemplate, fetchTemplate]);

  const deleteLineItem = useCallback(async (lineItemId: string): Promise<boolean> => {
    setError(null);
    try {
      const response = await fetch(`${API_BASE}/fs-templates/line-items/${lineItemId}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });
      const result = await response.json();

      if (result.success) {
        if (currentTemplate) {
          await fetchTemplate(currentTemplate.id);
        }
        return true;
      } else {
        setError(result.message || 'Failed to delete line item');
        return false;
      }
    } catch (err) {
      setError('Network error deleting line item');
      console.error('Error deleting line item:', err);
      return false;
    }
  }, [currentTemplate, fetchTemplate]);

  const reorderLineItems = useCallback(async (sectionId: string, lineItemIds: string[]): Promise<boolean> => {
    setError(null);
    try {
      const response = await fetch(`${API_BASE}/fs-templates/sections/${sectionId}/line-items/reorder`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({ lineItemIds }),
      });
      const result = await response.json();

      if (result.success) {
        if (currentTemplate) {
          await fetchTemplate(currentTemplate.id);
        }
        return true;
      } else {
        setError(result.message || 'Failed to reorder line items');
        return false;
      }
    } catch (err) {
      setError('Network error reordering line items');
      console.error('Error reordering line items:', err);
      return false;
    }
  }, [currentTemplate, fetchTemplate]);

  // Account mapping operations
  const createAccountMapping = useCallback(async (lineItemId: string, mapping: AccountMappingInput): Promise<boolean> => {
    setError(null);
    try {
      const response = await fetch(`${API_BASE}/fs-templates/line-items/${lineItemId}/mappings`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(mapping),
      });
      const result = await response.json();

      if (result.success) {
        if (currentTemplate) {
          await fetchTemplate(currentTemplate.id);
        }
        return true;
      } else {
        setError(result.message || 'Failed to create account mapping');
        return false;
      }
    } catch (err) {
      setError('Network error creating account mapping');
      console.error('Error creating account mapping:', err);
      return false;
    }
  }, [currentTemplate, fetchTemplate]);

  const deleteAccountMapping = useCallback(async (mappingId: string): Promise<boolean> => {
    setError(null);
    try {
      const response = await fetch(`${API_BASE}/fs-templates/account-mappings/${mappingId}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });
      const result = await response.json();

      if (result.success) {
        if (currentTemplate) {
          await fetchTemplate(currentTemplate.id);
        }
        return true;
      } else {
        setError(result.message || 'Failed to delete account mapping');
        return false;
      }
    } catch (err) {
      setError('Network error deleting account mapping');
      console.error('Error deleting account mapping:', err);
      return false;
    }
  }, [currentTemplate, fetchTemplate]);

  const getUnmappedAccounts = useCallback(async (
    templateId: string,
    options: { excludeEliminated?: boolean } = {}
  ): Promise<UnmappedAccount[]> => {
    setError(null);
    try {
      const { excludeEliminated = false } = options;
      const queryParams = excludeEliminated ? '?excludeEliminated=true' : '';
      const response = await fetch(`${API_BASE}/fs-templates/${templateId}/unmapped-accounts${queryParams}`, {
        headers: getAuthHeaders(),
      });
      const result = await response.json();

      if (result.success) {
        return result.unmappedAccounts;
      } else {
        setError(result.message || 'Failed to fetch unmapped accounts');
        return [];
      }
    } catch (err) {
      setError('Network error fetching unmapped accounts');
      console.error('Error fetching unmapped accounts:', err);
      return [];
    }
  }, []);

  return {
    templates,
    currentTemplate,
    loading,
    error,
    fetchTemplates,
    fetchTemplate,
    createTemplate,
    updateTemplate,
    deleteTemplate,
    cloneTemplate,
    validateTemplate,
    createSection,
    updateSection,
    deleteSection,
    reorderSections,
    createLineItem,
    updateLineItem,
    deleteLineItem,
    reorderLineItems,
    createAccountMapping,
    deleteAccountMapping,
    getUnmappedAccounts,
    setCurrentTemplate,
    clearError,
  };
}
