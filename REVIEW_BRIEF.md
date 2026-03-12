# Review Brief

## Session date
2026-03-11

## What was changed

### Bug fix: Retained earnings missing on single-entity balance sheet
- `packages/backend/src/services/reporting/DimensionalBSService.ts`
  - `computeRetainedEarnings` now branches: uses Group RE Ledger for consolidation, computes from prior-year P&L for single-entity
  - Added new private method `computeRetainedEarningsFromPL` — mirrors `fsTemplateRoutes.calculateCompanyRetainedEarnings()` logic

### Bug fix: Intercompany accounts excluded from single-entity reports
All 7 reporting services had `AND a."isIntercompany" = false` unconditionally hardcoded. This is correct for consolidated reports (intercompany elimination) but incorrect for single-entity reports where those are real balances.

- `packages/backend/src/services/reporting/DimensionalBSService.ts`
  - `getCategoryBalances`: added `isConsolidated` parameter, filter is now conditional
  - `getUnclassifiedAccounts`: filter conditional on `request.consolidationGroupId`
  - `getAccountsByCategorySingleCompany`: filter removed (always single-entity)
  - `getAccountsByCategoryConsolidated`: filter kept (always consolidated)

- `packages/backend/src/services/reporting/DimensionalPLService.ts`
  - `getDimensionalBalancesForPeriod`: added `isConsolidated` parameter
  - `getUnclassifiedTransactions`: 2 queries conditional on `request.consolidationGroupId`
  - `aggregateDimensionalData`: threads `isConsolidated` to sub-queries

- `packages/backend/src/services/reporting/CashFlowStatementService.ts`
  - `getAccountCategoryBalance`, `getExpenseByFunction`, `getTaggedCashFlows`: all conditional
  - `isConsolidated` threaded through `calculateOperatingActivities`, `calculateInvestingActivities`, `calculateFinancingActivities`, `getBalanceMovementByCategory`, `reconcileCashBalance`

- `packages/backend/src/services/reporting/SOCEService.ts`
  - 6 query locations across 5 methods made conditional via `intercompanyFilter`
  - `isConsolidated` threaded from `generateSOCE` through `generateFiscalYearData`

### Bug fix: SOCE retained earnings incorrect for single entity
- `packages/backend/src/services/reporting/SOCEService.ts`
  - `calculateCumulativePL`: expense sign was wrong — `debit - credit` adds expenses to revenue instead of subtracting. Fixed to `-(debit - credit)` to match the correct pattern in `calculateCompanyPL`
  - `calculateCumulativePL`: missing 'Cost of Revenue' account type — COGS was excluded from cumulative net income. Added to IN clause
  - `calculateCompanyPL`: same missing 'Cost of Revenue' — added to IN clause
  - `calculatePLFromTB`: missing 'cost of revenue' case — COGS line items from trial balance were ignored. Added to the condition

- `packages/backend/src/services/reporting/NotesToFinancialsService.ts`
  - 4 query locations across 2 methods made conditional

- `packages/backend/src/services/reporting/NotesToPLService.ts`
  - 4 query locations across 2 methods made conditional
  - `isConsolidated` threaded through `getAccountsByDimension` and `getAccountsByExpenseSubCategory`

- `packages/backend/src/services/reporting/LiabilitiesAnalysisService.ts`
  - Prisma `findMany` and raw SQL both made conditional
  - `isConsolidated` added to `LiabilitiesAnalysisRequest` interface

## ADRs applied
- ADR-002 (Prisma singleton via config/database)
- ADR-004 (Pino loggers)
- ADR-010 (naming: `isConsolidated` boolean prefix, `intercompanyFilter` descriptive name)

## New decisions made (not yet in an ADR)
- Intercompany account exclusion (`isIntercompany = false`) should only apply to consolidated reports, not single-entity reports. Single-entity reports include all accounts regardless of `isIntercompany` flag, because those balances are real receivables/payables on the entity's own books.

