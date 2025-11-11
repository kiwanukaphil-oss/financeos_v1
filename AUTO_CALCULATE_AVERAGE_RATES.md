# Auto-Calculate Average Exchange Rates

## Overview
FinanceOS can **automatically calculate average exchange rates** from your closing rates, eliminating the manual work of entering both rate types for every period.

---

## How It Works

### **Simple Method Formula**
```
Average Rate = (Previous Closing Rate + Current Closing Rate) ÷ 2
```

### **Example Calculation**
```
You have closing rates for KES/USD:
├─ 2024-12: 0.0076 (closing)
├─ 2025-01: 0.0073 (closing)
└─ 2025-02: 0.0070 (closing)

Click "Auto-Calculate Average" →

System creates:
├─ 2025-01: 0.00745 (average) = (0.0076 + 0.0073) ÷ 2
└─ 2025-02: 0.00715 (average) = (0.0073 + 0.0070) ÷ 2
```

**Note:** First period (2024-12) doesn't get an average because there's no prior closing rate to average with.

---

## User Workflow

### **Step 1: Add Closing Rates Only**

Add closing rates for multiple consecutive periods:

```
Currency Management → Add Rate

Month 1:
- From: KES  →  To: USD
- Rate Type: Closing
- Rate Date: 2024-12-31
- Exchange Rate: 0.0076

Month 2:
- From: KES  →  To: USD
- Rate Type: Closing
- Rate Date: 2025-01-31
- Exchange Rate: 0.0073

Month 3:
- From: KES  →  To: USD
- Rate Type: Closing
- Rate Date: 2025-02-28
- Exchange Rate: 0.0070

... continue for as many months as needed
```

### **Step 2: Auto-Calculate**

Click the **"Auto-Calculate Average"** button (purple button at top)

**Confirmation Dialog:**
```
This will automatically calculate average rates based on closing rates.

Formula: Average = (Previous Closing + Current Closing) ÷ 2

Existing average rates will be skipped. Continue?
```

Click **OK**

### **Step 3: Review Results**

Success message appears showing:
```
✅ Auto-calculation complete!

Created: 2 average rate(s)
Skipped: 0 (already exist)
Currency Pairs: 1

New rates:
  • KES/USD 2025-01: 0.0075 = (0.0076 + 0.0073) / 2
  • KES/USD 2025-02: 0.0072 = (0.0073 + 0.0070) / 2
```

### **Step 4: Verify in Table**

Check the table - you'll now see **both** rate types for each period:

| Currency Pair | Rate | Type | Period | Date |
|---------------|------|------|--------|------|
| KES → USD | 0.0076 | CLOSING | 2024-12 | Dec 31, 2024 |
| KES → USD | 0.0073 | CLOSING | 2025-01 | Jan 31, 2025 |
| KES → USD | 0.0075 | AVERAGE | 2025-01 | Jan 31, 2025 |
| KES → USD | 0.0070 | CLOSING | 2025-02 | Feb 28, 2025 |
| KES → USD | 0.0072 | AVERAGE | 2025-02 | Feb 28, 2025 |

---

## System Logic

### **What Gets Calculated**

The system:
1. ✅ Finds all **closing rates** (active only)
2. ✅ Groups by **currency pair** (e.g., KES/USD, EUR/USD)
3. ✅ Sorts chronologically by **period**
4. ✅ For each period (except first), calculates:
   ```
   Average[i] = (Closing[i-1] + Closing[i]) ÷ 2
   ```
5. ✅ Creates new **average rate** records
6. ✅ Skips if average already exists

### **What Gets Skipped**

The system will **NOT create** an average rate if:
- ❌ Average rate already exists for that period + currency pair
- ❌ It's the first period (no previous closing rate to average with)
- ❌ Closing rate is marked as `isActive: false`

### **Safety Features**

- **Non-destructive**: Never overwrites existing rates
- **Idempotent**: Safe to run multiple times
- **Reversible**: You can delete auto-generated rates if needed
- **Auditable**: Source field shows "auto-calculated from closing rates"

---

