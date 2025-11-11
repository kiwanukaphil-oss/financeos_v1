# Exchange Rates - Critical Prerequisite for Multi-Currency Consolidation

## Overview
**Exchange rates are MANDATORY for consolidating groups with companies in different currencies.** The system now validates that all required exchange rates exist before attempting consolidation, preventing incorrect financial statements.

---

## Why Exchange Rates Are Critical

### **The Problem Without Validation**
Previously, if exchange rates were missing, the system would:
- ❌ Default to 1.0 exchange rate (treating all currencies as equal)
- ❌ Produce completely incorrect consolidated financials
- ❌ Violate IFRS standards for currency translation
- ❌ Create material misstatements in financial reporting

**Example of the danger:**
```
Parent: USA (USD)
Subsidiary: Kenya (KES)

Without proper rates:
  KES 1,000,000 revenue × 1.0 = USD 1,000,000 ❌ WRONG!

With proper rates (KES/USD = 0.0073):
  KES 1,000,000 revenue × 0.0073 = USD 7,300 ✅ CORRECT
```

---

## IFRS Requirements for Currency Translation

### **IAS 21: The Effects of Changes in Foreign Exchange Rates**

FinanceOS implements IFRS-compliant translation:

| Item | Rate Type | When Applied |
|------|-----------|--------------|
| **Balance Sheet Items** | Closing Rate | Period-end rate |
| **Income Statement Items** | Average Rate | Weighted average for period |
| **Equity at Acquisition** | Historical Rate | Rate at acquisition date |
| **Retained Earnings** | Mixed | Historical + cumulative P&L |

### **Required Rate Types**

For each currency pair, you need **TWO rate types per period**:

1. **Closing Rate** (`closing`)
   - The spot exchange rate at period-end
   - Used for: Assets, Liabilities, Current period equity
   - Example: December 31, 2025 closing rate

2. **Average Rate** (`average`)
   - Weighted average rate for the period
   - Used for: Revenue, Expenses, Net Income
   - Example: Average for January 2025

---

## How the System Validates Exchange Rates

### **New Validation Method**

Before consolidation runs, the system:

1. ✅ Identifies all companies in the group
2. ✅ Identifies each company's functional currency
3. ✅ Compares to consolidation currency (base currency)
4. ✅ Checks for BOTH closing and average rates
5. ✅ Returns detailed list of missing rates if any
6. ❌ **BLOCKS consolidation** if rates are missing

### **API Endpoint**

```http
POST /api/companies/consolidation-groups/:groupId/validate-exchange-rates
Content-Type: application/json

{
  "period": "2025-01"
}
```

**Response - All Rates Available:**
```json
{
  "success": true,
  "validation": {
    "valid": true,
    "missingRates": [],
    "message": "All required exchange rates are available for consolidation."
  }
}
```

**Response - Missing Rates:**
```json
{
  "success": true,
  "validation": {
    "valid": false,
    "missingRates": [
      "KES/USD (closing) for Kenya Subsidiary - Period: 2025-01",
      "KES/USD (average) for Kenya Subsidiary - Period: 2025-01",
      "EUR/USD (closing) for EU Subsidiary - Period: 2025-01",
      "EUR/USD (average) for EU Subsidiary - Period: 2025-01"
    ],
    "message": "Missing 4 exchange rate(s) required for consolidation. Please add them before proceeding."
  }
}
```

---

## Setting Up Exchange Rates

### **Step 1: Navigate to Currency Management**
1. Go to Companies → Currency Management
2. Or directly access Exchange Rates page

### **Step 2: Add Exchange Rates for Each Period**

For each currency pair and period, add **TWO rates**:

#### **Example: Kenya Subsidiary (KES) → Parent (USD)**

**Closing Rate (Period-End):**
```
From Currency: KES
To Currency: USD
Period: 2025-01
Rate Date: 2025-01-31
Rate Type: closing
Exchange Rate: 0.0073
Rate Source: Central Bank of Kenya
```

**Average Rate (Period Average):**
```
From Currency: KES
To Currency: USD
Period: 2025-01
Rate Date: 2025-01-15 (or period mid-point)
Rate Type: average
Exchange Rate: 0.0074
Rate Source: Central Bank of Kenya
```

### **Step 3: Rate Direction**

The system handles **bidirectional rates automatically**:

You can enter:
- `KES → USD: 0.0073` (direct quote)
- OR `USD → KES: 137.0` (indirect quote)

