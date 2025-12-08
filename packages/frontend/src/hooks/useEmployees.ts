/**
 * Employee Data Hooks
 *
 * React Query hooks for managing employee data
 * Provides caching, automatic refetching, and optimistic updates
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys, invalidateEmployeeQueries } from '../lib/queryClient';
import { API_URL, getAuthHeaders } from '../services/api';

// Types
export interface Employee {
  id: string;
  employeeId: string;
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string;
  tin?: string;
  nssfNumber?: string;
  gender?: string;
  jobTitle?: string;
  department?: string;
  employmentType: 'full_time' | 'contractor';
  expenseClassification: 'R&D' | 'S&M' | 'G&A';
  status: 'active' | 'inactive' | 'terminated' | 'expiring_soon';
  baseSalary?: number;
  salaryType?: 'monthly' | 'hourly' | 'fixed_contract';
  currency?: string;
  hireDate: string;
  contractStartDate?: string;
  contractEndDate?: string;
  bankName?: string;
  bankBranch?: string;
  bankAccountNumber?: string;
  bankAccountName?: string;
  mobileMoneyNumber?: string;
  mobileMoneyName?: string;
}

export interface EmployeeStats {
  total: number;
  byFunction: Array<{ function: string; count: number; active: number }>;
  byType: Array<{ type: string; count: number }>;
  byStatus: Array<{ status: string; count: number }>;
}

interface EmployeeFilters {
  search?: string;
  status?: string;
  employmentType?: string;
  expenseClassification?: string;
}

/**
 * Fetch employees for a company with optional filters
 */
export const useEmployees = (
  companyId: string,
  filters?: EmployeeFilters
) => {
  return useQuery({
    queryKey: [...queryKeys.employees.byCompany(companyId), filters],
    queryFn: async () => {
      if (!companyId) throw new Error('Company ID is required');

      const params = new URLSearchParams({ companyId });
      if (filters?.search) params.append('search', filters.search);
      if (filters?.status && filters.status !== 'all') {
        params.append('status', filters.status);
      }
      if (filters?.employmentType && filters.employmentType !== 'all') {
        params.append('employmentType', filters.employmentType);
      }
      if (filters?.expenseClassification && filters.expenseClassification !== 'all') {
        params.append('expenseClassification', filters.expenseClassification);
      }

      const response = await fetch(`${API_URL}/api/payroll/employees?${params}`, {
        headers: getAuthHeaders(),
      });
      if (!response.ok) throw new Error('Failed to fetch employees');

      const data = await response.json();
      if (!data.success) throw new Error(data.error || 'Failed to fetch employees');

      return data.employees as Employee[];
    },
    enabled: !!companyId,
    staleTime: 2 * 60 * 1000, // 2 minutes
  });
};

/**
 * Fetch employee statistics
 */
export const useEmployeeStats = (companyId: string) => {
  return useQuery({
    queryKey: queryKeys.employees.stats(companyId),
    queryFn: async () => {
      if (!companyId) throw new Error('Company ID is required');

      const response = await fetch(
        `${API_URL}/api/payroll/employees/stats/${companyId}`,
        {
          headers: getAuthHeaders(),
        }
      );
      if (!response.ok) throw new Error('Failed to fetch employee stats');

      const data = await response.json();
      if (!data.success) throw new Error(data.error || 'Failed to fetch stats');

      return data.stats as EmployeeStats;
    },
    enabled: !!companyId,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
};

/**
 * Fetch single employee details
 */
export const useEmployee = (employeeId: string) => {
  return useQuery({
    queryKey: queryKeys.employees.detail(employeeId),
    queryFn: async () => {
      const response = await fetch(`${API_URL}/api/payroll/employees/${employeeId}`, {
        headers: getAuthHeaders(),
      });
      if (!response.ok) throw new Error('Failed to fetch employee');

      const data = await response.json();
      if (!data.success) throw new Error(data.error || 'Failed to fetch employee');

      return data.employee as Employee;
    },
    enabled: !!employeeId,
  });
};

/**
 * Create a new employee
 */
export const useCreateEmployee = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (employeeData: Partial<Employee> & { companyId: string }) => {
      const response = await fetch(`${API_URL}/api/payroll/employees`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(employeeData),
      });

      if (!response.ok) throw new Error('Failed to create employee');

      const data = await response.json();
      if (!data.success) throw new Error(data.error || 'Failed to create employee');

      return data.employee as Employee;
    },
    onSuccess: (_, variables) => {
      // Invalidate and refetch employee queries for this company
      invalidateEmployeeQueries(queryClient, variables.companyId);
    },
  });
};

/**
 * Update an existing employee
 */
export const useUpdateEmployee = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      companyId,
      ...employeeData
    }: Partial<Employee> & { id: string; companyId: string }) => {
      const response = await fetch(`${API_URL}/api/payroll/employees/${id}`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify(employeeData),
      });

      if (!response.ok) throw new Error('Failed to update employee');

      const data = await response.json();
      if (!data.success) throw new Error(data.error || 'Failed to update employee');

      return data.employee as Employee;
    },
    onSuccess: (data, variables) => {
      // Update the employee detail cache
      queryClient.setQueryData(queryKeys.employees.detail(variables.id), data);

      // Invalidate employee lists for this company
      invalidateEmployeeQueries(queryClient, variables.companyId);
    },
  });
};

/**
 * Delete an employee
 */
export const useDeleteEmployee = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, companyId }: { id: string; companyId: string }) => {
      const response = await fetch(`${API_URL}/api/payroll/employees/${id}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });

      if (!response.ok) throw new Error('Failed to delete employee');

      const data = await response.json();
      if (!data.success) throw new Error(data.error || 'Failed to delete employee');

      return data;
    },
    onSuccess: (_, variables) => {
      // Remove from cache
      queryClient.removeQueries({ queryKey: queryKeys.employees.detail(variables.id) });

      // Invalidate employee lists for this company
      invalidateEmployeeQueries(queryClient, variables.companyId);
    },
  });
};

/**
 * Bulk upload employees
 */
export const useBulkUploadEmployees = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ file, companyId }: { file: File; companyId: string }) => {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('companyId', companyId);

      const response = await fetch(`${API_URL}/api/payroll/employees/bulk-upload`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: formData,
      });

      if (!response.ok) throw new Error('Failed to upload employees');

      const data = await response.json();
      if (!data.success) throw new Error(data.error || 'Failed to upload employees');

      return data.results;
    },
    onSuccess: (_, variables) => {
      // Invalidate all employee queries for this company
      invalidateEmployeeQueries(queryClient, variables.companyId);
    },
  });
};
