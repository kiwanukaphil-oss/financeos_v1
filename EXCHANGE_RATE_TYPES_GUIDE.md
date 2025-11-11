# Exchange Rate Types - Quick Reference Guide

## Overview
FinanceOS uses **TWO different exchange rate types** for IFRS-compliant currency translation during consolidation. This guide explains what they are and why you need both.

---

## The Two Required Rate Types

### 1. **Closing Rate** 🔵
**What it is:** The spot exchange rate at the **end of the reporting period**.

**When to use:** For translating **Balance Sheet items**
- ✅ Assets
- ✅ Liabilities
- ✅ Equity (current period)

**Example:**
```
Date: January 31, 2025 (last day of month)
KES/USD Closing Rate: 0.0073
Meaning: 1 KES = 0.0073 USD on Jan 31
```

**Where to get it:**
- Central Bank official rates (published daily)
- Market closing rates from Reuters/Bloomberg
- Period-end spot rates

**In the UI:**
- Shows as blue badge: `CLOSING`
- Used for Balance Sheet translation

---

### 2. **Average Rate** 🟢
**What it is:** The **weighted average** exchange rate for the entire reporting period.

**When to use:** For translating **Income Statement items**
- ✅ Revenue
- ✅ Expenses
- ✅ Cost of Goods Sold
- ✅ Net Income

**Why average?** Revenue and expenses occur throughout the period, not just at period-end. Using average rate reflects this timing.

**Example:**
```
Period: January 2025 (31 days)
KES/USD Average Rate: 0.0074
Calculation: Sum of daily rates ÷ 31 days
```

**Where to get it:**
- Calculate: (Opening + Closing) ÷ 2 (simple average)
- Or: Sum daily rates ÷ number of days (precise)
- OANDA provides monthly averages
- Central banks publish monthly averages

**In the UI:**
- Shows as green badge: `AVERAGE`
- Used for Income Statement translation

---

## Visual Comparison

```
┌─────────────────────────────────────────────────────────┐
│  CLOSING RATE                                           │
│  📸 Snapshot on last day of period                     │
│                                                         │
│  Jan 1 ──────────────────────────── Jan 31             │
│                                        ↑                │
│                                     Use this            │
│                                     rate only           │
│                                                         │
│  For: Balance Sheet (point-in-time items)              │
└─────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────┐
│  AVERAGE RATE                                           │
│  📊 Average across entire period                       │
│                                                         │
│  Jan 1 ─────────────────────────────── Jan 31          │
│    ├──┼──┼──┼──┼──┼──┼──┼──┼──┼──┼──┤                  │
│    Calculate average of all days                        │
│                                                         │
│  For: Income Statement (flow items)                    │
└─────────────────────────────────────────────────────────┘
```

---

## Why You Need BOTH

### **The Problem with Using Only One Rate:**

If you use only closing rate for everything:
```
❌ WRONG APPROACH:
   Revenue: KES 1,000,000 × 0.0073 (closing) = USD 7,300

   Problem: Revenue was earned throughout January
   when rates ranged from 0.0070 to 0.0076
   Using only Jan 31 rate distorts the economics
```

### **The Correct IFRS Approach:**

```
✅ CORRECT APPROACH:

   Balance Sheet (Jan 31 position):
   - Cash: KES 500,000 × 0.0073 (closing) = USD 3,650
   - Inventory: KES 200,000 × 0.0073 (closing) = USD 1,460

   Income Statement (Jan 1-31 activity):
   - Revenue: KES 1,000,000 × 0.0074 (average) = USD 7,400
   - Expenses: KES 700,000 × 0.0074 (average) = USD 5,180
```

This matches IFRS requirements and provides economically accurate reporting.

---

## Rate Type Quick Reference Table

