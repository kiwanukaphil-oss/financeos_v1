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

## Ready for /review
[x] Yes
