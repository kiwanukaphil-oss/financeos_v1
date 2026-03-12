# FinanceOS Remediation Plan

Date: 2026-03-11
Origin: Production Readiness Review (`docs/PRODUCTION_READINESS_REVIEW_2026-03-11.md`)

## Purpose

This document translates the findings of the 2026-03-11 Production Readiness Review into
an actionable, phased remediation plan. Each phase is a self-contained unit of work that
can be completed, tested, and committed independently.

A future developer picking up any phase should be able to understand what needs to change,
why it needs to change, where the relevant code lives, and how to verify the work is done.

## How to Use This Document

1. Work the phases in order (1 → 6). The dependency map at the bottom shows which phases
   can be parallelised.
2. Each task has a checkbox. Mark it done when the work is committed and verified.
3. After completing a phase, run `npm run test` and `npx tsc --noEmit` in `packages/backend`
   to confirm nothing is broken.
4. Update `REVIEW_BRIEF.md` after each phase with files changed and ADRs applied.

## Existing ADRs That Apply

These decisions are already accepted and documented. The remediation work implements them
rather than inventing new patterns.

| ADR | Relevance |
|-----|-----------|
| ADR-001 (Error Handling) | `asyncHandler`, `AppError`, Zod validation middleware |
| ADR-002 (Data Access Layer) | Single Prisma import from `config/database.ts` |
| ADR-003 (Frontend Data Fetching) | All API calls through `apiFetch()` with auth headers |
| ADR-004 (Logging) | Pino loggers only, no `console.log` |
| ADR-006 (Auth & Authorization) | Dev bypass gating, `requireRole()`, `requireCompanyAccess`, `ProtectedLayout` |
| ADR-010 (Naming) | camelCase files, PascalCase classes, boolean prefixes |

Read each ADR in `docs/decisions/` before starting the related phase.

---

## Phase 1: Secrets & Data Leakage

**Priority:** P0 — do first, before any other work.
**Estimated scope:** Small (4 tasks).
**Review finding:** #3 (Sensitive data can leak through logs and source control).

### Why This Is Urgent

The file `-Kiwanukaphil.env` is tracked in git and contains `DATABASE_URL`,
`POSTGRES_PASSWORD`, and `JWT_SECRET`. Even after removal from the working tree, these
values remain in git history. The error handler also logs raw request bodies, which can
include passwords, bank details, and payroll data.

### Tasks

- [ ] **1a. Remove `-Kiwanukaphil.env` from git tracking**

  ```bash
  git rm --cached -- "-Kiwanukaphil.env"
  ```

  Do NOT delete the file from disk — only untrack it. The owner may still need the
  credentials for local development.

- [ ] **1b. Harden `.gitignore` against secret files**

  Add these patterns to the root `.gitignore` if not already present:

  ```
  # Environment and secret files
  *.env
  .env.*
  !.env.example
  *.dump
  *.sql
  ```

  Also ensure these ad-hoc files in the project root are gitignored:
  - `financeos_backup.dump`
  - `*.ps1` scripts (or move them to a `scripts/` directory)

- [ ] **1c. Redact sensitive fields in the error handler**

  **File:** `packages/backend/src/middleware/errorHandler.ts` (around line 178)

  Currently the handler logs `req.body` verbatim:

  ```typescript
  request: {
    method: req.method,
    url: req.originalUrl,
    body: req.body,          // <-- leaks passwords, tokens, bank details
    params: req.params,
    query: req.query,
  }
  ```

  Replace `body: req.body` with a redacted copy. Create a small helper in the same file
  or in `packages/backend/src/utils/redact.ts`:

  ```typescript
  const SENSITIVE_KEYS = [
    'password', 'token', 'secret', 'jwt', 'authorization',
    'bankAccountNumber', 'accountNumber', 'sortCode',
    'nssf', 'tin', 'nationalId',
  ];

  /**
   * Returns a shallow copy of obj with sensitive fields replaced by '[REDACTED]'.
   * Only checks top-level keys (case-insensitive match).
   */
  function redactSensitiveFields(obj: Record<string, unknown>): Record<string, unknown> {
    if (!obj || typeof obj !== 'object') return obj;
    const redacted = { ...obj };
    for (const key of Object.keys(redacted)) {
      if (SENSITIVE_KEYS.some(s => key.toLowerCase().includes(s.toLowerCase()))) {
        redacted[key] = '[REDACTED]';
      }
    }
    return redacted;
  }
  ```

  Then use it: `body: redactSensitiveFields(req.body)`.

  **ADR note:** Consider amending ADR-004 to mandate redaction before logging request data.

