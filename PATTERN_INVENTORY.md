# Pattern Inventory

Phase 2 of the Codebase Alignment Guide. This document records every place where the same problem is solved in more than one way. No changes have been made — this is observation only.

---

## Error Handling

### Backend

- **Pattern A: Global error handler middleware** — A single Express error handler in `middleware/errorHandler.ts` catches unhandled errors, differentiates Zod, Prisma, Multer, and custom `AppError` types, and returns structured JSON responses. Registered last in `app.ts`.
  - Found in: `middleware/errorHandler.ts`, `app.ts`

- **Pattern B: Custom `AppError` class** — Extends `Error` with `statusCode`, `code`, and `details` fields. Designed to be thrown from services so the global handler can produce specific HTTP responses.
  - Found in: `middleware/errorHandler.ts` (defined)
  - **Adoption: <10% of services actually throw AppError.** Most throw raw `Error` instead.

- **Pattern C: Raw `throw new Error()` from services** — Services throw plain JavaScript `Error` objects with a message string. Route handlers must catch these and decide the HTTP status code themselves.
  - Found in: `services/payroll/EmployeeService.ts`, `services/admin/JurisdictionService.ts`, `services/payroll/PayrollService.ts`, and ~30 other service files

- **Pattern D: Try/catch in route handlers with inline `res.status().json()`** — Each route handler wraps its logic in try/catch and manually constructs the error response. HTTP status code selection varies by handler.
  - Found in: All 13 route files (~150+ route handlers)

- **Pattern E: `asyncHandler` wrapper** — Utility function in `errorHandler.ts` that wraps async handlers to automatically forward rejections to the global error handler, eliminating manual try/catch.
  - Found in: `middleware/errorHandler.ts` (defined)
  - **Adoption: <5% of handlers use it.** The rest duplicate try/catch manually.

- **Pattern F: Zod validation middleware** — `validateBody()`, `validateQuery()`, `validateParams()` middleware functions in `middleware/validate.ts` run Zod schema validation before the handler executes, returning structured 400 responses on failure.
  - Found in: `middleware/validate.ts` (defined), used in `authRoutes.ts`, `payrollRoutes.ts`, `companyRoutes.ts`, and ~6 route files

- **Pattern G: Manual inline validation in handlers** — Route handlers perform their own validation checks (e.g., `if (!companyId) return res.status(400)`) separate from the Zod middleware.
  - Found in: `company.ts`, `glUploadRoutes.ts`, `payrollRoutes.ts`, `entityRoutes.ts`, and most route files

- **Pattern H: Error accumulation in processing pipelines** — `ValidationEngine` and `GLFileProcessor` collect arrays of errors and warnings during processing, returning them in a result object rather than throwing.
  - Found in: `services/gl-processor/validators/ValidationEngine.ts`, `services/gl-processor/GLFileProcessor.ts`

- **Pattern I: Structured logging via Pino** — Module-scoped loggers (`loggers.route`, `loggers.service`, `loggers.auth`, etc.) for structured JSON output.
  - Found in: `utils/logger.ts` (defined), `middleware/errorHandler.ts`, `services/gl-processor/GLFileProcessor.ts`, and ~3 other files
  - **Adoption: Very low.** Most code uses `console.log`/`console.error` instead (~844 console.log calls across ~46 files).

- **Pattern J: `console.log` / `console.error` for logging** — Legacy pattern scattered throughout the codebase, bypassing the structured Pino logger.
  - Found in: ~46 backend files (~844 calls per codebase analysis report)

- **Recommended canonical pattern:** Use `AppError` from services, `asyncHandler` wrapper in routes (eliminate manual try/catch), Zod middleware for input validation, Pino loggers for all logging. The global error handler already handles the rest.

### Frontend

- **Pattern A: React Query error states** — `useQuery` and `useMutation` hooks throw errors in `queryFn`; React Query stores them in `isError`/`error` state for the component to display.
  - Found in: `hooks/usePayroll.ts`, `hooks/useEmployees.ts`, `hooks/useDeductions.ts`, `hooks/useSalaryAdvances.ts`

- **Pattern B: Try/catch with `console.error`** — Components wrap async operations in try/catch, log to console, and optionally set local error state.
  - Found in: `contexts/AuthContext.tsx`, `components/admin/bulk-editor/BulkDataEditor.tsx`, `components/companies/hooks/useCompanies.ts`, and ~40 other files

