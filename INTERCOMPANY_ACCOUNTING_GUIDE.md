# Intercompany Accounting Guide - FinanceOS

## Overview
This guide explains how to properly classify and eliminate intercompany transactions in FinanceOS, with special focus on parent investment in subsidiaries.

---

## Intercompany Transaction Types

### 1. **Reciprocal Transactions** (Direct Elimination)
These are matching transactions between group companies that eliminate dollar-for-dollar:

#### **receivable / payable**
- **Parent:** Intercompany Receivable (Asset)
- **Subsidiary:** Intercompany Payable (Liability)
- **Elimination:** DR Payable, CR Receivable
- **Example:** Parent loans $100K to subsidiary

#### **revenue / expense**
- **Company A:** Intercompany Revenue (Revenue)
- **Company B:** Intercompany Expense (Expense)
- **Elimination:** DR Revenue, CR Expense
- **Example:** Parent charges management fee to subsidiary

#### **loan**
- **Lender:** Intercompany Loan Receivable (Asset)
- **Borrower:** Intercompany Loan Payable (Liability)
- **Elimination:** DR Loan Payable, CR Loan Receivable
- **Interest must also be eliminated** (revenue/expense)

#### **management_fee**
- **Service Provider:** Management Fee Revenue (Revenue)
- **Service Recipient:** Management Fee Expense (Expense)
- **Elimination:** DR Revenue, CR Expense
- **Common in group structures** where parent provides services

---

### 2. **Investment Elimination** (Complex Consolidation)

#### **investment_in_subsidiary** (Parent Side)
**Account Type:** Asset
**Classification:** Investment in Subsidiary

**Parent's Books:**
```
DR Investment in Subsidiary    $1,000,000
   CR Cash                                    $1,000,000
```

**Consolidation Treatment:**
- NOT eliminated directly against receivables/payables
- Eliminated against subsidiary's **total equity**
- Difference creates Goodwill or Bargain Purchase Gain

#### **share_capital** (Subsidiary Side)
**Account Type:** Equity
**Classification:** Share Capital / Common Stock

**Subsidiary's Books:**
```
DR Cash                        $1,000,000
   CR Share Capital                          $1,000,000
```

**Consolidation Treatment:**
- Eliminated against parent's investment
- Part of total equity elimination

---

### 3. **Investment Elimination Calculation**

#### **Example: 100% Ownership**

**Parent Investment:** $1,200,000

**Subsidiary Equity at Acquisition:**
- Share Capital: $800,000
- Retained Earnings: $200,000
- **Total Equity:** $1,000,000

**Consolidation Entry:**
```
DR Share Capital                 800,000
DR Retained Earnings             200,000
DR Goodwill                      200,000  [Excess = Goodwill]
   CR Investment in Subsidiary            1,200,000
```

**Result:**
- Parent's investment eliminated
- Subsidiary's equity eliminated
- Goodwill recognized: $200K

---

#### **Example: 80% Ownership (Non-Controlling Interest)**

**Parent Investment:** $960,000 (for 80% stake)

**Subsidiary Equity at Acquisition:**
- Share Capital: $800,000
- Retained Earnings: $200,000
- **Total Equity:** $1,000,000

**Fair Value of Subsidiary:** $1,200,000 (implied: $960K ÷ 80%)

**Consolidation Entry:**
```
DR Share Capital                 800,000
DR Retained Earnings             200,000
DR Goodwill                      200,000  [Fair Value - Book Value]
   CR Investment in Subsidiary              960,000  [Parent's share]
   CR Non-Controlling Interest              240,000  [20% × $1,200K]
```

**Result:**
- 100% of subsidiary assets/liabilities consolidated
- 80% eliminated against parent investment
- 20% recognized as Non-Controlling Interest (NCI)
- Goodwill: $200K (based on fair value)

---

### 4. **dividend** (Intercompany Dividends)

