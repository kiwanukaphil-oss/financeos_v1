/**
 * Deduction Management Hooks
 *
 * React Query hooks for managing deduction templates and employee deductions
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys, invalidateDeductionQueries } from '../lib/queryClient';
import { API_URL, getAuthHeaders } from '../services/api';

// Types
export interface DeductionTemplate {
  id: string;
  companyId: string;
  deductionCode: string;
  deductionName: string;
  description?: string;
  defaultAmount?: number;
  defaultRate?: number;
  calculationType: 'fixed' | 'percentage';
  glAccountCode?: string;
  glAccountName?: string;
  isActive: boolean;
  createdAt: string;
}

/**
 * Fetch deduction templates for a company
 */
export const useDeductionTemplates = (companyId: string) => {
  return useQuery({
    queryKey: queryKeys.deductions.templates(companyId),
    queryFn: async () => {
      if (!companyId) throw new Error('Company ID is required');

      const response = await fetch(
        `${API_URL}/api/deductions/templates/${companyId}`,
        {
          headers: getAuthHeaders(),
        }
      );

      if (!response.ok) throw new Error('Failed to fetch deduction templates');

      const data = await response.json();
      if (!data.success) {
        throw new Error(data.error || 'Failed to fetch deduction templates');
      }

      return data.templates as DeductionTemplate[];
    },
    enabled: !!companyId,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
};

/**
 * Create a deduction template
 */
export const useCreateDeductionTemplate = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (
      templateData: Omit<DeductionTemplate, 'id' | 'createdAt' | 'isActive'>
    ) => {
      const response = await fetch(`${API_URL}/api/deductions/templates`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(templateData),
      });

      if (!response.ok) throw new Error('Failed to create deduction template');

      const data = await response.json();
      if (!data.success) {
        throw new Error(data.error || 'Failed to create deduction template');
      }

      return data.template as DeductionTemplate;
    },
    onSuccess: (_, variables) => {
      invalidateDeductionQueries(queryClient, variables.companyId);
    },
  });
};

/**
 * Update a deduction template
 */
export const useUpdateDeductionTemplate = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      companyId,
      ...templateData
    }: Partial<DeductionTemplate> & { id: string; companyId: string }) => {
      const response = await fetch(`${API_URL}/api/deductions/template/${id}`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify(templateData),
      });

      if (!response.ok) throw new Error('Failed to update deduction template');

      const data = await response.json();
      if (!data.success) {
        throw new Error(data.error || 'Failed to update deduction template');
      }

      return data.template as DeductionTemplate;
    },
    onSuccess: (data, variables) => {
      // Update cache
      queryClient.setQueryData(queryKeys.deductions.template(variables.id), data);

      // Invalidate list
      invalidateDeductionQueries(queryClient, variables.companyId);
    },
  });
};

/**
 * Delete a deduction template
 */
export const useDeleteDeductionTemplate = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, companyId }: { id: string; companyId: string }) => {
      const response = await fetch(`${API_URL}/api/deductions/template/${id}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });

      if (!response.ok) throw new Error('Failed to delete deduction template');

      const data = await response.json();
      if (!data.success) {
        throw new Error(data.error || 'Failed to delete deduction template');
      }

      return data;
    },
    onSuccess: (_, variables) => {
      // Remove from cache
      queryClient.removeQueries({
        queryKey: queryKeys.deductions.template(variables.id),
      });

      // Invalidate list
      invalidateDeductionQueries(queryClient, variables.companyId);
    },
  });
};

/**
 * Bulk assign deduction to employees
 */
export const useBulkAssignDeduction = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      companyId,
      templateId,
      employeeIds,
      amount,
      rate,
      startDate,
      endDate,
    }: {
      companyId: string;
      templateId: string;
      employeeIds: string[];
      amount?: number;
      rate?: number;
      startDate?: string;
      endDate?: string;
    }) => {
      const response = await fetch(`${API_URL}/api/deductions/bulk-assign`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          templateId,
          employeeIds,
          amount,
          rate,
          startDate,
          endDate,
        }),
      });

      if (!response.ok) throw new Error('Failed to bulk assign deduction');

      const data = await response.json();
      if (!data.success) {
        throw new Error(data.error || 'Failed to bulk assign deduction');
      }

      return data;
    },
    onSuccess: (_, variables) => {
      // Invalidate employee deduction queries for all affected employees
      variables.employeeIds.forEach((employeeId) => {
        queryClient.invalidateQueries({
          queryKey: queryKeys.deductions.employee(employeeId),
        });
      });

      invalidateDeductionQueries(queryClient, variables.companyId);
    },
  });
};