- **Pattern C: Toast notifications** — `useToast()` hook with `addToast({ type, title, description })` for transient user-facing messages.
  - Found in: `components/ui/toast.tsx` (defined), used in ~5-10 component files
  - **Adoption: Low.** Most components use inline errors or alert() instead.

- **Pattern D: Inline error state** — Components maintain `const [error, setError] = useState<string | null>(null)` and render `{error && <div className="text-red-600">{error}</div>}`.
  - Found in: ~15-20 component files

- **Pattern E: JavaScript `alert()` for errors** — Browser native alert dialogs for error and success messages.
  - Found in: `components/admin/bulk-editor/BulkDataEditor.tsx`, and ~3-5 other files

- **Pattern F: No error boundaries** — No React `ErrorBoundary` components are implemented for component-level crash recovery (except `PayrollErrorBoundary.tsx` which exists as a file but may not be widely applied).
  - Found in: `components/payroll/PayrollErrorBoundary.tsx` (1 file)

- **Recommended canonical pattern:** React Query for server errors, toast notifications for user-facing messages, error boundaries for crash recovery. Eliminate `alert()` and raw `console.error`.

---

## Data Fetching

### Backend — Prisma Client Instantiation

- **Pattern A: Import from `config/database.ts`** — Creates a PrismaClient with Pino query logging in development. The intended shared instance.
  - Found in: `routes/authRoutes.ts`, `routes/company.ts`, `routes/entityRoutes.ts`, `routes/fsTemplateRoutes.ts`, `services/ConsolidatedTrialBalanceService.ts`, `services/consolidationEngine.ts`, `services/GroupCOAService.ts`, `services/GroupCTALedgerService.ts`, `services/GroupRELedgerService.ts`, and ~20 other files (~30 total)

- **Pattern B: Import from `config/prisma.ts`** — Singleton pattern using `global.__prisma__` to prevent connection exhaustion in development. No logging attached.
  - Found in: `routes/admin/taxConfigRoutes.ts`, `services/payroll/DeductionService.ts`, `services/payroll/EmployeeService.ts`, `services/payroll/PayrollService.ts`, `services/payroll/PayrollReconciliationService.ts`, `services/payroll/SalaryAdvanceService.ts`, `services/payroll/TaxConfigurationService.ts` (~11 files)

- **Pattern C: `new PrismaClient()` instantiated directly** — Each file creates its own PrismaClient instance, with no sharing or singleton logic.
  - Found in: `routes/bulkEditorRoutes.ts`, `routes/glUploadRoutes.ts`, `routes/journalEntryRoutes.ts`, `services/DocumentNumberingService.ts`, `services/cleanup-service.ts`, `services/dimensionService.ts`, `services/gl-processor/GLFileProcessor.ts`, `services/gl-processor/account-management/AccountDetector.ts`, `services/gl-processor/database/UploadBatchManager.ts`, `services/gl-processor/parsers/FileParser.ts`, `services/gl-processor/validators/ValidationEngine.ts`, `services/payroll/PersonalSavingsService.ts`, `services/reporting/DimensionalBSService.ts`, `services/reporting/FinancialReportingService.ts` (~15 files)

- **Recommended canonical pattern:** Single shared import from `config/database.ts` (has logging). Merge the singleton logic from `config/prisma.ts` into it. Eliminate all direct `new PrismaClient()` calls.

### Backend — Query Patterns

- **Pattern A: Prisma ORM queries** — Standard `prisma.model.findMany()`, `create()`, `update()`, `delete()` calls.
  - Found in: All route and service files

- **Pattern B: Raw SQL via `$queryRaw`** — Complex CTEs, window functions, and multi-step aggregations that cannot be expressed in Prisma ORM.
  - Found in: `services/reporting/FinancialReportingService.ts` (8), `services/reporting/DimensionalPLService.ts` (8), `services/reporting/DimensionalBSService.ts` (6), `services/reporting/SOCEService.ts` (6), `services/reporting/CashFlowStatementService.ts` (4), `services/reporting/NotesToPLService.ts` (4), `services/reporting/NotesToFinancialsService.ts` (4), `services/ConsolidatedTrialBalanceService.ts` (2), `services/reporting/LiabilitiesAnalysisService.ts` (2) — 44 total occurrences
  - Note: This is an acceptable use case for complex analytics. Uses Prisma's tagged template literals for safe parameterization.