#### **When Subsidiary Pays Dividend to Parent:**

**Subsidiary's Books:**
```
DR Retained Earnings            $50,000
   CR Dividends Payable                    $50,000

DR Dividends Payable            $50,000
   CR Cash                                 $50,000
```

**Parent's Books:**
```
DR Dividends Receivable         $50,000
   CR Dividend Income                      $50,000

DR Cash                         $50,000
   CR Dividends Receivable                 $50,000
```

**Consolidation Elimination:**
```
DR Dividend Income              $50,000
   CR Retained Earnings (Sub)              $50,000
```

**Why Eliminate?**
- Group cannot profit from internal transfers
- Would be double-counting if not eliminated
- Reduces parent's investment carrying value (equity method)

**Note:** If parent owns <100%, only eliminate proportionate share:
```
DR Dividend Income (80% × $50K)  $40,000
   CR Retained Earnings                     $40,000
```
The remaining $10K flows to NCI.

---

## FinanceOS Implementation

### How to Tag Accounts

#### **In Parent Company:**
1. Navigate to Chart of Accounts
2. Find "Investment in [Subsidiary Name]" account
3. Edit account:
   - ✅ Mark as Intercompany Account
   - **Intercompany Type:** `investment_in_subsidiary`
   - **Counterparty Company:** Select subsidiary
   - ✅ Eliminate on Consolidation: **YES**

#### **In Subsidiary Company:**
1. Navigate to Chart of Accounts
2. Find "Share Capital" or "Common Stock" account
3. Edit account:
   - ✅ Mark as Intercompany Account
   - **Intercompany Type:** `share_capital`
   - **Counterparty Company:** Select parent
   - ✅ Eliminate on Consolidation: **YES**

---

## Consolidation Process Flow

```
┌─────────────────────────────────────────────────────┐
│  1. AGGREGATE                                       │
│     Sum all subsidiary balances                     │
│     (100% of assets, liabilities, equity, P&L)      │
└─────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────┐
│  2. ELIMINATE RECIPROCAL TRANSACTIONS               │
│     - Receivables ↔ Payables                        │
│     - Revenue ↔ Expense                             │
│     - Dividends                                     │
└─────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────┐
│  3. ELIMINATE INVESTMENT                            │
│     Parent Investment → Subsidiary Equity           │
│     - Calculate Goodwill                            │
│     - Calculate NCI (if <100%)                      │
└─────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────┐
│  4. ADJUST FOR POST-ACQUISITION EARNINGS            │
│     - Allocate profits to NCI                       │
│     - Adjust for unrealized profits                 │
└─────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────┐
│  5. CONSOLIDATED FINANCIAL STATEMENTS               │
│     - Balance Sheet (with Goodwill & NCI)           │
│     - Income Statement (with NCI portion)           │
│     - Cash Flow Statement                           │
└─────────────────────────────────────────────────────┘
```

---

## Best Practices

### 1. **Consistent Naming**
Use clear account names that indicate intercompany nature:
- ❌ "Investment in ABC Corp"
- ✅ "Investment in ABC Corp (Subsidiary - 80%)"
- ✅ "IC Receivable - XYZ Ltd"
- ✅ "IC Revenue - Management Fees"

### 2. **Tag All IC Accounts**
Every intercompany account should be tagged:
- Mark `isIntercompany = true`
- Specify `intercompanyType`
- Link to `counterparty` (recommended)
- Set `eliminateOnConsolidation = true`

### 3. **Document Ownership Changes**
Use the `CompanyRelationship` table to track:
- Acquisition date
- Ownership percentage
- Disposal date (if applicable)
- Investment cost

### 4. **Track Goodwill Separately**
Create a separate account for goodwill:
- Account Code: e.g., "1510"
- Account Name: "Goodwill - [Subsidiary Name]"
- Account Type: Asset
- **Do NOT** mark as intercompany
- Test for impairment annually

