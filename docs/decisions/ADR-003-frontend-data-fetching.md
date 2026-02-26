# ADR-003: Frontend Data Fetching

## Status
Accepted

## Context
The frontend fetches data using 4 competing approaches (see PATTERN_INVENTORY.md § Data Fetching — Frontend):

1. React Query hooks with `queryKeys` factory (5 hook files)
2. Raw `fetch()` in `useEffect` with manual `useState` for loading/error/data (~30+ files)
3. `apiFetch()` wrapper that adds auth headers but has no React Query integration
4. `axios` (1 file: `useDimensions.ts`)

Additionally, 10+ functions in `api.ts` make requests without authentication headers, which will break in production.

## Decision

**All data fetching uses React Query hooks (`useQuery` / `useMutation`).**

**All HTTP requests use `apiFetch()` from `services/api.ts`** as the transport layer inside query functions. This ensures auth headers are always included.

```typescript
// Hook file: hooks/useCompanies.ts
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch, API_URL } from '../services/api';

// Add to queryKeys in lib/queryClient.ts:
// companies: {
//   all: ['companies'] as const,
//   detail: (id: string) => ['companies', id] as const,
// }

export function useCompanies() {
  return useQuery({
    queryKey: queryKeys.companies.all,
    queryFn: async () => {
      const response = await apiFetch(`${API_URL}/api/companies`);
      if (!response.ok) throw new Error('Failed to fetch companies');
      const json = await response.json();
      return json.companies;
    },
  });
}

export function useCreateCompany() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: CreateCompanyInput) => {
      const response = await apiFetch(`${API_URL}/api/companies`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
      if (!response.ok) {
        const json = await response.json();
        throw new Error(json.error?.message || 'Failed to create company');
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.companies.all });
    },
  });
}
```

**Components consume hooks — never call `fetch()` directly.**

```typescript
function CompanyList() {
  const { data: companies, isLoading, error } = useCompanies();

  if (isLoading) return <Spinner />;
  if (error) return <ErrorMessage error={error} />;

  return <CompanyTable companies={companies} />;
}
```

**`api.ts` functions that bypass auth headers must be migrated to use `apiFetch()`.**

**`axios` is removed** from the project. The single file using it (`useDimensions.ts`) is migrated to `apiFetch()`.

## Consequences
- ~30 components with raw `fetch()` in `useEffect` must be migrated to React Query hooks.
- New hook files may be needed: `useCompanies`, `useGroups`, `useGLUpload`, `useFinancialStatements`, `useEntities`, `useJournalEntries`.
- All functions in `api.ts` must use `apiFetch()` / `getAuthHeaders()`.
- `axios` is uninstalled via `npm uninstall axios`.
- `queryKeys` factory in `lib/queryClient.ts` is extended with keys for all new hooks.

## What this replaces
- **Pattern B**: Raw `fetch()` in components → React Query hooks
- **Pattern D**: `axios` → `apiFetch()` inside React Query hooks
- **Pattern E**: `api.ts` functions without auth headers → all use `apiFetch()`
