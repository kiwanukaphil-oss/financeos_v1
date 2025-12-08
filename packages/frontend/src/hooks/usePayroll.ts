/**
 * Payroll Data Hooks
 *
 * React Query hooks for managing payroll records and processing
 * Provides caching, automatic refetching, and optimistic updates
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys, invalidatePayrollQueries } from '../lib/queryClient';
import { API_URL, getAuthHeaders } from '../services/api';

// Types
export interface PayrollRecord {
  id: string;
  employeeId: string;
  employee: {
    employeeId: string;
    firstName: string;
    lastName: string;
    expenseClassification: string;
    employmentType?: string;
  };
  period: string;
  payDate: string;
  grossSalary: number;
  nssf: number;
  paye: number;
  wht: number;
  savings: number;
  advanceRepayment: number;
  otherDeductions: number;
  netPay: number;
  status: string;
  employeeSnapshot?: any;
  deductionsSnapshot?: any;
  createdAt?: string;
  updatedAt?: string;
}

export interface PayrollSummary {
  totalEmployees: number;
  totalGrossSalary: number;
  totalNSSF: number;
  totalPAYE: number;
  totalWHT: number;
  totalSavings: number;
  totalAdvanceRepayment: number;
  totalOtherDeductions: number;
  totalNetPay: number;
  byFunction: Array<{
    function: string;
    count: number;
    grossSalary: number;
    netPay: number;
  }>;
  byStatus: Array<{
    status: string;
    count: number;
  }>;
}

/**
 * Fetch payroll records for a company and period
 */
export const usePayrollRecords = (companyId: string, period: string) => {
  return useQuery({
    queryKey: queryKeys.payroll.records(companyId, period),
    queryFn: async () => {
      if (!companyId || !period) {
        throw new Error('Company ID and period are required');
      }

      const params = new URLSearchParams({ companyId, period });
      const response = await fetch(`${API_URL}/api/payroll/records?${params}`, {
        headers: getAuthHeaders(),
      });

      if (!response.ok) throw new Error('Failed to fetch payroll records');

      const data = await response.json();
      if (!data.success) {
        throw new Error(data.error || 'Failed to fetch payroll records');
      }

      return data.records as PayrollRecord[];
    },
    enabled: !!companyId && !!period,
    staleTime: 1 * 60 * 1000, // 1 minute
  });
};

/**
 * Fetch payroll summary for a company and period
 */
export const usePayrollSummary = (companyId: string, period: string) => {
  return useQuery({
    queryKey: queryKeys.payroll.summary(companyId, period),
    queryFn: async () => {
      if (!companyId || !period) {
        throw new Error('Company ID and period are required');
      }

      const params = new URLSearchParams({ companyId, period });
      const response = await fetch(`${API_URL}/api/payroll/summary?${params}`, {
        headers: getAuthHeaders(),
      });

      if (!response.ok) throw new Error('Failed to fetch payroll summary');

      const data = await response.json();
      if (!data.success) {
        throw new Error(data.error || 'Failed to fetch payroll summary');
      }

      return data.summary as PayrollSummary;
    },
    enabled: !!companyId && !!period,
    staleTime: 1 * 60 * 1000, // 1 minute
  });
};

/**
 * Fetch processed periods for a company
 */
export const useProcessedPeriods = (companyId: string) => {
  return useQuery({
    queryKey: queryKeys.payroll.periods(companyId),
    queryFn: async () => {
      if (!companyId) throw new Error('Company ID is required');

      const response = await fetch(
        `${API_URL}/api/payroll/periods/processed/${companyId}`,
        {
          headers: getAuthHeaders(),
        }
      );

      if (!response.ok) throw new Error('Failed to fetch processed periods');

      const data = await response.json();
      if (!data.success) {
        throw new Error(data.error || 'Failed to fetch processed periods');
      }

      return data.periods as string[];
    },
    enabled: !!companyId,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
};

/**
 * Create a payroll record
 */
export const useCreatePayrollRecord = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (recordData: {
      companyId: string;
      employeeId: string;
      period: string;
      payDate: string;
      grossSalary: number;
    }) => {
      const response = await fetch(`${API_URL}/api/payroll/records`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(recordData),
      });

      if (!response.ok) throw new Error('Failed to create payroll record');

      const data = await response.json();
      if (!data.success) {
        throw new Error(data.error || 'Failed to create payroll record');
      }

      return data.record as PayrollRecord;
    },
    onSuccess: (_, variables) => {
      // Invalidate payroll queries for this company and period
      invalidatePayrollQueries(
        queryClient,
        variables.companyId,
        variables.period
      );
    },
  });
};