- **Pattern C: No pagination utility** — Each route implements skip/take pagination calculation independently with varying defaults and max limits.
  - Found in: `routes/company.ts`, `routes/bulkEditorRoutes.ts`, `routes/glUploadRoutes.ts`, `routes/journalEntryRoutes.ts`, `routes/payrollRoutes.ts`, `routes/entityRoutes.ts`, `routes/admin/taxConfigRoutes.ts` (7 files)

- **Recommended canonical pattern:** Prisma ORM for standard CRUD, `$queryRaw` for complex reporting only. Create a shared pagination utility.

### Frontend — Data Fetching

- **Pattern A: React Query hooks (`useQuery`/`useMutation`)** — Centralized query key factory, stale time configuration, automatic retry, cache invalidation helpers.
  - Found in: `hooks/usePayroll.ts`, `hooks/useEmployees.ts`, `hooks/useDeductions.ts`, `hooks/useSalaryAdvances.ts`, `hooks/useDimensions.ts` (5 hook files)

- **Pattern B: Raw `fetch()` calls in components** — Direct `fetch()` inside `useEffect` or `useCallback`, with manual `useState` for loading/error/data.
  - Found in: `components/GLUpload.tsx`, `components/ChartOfAccounts.tsx`, `components/companies/hooks/useCompanies.ts`, `components/admin/bulk-editor/BulkDataEditor.tsx`, most financial-statements tabs, most GL components, most group components — ~30+ files

- **Pattern C: `apiFetch()` wrapper from `services/api.ts`** — Adds auth headers automatically but is a thin wrapper around `fetch()` without React Query integration.
  - Found in: `services/api.ts` (defined), used in some hooks

- **Pattern D: Axios for HTTP calls** — `axios.get()` and `axios.post()` instead of native `fetch()`.
  - Found in: `hooks/useDimensions.ts` (1 file only)

- **Pattern E: Functions in `api.ts` without auth headers** — `fetchCompanyDetails()`, `processIndividualPayroll()`, `terminateEmployee()`, `deleteEmployee()`, `uploadEmployees()`, `saveEmployee()`, and ~5 others make raw `fetch()` calls without `getAuthHeaders()`.
  - Found in: `services/api.ts` (10+ functions)

- **Recommended canonical pattern:** React Query hooks for all data fetching. Always use `getAuthHeaders()`. Eliminate raw `fetch()` in components and `axios`. Migrate all `api.ts` functions to use auth headers.

---

## State Management

- **Pattern A: React Context for authentication** — Single `AuthContext` with `useAuth()` hook providing `user`, `isAuthenticated`, `login()`, `register()`, `logout()`.
  - Found in: `contexts/AuthContext.tsx` (only context in the codebase)

- **Pattern B: React Query for server state** — `QueryClientProvider` wraps the app. Server data cached with 5-minute stale time, 10-minute GC time. Query key factory in `queryClient.ts`.
  - Found in: `lib/queryClient.ts`, `hooks/*.ts` (5 files), `main.tsx`

- **Pattern C: Local `useState` for component UI state** — Each component manages its own modals, tabs, selections, form fields, loading indicators.
  - Found in: All component files (~100+ `useState` calls)

- **Pattern D: Independent company selection per feature** — Each major feature area maintains its own `selectedCompanyId` via local `useState`. No global "current company" context.
  - Found in: `components/companies/CompanyManagement.tsx`, `components/admin/bulk-editor/BulkDataEditor.tsx`, `components/payroll/PayrollManagement.tsx`, `components/admin/BankConfigurationManager.tsx` (4+ independent implementations)

- **Pattern E: `localStorage` for persistence** — Auth token and user object stored in `localStorage` under keys `"authToken"` and `"user"`.
  - Found in: `contexts/AuthContext.tsx`, `services/api.ts`

- **Pattern F: No external state library** — No Redux, Zustand, Jotai, or Recoil. All state is React Context, React Query, or local `useState`.

- **Recommended canonical pattern:** Keep AuthContext and React Query. Add a `CompanyContext` for global company selection. Form state via controlled `useState` (no react-hook-form needed at current scale). No external state library needed.

---

## Authentication / Authorization

### Backend