## Multiple Currency Pairs

The auto-calculate feature works across **all currency pairs** simultaneously:

**Example:**
```
You have closing rates for:
├─ KES/USD (3 months)
├─ EUR/USD (3 months)
└─ GBP/USD (2 months)

Click "Auto-Calculate Average" →

Creates average rates for:
├─ KES/USD (2 average rates)
├─ EUR/USD (2 average rates)
└─ GBP/USD (1 average rate)

Total: 5 average rates created
```

---

## API Endpoint

```http
POST /api/companies/exchange-rates/auto-calculate-average
Content-Type: application/json

{}
```

**Response:**
```json
{
  "success": true,
  "message": "Successfully auto-calculated 5 average rates",
  "createdRates": [
    {
      "pair": "KES/USD",
      "period": "2025-01",
      "rate": 0.00745,
      "calculation": "(0.0076 + 0.0073) / 2"
    },
    {
      "pair": "KES/USD",
      "period": "2025-02",
      "rate": 0.00715,
      "calculation": "(0.0073 + 0.0070) / 2"
    }
  ],
  "skippedRates": [
    {
      "pair": "EUR/USD",
      "period": "2025-01",
      "reason": "Average rate already exists"
    }
  ],
  "summary": {
    "created": 5,
    "skipped": 1,
    "currencyPairs": 3
  }
}
```

---

## Rate Metadata

Auto-generated rates are tagged:

```
Rate Type: average
Rate Source: "auto-calculated from closing rates (CBK)"
Confidence Level: high
Is Official: false  ← Indicates auto-generated
Is Active: true
```

You can identify auto-generated rates by:
- Source contains "auto-calculated"
- `isOfficial = false`

---

## When to Use Auto-Calculate

### ✅ **Use When:**

1. **Setting up historical rates**
   - Adding 12 months of rates at once
   - Backfilling missing periods
   - Initial system setup

2. **Stable currency environments**
   - Rates don't fluctuate wildly
   - Simple average is acceptable
   - Speed > precision

3. **Time constraints**
   - Month-end close deadline
   - Quick consolidation needed
   - Manual calculation too slow

### ❌ **Don't Use When:**

1. **High volatility periods**
   - Currency crisis
   - Major economic events
   - Rates swing >5% in a month

2. **Audit requirements**
   - Auditor requires precise averages
   - Regulatory reporting
   - Public company financials

3. **Weighted average needed**
   - Transaction volumes vary by day
   - Specific rate dates required
   - Precise IFRS compliance needed

---

## Comparison: Manual vs Auto-Calculate

### **Manual Entry (Precise)**

**Pros:**
- ✅ Complete control over rate
- ✅ Can use actual weighted average
- ✅ Can match specific source dates
- ✅ Auditor-approved sources

**Cons:**
- ❌ Time-consuming (2 entries per period)
- ❌ Error-prone (typos, wrong type)
- ❌ Tedious for multiple months
- ❌ Easy to miss a period

**Best for:**
- Regulatory reporting
- Public companies
- Audit requirements
- High-stakes consolidations

---

### **Auto-Calculate (Fast)**

**Pros:**
- ✅ Instant (generates all at once)
- ✅ No typing errors
- ✅ Consistent formula
- ✅ Works across all currency pairs

**Cons:**
- ❌ Simple average (not weighted)
- ❌ Not auditor-certified
- ❌ May not match published averages
- ❌ Requires consecutive periods

**Best for:**
- Internal reporting
- Private companies
- Management accounts
- Rapid consolidation

---

## Workflow Examples

### **Example 1: Monthly Close**

**Scenario:** You need to consolidate January 2025

**Steps:**
1. On Jan 31, add closing rate: KES/USD = 0.0073
2. Click "Auto-Calculate Average"
3. System creates: Average = (Dec closing + Jan closing) ÷ 2
4. Run consolidation immediately

**Time saved:** 2 minutes per currency pair

---

### **Example 2: Year-End Setup**

**Scenario:** Setting up rates for entire year 2024