- [ ] **1d. Rotate all exposed credentials**

  After the env file is untracked and pushed:
  1. Change the PostgreSQL password.
  2. Generate a new `JWT_SECRET` (at least 64 random characters).
  3. Update `DATABASE_URL` in all active `.env` files.
  4. Invalidate any existing JWT tokens (changing the secret does this automatically).

  This is an ops task, not a code task.

### Verification

```bash
# Confirm env file is no longer tracked
git ls-files | grep -i env           # should not list -Kiwanukaphil.env

# Confirm error handler does not log raw body
grep -n "body: req.body" packages/backend/src/middleware/errorHandler.ts
# should return no matches
```

---

## Phase 2: Authentication & Tenant Isolation

**Priority:** P0 — must happen before any production use.
**Estimated scope:** Medium-Large (10 tasks).
**Review findings:** #1 (Identity/tenant isolation) and #6 (Frontend auth integration).
**Primary ADR:** ADR-006 (Authentication & Authorization) — read this ADR in full before starting.

### Background

ADR-006 was written during the consolidation work and accepted. It describes the target
state for auth and tenant isolation. The code has not yet been updated to match. This
phase implements ADR-006.

### Tasks

- [ ] **2a. Gate the dev auth bypass behind a dedicated env var**

  **File:** `packages/backend/src/app.ts` (lines 94-111)

  Current code activates the bypass whenever `NODE_ENV === 'development'`. Per ADR-006,
  change this to require both conditions:

  ```typescript
  const isDevBypassEnabled =
    process.env.NODE_ENV === 'development' &&
    process.env.ENABLE_DEV_AUTH_BYPASS === 'true';
  ```

  Only mount the bypass middleware when `isDevBypassEnabled` is true.

  **Also update:** `.env.example` to document the new variable.

- [ ] **2b. Remove placeholder auth from GL upload routes**

  **File:** `packages/backend/src/routes/glUploadRoutes.ts` (lines 102-120)

  The route currently replaces the authenticated user with a hardcoded `temp_user` string.
  Remove this override. The route should use `req.user` as set by the auth middleware,
  just like every other route.

  Search for `temp_user` across the codebase to ensure no other references remain.

- [ ] **2c. Create `requireCompanyAccess` middleware**

  **New file:** `packages/backend/src/middleware/companyScope.ts`

  ADR-006 provides the exact implementation. The middleware should:
  1. Extract `companyId` from `req.params`, `req.query`, or `req.body` (in that order).
  2. If no `companyId` is present, pass through (not all routes are company-scoped).
  3. If the user has role `admin`, pass through.
  4. Otherwise, verify `user.companyId === companyId`. If not, throw `AppError` with 403.

  Use `asyncHandler` from ADR-001. Use `AppError` for the 403 response.

  Add the standard header block comment per project conventions.

- [ ] **2d. Apply `requireRole()` to admin-only routes**

  **Files:** `packages/backend/src/app.ts` and individual route files.

  The following route groups should require admin or manager role:
  - `/api/admin/*` (tax config, jurisdictions, bulk editor) — admin only
  - Delete operations on employees, companies — admin or manager
  - Payroll approval workflows — manager or admin

  `requireRole()` already exists in `packages/backend/src/middleware/auth.ts`. It is
  currently defined but applied to zero routes. Apply it per the examples in ADR-006.