- **Pattern A: JWT middleware (`authenticateToken`)** — Validates `Authorization: Bearer <token>` header, attaches `req.user` with `id`, `email`, `role`, `companyId`.
  - Found in: `middleware/auth.ts` (defined), applied to all protected routes via `app.ts`

- **Pattern B: Development auth bypass (`devAuthBypass`)** — When `NODE_ENV=development` and `X-Dev-Bypass-Auth: true` header is present, creates a mock admin user and skips JWT validation.
  - Found in: `app.ts` (lines 80-96), applied to all protected route mounts

- **Pattern C: `requireRole()` middleware** — Higher-order function returning middleware that checks `req.user.role` against allowed roles.
  - Found in: `middleware/auth.ts` (defined)
  - **Adoption: 0 usages.** No route in the entire backend uses role-based authorization.

- **Pattern D: `optionalAuth()` middleware** — Attaches user if token is valid, continues silently if not.
  - Found in: `middleware/auth.ts` (defined)
  - **Adoption: 0 usages.**

- **Pattern E: No route-level authorization** — All ~140 protected routes are equally accessible to any authenticated user. No role checks, no company-scoping, no permission checks.
  - Found in: All route files

- **Recommended canonical pattern:** Use `authenticateToken` for all protected routes. Apply `requireRole()` to admin-only endpoints. Add company-scoping middleware for multi-tenant data isolation. Remove dev bypass in production builds.

### Frontend

- **Pattern A: `useAuth()` hook** — Returns auth state and methods. Used for login/logout and checking authentication status.
  - Found in: `contexts/AuthContext.tsx` (defined), used in components

- **Pattern B: `withAuth()` HOC** — Wraps components to require authentication. Shows loading spinner or "Authentication Required" message.
  - Found in: `contexts/AuthContext.tsx` (defined)
  - **Adoption: 0 usages.** No routes or components use it.

- **Pattern C: `useHasRole()` hook** — Checks if user has specific role(s).
  - Found in: `contexts/AuthContext.tsx` (defined)
  - **Adoption: 0 usages.**

- **Pattern D: `getAuthHeaders()` for API calls** — Returns headers with JWT token (production) or dev bypass header (development).
  - Found in: `services/api.ts` (defined), used in React Query hooks and some components (~88 files)

- **Pattern E: `fetch()` without auth headers** — Multiple functions in `api.ts` make requests without any authentication.
  - Found in: `services/api.ts` (10+ functions: `fetchCompanyDetails`, `processIndividualPayroll`, etc.)

- **Pattern F: No frontend route protection** — All 49 routes in `router.tsx` are directly accessible without authentication check.
  - Found in: `router.tsx`

- **Recommended canonical pattern:** Apply `withAuth()` or a route guard to the root layout. Use `getAuthHeaders()` on every API call. Implement `useHasRole()` for conditional UI rendering.

---

## Formatting and Display

### Date Formatting

- **Pattern A: `formatDateLocal()` from `dateUtils.ts`** — Timezone-safe formatting that extracts Y-M-D from string and creates noon local time to avoid timezone shifts. Includes `formatDate()` (MM/DD/YYYY), `formatDateShort()` (Jan 15, 2025), `formatDateLong()` (January 15, 2025).
  - Found in: `utils/dateUtils.ts` (defined), used in ~85 frontend files

- **Pattern B: Period representation** — Financial periods as `YYYY-MM` (month), `YYYY-QN` (quarter), `YYYY` (year), or `YYYY-MM:YYYY-MM` (range). `PeriodSelector.tsx` handles all four formats.
  - Found in: `components/common/PeriodSelector.tsx`, all reporting services and tabs

- **Pattern C: Backend date parsing** — `DateUtils.parseTransactionDate()` accepts multiple input formats (ISO, DD/MM/YYYY, DD/MMM/YY, MM/DD/YY) and normalizes to `YYYY-MM-DD`.
  - Found in: `services/gl-processor/utils/DateUtils.ts`

- **Pattern D: Manual date string manipulation** — `.slice(0, 7)` for period extraction, `.slice(0, 10)` for date extraction, `.split('-')` for component extraction.
  - Found in: Various components and services (scattered)

- **Recommended canonical pattern:** `YYYY-MM-DD` for date storage/API, `YYYY-MM` for periods, `formatDateLocal()` for display. Avoid manual string slicing.

### Currency / Number Formatting