### Phase 1-2: Secrets & Auth (Production Readiness Remediation)
- `.gitignore` — hardened against secret files (`*.env`, `.env.*`, `!.env.example`)
- `packages/backend/src/middleware/errorHandler.ts` — added `redactSensitiveFields()` for log sanitisation
- `packages/backend/src/app.ts` — gated dev bypass behind `ENABLE_DEV_AUTH_BYPASS`, applied `requireRole()` to admin routes
- `packages/backend/src/routes/glUploadRoutes.ts` — removed placeholder `authenticateUser`/`requireCompanyFromUrl`
- `packages/backend/src/middleware/companyScope.ts` — NEW: `requireCompanyAccess` middleware (not yet wired, deferred to Phase 5)
- `packages/backend/src/routes/companyLedgerRoutes.ts` — audit fields from `req.user` instead of `req.body`
- `packages/backend/src/routes/groupLedgerRoutes.ts` — same audit field fix
- `packages/frontend/src/services/api.ts` — removed dev bypass, all bare `fetch()` converted to `apiFetch()`
- `packages/frontend/src/hooks/useDimensions.ts` — migrated from axios to `apiFetch`
- `packages/frontend/src/pages/admin/DimensionManagement.tsx` — migrated from axios to `apiFetch`
- `packages/frontend/src/router.tsx` — added `ProtectedLayout` wrapper and `/login` route
- `packages/frontend/src/layouts/ProtectedLayout.tsx` — NEW: auth guard component
- `packages/frontend/src/pages/LoginPage.tsx` — NEW: login/register page
- `packages/frontend/src/layouts/AppLayout.tsx` — dynamic user identity from `useAuth()`

### Phase 3: SQL Injection Surface Elimination
- `packages/backend/src/utils/sqlSafety.ts` — NEW: allowlist validators for dynamic SQL identifiers
- `packages/backend/src/services/reporting/SOCEService.ts` — 6 queries converted to `$queryRaw` tagged template
- `packages/backend/src/services/reporting/LiabilitiesAnalysisService.ts` — 1 query converted to `$queryRaw`
- `packages/backend/src/services/reporting/CashFlowStatementService.ts` — 3 queries converted to `$queryRaw`
- `packages/backend/src/services/reporting/NotesToFinancialsService.ts` — 4 queries converted to `$queryRaw`
- `packages/backend/src/services/reporting/NotesToPLService.ts` — 4 queries converted to `$queryRawUnsafe` with positional params
- `packages/backend/src/services/reporting/DimensionalBSService.ts` — 2 queries to `$queryRaw`, 6 to positional params
- `packages/backend/src/services/reporting/DimensionalPLService.ts` — 2 queries to `$queryRaw`, 3 to positional params
- `docs/decisions/ADR-011-raw-sql-policy.md` — NEW: Raw SQL policy

## ADRs applied
- ADR-002 (Prisma singleton via config/database)
- ADR-004 (Pino loggers)
- ADR-006 (Auth & Authorization — dev bypass gating, requireRole, ProtectedLayout)
- ADR-010 (naming: `isConsolidated` boolean prefix, `intercompanyFilter` descriptive name)
- ADR-011 (Raw SQL Policy — $queryRaw tagged template, positional params, allowlist validators)

## New decisions made (not yet in an ADR)
- Intercompany account exclusion (`isIntercompany = false`) should only apply to consolidated reports, not single-entity reports. Single-entity reports include all accounts regardless of `isIntercompany` flag, because those balances are real receivables/payables on the entity's own books.

### Holistic Platform Review
- `docs/FINANCEOS_HOLISTIC_PLATFORM_REVIEW.md` — NEW: comprehensive platform assessment covering product cohesion, workflow integrity, domain-by-domain analysis, cross-cutting issues, and phased transformation roadmap
- Based on deep exploration of all backend services, frontend components, data models, routes, middleware, and existing documentation

## Ready for /review
[x] Yes