- [ ] **2e. Wire `requireCompanyAccess` to company-scoped routes**

  **Status:** Deferred. The middleware exists at `packages/backend/src/middleware/companyScope.ts`
  but is not yet applied to any routes. Wire it after integration tests (Phase 5) are in
  place so tenant isolation can be validated properly.

  **How the middleware works:** It checks `req.params.companyId || req.query.companyId ||
  req.body?.companyId`. If no companyId is found, it passes through (no-op). If found,
  admins pass through; non-admins must have a matching `user.companyId`.

  **Impact analysis (performed 2026-03-11):**

  Safe to wire — companyId is consistently present:
  - `dimensionRoutes.ts` — companyId in path params on all routes
  - `entityRoutes.ts` — companyId in query on all routes
  - `payrollRoutes.ts` — companyId in query/body on all routes

  Safe but some routes pass through unchecked (companyId absent):
  - `companyRoutes.ts` — `GET /` (list all companies) has no companyId, passes through
  - `glUploadRoutes.ts` — `GET /templates/download` has no companyId, passes through
  - `companyLedgerRoutes.ts` — `PUT /re/entry/:entryId` has only entryId, passes through
  - `journalEntryRoutes.ts` — action routes (`/:id/submit`, `/:id/approve`) have only
    the journal entry ID, no companyId — passes through unchecked

  DO NOT apply without additional work:
  - `groupLedgerRoutes.ts` — uses `groupId`, not `companyId`. Needs a separate
    `requireGroupAccess` middleware that checks group membership.
  - `fsTemplateRoutes.ts` — uses `entityId` + `entityType` (can be company OR group).
    Needs custom access logic that dispatches to company or group check based on type.

  **Gaps that remain even after wiring:**
  1. Routes that reference resources by ID only (journal entries, ledger entries) slip
     through. These need the handler itself to verify ownership after fetching the record.
  2. Group-level access control requires a new `requireGroupAccess` middleware.
  3. `fsTemplateRoutes` needs a dual-context access check.

  **Recommended approach:**
  1. Wire to the 3 fully-compatible files first (dimension, entity, payroll) in `app.ts`.
  2. Wire to the 4 conditionally-compatible files (company, glUpload, companyLedger,
     journalEntry) — the no-companyId routes will just pass through harmlessly.
  3. Build `requireGroupAccess` for groupLedger and fsTemplate routes.
  4. Add per-handler ownership checks for ID-only routes as part of Phase 5 tests.

  For group-level routes (`groupLedgerRoutes.ts`), a similar pattern should check group
  membership. Consider creating a `requireGroupAccess` middleware using the same pattern.

- [ ] **2f. Derive audit fields from `req.user` — stop accepting from request body**

  **Files:**
  - `packages/backend/src/routes/companyLedgerRoutes.ts` (lines 69-89, 96-116, 125-142, 163-190)
  - `packages/backend/src/routes/groupLedgerRoutes.ts` (lines 74-91, 101-120, 130-147, 303-318, 371-418)

  Currently these routes do:
  ```typescript
  const createdBy = req.body.createdBy || 'USER';
  ```

  Change all of them to:
  ```typescript
  const createdBy = (req as any).user?.email || (req as any).user?.id;
  ```

  Never accept `createdBy`, `updatedBy`, or `closedBy` from the client. The authenticated
  principal is the sole source of truth for audit actor identity.

  **Search command to find all instances:**
  ```bash
  grep -rn "req.body.createdBy\|req.body.updatedBy\|req.body.closedBy" packages/backend/src/
  ```