The system will calculate the reciprocal automatically.

---

## Common Exchange Rate Pairs

### **USD as Base Currency**

| Currency | Typical Range | Rate Type | Example (Jan 2025) |
|----------|---------------|-----------|-------------------|
| EUR/USD | 1.05 - 1.12 | Closing | 1.0850 |
| EUR/USD | 1.05 - 1.12 | Average | 1.0875 |
| GBP/USD | 1.25 - 1.30 | Closing | 1.2650 |
| GBP/USD | 1.25 - 1.30 | Average | 1.2680 |
| KES/USD | 0.0070 - 0.0075 | Closing | 0.0073 |
| KES/USD | 0.0070 - 0.0075 | Average | 0.0074 |
| JPY/USD | 0.0067 - 0.0071 | Closing | 0.0069 |
| JPY/USD | 0.0067 - 0.0071 | Average | 0.0070 |

---

## Sample Data Creation

### **Quick Setup for Testing**

Use the "Load Sample Rates" button in Currency Management to populate common rates:

```
POST /api/companies/exchange-rates/sample
```

This creates sample rates for:
- USD/EUR
- USD/GBP
- USD/KES
- USD/JPY

For periods: 2024-01 through 2025-12

---

## Consolidation Workflow with Exchange Rates

```
┌─────────────────────────────────────────────────────────┐
│  1. CREATE CONSOLIDATION GROUP                          │
│     - Define parent company                             │
│     - Set consolidation currency (e.g., USD)            │
└─────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────┐
│  2. ADD MEMBER COMPANIES                                │
│     - Add subsidiaries with ownership %                 │
│     - Each may have different functional currency       │
└─────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────┐
│  3. ADD EXCHANGE RATES ⚠️ CRITICAL                     │
│     For each currency pair, for each period:            │
│     - Add CLOSING rate                                  │
│     - Add AVERAGE rate                                  │
└─────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────┐
│  4. VALIDATE EXCHANGE RATES                             │
│     Before consolidating:                               │
│     POST /validate-exchange-rates                       │
│     - Check validation.valid === true                   │
│     - If false, add missing rates from missingRates[]   │
└─────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────┐
│  5. RUN CONSOLIDATION                                   │
│     POST /consolidate                                   │
│     - System validates rates (auto-fails if missing)    │
│     - Translates each company's financials              │
│     - Applies eliminations                              │
│     - Returns consolidated TB                           │
└─────────────────────────────────────────────────────────┘
```

---

## Error Messages Explained

### **Error: Missing Exchange Rates**

```
Cannot consolidate: Missing exchange rates for consolidation:
  - EUR/USD (closing) for Europe GmbH - Period: 2025-01
  - EUR/USD (average) for Europe GmbH - Period: 2025-01

Please add these exchange rates via the Currency Management page before running consolidation.
```

**What it means:**
- The Europe GmbH subsidiary uses EUR as functional currency
- Your consolidation currency is USD
- You need to add EUR/USD rates for period 2025-01

**How to fix:**
1. Go to Currency Management
2. Add closing rate for EUR/USD in 2025-01
3. Add average rate for EUR/USD in 2025-01
4. Try consolidation again

---

### **Error: Exchange Rate Not Found**

```
Exchange rate not found (should not happen after validation)
```

**What it means:**
- This is a safety check that should never trigger
- If you see this, there's a bug in the validation logic

**How to fix:**
- Contact system administrator
- This indicates an internal error

---

## Database Schema

### **GlobalExchangeRate Table**

```typescript
model GlobalExchangeRate {
  id                String   @id @default(cuid())
  fromCurrency      String   // e.g., "KES"
  toCurrency        String   // e.g., "USD"
  period            String   // e.g., "2025-01"
  rateDate          DateTime // Effective date of rate
  rateType          String   // "closing", "average", "spot"
  exchangeRate      Decimal  // 1 fromCurrency = X toCurrency
  rateSource        String?  // "Central Bank", "ECB", "Manual"
  confidenceLevel   String?  // "official", "market", "estimated"
  isActive          Boolean  @default(true)
  isOfficial        Boolean  @default(false)

  createdAt         DateTime @default(now())
  updatedAt         DateTime @updatedAt

  @@unique([fromCurrency, toCurrency, period, rateType])
}
```

### **Key Fields**

