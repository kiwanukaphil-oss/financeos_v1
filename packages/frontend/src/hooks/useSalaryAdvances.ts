/**
 * Salary Advance Management Hooks
 *
 * React Query hooks for managing salary advances
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys, invalidateAdvanceQueries } from '../lib/queryClient';
import { API_URL, getAuthHeaders } from '../services/api';

// Types
export interface SalaryAdvance {
  id: string;
  advanceAmount: number;
  amountRepaid: number;
  balanceRemaining: number;
  repaymentMonths: number;
  monthlyRepayment: number;
  interestRate: number;
  startRepaymentDate: string;
  advanceDate: string;
  status: 'active' | 'completed' | 'written_off';
  reason?: string;
  approvedBy?: string;
  approvalRef?: string;
  employee: {
    id: string;
    employeeId: string;
    firstName: string;
    lastName: string;
    department?: string;
  };
}

export interface CompanyAdvanceStats {
  totalAdvances: number;
  totalAmountAdvanced: number;
  totalAmountRepaid: number;
  totalBalanceRemaining: number;
  activeAdvances: number;
  completedAdvances: number;
}

export interface RepaymentScheduleItem {
  month: number;
  date: string;
  repaymentAmount: number;
  principalAmount: number;
  interestAmount: number;
  balanceAfter: number;
}

/**
 * Fetch salary advances for a company
 */
export const useSalaryAdvances = (companyId: string) => {
  return useQuery({
    queryKey: queryKeys.advances.byCompany(companyId),
    queryFn: async () => {
      if (!companyId) throw new Error('Company ID is required');

      const response = await fetch(
        `${API_URL}/api/payroll/advances/company/${companyId}`,
        {
          headers: getAuthHeaders(),
        }
      );

      if (!response.ok) throw new Error('Failed to fetch salary advances');

      const data = await response.json();
      if (!data.success) {
        throw new Error(data.error || 'Failed to fetch salary advances');
      }

      return data.advances as SalaryAdvance[];
    },
    enabled: !!companyId,
    staleTime: 2 * 60 * 1000, // 2 minutes
  });
};

/**
 * Fetch salary advance statistics for a company
 */
export const useSalaryAdvanceStats = (companyId: string) => {
  return useQuery({
    queryKey: queryKeys.advances.stats(companyId),
    queryFn: async () => {
      if (!companyId) throw new Error('Company ID is required');

      const response = await fetch(
        `${API_URL}/api/payroll/advances/stats/${companyId}`,
        {
          headers: getAuthHeaders(),
        }
      );

      if (!response.ok) throw new Error('Failed to fetch advance stats');

      const data = await response.json();
      if (!data.success) {
        throw new Error(data.error || 'Failed to fetch advance stats');
      }

      return data.stats as CompanyAdvanceStats;
    },
    enabled: !!companyId,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
};

/**
 * Fetch salary advance details
 */
export const useSalaryAdvance = (advanceId: string) => {
  return useQuery({
    queryKey: queryKeys.advances.detail(advanceId),
    queryFn: async () => {
      if (!advanceId) throw new Error('Advance ID is required');

      const response = await fetch(`${API_URL}/api/payroll/advances/${advanceId}`, {
        headers: getAuthHeaders(),
      });

      if (!response.ok) throw new Error('Failed to fetch salary advance');

      const data = await response.json();
      if (!data.success) {
        throw new Error(data.error || 'Failed to fetch salary advance');
      }

      return data.advance as SalaryAdvance;
    },
    enabled: !!advanceId,
  });
};

/**
 * Fetch repayment schedule for an advance
 */
export const useRepaymentSchedule = (advanceId: string) => {
  return useQuery({
    queryKey: queryKeys.advances.schedule(advanceId),
    queryFn: async () => {
      if (!advanceId) throw new Error('Advance ID is required');

      const response = await fetch(
        `${API_URL}/api/payroll/advances/${advanceId}/schedule`,
        {
          headers: getAuthHeaders(),
        }
      );

      if (!response.ok) throw new Error('Failed to fetch repayment schedule');

      const data = await response.json();
      if (!data.success) {
        throw new Error(data.error || 'Failed to fetch repayment schedule');
      }

      return data.schedule as RepaymentScheduleItem[];
    },
    enabled: !!advanceId,
    staleTime: 10 * 60 * 1000, // 10 minutes (rarely changes)
  });
};

/**
 * Create a salary advance
 */
export const useCreateSalaryAdvance = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (advanceData: {
      companyId: string;
      employeeId: string;
      advanceAmount: number;
      repaymentMonths: number;
      interestRate: number;
      advanceDate: string;
      startRepaymentDate: string;
      reason?: string;
      approvedBy?: string;
      approvalRef?: string;
    }) => {
      const response = await fetch(`${API_URL}/api/payroll/advances`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(advanceData),
      });

      if (!response.ok) throw new Error('Failed to create salary advance');

      const data = await response.json();
      if (!data.success) {
        throw new Error(data.error || 'Failed to create salary advance');
      }

      return data.advance as SalaryAdvance;
    },
    onSuccess: (_, variables) => {
      invalidateAdvanceQueries(queryClient, variables.companyId);
    },
  });
};

/**
 * Update a salary advance
 */
export const useUpdateSalaryAdvance = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      companyId,
      ...advanceData
    }: Partial<SalaryAdvance> & { id: string; companyId: string }) => {
      const response = await fetch(`${API_URL}/api/payroll/advances/${id}`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify(advanceData),
      });

      if (!response.ok) throw new Error('Failed to update salary advance');

      const data = await response.json();
      if (!data.success) {
        throw new Error(data.error || 'Failed to update salary advance');
      }

      return data.advance as SalaryAdvance;
    },
    onSuccess: (data, variables) => {
      // Update detail cache
      queryClient.setQueryData(queryKeys.advances.detail(variables.id), data);

      // Invalidate lists
      invalidateAdvanceQueries(queryClient, variables.companyId);
    },
  });
};

/**
 * Delete a salary advance
 */
export const useDeleteSalaryAdvance = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, companyId }: { id: string; companyId: string }) => {
      const response = await fetch(`${API_URL}/api/payroll/advances/${id}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });

      if (!response.ok) throw new Error('Failed to delete salary advance');

      const data = await response.json();
      if (!data.success) {
        throw new Error(data.error || 'Failed to delete salary advance');
      }

      return data;
    },
    onSuccess: (_, variables) => {
      // Remove from cache
      queryClient.removeQueries({ queryKey: queryKeys.advances.detail(variables.id) });
      queryClient.removeQueries({
        queryKey: queryKeys.advances.schedule(variables.id),
      });

      // Invalidate lists
      invalidateAdvanceQueries(queryClient, variables.companyId);
    },
  });
};
