# ADR-008: Date & Period Formatting

## Status
Accepted

## Context
Date formatting is largely consistent thanks to `dateUtils.ts` on the frontend (~85 file adoption) and `DateUtils.ts` on the backend. However, manual date string manipulation (`.slice(0, 7)`, `.split('-')`) is scattered across the codebase, and period representation uses four formats that must be handled consistently (see PATTERN_INVENTORY.md § Formatting — Date Formatting).

## Decision

### Storage & API

| Data type | Format | Example |
|-----------|--------|---------|
| Date | `YYYY-MM-DD` (ISO 8601 date only) | `2025-06-15` |
| DateTime | `YYYY-MM-DDTHH:mm:ss.sssZ` (ISO 8601 full) | `2025-06-15T09:30:00.000Z` |
| Monthly period | `YYYY-MM` | `2025-06` |
| Quarterly period | `YYYY-QN` | `2025-Q2` |
| Annual period | `YYYY` | `2025` |
| Period range | `YYYY-MM:YYYY-MM` | `2025-01:2025-06` |

### Backend — Date Parsing

**GL upload parsing uses `DateUtils.parseTransactionDate()`.** This already handles multi-format input and normalizes to `YYYY-MM-DD`. No changes needed.

**Period extraction from dates:**
```typescript
// Canonical: use .substring(0, 7) on an ISO date string
const period = transactionDate.substring(0, 7); // '2025-06-15' → '2025-06'
```

### Frontend — Date Display

**All date display uses functions from `utils/dateUtils.ts`:**

```typescript
import { formatDate, formatDateShort, formatDateLong } from '../utils/dateUtils';

// Table cells, compact display
formatDate('2025-06-15');      // '06/15/2025'

// Readable short format
formatDateShort('2025-06-15'); // 'Jun 15, 2025'

// Full format (reports, headers)
formatDateLong('2025-06-15');  // 'June 15, 2025'
```

**Period display uses `formatPeriod()` from PDF formatters** (to be promoted to shared utility):
```typescript
formatPeriod('2025-06');            // 'June 2025'
formatPeriod('2025-Q2');            // '2025 Q2'
formatPeriod('2025');               // 'Year 2025'
formatPeriod('2025-01:2025-06');    // 'January 2025 to June 2025'
```

### What is NOT Allowed

- **No `new Date()` for display formatting** — timezone-unsafe.
- **No manual `.slice()` or `.split('-')` for period extraction** — use `dateStr.substring(0, 7)` if extracting period from a known ISO date, otherwise use a named utility function.
- **No `toLocaleDateString()` directly** — use the `dateUtils` functions which handle timezone safety.

## Consequences
- Scattered manual date slicing/splitting must be replaced with `dateUtils` functions.
- `formatPeriod()` should be moved from `print/pdf/formatters.ts` to `utils/dateUtils.ts` so it can be used outside PDF contexts.
- No `new Date(isoString).toLocaleDateString()` patterns — replace with `formatDateShort()` or `formatDateLong()`.

## What this replaces
- **Pattern D**: Manual date string manipulation (`.slice()`, `.split('-')`) → `dateUtils` functions