- **fromCurrency / toCurrency**: ISO 4217 currency codes (USD, EUR, KES, etc.)
- **period**: YYYY-MM format (e.g., "2025-01")
- **rateType**: Must be "closing" or "average" for consolidation
- **exchangeRate**: The rate value (1 from = X to)

---

## Best Practices

### ✅ **DO:**

1. **Add rates for each period BEFORE consolidating**
   - Monthly: Add rates for each month
   - Quarterly: Add rates for each quarter
   - Yearly: Add rates for each year

2. **Use official sources**
   - Central banks (e.g., CBK for KES)
   - ECB for EUR
   - Federal Reserve for USD
   - Bloomberg/Reuters for market rates

3. **Document rate sources**
   - Fill in `rateSource` field
   - Use `isOfficial: true` for central bank rates

4. **Maintain rate history**
   - Don't delete old rates
   - Mark as `isActive: false` if superseded
   - Keep audit trail

5. **Validate before month-end close**
   - Check rates are loaded for current period
   - Validate rates before locking period

### ❌ **DON'T:**

1. **Don't assume rates default to 1.0**
   - The system now blocks this
   - Always add proper rates

2. **Don't use only one rate type**
   - Need BOTH closing and average
   - Closing for BS, average for P&L

3. **Don't enter rates incorrectly**
   - Double-check direction (from→to)
   - Verify rate magnitude (0.0073 vs 137.0)

4. **Don't forget to update rates**
   - Rates change each period
   - Monthly rates must be updated monthly

5. **Don't consolidate without validation**
   - Always run validate-exchange-rates first
   - Check validation.valid before consolidating

---

## Troubleshooting

### **Q: Consolidation fails with "Missing exchange rates" but I added them**

**Check:**
1. Period matches exactly (e.g., "2025-01" not "2025-1")
2. Both closing AND average rates exist
3. Currency pair matches (KES/USD vs USD/KES)
4. Rates are marked as `isActive: true`

**Debug:**
```sql
-- Check what rates exist
SELECT fromCurrency, toCurrency, period, rateType, exchangeRate
FROM "global_exchange_rates"
WHERE period = '2025-01'
  AND isActive = true
ORDER BY fromCurrency, toCurrency, rateType;
```

---

### **Q: Should I enter KES→USD or USD→KES?**

**Answer:** Either! The system handles both directions.

If you enter:
- `KES → USD: 0.0073`

The system can calculate:
- `USD → KES: 137.0` (reciprocal: 1 / 0.0073)

Choose the format that matches your source data.

---

### **Q: What if I don't have average rate, only closing?**

**Workaround (not ideal):**
You can use the closing rate for average temporarily:

```
Closing Rate: 0.0073
Average Rate: 0.0073 (same as closing)
```

**Better approach:**
- Calculate actual average from daily rates
- Use mid-month rate as proxy
- Get weighted average from forex provider

---

### **Q: Do I need historical rates for retained earnings?**

**Answer:** Not separately. The system calculates:

```
Consolidated Retained Earnings =
  Opening RE (from prior periods) +
  Current Period Net Income (using average rate)
```

Opening RE already includes historical translation effects.

---

## Rate Sources Reference

### **Official Central Bank Sources**

| Currency | Source | URL |
|----------|--------|-----|
| USD | Federal Reserve | federalreserve.gov |
| EUR | European Central Bank | ecb.europa.eu |
| GBP | Bank of England | bankofengland.co.uk |
| KES | Central Bank of Kenya | centralbank.go.ke |
| JPY | Bank of Japan | boj.or.jp |

### **Market Data Providers**

- **Bloomberg Terminal**: Real-time and historical rates
- **Reuters**: Market rates and fixing
- **OANDA**: Free historical rates (oanda.com/fx-for-business/historical-rates)
- **XE.com**: Free current and recent rates

---

## Summary Checklist

Before running consolidation:

- [ ] All companies in group have functional currencies defined
- [ ] Consolidation currency is set for the group
- [ ] Exchange rates exist for each currency pair
- [ ] BOTH closing and average rates exist for the period
- [ ] Rates are marked as active (`isActive: true`)
- [ ] Validation endpoint returns `valid: true`
- [ ] Rate sources are documented
- [ ] Rates are from reliable sources

Only then proceed with consolidation!

---

**Document Version:** 1.0
**Last Updated:** 2025-01-11
**System:** FinanceOS V2