- [ ] **2g. Frontend: wrap router in `ProtectedLayout`**

  **File:** `packages/frontend/src/router.tsx`

  Per ADR-006, create a `ProtectedLayout` component that:
  1. Checks `useAuth().isAuthenticated`.
  2. Shows a loading spinner while auth state is resolving.
  3. Redirects to `/login` if not authenticated.
  4. Renders `<AppLayout />` if authenticated.

  Replace the direct `<AppLayout />` usage in the route tree with `<ProtectedLayout />`.
  The `/login` and `/register` routes should remain outside the protected wrapper.

- [ ] **2h. Frontend: replace hardcoded user identity in AppLayout**

  **File:** `packages/frontend/src/layouts/AppLayout.tsx` (lines 400-410)

  Currently displays hardcoded `System Admin` / `admin@financeos.com`. Replace with:
  ```typescript
  const { user } = useAuth();
  // Then render user.name and user.email
  ```

- [ ] **2i. Frontend: remove hardcoded `X-Dev-Bypass-Auth` headers from hooks**

  **Files:**
  - `packages/frontend/src/hooks/useDimensions.ts` (8 occurrences across lines 97-414)
  - Any other files found by: `grep -rn "Dev-Bypass-Auth" packages/frontend/src/`

  Remove every hardcoded `'X-Dev-Bypass-Auth': 'true'` header. These hooks should use
  the centralised `apiFetch()` function from `packages/frontend/src/services/api.ts`,
  which handles auth headers via `getAuthHeaders()`.

- [ ] **2j. Frontend: route all API calls through `apiFetch()`**

  **File:** `packages/frontend/src/services/api.ts` and all hook/component files that
  call `fetch()` directly.

  Per ADR-003, all API calls must go through the centralised fetch wrapper. Find direct
  `fetch()` calls:
  ```bash
  grep -rn "fetch(" packages/frontend/src/ --include="*.ts" --include="*.tsx" | grep -v "apiFetch\|node_modules\|api.ts"
  ```

  Replace each with `apiFetch()` or an appropriate function from `api.ts`.

### Verification

```bash
# Dev bypass is gated
grep -n "ENABLE_DEV_AUTH_BYPASS" packages/backend/src/app.ts
# should show the new env var check

# No temp_user references
grep -rn "temp_user" packages/backend/src/
# should return no matches

# No client-supplied audit fields
grep -rn "req.body.createdBy\|req.body.updatedBy\|req.body.closedBy" packages/backend/src/
# should return no matches

# No hardcoded bypass headers in frontend
grep -rn "Dev-Bypass-Auth" packages/frontend/src/
# should return no matches

# All backend tests still pass
cd packages/backend && npm run test
```

---

## Phase 3: SQL Injection Surface Elimination

**Priority:** P0 — must happen before any production use.
**Estimated scope:** Large (4 tasks, 33 queries to convert).
**Review finding:** #2 (SQL injection surface).
**New ADR required:** ADR-011 (Raw SQL Policy).

### Background

The reporting layer uses `prisma.$queryRawUnsafe()` in 33 places across 7 service files.
This function accepts a plain string and does NOT parameterise inputs. Values like company
IDs, date ranges, and dimension names are interpolated directly into the SQL string.

Prisma provides `prisma.$queryRaw` which uses tagged template literals for automatic
parameterisation. Most of these queries can be converted directly.

### Tasks

- [ ] **3a. Audit and classify all 33 `$queryRawUnsafe` calls**

  Run this to get the full list:
  ```bash
  grep -rn "queryRawUnsafe" packages/backend/src/
  ```

  For each call, document in a table:
  - File and line number
  - What values are interpolated
  - Whether those values originate from user input (route params/query/body) or internal
    service logic
  - Whether the query has dynamic column/table names (these cannot be parameterised)

  The files to audit:
  - `packages/backend/src/services/reporting/SOCEService.ts`
  - `packages/backend/src/services/reporting/DimensionalPLService.ts`
  - `packages/backend/src/services/reporting/DimensionalBSService.ts`
  - `packages/backend/src/services/reporting/NotesToPLService.ts`
  - `packages/backend/src/services/reporting/NotesToFinancialsService.ts`
  - `packages/backend/src/services/reporting/CashFlowStatementService.ts`
  - `packages/backend/src/services/reporting/LiabilitiesAnalysisService.ts`

