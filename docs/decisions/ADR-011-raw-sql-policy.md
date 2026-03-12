# ADR-011: Raw SQL Policy

**Status:** Accepted
**Date:** 2026-03-11
**Context:** Production Readiness Review Finding #2 — SQL injection surface

## Problem

The reporting layer used `prisma.$queryRawUnsafe()` with string-interpolated data values
(company IDs, dates, dimension values) in 35 places across 7 service files. This created a
SQL injection surface — even though the interpolated values came from trusted internal
sources today, any future change could introduce user-controlled data into those paths.

## Decision

### Rule 1: `$queryRawUnsafe` is prohibited for new code unless justified

All new raw SQL **must** use one of these safe patterns:

1. **`prisma.$queryRaw` tagged template literal** — Prisma automatically parameterises
   all `${expression}` interpolations. This is the preferred pattern.

   ```typescript
   const result = await prisma.$queryRaw`
     SELECT ... FROM accounts a
     WHERE a."companyId" = ${companyId}
       AND ft."transactionDate" <= ${endDate}
   `;
   ```

2. **`prisma.$queryRawUnsafe` with positional parameters** — When dynamic SQL identifiers
   (column names, table names) prevent using tagged templates, data values **must** be
   passed as positional parameters (`$1`, `$2`, etc.), NOT string-interpolated.

   ```typescript
   const result = await prisma.$queryRawUnsafe(`
     SELECT ${allowlistedColumn} as value
     FROM accounts a
     WHERE a."companyId" = $1
       AND ft."transactionDate" <= $2
   `, companyId, endDate);
   ```

### Rule 2: Dynamic identifiers must pass through an allowlist

SQL parameters only work for data values, not identifiers (column/table names). When a
column name must be selected dynamically:

- Validate the identifier against a hardcoded allowlist before interpolation.
- Use the validators in `packages/backend/src/utils/sqlSafety.ts`.
- If the identifier is derived from a hardcoded two-value mapping in the same function,
  document this with a `// JUSTIFIED` comment explaining why `$queryRawUnsafe` is needed.

### Rule 3: Intercompany filter uses boolean parameter, not string fragment

The common pattern of conditionally adding `AND a."isIntercompany" = false` is replaced
by a parameterised boolean gate:

```typescript
// Before (string interpolation — prohibited)
const filter = isConsolidated ? `AND a."isIntercompany" = false` : '';
// ... ${filter} ...

// After (boolean parameter — required)
AND (a."isIntercompany" = false OR ${!isConsolidated})
```

When `isConsolidated` is true, `!isConsolidated` is false, so only `isIntercompany=false`
accounts pass. When `isConsolidated` is false, `!isConsolidated` is true, so all accounts
pass through. This eliminates structural SQL interpolation entirely.

### Rule 4: Array values use `ANY()` instead of `IN` clause construction

```typescript
// Before (string interpolation — prohibited)
const ids = companyIds.map(id => `'${id}'`).join(',');
// ... WHERE ft."companyId" IN (${ids}) ...

// After (parameterised array — required)
WHERE ft."companyId" = ANY(${companyIds})        // $queryRaw tagged template
WHERE ft."companyId" = ANY($1::text[])           // $queryRawUnsafe positional param
```

### Rule 5: Any remaining `$queryRawUnsafe` must have a JUSTIFIED comment

Every `$queryRawUnsafe` call must be preceded by a comment of the form:

```typescript
// JUSTIFIED: $queryRawUnsafe required because [reason].
// All data values use positional params ($1-$N). Dynamic identifiers are [source].
```

This makes the justification grep-able for auditing.

## Consequences

- **Positive:** SQL injection surface eliminated. All data values are parameterised.
  Dynamic identifiers are validated against allowlists.
- **Positive:** New code defaults to the safe `$queryRaw` pattern.
- **Negative:** 13 `$queryRawUnsafe` calls remain in the codebase where dynamic column
  names require structural SQL. These are all documented with JUSTIFIED comments and use
  positional params for data values.
- **Neutral:** The `sqlSafety.ts` allowlists must be kept in sync when new account types,
  dimension columns, or balance sheet categories are added to the schema.

## Files Affected

| File | $queryRaw | $queryRawUnsafe (justified) |
|------|-----------|---------------------------|
| SOCEService.ts | 6 | 0 |
| LiabilitiesAnalysisService.ts | 1 | 0 |
| CashFlowStatementService.ts | 3 | 0 |
| NotesToFinancialsService.ts | 4 | 0 |
| NotesToPLService.ts | 0 | 4 |
| DimensionalBSService.ts | 2 | 6 |
| DimensionalPLService.ts | 2 | 3 |
| **Total** | **18** | **13** |

## Reference

- `packages/backend/src/utils/sqlSafety.ts` — allowlist validators
- Prisma docs: [Raw database access](https://www.prisma.io/docs/concepts/components/prisma-client/raw-database-access)