### 5. **Monitor NCI Balance**
For partial ownership:
- Track NCI as a separate equity line
- Allocate profits/losses to NCI
- Update for NCI share of dividends

---

## Common Scenarios

### Scenario 1: Parent Charges Management Fee

**Parent:**
- IC Revenue - Management Fee: `revenue` type

**Subsidiary:**
- IC Expense - Management Fee: `expense` type

**Result:** Both eliminated in consolidation

---

### Scenario 2: Intercompany Sale of Goods

**Seller:**
- IC Revenue - Sales: `revenue` type

**Buyer:**
- IC Expense - COGS: `expense` type

**Additional:** If goods remain in inventory at year-end:
- Eliminate unrealized profit
- Adjust inventory and COGS

---

### Scenario 3: Intercompany Loan

**Lender:**
- IC Loan Receivable: `loan` type

**Borrower:**
- IC Loan Payable: `loan` type

**Also eliminate:**
- Interest Revenue ↔ Interest Expense: `revenue`/`expense` types

---

## Database Schema Reference

### Account Table - Intercompany Fields

```typescript
isIntercompany: boolean           // Is this an IC account?
intercompanyType: string         // Type from list above
intercompanyCounterparty: string // Company ID of counterparty
eliminateOnConsolidation: boolean // Should be eliminated? (usually true)
```

### CompanyRelationship Table

```typescript
parentCompanyId: string          // Parent company
subsidiaryCompanyId: string      // Subsidiary company
ownershipPercentage: number      // e.g., 80.00
acquisitionDate: Date            // Date of acquisition
investmentCost: Decimal          // Parent's investment amount
consolidationMethod: string      // full, equity, proportional
```

---

## Troubleshooting

### Issue: Consolidated TB Doesn't Balance
**Causes:**
- Missing elimination entries
- Incomplete IC account tagging
- Currency translation errors

**Solution:**
1. Run Consolidation Report with drill-down
2. Verify all IC accounts are tagged
3. Check exchange rates for period
4. Review elimination entries

---

### Issue: Goodwill Calculation Wrong
**Causes:**
- Incorrect investment cost in CompanyRelationship
- Wrong acquisition-date equity amounts
- Fair value adjustments not considered

**Solution:**
1. Verify investment cost matches parent's books
2. Get subsidiary equity at acquisition date
3. Calculate: Investment - (Ownership% × Equity) = Goodwill

---

### Issue: NCI Balance Incorrect
**Causes:**
- Wrong ownership percentage
- Not allocating subsidiary profits to NCI
- Missing NCI share of dividends

**Solution:**
1. Verify ownership % in CompanyRelationship
2. Calculate NCI = (1 - Ownership%) × Subsidiary Equity
3. Track NCI movements:
   - Opening NCI
   - \+ NCI share of profit
   - \- NCI share of dividends
   - \= Closing NCI

---

## Summary Table

| IC Type | Parent Side | Subsidiary Side | Elimination Type |
|---------|-------------|-----------------|------------------|
| **receivable/payable** | IC Receivable (Asset) | IC Payable (Liability) | Direct |
| **revenue/expense** | IC Revenue (Revenue) | IC Expense (Expense) | Direct |
| **loan** | IC Loan Receivable (Asset) | IC Loan Payable (Liability) | Direct |
| **investment_in_subsidiary** | Investment (Asset) | — | vs Equity |
| **share_capital** | — | Share Capital (Equity) | vs Investment |
| **dividend** | Dividend Income (Revenue) | Dividend Declared (Equity) | Direct |
| **management_fee** | Management Fee Revenue | Management Fee Expense | Direct |

---

## References

- IFRS 10: Consolidated Financial Statements
- IAS 28: Investments in Associates and Joint Ventures
- IFRS 3: Business Combinations
- ASC 810: Consolidation (US GAAP)

---

**Document Version:** 1.0
**Last Updated:** 2025-01-11
**System:** FinanceOS V2