- **Pattern A: `formatCurrency()` from `currencyUtils.ts`** — Centralized function with 50+ currency symbols, zero-decimal currency handling (UGX, KES, JPY, etc.), configurable decimals.
  - Found in: `utils/currencyUtils.ts` (defined), used in ~95 frontend files

- **Pattern B: `formatDebit()` / `formatCredit()`** — Returns empty string for zero/null, formatted amount otherwise.
  - Found in: `utils/currencyUtils.ts`

- **Pattern C: Direct `toLocaleString()` without utility** — Manual `numAmount.toLocaleString("en-US", ...)` bypassing the centralized utility.
  - Found in: `routes/bulkEditorRoutes.ts` (backend), ~11 frontend files

- **Pattern D: PDF-specific zero-decimal formatting** — PDF components use `formatCurrency(amount, currency, { decimals: 0 })` for cleaner printed output.
  - Found in: `components/financial-statements/print/pdf/formatters.ts`, all PDF document components

- **Recommended canonical pattern:** Always use `formatCurrency()` from `currencyUtils.ts`. Eliminate direct `toLocaleString()` calls.

### API Response Format

- **Pattern A: `{ success: true, <data> }`** — Most endpoints wrap responses with a `success` boolean and named data properties.
  - Found in: ~80% of endpoints across all route files

- **Pattern B: `{ success: false, error: string, message: string }`** — Error responses include short error key and user-facing message.
  - Found in: ~93% of error responses

- **Pattern C: Responses without `success` field** — Some endpoints return `{ error: "..." }` without the `success: false` wrapper, or return raw data without wrapping.
  - Found in: `routes/entityRoutes.ts` (~15 endpoints)

- **Pattern D: Pagination metadata** — List endpoints return `{ data[], total, page, pageSize, totalPages }` with pagination info.
  - Found in: `routes/payrollRoutes.ts`, `routes/journalEntryRoutes.ts`, `routes/glUploadRoutes.ts` (inconsistent structure)

- **Recommended canonical pattern:** All responses must include `success: boolean`. Errors include `error` (code) and `message` (human-readable). Data in named properties. Create a shared response helper function.

---

## Naming Conventions

### File Naming

- **Pattern A: Route files — `camelCaseRoutes.ts`** — e.g., `authRoutes.ts`, `payrollRoutes.ts`, `glUploadRoutes.ts`.
  - Exception: `company.ts` (no `Routes` suffix)
  - Found in: `routes/` (12/13 follow pattern)

- **Pattern B: Service files — `PascalCaseService.ts`** — e.g., `PayrollService.ts`, `ConsolidatedTrialBalanceService.ts`.
  - Exceptions: `payrollMath.ts`, `consolidationEngine.ts`, `cleanup-service.ts`, `gl-worker.ts`
  - Found in: `services/` (~30/40 follow pattern)

- **Pattern C: Component files — `PascalCase.tsx`** — e.g., `PayrollManagement.tsx`, `GLUpload.tsx`.
  - Found in: All component files (100% adherence)

- **Pattern D: Hook files — `useFeatureName.ts`** — e.g., `usePayroll.ts`, `useEmployees.ts`.
  - Found in: All hook files (100% adherence)

- **Pattern E: Utility files — `camelCaseUtils.ts`** — e.g., `currencyUtils.ts`, `dateUtils.ts`.
  - Exceptions: `AmountUtils.ts`, `DateUtils.ts`, `StringUtils.ts` (backend uses PascalCase)
  - Found in: Frontend utils (100%), backend utils (~50%)

- **Recommended canonical pattern:** Routes: `featureRoutes.ts`. Services: `FeatureService.ts`. Components: `Feature.tsx`. Hooks: `useFeature.ts`. Utilities: `featureUtils.ts` (camelCase).

### Folder Structure

- **Pattern A: Feature-based module folders with kebab-case** — e.g., `financial-statements/`, `journal-entries/`, `bulk-editor/`, `recurring-templates/`.
  - Found in: Frontend component modules

- **Pattern B: Feature folders without kebab-case** — e.g., `payroll/`, `admin/`, `companies/`, `entities/`, `groups/`.
  - Found in: Frontend component modules

- **Pattern C: Internal module structure** — Some modules have `components/`, `hooks/`, `types/`, `utils/`, `modals/` subfolders. Others are flat.
  - Well-structured: `companies/`, `entities/`, `financial-statements/`, `gl/`, `groups/`, `payroll/`
  - Flat: `admin/`, `common/`, `ui/`