- [ ] **3b. Convert queries to parameterised `prisma.$queryRaw`**

  For queries that interpolate values (IDs, dates, amounts), convert from:

  ```typescript
  // UNSAFE — string interpolation
  const result = await prisma.$queryRawUnsafe(`
    SELECT ... FROM "TransactionLine" tl
    WHERE tl."companyId" = '${companyId}'
    AND tl."transactionDate" <= '${endDate}'
  `);
  ```

  To:

  ```typescript
  // SAFE — parameterised via tagged template literal
  const result = await prisma.$queryRaw`
    SELECT ... FROM "TransactionLine" tl
    WHERE tl."companyId" = ${companyId}
    AND tl."transactionDate" <= ${endDate}
  `;
  ```

  Note: `$queryRaw` uses a tagged template literal (backtick, not parenthesis). Prisma
  automatically converts `${variable}` expressions into SQL parameters. Do NOT use
  `$queryRaw(string)` — that is NOT parameterised.

- [ ] **3c. Handle dynamic column/table names with strict allowlists**

  Some queries may build SQL dynamically based on dimension names or column selections.
  These cannot be parameterised because SQL parameters only work for values, not
  identifiers.

  For these cases, create a validation utility:

  ```typescript
  // packages/backend/src/utils/sqlSafety.ts

  const ALLOWED_DIMENSION_COLUMNS = [
    'department', 'businessSegment', 'project', 'costCenter',
    'region', 'product', 'customer', 'channel',
  ] as const;

  /**
   * Validates that a column name is in the allowed list.
   * Throws AppError if not, preventing SQL injection via dynamic identifiers.
   */
  export function validateDimensionColumn(column: string): string {
    if (!ALLOWED_DIMENSION_COLUMNS.includes(column as any)) {
      throw new AppError(
        `Invalid dimension column: ${column}`,
        400,
        'INVALID_DIMENSION'
      );
    }
    return `"${column}"`;  // safe to interpolate because it passed the allowlist
  }
  ```

  Apply this validator wherever a column name is dynamically selected.

- [ ] **3d. Write ADR-011: Raw SQL Policy**

  **New file:** `docs/decisions/ADR-011-raw-sql-policy.md`

  The ADR should document:
  - `$queryRawUnsafe` is prohibited in new code.
  - All new raw SQL must use `$queryRaw` with tagged template literals.
  - Dynamic identifiers (column/table names) must pass through an allowlist validator.
  - Any remaining `$queryRawUnsafe` usage must have an inline comment explaining why
    `$queryRaw` is insufficient and what safeguards are in place.

### Verification

```bash
# Count remaining unsafe queries (target: 0)
grep -rn "queryRawUnsafe" packages/backend/src/ | wc -l

# If any remain, each must have an explanatory comment
grep -B2 "queryRawUnsafe" packages/backend/src/ | grep "// JUSTIFIED"

# All backend tests still pass
cd packages/backend && npm run test
```

---

## Phase 4: God File Decomposition

**Priority:** P1 — needed for professional-team maintainability.
**Estimated scope:** Large (6 tasks, each is a significant refactor).
**Review finding:** #4 (Codebase has too many god files).

### Guiding Principles

- Split by responsibility, not by file size. Each resulting file should have one reason
  to change.
- Backend route files should follow the pattern: **route definition → controller function
  → service call**. The route file should only define HTTP concerns (parsing params,
  calling the controller, sending the response). Business logic belongs in services.
- Frontend components should follow the pattern: **data hook → container component →
  presentational component**. The hook manages server state, the container manages local
  state and orchestration, and presentational components are stateless renderers.
- Each split should be a standalone commit. Run tests before and after.

### Tasks

