# Retained Earnings Ledger - Correct Accounting Treatment

## Problem Identified

**Original Bug**: Monthly auto-posting to RE ledger was causing double-counting of P&L.

### What Was Wrong
```
TB for Jan 2025:
- Revenue: 100,000 (on TB)
- Expenses: (80,000) (on TB)
- RE: 540,000 + 20,000 = 560,000  ← WRONG! P&L counted twice
```

The system was:
1. Showing Revenue/Expense accounts on TB (correct)
2. ALSO posting monthly P&L to RE (incorrect - double counts!)

## Correct Accounting Treatment

### Fundamental Principle
**RE remains constant throughout the fiscal year** - it shows the opening balance from the prior year's close.

### Correct Flow

**During the Year (Jan-Dec 2025):**
```
TB for Jan 2025:
- Opening RE: 540,000 (unchanged)
- Revenue YTD: 100,000
- Expenses YTD: (80,000)
P&L = 20,000 (calculated, not on RE)

TB for Jun 2025:
- Opening RE: 540,000 (STILL unchanged!)
- Revenue YTD: 600,000
- Expenses YTD: (450,000)
P&L = 150,000 (calculated, not on RE)

TB for Dec 2025:
- Opening RE: 540,000 (STILL unchanged!)
- Revenue YTD: 1,200,000
- Expenses YTD: (950,000)
P&L = 250,000 (calculated, not on RE)
```

**At Year-End Close:**
```
Year-End Close Process (Dec 31, 2025):
1. Calculate annual P&L = 250,000
2. Post to RE Ledger: 540,000 + 250,000 = 790,000
3. Close Revenue/Expense accounts to zero
4. New fiscal year 2026 starts with Opening RE = 790,000
```

## Implementation

### What Changed

1. **Removed Monthly Auto-Posting**
   - TB no longer posts P&L to RE ledger monthly
   - RE shows opening balance only

2. **Added Year-End Close Process**
   - New API endpoint: `POST /api/group-ledger/year-end-close`
   - Posts annual P&L to RE once per year
   - New method: `ConsolidatedTrialBalanceService.closeYearEndPL()`

3. **Modified RE Retrieval**
   - TB now gets opening RE (end of prior fiscal year)
   - RE stays constant throughout the year

### Code Changes

**File: `ConsolidatedTrialBalanceService.ts`**

**Before:**
```typescript
// STEP 7: Auto-post monthly P&L to ledgers
const plAmount = this.calculatePLFromTB(consolidatedTB);
await this.autoPostToLedgers(consolidationGroupId, period, consolidationCurrency, plAmount);
```

**After:**
```typescript
// STEP 7: DO NOT auto-post P&L to RE ledger monthly
// RE should remain constant throughout the year showing opening balance
// Only year-end close process should post annual P&L to RE ledger
// This prevents double-counting since Revenue/Expenses are already on the TB
```

**New Method:**
```typescript
async closeYearEndPL(
  consolidationGroupId: string,
  fiscalYearEndPeriod: string,
  closedBy: string = 'SYSTEM'
): Promise<{success: boolean; message: string; plAmount?: number}>
```

## How to Use

### 1. Set Opening Balance (Once)
```
Navigate to: Groups → RE Ledger Tab → "Opening Balance"
Enter: Period = 2024-01, Amount = 540,000
```

### 2. Run Monthly TBs (Throughout Year)
```
Run consolidation for each month
TB will show:
- Opening RE (constant)
- Revenue/Expense accounts (YTD)
```

### 3. Close Fiscal Year (Once per year)
```
API Call:
POST /api/group-ledger/year-end-close
{
  "consolidationGroupId": "xxx",
  "fiscalYearEndPeriod": "2024-12",
  "closedBy": "USER"
}

This will:
- Calculate annual P&L from TB
- Post to RE ledger
- New opening RE for next year
```

## Example Timeline

**Fiscal Year 2024:**
```
Jan 1, 2024:
  RE Ledger Entry: Opening Balance = 540,000

Jan-Dec 2024:
  Monthly TBs all show:
    - RE = 540,000 (unchanged)
    - Revenue/Expenses accumulate

Dec 31, 2024:
  Year-End Close:
    - Annual P&L = -154,460.46 (net loss)
    - RE Ledger Entry: 540,000 - 154,460.46 = 385,539.54
```

**Fiscal Year 2025:**
```
Jan 1, 2025:
  New Opening RE = 385,539.54

Jan-Dec 2025:
  Monthly TBs all show:
    - RE = 385,539.54 (unchanged)
    - Revenue/Expenses accumulate

Dec 31, 2025:
  Year-End Close:
    - Calculate annual P&L
    - Post to RE ledger
```

## RE Ledger Example

**After implementing correctly:**
```
RE Ledger:
1. [2024-01] Opening Balance        CR 540,000.00    → 540,000.00
2. [2024-12] Year-End Close P&L     DR 154,460.46    → 385,539.54
3. [2025-01] Dividend declared      DR  50,000.00    → 335,539.54
4. [2025-12] Year-End Close P&L     CR 200,000.00    → 535,539.54
```

**Notice:**
- Only 1 entry per year for P&L (year-end close)
- NO monthly P&L entries
- RE changes only at year-end and for dividends/adjustments

## Benefits

1. **No Double-Counting**: P&L appears only once on financial statements
2. **Proper Accounting**: RE constant during year, changes only at year-end
3. **Audit Trail**: Clear ledger showing opening balance, year-end closes, and adjustments
4. **IAS 1 Compliant**: Follows international accounting standards

## Testing

Run the test script:
```bash
node test-year-end-close.js
```

This will demonstrate:
1. Opening RE stays constant
2. Year-end close process
3. Proper ledger entries