| Item | Financial Statement | Rate Type | Rate Date | Example Rate |
|------|---------------------|-----------|-----------|--------------|
| Cash | Balance Sheet | Closing | Jan 31 | 0.0073 |
| Receivables | Balance Sheet | Closing | Jan 31 | 0.0073 |
| Inventory | Balance Sheet | Closing | Jan 31 | 0.0073 |
| Fixed Assets | Balance Sheet | Closing | Jan 31 | 0.0073 |
| Payables | Balance Sheet | Closing | Jan 31 | 0.0073 |
| Loans | Balance Sheet | Closing | Jan 31 | 0.0073 |
| Share Capital | Balance Sheet | Historical* | Acquisition | 0.0070 |
| Revenue | Income Statement | Average | Jan 1-31 | 0.0074 |
| Expenses | Income Statement | Average | Jan 1-31 | 0.0074 |
| COGS | Income Statement | Average | Jan 1-31 | 0.0074 |
| Depreciation | Income Statement | Average | Jan 1-31 | 0.0074 |

*Share Capital at acquisition uses historical rate (not covered by closing/average)

---

## How to Add Rates in FinanceOS

### **Step 1: Add Closing Rate**

1. Click "Add Rate" button
2. Select currency pair (e.g., KES → USD)
3. **Rate Type:** Select "Closing Rate"
4. **Rate Date:** Select last day of month (e.g., Jan 31, 2025)
5. **Exchange Rate:** Enter period-end rate (e.g., 0.0073)
6. **Source:** Select source (e.g., Central Bank of Kenya)
7. Click "Add Rate"

### **Step 2: Add Average Rate**

1. Click "Add Rate" button again
2. Select **same** currency pair (KES → USD)
3. **Rate Type:** Select "Average Rate"
4. **Rate Date:** Select mid-month or any date (e.g., Jan 15, 2025)
5. **Exchange Rate:** Enter period average (e.g., 0.0074)
6. **Source:** Select source
7. Click "Add Rate"

### **Result:**
You'll see two entries in the table:
```
KES → USD  |  0.0073  |  CLOSING  |  2025-01  |  Jan 31, 2025
KES → USD  |  0.0074  |  AVERAGE  |  2025-01  |  Jan 15, 2025
```

---

## Common Questions

### **Q: Can I use the same rate for both closing and average?**
**A:** Technically yes, but not recommended. If rates are stable:
```
Acceptable shortcut:
Closing: 0.0073
Average: 0.0073 (same)
```

However, this loses accuracy. Better to calculate actual average.

---

### **Q: How do I calculate the average rate?**

**Simple Method (Good Enough):**
```
Average = (Opening Rate + Closing Rate) ÷ 2

Example:
Jan 1 Opening: 0.0076
Jan 31 Closing: 0.0073
Average: (0.0076 + 0.0073) ÷ 2 = 0.00745
```

**Precise Method (Better):**
```
Average = Sum of all daily rates ÷ Number of days

Get daily rates from:
- OANDA (provides historical rates)
- Central bank daily publications
- Reuters/Bloomberg data feeds
```

---

### **Q: What if rates didn't change much during the period?**
**A:** Even if rates are stable, you should still add both:
```
Example - Stable EUR/USD:
Closing (Dec 31): 1.0850
Average (Dec 1-31): 1.0855

Difference is small but still matters for IFRS compliance
```

---

### **Q: Do I need to add rates every month?**
**A:** Yes! Each period needs its own closing and average rates.

```
2024-12: Need closing + average
2025-01: Need closing + average
2025-02: Need closing + average
... and so on
```

The system validates this before consolidation.

---

### **Q: What about the spot rate option?**
**A:** The "Spot Rate" option is for **one-time transactions**, not consolidation:

- **Closing/Average:** For periodic consolidation
- **Spot:** For individual transaction-level conversion (future feature)

For consolidation, ignore the spot rate option.

---

## IFRS Standards Reference

### **IAS 21 - The Effects of Changes in Foreign Exchange Rates**

**Para 39:** Monetary items (assets/liabilities) → **Closing Rate**
```
"A foreign currency monetary item shall be translated
using the closing rate."
```