- [ ] **4a. Split `payrollRoutes.ts` (2718 lines)**

  **File:** `packages/backend/src/routes/payrollRoutes.ts`

  Suggested decomposition:
  - `routes/payroll/employeeRoutes.ts` — employee CRUD, bulk upload
  - `routes/payroll/payrollProcessingRoutes.ts` — payroll calculation, approval, payment
  - `routes/payroll/advanceRoutes.ts` — salary advance management
  - `routes/payroll/savingsRoutes.ts` — personal savings management
  - `routes/payroll/bankFileRoutes.ts` — bank file generation and management
  - `routes/payroll/index.ts` — barrel file that mounts all sub-routers

  Each route handler should be thin: parse request, call service, send response. Any
  business logic currently inline in the route should be moved to the appropriate service
  in `services/payroll/`.

- [ ] **4b. Split `glUploadRoutes.ts` (1939 lines)**

  **File:** `packages/backend/src/routes/glUploadRoutes.ts`

  Suggested decomposition:
  - `routes/glUpload/uploadRoutes.ts` — file upload, validation, batch creation
  - `routes/glUpload/batchRoutes.ts` — batch status, approval, retry
  - `routes/glUpload/accountApprovalRoutes.ts` — new account detection and approval
  - `routes/glUpload/index.ts` — barrel file

  Much of the orchestration logic should already be in `GLFileProcessor`. If it isn't,
  move it there as part of this task.

- [ ] **4c. Split `companyRoutes.ts` (1762 lines)**

  **File:** `packages/backend/src/routes/companyRoutes.ts`

  Suggested decomposition:
  - `routes/company/companyRoutes.ts` — company CRUD, settings
  - `routes/company/accountRoutes.ts` — chart of accounts per company
  - `routes/company/consolidationRoutes.ts` — consolidation groups, subsidiaries, FX
  - `routes/company/reportRoutes.ts` — company-level report generation
  - `routes/company/index.ts` — barrel file

- [ ] **4d. Split `PayrollProcessing.tsx` (1973 lines)**

  **File:** `packages/frontend/src/components/payroll/components/PayrollProcessing.tsx`

  Suggested decomposition:
  - `hooks/usePayrollProcessing.ts` — data fetching, mutation, and processing state
  - `PayrollProcessingContainer.tsx` — orchestration, step management
  - `PayrollCalculationView.tsx` — calculation display and editing
  - `PayrollApprovalView.tsx` — approval workflow UI
  - `PayrollSummaryView.tsx` — summary and totals display

- [ ] **4e. Split `AccountLedgerTab.tsx` (1889 lines)**

  **File:** `packages/frontend/src/components/gl/tabs/AccountLedgerTab.tsx`

  Suggested decomposition:
  - `hooks/useAccountLedger.ts` — data fetching, filtering, pagination
  - `AccountLedgerContainer.tsx` — orchestration
  - `AccountLedgerTable.tsx` — table rendering
  - `AccountLedgerFilters.tsx` — filter controls
  - `AccountLedgerSummary.tsx` — totals and balance display

- [ ] **4f. Split `ChartOfAccounts.tsx` (1797 lines)**

  **File:** `packages/frontend/src/components/ChartOfAccounts.tsx`

  Suggested decomposition:
  - `hooks/useChartOfAccounts.ts` — data fetching, mutations
  - `ChartOfAccountsContainer.tsx` — orchestration
  - `AccountTree.tsx` — hierarchical account display
  - `AccountForm.tsx` — add/edit account form
  - `AccountImportExport.tsx` — bulk operations

### Verification

After each split:
```bash
# Backend tests still pass
cd packages/backend && npm run test

# TypeScript still compiles
cd packages/backend && npx tsc --noEmit
cd packages/frontend && npx tsc --noEmit

# Frontend still builds
cd packages/frontend && npm run build

# No file exceeds ~500 lines
find packages/backend/src/routes -name "*.ts" | xargs wc -l | sort -rn | head -10
```

