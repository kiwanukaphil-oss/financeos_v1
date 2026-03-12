# FinanceOS Production Readiness Review

Date: 2026-03-11

## Verdict

This codebase is not yet at a standard I would consider safe for a professional team to maintain in production.

It has real substance: the domain model is ambitious, the backend and frontend both build successfully, and the backend test suite currently passes (`8` files, `170` tests). But the implementation still behaves like a feature-rich prototype more than a production-grade platform. The biggest blockers are trust boundaries, SQL safety, audit integrity, and module sprawl.

## What Is Working

- The monorepo split between `packages/backend` and `packages/frontend` is understandable.
- Prisma gives the data layer a single source of truth and the schema models a serious accounting/payroll domain.
- There is an attempt at shared patterns for logging, validation, and error handling.
- Backend TypeScript build passes.
- Frontend production build passes.

## Key Evidence From Verification

- Backend build: pass
- Backend tests: pass (`170` tests), but they are mostly characterization tests under `packages/backend/tests/characterization`
- Frontend build: pass, but Vite emits a large bundle warning and produces a main chunk of about `4.96 MB` minified

## Critical Findings

### 1. Identity, tenant isolation, and audit boundaries are not production-grade

Evidence:

- `packages/backend/src/app.ts:45-53` uses a production CORS allowlist that only permits localhost.
- `packages/backend/src/app.ts:94-111` enables a header-based development auth bypass across all protected routes.
- `packages/backend/src/routes/glUploadRoutes.ts:102-120` replaces request user context with a placeholder `temp_user`.
- `packages/backend/src/routes/payrollRoutes.ts:64-103` accepts `req.body`/`req.query.companyId` directly with no visible ownership check.
- `packages/backend/src/routes/companyRoutes.ts:1563-1580` and `packages/backend/src/routes/entityRoutes.ts:143-180` operate directly on route/query `companyId`.
- `packages/backend/src/routes/companyLedgerRoutes.ts:69-89`, `96-116`, `125-142`, `163-190` let the client supply `createdBy`, `updatedBy`, and `closedBy`.
- `packages/backend/src/routes/groupLedgerRoutes.ts:74-91`, `101-120`, `130-147`, `303-318`, `371-418` do the same for group ledger actions.

Impact:

- There is no convincing server-side tenant boundary.
- Audit fields are spoofable by the client.
- A placeholder auth path still exists in production code.
- The current design would be very hard to certify or defend in an incident review.

Recommendation:

- Remove the GL upload placeholder auth entirely.
- Replace header-driven bypass logic with an isolated local-dev mechanism that cannot be enabled accidentally in deployed code.
- Introduce one authorization layer that resolves the caller, allowed companies/groups, and roles before route code runs.
- Derive all audit actor fields from the authenticated principal, never from request bodies.

### 2. The reporting layer has a large SQL injection surface

Evidence:

- `33` usages of `$queryRawUnsafe` were found under `packages/backend/src`.
- `packages/backend/src/services/reporting/SOCEService.ts:486-506`, `604-645`, `730-751`, `795-815`, `857-874`
- `packages/backend/src/services/reporting/DimensionalPLService.ts:891-917`, `987-1033`, `1157-1225`
- `packages/backend/src/services/reporting/NotesToPLService.ts` contains additional interpolated unsafe queries in account-detail generation.

Impact:

- SQL strings are assembled with interpolated company IDs, dates, dimension names, and other runtime values.
- Even where inputs are currently constrained, the attack surface and review burden are much larger than they need to be.
- This also makes the reporting code harder to test and reason about.

Recommendation:

- Eliminate `$queryRawUnsafe` unless there is a proven and documented reason it is unavoidable.
- Move to parameterized `prisma.$queryRaw`, prepared statements, or database views/materialized views for the heavy reporting paths.
- Treat the current unsafe-query count as a hard reduction target.

### 3. Sensitive data can leak through logs and source control

Evidence:

- `packages/backend/src/middleware/errorHandler.ts:168-182` logs raw `req.body`, params, and query for every unhandled error.
- The repository tracks `-Kiwanukaphil.env`, and that file contains keys for `DATABASE_URL`, `POSTGRES_PASSWORD`, and `JWT_SECRET`.

Impact:

- Passwords, payroll data, bank details, or tokens can end up in logs.
- Secret material is already mixed into the repository.
- This is an operational and compliance problem, not just a style issue.

Recommendation:

- Redact sensitive fields centrally before logging.
- Remove tracked secret-bearing files from git and rotate affected credentials.
- Add secret scanning and CI enforcement.

## Important Findings

### 4. The codebase has too many god files

Evidence:

- Backend files over 1000 lines include:
  - `packages/backend/src/routes/payrollRoutes.ts` (`2718`)
  - `packages/backend/src/routes/glUploadRoutes.ts` (`1939`)
  - `packages/backend/src/routes/companyRoutes.ts` (`1762`)
  - `packages/backend/src/services/reporting/DimensionalBSService.ts` (`2096`)
  - `packages/backend/src/services/reporting/NotesToPLService.ts` (`1309`)
