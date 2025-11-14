/**
 * React Query Configuration
 *
 * Centralized configuration for TanStack Query (React Query)
 * Provides server state management, caching, and automatic refetching
 */

import { QueryClient, DefaultOptions } from '@tanstack/react-query';

/**
 * Default query options for all queries
 */
const queryConfig: DefaultOptions = {
  queries: {
    // Refetch on window focus for fresh data
    refetchOnWindowFocus: true,

    // Retry failed requests 3 times with exponential backoff
    retry: 3,

    // Consider data stale after 5 minutes
    staleTime: 5 * 60 * 1000, // 5 minutes

    // Cache data for 10 minutes
    gcTime: 10 * 60 * 1000, // 10 minutes (formerly cacheTime)

    // Refetch stale data in background
    refetchOnMount: true,

    // Refetch on reconnect
    refetchOnReconnect: true,
  },
  mutations: {
    // Retry failed mutations once
    retry: 1,
  },
};

/**
 * Create and configure the QueryClient
 */
export const queryClient = new QueryClient({
  defaultOptions: queryConfig,
});

/**
 * Query keys factory for consistent cache key management
 *
 * Benefits:
 * - Type-safe query keys
 * - Centralized key management
 * - Easy cache invalidation
 * - Prevents typos
 */
export const queryKeys = {
  // Companies
  companies: {
    all: ['companies'] as const,
    detail: (id: string) => ['companies', id] as const,
  },

  // Employees
  employees: {
    all: ['employees'] as const,
    byCompany: (companyId: string) => ['employees', 'company', companyId] as const,
    detail: (id: string) => ['employees', id] as const,
    stats: (companyId: string) => ['employees', 'stats', companyId] as const,
  },

  // Payroll Records
  payroll: {
    all: ['payroll'] as const,
    records: (companyId: string, period: string) =>
      ['payroll', 'records', companyId, period] as const,
    summary: (companyId: string, period: string) =>
      ['payroll', 'summary', companyId, period] as const,
    periods: (companyId: string) => ['payroll', 'periods', companyId] as const,
    detail: (id: string) => ['payroll', 'record', id] as const,
  },

  // Deductions
  deductions: {
    all: ['deductions'] as const,
    templates: (companyId: string) => ['deductions', 'templates', companyId] as const,
    template: (id: string) => ['deductions', 'template', id] as const,
    employee: (employeeId: string) => ['deductions', 'employee', employeeId] as const,
  },

  // Salary Advances
  advances: {
    all: ['advances'] as const,
    byCompany: (companyId: string) => ['advances', 'company', companyId] as const,
    detail: (id: string) => ['advances', id] as const,
    schedule: (id: string) => ['advances', id, 'schedule'] as const,
    stats: (companyId: string) => ['advances', 'stats', companyId] as const,
  },

  // Personal Savings
  savings: {
    all: ['savings'] as const,
    byPeriod: (companyId: string, period: string) =>
      ['savings', companyId, period] as const,
    summary: (companyId: string, period: string) =>
      ['savings', 'summary', companyId, period] as const,
  },

  // Tax Configuration
  tax: {
    all: ['tax'] as const,
    config: (jurisdictionId: string) => ['tax', 'config', jurisdictionId] as const,
    brackets: (jurisdictionId: string) => ['tax', 'brackets', jurisdictionId] as const,
  },

  // Jurisdictions
  jurisdictions: {
    all: ['jurisdictions'] as const,
    detail: (id: string) => ['jurisdictions', id] as const,
  },

  // Banks
  banks: {
    all: ['banks'] as const,
    detail: (id: string) => ['banks', id] as const,
    byJurisdiction: (jurisdictionId: string) =>
      ['banks', 'jurisdiction', jurisdictionId] as const,
  },
} as const;

/**
 * Helper function to invalidate related queries
 *
 * @example
 * // After creating a payroll record, invalidate all related queries
 * invalidatePayrollQueries(queryClient, companyId, period);
 */
export const invalidatePayrollQueries = async (
  client: QueryClient,
  companyId: string,
  period: string
) => {
  await Promise.all([
    client.invalidateQueries({ queryKey: queryKeys.payroll.records(companyId, period) }),
    client.invalidateQueries({ queryKey: queryKeys.payroll.summary(companyId, period) }),
    client.invalidateQueries({ queryKey: queryKeys.payroll.periods(companyId) }),
  ]);
};

/**
 * Helper function to invalidate employee-related queries
 */
export const invalidateEmployeeQueries = async (
  client: QueryClient,
  companyId: string
) => {
  await Promise.all([
    client.invalidateQueries({ queryKey: queryKeys.employees.byCompany(companyId) }),
    client.invalidateQueries({ queryKey: queryKeys.employees.stats(companyId) }),
  ]);
};

/**
 * Helper function to invalidate deduction-related queries
 */
export const invalidateDeductionQueries = async (
  client: QueryClient,
  companyId: string
) => {
  await client.invalidateQueries({
    queryKey: queryKeys.deductions.templates(companyId)
  });
};

/**
 * Helper function to invalidate salary advance queries
 */
export const invalidateAdvanceQueries = async (
  client: QueryClient,
  companyId: string
) => {
  await Promise.all([
    client.invalidateQueries({ queryKey: queryKeys.advances.byCompany(companyId) }),
    client.invalidateQueries({ queryKey: queryKeys.advances.stats(companyId) }),
  ]);
};