---

## Phase 5: Test Coverage Expansion

**Priority:** P1 — needed to validate the security work and prevent regressions.
**Estimated scope:** Large (5 tasks).
**Review finding:** #7 (Test strategy too narrow for risk profile).

### Background

The existing test suite has 170 passing characterization tests across 8 files, but they
cover only pure utility functions. The highest-risk areas (auth, tenant isolation, route
behaviour, reporting correctness) have zero test coverage.

### Tasks

- [ ] **5a. Set up integration test infrastructure**

  **New files:**
  - `packages/backend/tests/integration/setup.ts` — test database connection, seed data,
    cleanup between tests
  - `packages/backend/tests/integration/helpers.ts` — factory functions for creating test
    users, companies, transactions

  Requirements:
  - Use a separate test database (e.g. `financeos_test`).
  - Use `supertest` to make HTTP requests against the Express app.
  - Seed known data before each test suite, clean up after.
  - Create helper functions to generate valid JWT tokens for test users with different
    roles and company assignments.

- [ ] **5b. Auth integration tests**

  **New file:** `packages/backend/tests/integration/auth.test.ts`

  Test cases:
  - Request without JWT returns 401.
  - Request with expired JWT returns 401.
  - Request with valid JWT succeeds.
  - Dev bypass header is ignored when `ENABLE_DEV_AUTH_BYPASS` is not set.
  - Dev bypass header works when `ENABLE_DEV_AUTH_BYPASS=true` and `NODE_ENV=development`.
  - `requireRole('admin')` rejects non-admin users with 403.
  - `requireRole('admin', 'manager')` accepts both roles.

- [ ] **5c. Tenant isolation tests**

  **New file:** `packages/backend/tests/integration/tenantIsolation.test.ts`

  Test cases:
  - User assigned to Company A cannot access Company B's data.
  - User assigned to Company A can access Company A's data.
  - Admin user can access any company's data.
  - Company ID in params, query, and body are all checked.
  - Group-level routes enforce group membership.

- [ ] **5d. Reporting correctness tests**

  **New files:** `packages/backend/tests/integration/reporting/*.test.ts`

  Create fixture data sets with known transactions, then verify:
  - Trial balance debits equal credits.
  - P&L revenue minus expenses equals net income.
  - Balance sheet assets equal liabilities plus equity.
  - SOCE opening balance plus movements equals closing balance.
  - Retained earnings calculation matches expected value.

  Use snapshot testing or explicit assertions against known expected totals.

- [ ] **5e. Frontend smoke tests**

  **New files:** `packages/frontend/tests/*.test.tsx`

  Set up Vitest + React Testing Library for the frontend. Test:
  - Unauthenticated user is redirected to `/login`.
  - Authenticated user can access the dashboard.
  - Admin-only UI elements are hidden for non-admin users.
  - Key navigation flows work (sidebar links render correct pages).

### Verification

```bash
# All tests pass (characterization + integration)
cd packages/backend && npm run test

# Frontend tests pass
cd packages/frontend && npm run test
```

---

## Phase 6: Performance & Scale

**Priority:** P2 — needed for long-term correctness and production scale.
**Estimated scope:** Medium-Large (5 tasks).
**Review finding:** #5 (Performance and scaling risks).

### Tasks

- [ ] **6a. Add route-level code splitting to the frontend router**

  **File:** `packages/frontend/src/router.tsx`

  Replace eager imports with `React.lazy()`:

  ```typescript
  // Before
  import Dashboard from './components/Dashboard';

  // After
  const Dashboard = React.lazy(() => import('./components/Dashboard'));
  ```

  Wrap the route outlet in `<Suspense fallback={<LoadingSpinner />}>`.

  This should reduce the initial bundle from ~4.96 MB to well under 1 MB for the first
  load, with each route loading on demand.