**Steps:**
1. Add closing rates for all 12 months (only closing)
2. Click "Auto-Calculate Average" once
3. System creates 11 average rates (Feb-Dec)
4. Review and adjust if needed

**Time saved:** 22 manual entries (11 months × 2 types - 11)

---

### **Example 3: Multiple Subsidiaries**

**Scenario:** 3 subsidiaries with different currencies

**Steps:**
1. Add closing rates:
   - KES/USD (6 months)
   - EUR/USD (6 months)
   - GBP/USD (6 months)
2. Click "Auto-Calculate Average" once
3. System creates 15 average rates (5 per currency)

**Time saved:** 15 manual entries

---

## Troubleshooting

### **Q: Auto-calculate created no rates?**

**Possible reasons:**
1. All average rates already exist
2. Only one closing rate per currency pair (need 2+ for averaging)
3. No closing rates in system

**Solution:**
- Check you have at least 2 consecutive periods with closing rates
- Verify closing rates are marked `isActive: true`

---

### **Q: Some rates were skipped?**

**Reason:** Average rates already exist for those periods

**Solution:**
- This is normal and safe
- Delete existing average rate if you want to recalculate
- Then run auto-calculate again

---

### **Q: First month has no average rate?**

**Reason:** Simple average requires a previous month

**Calculation:**
```
Period 1 (Jan): Only closing rate exists
No prior month → No average calculated ✓ Correct

Period 2 (Feb):
Has Jan closing + Feb closing → Average created ✓
```

**Solution:**
- Manually add average rate for first period if needed
- Or accept that first period uses closing rate for both

---

### **Q: Rate seems wrong?**

**Check calculation:**
```
Your rates:
Dec: 0.0080 (closing)
Jan: 0.0070 (closing)

Auto-calculated Jan average: 0.0075

Verification:
(0.0080 + 0.0070) ÷ 2 = 0.0075 ✓ Correct
```

If you need a different average (e.g., weighted by volume), manually enter the correct rate.

---

### **Q: Can I undo auto-calculation?**

**Yes:**
1. Filter table by "AVERAGE" rate type
2. Check "Rate Source" = "auto-calculated..."
3. Delete those rates
4. Auto-calculate again or enter manually

---

## Best Practices

### ✅ **DO:**

1. **Add closing rates first**
   - Enter all closing rates for multiple months
   - Then run auto-calculate once

2. **Verify first period**
   - Manually check the first calculated average
   - Ensures formula is working correctly

3. **Review before consolidation**
   - Spot-check a few calculated rates
   - Compare to published averages if available

4. **Document exceptions**
   - If you manually override an auto-calculated rate
   - Note the reason in Rate Source

5. **Run after bulk upload**
   - If you import closing rates via CSV/API
   - Run auto-calculate to generate averages

### ❌ **DON'T:**

1. **Don't rely blindly**
   - Always review results
   - Spot-check calculations
   - Verify reasonableness

2. **Don't use for official reporting**
   - If auditor requires actual weighted averages
   - Use manual entry with certified sources

3. **Don't forget first period**
   - Remember: first period won't get an average
   - Add manually if needed

4. **Don't skip validation**
   - Before consolidation, verify all pairs have averages
   - Use exchange rate validation endpoint

---

## Summary

The auto-calculate feature:

**Saves time:**
- ✅ 1 click instead of N manual entries
- ✅ Works across all currency pairs
- ✅ Fast month-end close

**Reduces errors:**
- ✅ Consistent formula
- ✅ No typing mistakes
- ✅ Automatic period matching

**Maintains safety:**
- ✅ Never overwrites existing rates
- ✅ Clearly labeled as auto-generated
- ✅ Can be deleted/overridden

**Perfect for:**
- 📊 Internal reporting
- 🏢 Private companies
- ⚡ Fast consolidations
- 📅 Historical data setup

**Use manual entry for:**
- 📋 Audit requirements
- 🏦 Public company reporting
- 📊 Weighted averages
- 🎯 High precision needs

---

**Document Version:** 1.0
**Last Updated:** 2025-01-11
**System:** FinanceOS V2
