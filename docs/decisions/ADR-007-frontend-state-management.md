# ADR-007: Frontend State Management

## Status
Accepted

## Context
The frontend uses React Context (auth only), React Query (5 hook files), and local `useState` (all components). This is architecturally sound for the current scale. However, one key piece of state — the selected company — is duplicated independently in 4+ feature areas, causing inconsistency and repeated boilerplate (see PATTERN_INVENTORY.md § State Management, Pattern D).

No external state library (Redux, Zustand, etc.) is in use, and none is needed.

## Decision

### State Categories

| Category | Mechanism | Example |
|----------|-----------|---------|
| **Authentication** | React Context (`AuthContext`) | `user`, `isAuthenticated`, `login()`, `logout()` |
| **Server data** | React Query (`useQuery` / `useMutation`) | Companies, employees, payroll records, GL data |
| **Global app state** | React Context (new: `CompanyContext`) | Selected company ID, company details |
| **Component UI state** | Local `useState` | Modal open/close, active tab, form fields, loading |

### New `CompanyContext`

Create a global company selection context so all features share the same selected company:

```typescript
// FILE: packages/frontend/src/contexts/CompanyContext.tsx
import React, { createContext, useContext, useState, useCallback, ReactNode } from 'react';

interface CompanyContextType {
  selectedCompanyId: string | null;
  selectedCompany: { id: string; name: string; currency: string } | null;
  setSelectedCompanyId: (id: string | null) => void;
  setSelectedCompany: (company: { id: string; name: string; currency: string } | null) => void;
}

const CompanyContext = createContext<CompanyContextType | undefined>(undefined);

export function CompanyProvider({ children }: { children: ReactNode }) {
  const [selectedCompanyId, setSelectedCompanyId] = useState<string | null>(null);
  const [selectedCompany, setSelectedCompany] = useState<{ id: string; name: string; currency: string } | null>(null);

  const handleSetCompanyId = useCallback((id: string | null) => {
    setSelectedCompanyId(id);
    if (!id) setSelectedCompany(null);
  }, []);

  return (
    <CompanyContext.Provider value={{
      selectedCompanyId,
      selectedCompany,
      setSelectedCompanyId: handleSetCompanyId,
      setSelectedCompany,
    }}>
      {children}
    </CompanyContext.Provider>
  );
}

export function useCompanyContext() {
  const context = useContext(CompanyContext);
  if (!context) {
    throw new Error('useCompanyContext must be used within a CompanyProvider');
  }
  return context;
}
```

**Usage in components:**
```typescript
function PayrollManagement() {
  const { selectedCompanyId, setSelectedCompanyId } = useCompanyContext();

  // No longer needs its own useState for company selection
  // All features share the same selected company
}
```

### What Does NOT Need a Context

- **Modal state** — local to the component that owns the modal.
- **Form state** — local `useState` in the form component.
- **Tab selection** — local to the tabbed component.
- **Search/filter state** — local to the list component.

## Consequences
- A new `CompanyContext` must be created and added to the provider hierarchy in `main.tsx`.
- The 4+ components that independently manage `selectedCompanyId` must be migrated to `useCompanyContext()`.
- No external state library will be introduced.

## What this replaces
- **Pattern D**: Independent company selection per feature → shared `CompanyContext`