- [ ] **6b. Remove React Query Devtools from the production bundle**

  **File:** `packages/frontend/src/main.tsx` (line 21)

  Either:
  - Use the lazy-loaded devtools: `@tanstack/react-query-devtools/build/lib/index.prod.js`
  - Or conditionally import only in development:
    ```typescript
    const ReactQueryDevtools = import.meta.env.DEV
      ? React.lazy(() => import('@tanstack/react-query-devtools').then(m => ({ default: m.ReactQueryDevtools })))
      : () => null;
    ```

- [ ] **6c. Replace hardcoded account code `30400` with company configuration**

  **File:** `packages/backend/src/services/reporting/FinancialReportingService.ts`
  (lines 245, 275, 296, 317, 478)

  The code assumes retained earnings is always account `30400`. This should be driven
  by company configuration — either:
  - A `retainedEarningsAccountCode` field on the `Company` model.
  - Or a lookup by account `functionCategory` (e.g. `RETAINED_EARNINGS`).

  The second approach is more robust since it doesn't require manual configuration per
  company. Check whether `functionCategory` already exists on the `Account` model in the
  Prisma schema.

- [ ] **6d. Migrate `transactionDate` and `postingDate` from String to DateTime**

  **File:** `packages/backend/prisma/schema.prisma` (around line 195)

  This is a data migration that requires:
  1. Add new `DateTime` columns alongside the existing `String` columns.
  2. Write a migration script that parses the ISO strings and populates the new columns.
  3. Update all service code that reads/writes these fields.
  4. Drop the old `String` columns.

  **Warning:** This is the highest-risk task in the plan. It touches every reporting
  service and many route files. Do this only after Phases 1-5 are stable and the test
  suite from Phase 5 is in place to catch regressions.

  The existing schema comment says strings were chosen "to avoid timezone issues". The
  correct solution is `DateTime` columns with explicit UTC storage and timezone-aware
  formatting at the application layer.

- [ ] **6e. Optimise reporting N+1 queries**

  **File:** `packages/backend/src/services/reporting/FinancialReportingService.ts`
  (lines 159-188 loop, lines 458-543 per-account queries)

  The current code loops through every account and runs a separate balance query per
  account. Replace with:
  1. A single query that aggregates balances for all accounts at once (GROUP BY account).
  2. Map the results in application code.

  Alternatively, create a database view or materialised view for trial balance data if
  the query is complex enough to justify it.

### Verification

```bash
# Frontend bundle size
cd packages/frontend && npm run build
# Main chunk should be well under 1 MB

# All tests pass after schema migration
cd packages/backend && npm run test

# Type checking
cd packages/backend && npx tsc --noEmit
cd packages/frontend && npx tsc --noEmit
```

---

## Phase Dependency Map

```
Phase 1 (Secrets)  ─── no dependencies, do immediately
       │
       ▼
Phase 2 (Auth)     ─── depends on Phase 1 (need rotated credentials)
       │
       │         Phase 3 (SQL Safety) ─── can run in parallel with Phase 2
       │                │
       ▼                ▼
Phase 4 (God Files) ─── after Phases 2 + 3 (avoid merge conflicts)
       │
       ▼
Phase 5 (Tests) ─── after Phase 2 (tests validate auth work)
       │
       ▼
Phase 6 (Performance) ─── last, after the codebase is stable and tested
```

**Phases 2 and 3 can run in parallel** if two developers are available.
All other phases are sequential.

---

## Tracking

After completing each phase, update this document by checking the boxes and recording
the completion date. Also update `REVIEW_BRIEF.md` with files changed and ADRs applied.

| Phase | Status | Completed |
|-------|--------|-----------|
| 1. Secrets & Data Leakage | Not started | — |
| 2. Auth & Tenant Isolation | Not started | — |
| 3. SQL Injection Surface | Not started | — |
| 4. God File Decomposition | Not started | — |
| 5. Test Coverage Expansion | Not started | — |
| 6. Performance & Scale | Not started | — |