**Para 40:** Income/Expenses → **Average Rate**
```
"Exchange differences arising on the translation of
income and expenses at the exchange rates at the dates
of the transactions and the translation of assets and
liabilities at the closing rate shall be recognised in
profit or loss."

Practical expedient: Average rate for the period may be
used for transactions.
```

**Para 45:** Equity at acquisition → **Historical Rate**
```
"The assets and liabilities of foreign operations,
including goodwill and fair value adjustments, are
translated at the closing rate. Income and expenses
are translated at the exchange rates at the dates of
the transactions (or average rate)."
```

---

## Troubleshooting

### **Error: "Missing exchange rates for consolidation"**

**Check:**
1. ✅ Do you have BOTH closing and average rates?
2. ✅ Is the period exactly matching? (e.g., "2025-01" not "2025-1")
3. ✅ Are both rates marked as "Active"?
4. ✅ Is the currency pair correct? (KES/USD not USD/KES matters for bidirectional)

**Fix:**
- Add missing rate type
- Verify period format
- Check active status

---

### **Which rate is which in my data?**

**Visual identifier in table:**
- 🔵 Blue badge = `CLOSING` = Period-end
- 🟢 Green badge = `AVERAGE` = Period average
- ⚪ Gray badge = `SPOT` = One-time (not used for consolidation)

**Hover over badge for tooltip:**
- Closing: "Period-End Spot Rate (for Balance Sheet)"
- Average: "Period Average Rate (for Income Statement)"

---

## Best Practices

### ✅ **DO:**

1. **Add rates as soon as period ends**
   - Don't wait until consolidation time
   - Add both rates together

2. **Use reliable sources**
   - Official central bank rates
   - Auditor-approved sources
   - Document the source

3. **Verify rate direction**
   - Check: 1 KES = 0.0073 USD (correct)
   - Not: 1 USD = 137 KES (unless entered as USD→KES)

4. **Calculate proper averages**
   - Simple average if rates stable
   - Weighted average if rates volatile
   - Daily average for precision

5. **Maintain rate history**
   - Don't delete old rates
   - Mark superseded rates as inactive
   - Keep audit trail

### ❌ **DON'T:**

1. **Don't use only closing rate**
   - Always add both types
   - System will block consolidation if average missing

2. **Don't guess rates**
   - Use actual published rates
   - Document source
   - Maintain audit trail

3. **Don't mix up rate direction**
   - Be consistent: always FROM→TO
   - Verify the rate makes sense (0.0073 vs 137)

4. **Don't skip periods**
   - Each month needs its own rates
   - Can't reuse prior month rates

---

## Summary Checklist

Before running consolidation:

- [ ] For each currency pair in your group:
  - [ ] Added **closing rate** for the period
  - [ ] Added **average rate** for the period
  - [ ] Both rates are marked as **Active**
  - [ ] Period format is correct (YYYY-MM)
  - [ ] Rate source is documented
  - [ ] Rates are from reliable sources
  - [ ] Rate direction is correct (FROM→TO)

Only then can you successfully consolidate!

---

## Example: Complete Setup for Jan 2025

**Company Structure:**
- Parent: USA (USD)
- Sub 1: Kenya (KES)
- Sub 2: Europe (EUR)

**Required Rates for 2025-01:**

| From | To | Type | Rate | Date | Source |
|------|----|----|------|------|--------|
| KES | USD | Closing | 0.0073 | 2025-01-31 | CBK |
| KES | USD | Average | 0.0074 | 2025-01-15 | CBK |
| EUR | USD | Closing | 1.0850 | 2025-01-31 | ECB |
| EUR | USD | Average | 1.0875 | 2025-01-15 | ECB |

**Total:** 4 exchange rates (2 pairs × 2 types)

Now consolidation can proceed! ✅

---

**Document Version:** 1.0
**Last Updated:** 2025-01-11
**System:** FinanceOS V2
