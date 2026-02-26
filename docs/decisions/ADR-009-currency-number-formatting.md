# ADR-009: Currency & Number Formatting

## Status
Accepted

## Context
Currency formatting is well-centralized via `formatCurrency()` in `currencyUtils.ts` (~95 file adoption) with proper zero-decimal currency handling for UGX, KES, JPY, etc. However, ~11 files bypass the utility and use direct `toLocaleString()` calls, and the backend has no shared currency formatting (see PATTERN_INVENTORY.md § Formatting — Currency / Number Formatting).

## Decision

### Frontend — All Currency/Number Display

**Use `formatCurrency()` from `utils/currencyUtils.ts` for all monetary values:**

```typescript
import { formatCurrency, formatDebit, formatCredit } from '../utils/currencyUtils';

// Standard display (respects zero-decimal currencies like UGX)
formatCurrency(1500000, 'UGX');           // 'UGX 1,500,000'
formatCurrency(1234.56, 'USD');           // '$ 1,234.56'

// PDF output (always zero decimals for cleaner print)
formatCurrency(1234.56, 'USD', { decimals: 0 }); // '$ 1,235'

// Debit/credit columns (empty string for zero)
formatDebit(1500, 'USD');   // '$ 1,500.00'
formatDebit(0, 'USD');      // ''
formatCredit(1500, 'USD');  // '$ 1,500.00'
formatCredit(0, 'USD');     // ''
```

### Backend — No Currency Formatting

The backend returns raw numeric values in API responses. All formatting happens on the frontend. The backend must never format numbers for display.

```typescript
// CORRECT: return raw numbers
res.json({ success: true, balance: 1500000.50 });

// WRONG: format on backend
res.json({ success: true, balance: 'UGX 1,500,001' });
```

### What is NOT Allowed

- **No direct `toLocaleString()` for monetary values** — use `formatCurrency()`.
- **No `toFixed()` for display** — use `formatCurrency()` with `decimals` option.
- **No manual comma insertion** — `formatCurrency()` handles locale formatting.
- **No formatting numbers on the backend** — return raw numeric values.

## Consequences
- ~11 frontend files using direct `toLocaleString()` for monetary values must be migrated to `formatCurrency()`.
- Backend `bulkEditorRoutes.ts` formats numbers in responses — this must be moved to the frontend.
- Zero-decimal currency list should be kept current in `currencyUtils.ts`.

## What this replaces
- **Pattern C**: Direct `toLocaleString()` without utility → `formatCurrency()`