/**
 * Update a payroll record
 */
export const useUpdatePayrollRecord = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      companyId,
      period,
      ...updateData
    }: Partial<PayrollRecord> & {
      id: string;
      companyId: string;
      period: string;
    }) => {
      const response = await fetch(`${API_URL}/api/payroll/records/${id}`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify(updateData),
      });

      if (!response.ok) throw new Error('Failed to update payroll record');

      const data = await response.json();
      if (!data.success) {
        throw new Error(data.error || 'Failed to update payroll record');
      }

      return data.record as PayrollRecord;
    },
    onSuccess: (data, variables) => {
      // Update the record in cache
      queryClient.setQueryData(queryKeys.payroll.detail(variables.id), data);

      // Invalidate payroll queries
      invalidatePayrollQueries(
        queryClient,
        variables.companyId,
        variables.period
      );
    },
  });
};

/**
 * Delete a payroll record
 */
export const useDeletePayrollRecord = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      companyId,
      period,
    }: {
      id: string;
      companyId: string;
      period: string;
    }) => {
      const response = await fetch(`${API_URL}/api/payroll/records/${id}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });

      if (!response.ok) throw new Error('Failed to delete payroll record');

      const data = await response.json();
      if (!data.success) {
        throw new Error(data.error || 'Failed to delete payroll record');
      }

      return data;
    },
    onMutate: async (variables) => {
      // Cancel outgoing refetches
      await queryClient.cancelQueries({
        queryKey: queryKeys.payroll.records(variables.companyId, variables.period),
      });

      // Snapshot previous value
      const previousRecords = queryClient.getQueryData(
        queryKeys.payroll.records(variables.companyId, variables.period)
      );

      // Optimistically remove from cache
      queryClient.setQueryData<PayrollRecord[]>(
        queryKeys.payroll.records(variables.companyId, variables.period),
        (old) => old?.filter((record) => record.id !== variables.id) || []
      );

      return { previousRecords };
    },
    onError: (err, variables, context) => {
      // Rollback on error
      if (context?.previousRecords) {
        queryClient.setQueryData(
          queryKeys.payroll.records(variables.companyId, variables.period),
          context.previousRecords
        );
      }
    },
    onSuccess: (_, variables) => {
      // Remove from detail cache
      queryClient.removeQueries({ queryKey: queryKeys.payroll.detail(variables.id) });

      // Invalidate queries
      invalidatePayrollQueries(
        queryClient,
        variables.companyId,
        variables.period
      );
    },
  });
};

/**
 * Bulk process payroll for all employees
 */
export const useBulkProcessPayroll = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      companyId,
      period,
      employeeIds,
    }: {
      companyId: string;
      period: string;
      employeeIds: string[];
    }) => {
      const results = [];

      for (const employeeId of employeeIds) {
        const response = await fetch(`${API_URL}/api/payroll/records`, {
          method: 'POST',
          headers: getAuthHeaders(),
          body: JSON.stringify({
            companyId,
            employeeId,
            period,
            payDate: new Date().toISOString(),
          }),
        });

        const data = await response.json();
        results.push({ employeeId, success: data.success, data });
      }

      return results;
    },
    onSuccess: (_, variables) => {
      invalidatePayrollQueries(queryClient, variables.companyId, variables.period);
    },
  });
};

/**
 * Update payroll status (draft -> approved -> posted)
 */
export const useUpdatePayrollStatus = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      companyId,
      period,
      status,
      userId,
    }: {
      companyId: string;
      period: string;
      status: string;
      userId: string;
    }) => {
      const response = await fetch(`${API_URL}/api/payroll/status`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({ companyId, period, status, userId }),
      });

      if (!response.ok) throw new Error('Failed to update payroll status');

      const data = await response.json();
      if (!data.success) {
        throw new Error(data.error || 'Failed to update payroll status');
      }

      return data;
    },
    onSuccess: (_, variables) => {
      invalidatePayrollQueries(queryClient, variables.companyId, variables.period);
    },
  });
};