- **Pattern D: Empty placeholder folders** — `common/Filters/`, `common/Forms/`, `common/Modals/`, `common/Table/` exist but are empty.
  - Found in: `components/common/`

- **Recommended canonical pattern:** All feature folders use kebab-case if multi-word. Internal structure uses `components/`, `hooks/`, `types/`, `modals/` subfolders when the module has more than 5 files.

### Function and Variable Naming

- **Pattern A: Action verb prefix for service methods** — `createEmployee()`, `updateEmployee()`, `deleteEmployee()`, `getTrialBalance()`, `calculatePAYE()`, `syncChartOfAccounts()`.
  - Found in: All service files (consistent)

- **Pattern B: Anonymous inline route handlers** — All route handlers are unnamed arrow functions inside `router.get()`, `router.post()`, etc.
  - Found in: All route files (100%)

- **Pattern C: Boolean variables with `is`/`has`/`can`/`should` prefix** — `isValid`, `isLoading`, `isActive`, `hasSavings`, `shouldProcess`.
  - Found in: ~90% of boolean declarations

- **Pattern D: Generic variable names** — `data`, `result`, `response`, `item`, `temp` used where specific names would be clearer.
  - Found in: ~40 files — e.g., `const data = await response.json()` instead of `const companyData = ...`

- **Pattern E: Plural names for collections** — `companies`, `employees`, `transactions`, `accounts`.
  - Found in: ~85% of collection declarations

- **Recommended canonical pattern:** Service methods: verb prefix. Booleans: `is`/`has`/`can`/`should`. Collections: plural. Avoid generic names (`data`, `result`, `response`).

### API Route Paths

- **Pattern A: Plural resource names with kebab-case** — `/api/companies`, `/api/payroll/employees`, `/api/journal-entries`, `/api/exchange-rates`, `/api/consolidation-groups`.
  - Found in: All route files (95% adherence)

- **Pattern B: Nested resources** — `/api/consolidation-groups/:groupId/chart-of-accounts`, `/api/payroll/employees/:id/terminate`.
  - Found in: `routes/company.ts`, `routes/payrollRoutes.ts`

- **Pattern C: camelCase query parameters** — `?companyId=X&employmentType=Y&pageSize=50`.
  - Found in: All route files (100% adherence)

- **Recommended canonical pattern:** Plural resources, kebab-case paths, camelCase query parameters. Consistent pattern — minimal changes needed.

---

## File and Folder Structure

- **Pattern A: Monorepo with npm workspaces** — Root `package.json` defines `packages/*` workspaces. `concurrently` runs frontend + backend dev servers.
  - Found in: Root `package.json`

- **Pattern B: Backend follows route → service → data layer** — Routes in `routes/`, business logic in `services/`, database via Prisma, validation schemas in `validation/`, middleware in `middleware/`.
  - Found in: `packages/backend/src/`

- **Pattern C: Frontend follows feature-module pattern** — Each major feature (companies, payroll, groups, GL, entities, financial-statements) has its own folder with components, hooks, types, utils, and modals subfolders.
  - Found in: `packages/frontend/src/components/`

- **Pattern D: Business logic in route files** — Several route files contain significant business logic that should live in services. `payrollRoutes.ts` (3,712 lines), `glUploadRoutes.ts` (2,395 lines), `company.ts` (2,248 lines).
  - Found in: `routes/payrollRoutes.ts`, `routes/glUploadRoutes.ts`, `routes/company.ts`

- **Pattern E: Unused packages** — `packages/database/` and `packages/shared/` are empty. Database schema lives in `packages/backend/prisma/` instead.
  - Found in: `packages/database/`, `packages/shared/`

- **Pattern F: Ad-hoc files in project root** — SQL scripts, PowerShell scripts, database dumps, and an accidental env file (`-Kiwanukaphil.env`) cluttering the root.
  - Found in: Project root

- **Pattern G: `New folder` directories** — Both root and `packages/` contain directories literally named "New folder" with unknown purpose.
  - Found in: Root, `packages/`

- **Recommended canonical pattern:** Move business logic from route files into services. Either populate or remove `packages/database/` and `packages/shared/`. Move ad-hoc scripts to a `scripts/` directory. Remove empty and accidental directories.