- Frontend files over 1000 lines include:
  - `packages/frontend/src/components/payroll/components/PayrollProcessing.tsx` (`1973`)
  - `packages/frontend/src/components/gl/tabs/AccountLedgerTab.tsx` (`1889`)
  - `packages/frontend/src/components/ChartOfAccounts.tsx` (`1797`)
  - `packages/frontend/src/components/GLUpload.tsx` (`1468`)
  - `packages/frontend/src/components/financial-statements/FinancialStatementsPage.tsx` (`1039`)

Impact:

- Changes are high-risk and slow to review.
- Knowledge is concentrated in a few giant files instead of reusable modules.
- Testability is naturally poor because routing, orchestration, validation, persistence, and formatting are mixed together.

Recommendation:

- Split by workflow and responsibility, not just by file size.
- Move route orchestration out of route files.
- Break frontend screens into data hooks, presentational components, and smaller feature modules.

### 5. Performance and scaling risks are already visible

Evidence:

- `packages/backend/src/services/reporting/FinancialReportingService.ts:159-188` loops through every account.
- `packages/backend/src/services/reporting/FinancialReportingService.ts:458-543` runs per-account balance queries inside that loop.
- `packages/backend/prisma/schema.prisma:189-205` stores `transactionDate` and `postingDate` as `String`.
- `packages/backend/src/services/reporting/FinancialReportingService.ts:243-246`, `275-317` hardcodes retained earnings account code `30400`.
- `packages/frontend/src/router.tsx:7-37` eagerly imports every major screen.
- `packages/frontend/src/main.tsx:21` bundles React Query Devtools in the main app.

Impact:

- Reporting cost will grow badly as transaction volume and chart-of-accounts size increase.
- String dates force awkward text comparisons and date parsing in SQL.
- Hardcoded account codes embed business assumptions in report logic.
- The frontend ships a very large initial bundle.

Recommendation:

- Introduce summarized reporting tables or database views for expensive financial reports.
- Migrate transactional dates to proper date/time database types.
- Replace hardcoded accounting assumptions with company configuration or metadata.
- Add route-level code splitting and keep devtools out of production bundles.

### 6. Frontend authentication and API access are inconsistently integrated

Evidence:

- `packages/frontend/src/router.tsx:38-166` defines routes with no route guards.
- `packages/frontend/src/layouts/AppLayout.tsx:400-410` renders a hardcoded user identity (`System Admin`, `admin@financeos.com`).
- `packages/frontend/src/hooks/useDimensions.ts:97-105`, `145-153`, `190-198`, `233-241`, `272-280`, `317-325`, `367-375`, `409-414` hardcode `X-Dev-Bypass-Auth`.
- `packages/frontend/src/services/api.ts:27-53` defines an auth-aware fetch wrapper, but much of the codebase still calls `fetch` directly in inconsistent ways.
- A grep of `useAuth`, `withAuth`, and `useHasRole` in `packages/frontend/src` finds only matches inside `AuthContext.tsx` itself.

Impact:

- The UI can look authenticated while not actually enforcing authentication consistently.
- API behavior will diverge across modules.
- This is a poor base for a multi-user production product.

Recommendation:

- Centralize API access in one client layer.
- Add route protection and role-aware navigation.
- Remove hardcoded dev headers from feature code and route all auth behavior through the auth context/client.

### 7. The current test strategy is too narrow for the risk profile

Evidence:

- The passing backend tests are concentrated in `packages/backend/tests/characterization`.
- The highest-risk areas reviewed here, such as auth, tenant scoping, route behavior, uploads, and financial reports, are not covered by equivalent integration tests.

Impact:

- Green tests currently do not mean production safety.
- Regressions in access control and reporting correctness can slip through easily.

Recommendation:

- Add API integration tests for auth, tenant scoping, and core workflows.
- Add snapshot/fixture-based report correctness tests for trial balance, P&L, SOCE, and notes.
- Add frontend smoke tests for routing/auth states and critical admin flows.

## Prioritized Improvement Plan

### P0: Must happen before any real production use

1. Remove placeholder auth and enforce real authenticated identity on every protected route.
2. Add authorization middleware that checks company/group access and role permissions server-side.
3. Stop accepting audit actor fields from the client.
4. Replace or isolate all unsafe SQL interpolation paths.
5. Redact request bodies in logs and rotate any exposed secrets.
6. Remove tracked secret-bearing env files from the repository.

### P1: Needed for professional-team maintainability

1. Break up the largest backend route files into controllers + services + validators.
2. Break up the largest frontend screens into hooks, state modules, and presentational components.
3. Standardize all frontend network calls through one typed API client.
4. Add integration tests around auth, tenancy, uploads, payroll, and financial reporting.

### P2: Needed for scale and long-term correctness

1. Move transaction dates to proper date/time types.
2. Replace hardcoded accounting codes with configurable metadata.
3. Pre-aggregate heavy reporting workloads.
4. Add route-level lazy loading and reduce initial bundle size.
5. Add clearer module ownership boundaries and architecture enforcement.

## Bottom Line

FinanceOS is not empty or unserious. There is enough real functionality here to justify continued investment.

But if a professional team inherited it today, the first months should go into hardening and refactoring, not feature expansion. Until the P0 items are addressed, I would not recommend exposing this system to real production tenants or sensitive financial operations.
