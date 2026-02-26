# ADR-010: Naming Conventions

## Status
Accepted

## Context
Naming is mostly consistent but has notable exceptions (see PATTERN_INVENTORY.md § Naming Conventions). File naming conventions differ between frontend (consistent) and backend (4 exceptions). ~40 files use generic variable names like `data`, `result`, `response` where specific names would improve readability.

## Decision

### File Naming

| File type | Convention | Example |
|-----------|-----------|---------|
| Route file | `camelCaseRoutes.ts` | `payrollRoutes.ts`, `entityRoutes.ts` |
| Service class | `PascalCaseService.ts` | `PayrollService.ts`, `GroupCOAService.ts` |
| Utility module | `camelCase.ts` | `payrollMath.ts`, `dateUtils.ts` |
| React component | `PascalCase.tsx` | `PayrollManagement.tsx`, `GLUpload.tsx` |
| React hook | `useFeatureName.ts` | `usePayroll.ts`, `useEmployees.ts` |
| Context provider | `FeatureContext.tsx` | `AuthContext.tsx`, `CompanyContext.tsx` |
| Type definition | `featureTypes.ts` | `interfaces.ts`, `payrollTypes.ts` |
| Test file | `FeatureName.test.ts` | `PAYECalculator.test.ts` |
| Zod schema | `featureSchemas.ts` | `payrollSchemas.ts`, `authSchemas.ts` |

**Exceptions to rename:**
- `routes/company.ts` → `routes/companyRoutes.ts`
- `services/cleanup-service.ts` → `services/CleanupService.ts`
- `services/gl-worker.ts` — keep as-is (it's a standalone worker script, not a service class)
- `services/gl-processor/utils/AmountUtils.ts` → `amountUtils.ts`
- `services/gl-processor/utils/DateUtils.ts` → `dateUtils.ts`
- `services/gl-processor/utils/StringUtils.ts` → `stringUtils.ts`

### Folder Naming

| Context | Convention | Example |
|---------|-----------|---------|
| Single-word feature | lowercase | `payroll/`, `admin/`, `groups/` |
| Multi-word feature | kebab-case | `financial-statements/`, `journal-entries/`, `bulk-editor/` |

Single-word folders do NOT need hyphens. `payroll/` and `admin/` are correct.

### Function Naming

| Category | Convention | Example |
|----------|-----------|---------|
| Service methods | Verb prefix | `createEmployee()`, `getTrialBalance()`, `calculatePAYE()` |
| Query hooks | `use` prefix + resource | `useEmployees()`, `usePayroll()` |
| Mutation hooks | `use` prefix + action + resource | `useCreateEmployee()`, `useDeletePayroll()` |
| Boolean getters | `is`/`has`/`can`/`should` | `isValid`, `hasOpenBalance`, `canApprove` |
| Event handlers | `handle` prefix | `handleSubmit()`, `handleCompanyChange()` |

### Variable Naming

**Booleans MUST use `is`, `has`, `can`, or `should` prefix:**
```typescript
// CORRECT
const isLoading = true;
const hasUnsavedChanges = false;
const canApprovePayroll = user.role === 'manager';

// WRONG
const loading = true;
const unsaved = false;
const approve = user.role === 'manager';
```

**Collections MUST be plural:**
```typescript
// CORRECT
const employees = await prisma.employee.findMany();
const transactionLines = result.lines;

// WRONG
const employeeList = await prisma.employee.findMany();
const transactionLineArray = result.lines;
```

**Avoid generic names — use domain-specific names:**
```typescript
// CORRECT
const companyResponse = await apiFetch(`${API_URL}/api/companies`);
const companyData = await companyResponse.json();
const { companies } = companyData;

// WRONG
const response = await apiFetch(`${API_URL}/api/companies`);
const data = await response.json();
const { companies } = data;
```

Exception: `response` is acceptable when the variable is used on the immediately next line and the context is unambiguous (e.g., inside a 3-line `queryFn`).

### API Route Paths

Already consistent at 95% — no changes to the convention:
- Plural resource names: `/api/companies`, `/api/employees`
- Kebab-case for multi-word: `/api/journal-entries`, `/api/exchange-rates`
- camelCase query params: `?companyId=X&pageSize=50`
- Nested resources: `/:parentId/child-resource`

## Consequences
- ~6 backend files must be renamed to match naming conventions.
- ~40 files with generic variable names should be updated during Phase 4 consolidation (as each module is touched).
- Empty placeholder folders in `components/common/` (Filters/, Forms/, Modals/, Table/) should be deleted.

## What this replaces
- **File Naming Pattern B exceptions**: `company.ts`, `cleanup-service.ts`, `AmountUtils.ts`, `DateUtils.ts`, `StringUtils.ts`
- **Variable Naming Pattern D**: Generic names (`data`, `result`, `response`) → domain-specific names
