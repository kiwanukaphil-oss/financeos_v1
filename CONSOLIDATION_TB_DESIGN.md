# CONSOLIDATED TRIAL BALANCE - TECHNICAL DESIGN

## 1. SCHEMA ENHANCEMENTS

### A. Account Table - Add Intercompany Flag

```prisma
model Account {
  // ... existing fields ...

  // INTERCOMPANY TAGGING (NEW)
  isIntercompany         Boolean  @default(false)
  intercompanyType       String?  // "receivable", "payable", "revenue", "expense", "loan"
  intercompanyCounterparty String? // Company ID of the counterparty
  eliminateOnConsolidation Boolean @default(true) // Auto-eliminate this account

  // CONSOLIDATION MAPPING (ENHANCED)
  consolidationAccountId String?  // ALREADY EXISTS - maps to group COA
  consolidationAccountCode String? // NEW - standardized code in group COA
}
```

### B. New Table: Consolidated Chart of Accounts

```prisma
model ConsolidatedChartOfAccounts {
  id                     String   @id @default(cuid())
  consolidationGroupId   String

  // Account identification
  accountCode            String   // Standardized code (e.g., "1100")
  accountName            String   // "Accounts Receivable"
  accountType            String   // Assets, Liabilities, etc.
  normalBalance          String   // debit, credit

  // Classification
  financialStatementCategory String
  reportingLineItem      String?  // For financial statement mapping

  // Hierarchy
  parentAccountCode      String?
  accountLevel           Int @default(0)

  // Properties
  isActive               Boolean @default(true)
  sortOrder              Int?

  // Audit
  createdAt              DateTime @default(now())
  createdBy              String?

  // Relations
  consolidationGroup     ConsolidationGroup @relation(fields: [consolidationGroupId], references: [id])

  @@unique([consolidationGroupId, accountCode])
  @@index([consolidationGroupId])
}
```

### C. New Table: Consolidated Trial Balance

```prisma
model ConsolidatedTrialBalance {
  id                     String   @id @default(cuid())

  // Identification
  consolidationGroupId   String
  period                 String   // "2025-11"
  consolidatedAccountCode String  // From ConsolidatedChartOfAccounts

  // Balances in consolidation currency
  debitBalance           Decimal  @db.Decimal(15,2)
  creditBalance          Decimal  @db.Decimal(15,2)
  netBalance             Decimal  @db.Decimal(15,2)

  // Breakdown by source
  preEliminationBalance  Decimal  @db.Decimal(15,2)
  eliminationAdjustment  Decimal  @db.Decimal(15,2)

  // Metadata
  consolidationCurrency  String
  accountType            String
  accountName            String

  // Audit
  createdAt              DateTime @default(now())
  consolidationRunId     String?  // Links to consolidation run

  // Relations
  consolidationGroup     ConsolidationGroup @relation(fields: [consolidationGroupId], references: [id])

  @@unique([consolidationGroupId, period, consolidatedAccountCode])
  @@index([consolidationGroupId, period])
}
```

### D. New Table: Consolidated Trial Balance Detail

```prisma
model ConsolidatedTrialBalanceDetail {
  id                     String   @id @default(cuid())

  consolidatedTBId       String
  sourceCompanyId        String
  sourceAccountCode      String

  // Original amounts
  originalCurrency       String
  originalDebit          Decimal  @db.Decimal(15,2)
  originalCredit         Decimal  @db.Decimal(15,2)

  // Translated amounts
  exchangeRate           Decimal  @db.Decimal(10,6)
  translatedDebit        Decimal  @db.Decimal(15,2)
  translatedCredit       Decimal  @db.Decimal(15,2)

  // Ownership adjustment
  ownershipPercentage    Decimal  @db.Decimal(5,2)
  adjustedDebit          Decimal  @db.Decimal(15,2)
  adjustedCredit         Decimal  @db.Decimal(15,2)

  // Elimination
  isEliminated           Boolean  @default(false)
  eliminationAmount      Decimal? @db.Decimal(15,2)

  // Relations
  consolidatedTB         ConsolidatedTrialBalance @relation(fields: [consolidatedTBId], references: [id])
  sourceCompany          Company @relation(fields: [sourceCompanyId], references: [id])

  @@index([consolidatedTBId])
  @@index([sourceCompanyId])
}
```

---

## 2. CURRENCY TRANSLATION LOGIC

### A. Translation Rules (IFRS Compliant)

**For Balance Sheet Accounts:**
- **Use CLOSING RATE** (end of period rate)
- Assets, Liabilities, Equity → translate at period-end rate
- Example: EUR 1,000,000 × 1.0850 (closing) = USD 1,085,000

**For P&L Accounts:**
- **Use AVERAGE RATE** (period average rate)
- Revenue, Expenses → translate at average rate
- Example: EUR 500,000 × 1.0800 (average) = USD 540,000

**Exception: Retained Earnings**
- Opening RE: Translated at historical rate (previous period closing)
- Current period net income: Translated at average rate
- Closing RE = Opening RE + Net Income (translated)

### B. Translation Algorithm

```typescript
function translateAccountBalance(
  account: Account,
  balance: number,
  functionalCurrency: string,
  consolidationCurrency: string,
  period: string,
  rates: ExchangeRates
): TranslatedBalance {

  // 1. No translation needed if same currency
  if (functionalCurrency === consolidationCurrency) {
    return {
      originalAmount: balance,
      translatedAmount: balance,
      exchangeRate: 1.0,
      rateType: "none"
    };
  }

  // 2. Determine which rate to use based on account type
  let rateType: "closing" | "average";

  if (isBalanceSheetAccount(account.accountType)) {
    rateType = "closing";
  } else if (isPLAccount(account.accountType)) {
    rateType = "average";
  } else if (account.accountCode === RETAINED_EARNINGS_CODE) {
    // Special handling for RE
    rateType = "historical";
  }

  // 3. Get the exchange rate
  const rate = findExchangeRate(
    functionalCurrency,
    consolidationCurrency,
    period,
    rateType,
    rates
  );

  if (!rate) {
    throw new Error(
      `Missing ${rateType} exchange rate for ${functionalCurrency}→${consolidationCurrency} in period ${period}`
    );
  }

  // 4. Translate
  return {
    originalAmount: balance,
    translatedAmount: balance * rate.exchangeRate,
    exchangeRate: rate.exchangeRate,
    rateType: rate.rateType,
    rateSource: rate.source
  };
}

function isBalanceSheetAccount(accountType: string): boolean {
  return ["Assets", "Liabilities", "Equity"].includes(accountType);
}

function isPLAccount(accountType: string): boolean {
  return ["Revenue", "Expense"].includes(accountType);
}
```

### C. Translation Workflow

```
STEP 1: Get Company Trial Balance in Functional Currency
───────────────────────────────────────────────────────
Account Code | Account Name        | Debit (EUR) | Credit (EUR)
─────────────┼────────────────────┼─────────────┼──────────────
1000         | Cash               | 500,000     |
1100         | AR                 | 300,000     |
4000         | Revenue            |             | 1,200,000
5000         | COGS               | 700,000     |


STEP 2: Apply Exchange Rates
───────────────────────────────
Closing Rate (EUR→USD): 1.0850
Average Rate (EUR→USD): 1.0800

Account | Type | Original (EUR) | Rate Type | Rate   | Translated (USD)
────────┼──────┼────────────────┼───────────┼────────┼──────────────────
1000    | BS   | 500,000 Dr     | Closing   | 1.0850 | 542,500 Dr
1100    | BS   | 300,000 Dr     | Closing   | 1.0850 | 325,500 Dr
4000    | PL   | 1,200,000 Cr   | Average   | 1.0800 | 1,296,000 Cr
5000    | PL   | 700,000 Dr     | Average   | 1.0800 | 756,000 Dr


STEP 3: Apply Ownership Percentage
───────────────────────────────────
Ownership: 75%

Account | Translated (USD) | Ownership % | Adjusted (USD)
────────┼──────────────────┼─────────────┼────────────────
1000    | 542,500 Dr       | 75%         | 406,875 Dr
1100    | 325,500 Dr       | 75%         | 244,125 Dr
4000    | 1,296,000 Cr     | 75%         | 972,000 Cr
5000    | 756,000 Dr       | 75%         | 567,000 Dr


STEP 4: Map to Consolidated COA
────────────────────────────────
Company Account → Consolidated Account

EUR-1000 (Cash)     → USD-1000 (Cash & Equivalents)
EUR-1100 (AR)       → USD-1100 (Accounts Receivable)
EUR-4000 (Revenue)  → USD-4000 (Product Revenue)
EUR-5000 (COGS)     → USD-5000 (Cost of Sales)


STEP 5: Aggregate by Consolidated Account
──────────────────────────────────────────
If multiple companies map to same consolidated account:

Consolidated | Company A | Company B | Company C | Total
Account      | (USD)     | (EUR→USD) | (GBP→USD) | (USD)
─────────────┼───────────┼───────────┼───────────┼─────────
1000 (Cash)  | 100,000   | 406,875   | 250,000   | 756,875
1100 (AR)    | 200,000   | 244,125   | 180,000   | 624,125
4000 (Rev)   | 800,000   | 972,000   | 600,000   | 2,372,000


STEP 6: Apply Eliminations
───────────────────────────
Eliminate intercompany accounts:

Account | Pre-Elim | Elimination | Post-Elim
────────┼──────────┼─────────────┼───────────
1100-IC | 50,000   | (50,000)    | 0
2100-IC | 50,000   | (50,000)    | 0
4000-IC | 100,000  | (100,000)   | 0


FINAL: Consolidated Trial Balance
──────────────────────────────────
Account Code | Account Name        | Debit (USD) | Credit (USD)
─────────────┼────────────────────┼─────────────┼──────────────
1000         | Cash               | 756,875     |
1100         | AR                 | 574,125     | // 624,125 - 50,000 elim
2100         | AP                 |             | // Eliminated
4000         | Revenue            |             | 2,272,000 // 2,372,000 - 100,000
5000         | COGS               | 1,500,000   |
             |                    |─────────────┼──────────────
             | TOTALS             | 2,831,000   | 2,272,000
             |                    |─────────────┼──────────────
             | OUT OF BALANCE     | 559,000     | ← This is Net Income!
```

---

## 3. ACCOUNT-LEVEL INTERCOMPANY TAGGING

### A. Tagging System

**Mark accounts as intercompany in the Account master:**

```sql
UPDATE accounts
SET
  isIntercompany = true,
  intercompanyType = 'receivable',
  eliminateOnConsolidation = true
WHERE accountCode LIKE '%IC%' OR accountCode LIKE '1100-IC%';
```

**Account Naming Convention:**
```
1100-IC-UK  = "AR - Intercompany UK"
2100-IC-UK  = "AP - Intercompany UK"
4000-IC     = "Revenue - Intercompany"
5000-IC     = "Expense - Intercompany"
```

### B. Elimination Logic

```typescript
function applyAccountLevelEliminations(
  consolidatedTB: ConsolidatedTrialBalance[]
): ConsolidatedTrialBalance[] {

  return consolidatedTB.map(account => {
    // Check if account should be eliminated
    const sourceAccounts = account.details; // From ConsolidatedTrialBalanceDetail

    const intercompanyAccounts = sourceAccounts.filter(
      detail => detail.sourceAccount.isIntercompany
    );

    if (intercompanyAccounts.length === 0) {
      return account; // No elimination needed
    }

    // Calculate total elimination amount
    const eliminationAmount = intercompanyAccounts.reduce(
      (sum, detail) => sum + detail.adjustedDebit - detail.adjustedCredit,
      0
    );

    // Apply elimination
    return {
      ...account,
      preEliminationBalance: account.netBalance,
      eliminationAdjustment: -eliminationAmount,
      netBalance: account.netBalance - eliminationAmount,
      isEliminated: Math.abs(account.netBalance - eliminationAmount) < 0.01
    };
  });
}
```

### C. Elimination by Account Type

**Automatic Elimination Rules:**

| Account Type          | Elimination Logic |
|-----------------------|-------------------|
| **IC Receivable**     | Sum all company IC AR → Eliminate total |
| **IC Payable**        | Sum all company IC AP → Eliminate total |
| **IC Revenue**        | Eliminate all IC revenue |
| **IC Expense**        | Eliminate all IC expense |
| **IC Loan Receivable**| Match with IC Loan Payable → Eliminate |

**Example:**
```
Company A: IC Receivable from B = $100,000 Dr
Company B: IC Payable to A = $100,000 Cr

Consolidated TB:
1100-IC (AR): $100,000 Dr - $100,000 Elim = $0
2100-IC (AP): $100,000 Cr - $100,000 Elim = $0
```

---

## 4. CONSOLIDATED TB CALCULATION ENGINE

### Complete Algorithm

```typescript
export class ConsolidatedTrialBalanceEngine {

  async generateConsolidatedTB(
    consolidationGroupId: string,
    period: string
  ): Promise<ConsolidatedTrialBalanceResult> {

    // STEP 1: Get group details
    const group = await this.getConsolidationGroup(consolidationGroupId);
    const consolidationCurrency = group.consolidationCurrency;

    // STEP 2: Get all active companies in group
    const companies = await this.getGroupCompanies(consolidationGroupId);

    // STEP 3: Get consolidated COA
    const consolidatedCOA = await this.getConsolidatedCOA(consolidationGroupId);

    // STEP 4: Get exchange rates
    const exchangeRates = await this.getExchangeRates(period, consolidationCurrency);

    // STEP 5: For each company, get trial balance
    const companyTrialBalances = [];

    for (const company of companies) {
      const tb = await this.getCompanyTrialBalance(company.id, period);
      companyTrialBalances.push({
        company,
        trialBalance: tb
      });
    }

    // STEP 6: Translate each company TB to consolidation currency
    const translatedTBs = companyTrialBalances.map(ctb => ({
      company: ctb.company,
      trialBalance: this.translateTrialBalance(
        ctb.trialBalance,
        ctb.company.functionalCurrency,
        consolidationCurrency,
        period,
        exchangeRates
      )
    }));

    // STEP 7: Apply ownership percentages
    const adjustedTBs = translatedTBs.map(ctb => ({
      company: ctb.company,
      trialBalance: this.applyOwnershipPercentage(
        ctb.trialBalance,
        ctb.company.consolidationPercentage
      )
    }));

    // STEP 8: Map to consolidated COA
    const mappedTBs = adjustedTBs.map(ctb => ({
      company: ctb.company,
      trialBalance: this.mapToConsolidatedCOA(
        ctb.trialBalance,
        consolidatedCOA
      )
    }));

    // STEP 9: Aggregate by consolidated account
    const aggregatedTB = this.aggregateByAccount(mappedTBs, consolidatedCOA);

    // STEP 10: Apply intercompany eliminations
    const eliminatedTB = this.applyAccountLevelEliminations(aggregatedTB);

    // STEP 11: Validate trial balance
    const validation = this.validateTrialBalance(eliminatedTB);

    // STEP 12: Save to database
    await this.saveConsolidatedTB(
      consolidationGroupId,
      period,
      eliminatedTB,
      adjustedTBs
    );

    return {
      consolidationGroupId,
      period,
      consolidationCurrency,
      trialBalance: eliminatedTB,
      companyDetails: adjustedTBs,
      validation,
      summary: {
        totalDebits: validation.totalDebits,
        totalCredits: validation.totalCredits,
        outOfBalance: validation.outOfBalance,
        accountCount: eliminatedTB.length,
        companiesConsolidated: companies.length
      }
    };
  }

  private async getCompanyTrialBalance(
    companyId: string,
    period: string
  ): Promise<TrialBalanceEntry[]> {

    // Get all accounts for company
    const accounts = await prisma.account.findMany({
      where: { companyId, isActive: true }
    });

    // Get all transactions for period
    const transactions = await prisma.financialTransaction.findMany({
      where: { companyId, period },
      include: { lines: true }
    });

    // Calculate balance for each account
    const balances = new Map<string, { debit: number; credit: number }>();

    for (const account of accounts) {
      let debitTotal = 0;
      let creditTotal = 0;

      // Sum all transaction lines for this account
      for (const txn of transactions) {
        for (const line of txn.lines) {
          if (line.accountId === account.id) {
            debitTotal += Number(line.debitAmountFunctional || 0);
            creditTotal += Number(line.creditAmountFunctional || 0);
          }
        }
      }

      balances.set(account.id, {
        debit: debitTotal,
        credit: creditTotal
      });
    }

    // Build trial balance entries
    return accounts.map(account => {
      const balance = balances.get(account.id) || { debit: 0, credit: 0 };

      return {
        accountId: account.id,
        accountCode: account.accountCode,
        accountName: account.accountName,
        accountType: account.accountType,
        debitBalance: balance.debit,
        creditBalance: balance.credit,
        netBalance: balance.debit - balance.credit,
        isIntercompany: account.isIntercompany || false,
        consolidationAccountCode: account.consolidationAccountCode
      };
    });
  }
}
```

---

## 5. CONSOLIDATED TB UI COMPONENT

### Display Structure

```
┌─────────────────────────────────────────────────────────────┐
│  CONSOLIDATED TRIAL BALANCE                                 │
│  Group: ACME Worldwide | Period: 2025-11 | Currency: USD   │
└─────────────────────────────────────────────────────────────┘

[Filters] [Export to Excel] [Drill Down] [View by Company]

┌─────────────────────────────────────────────────────────────┐
│ SUMMARY                                                      │
├─────────────────────────────────────────────────────────────┤
│ Total Debits:    $12,500,000                                │
│ Total Credits:   $12,500,000                                │
│ Out of Balance:  $0          ✓ Balanced                     │
│ Companies:       3 (USA, UK, Germany)                       │
│ Accounts:        125                                        │
│ Eliminations:    $850,000                                   │
└─────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────┐
│ ASSETS                                                                       │
├──────────┬─────────────────────┬──────────────┬───────────────┬──────────────┤
│ Code     │ Account Name        │ Debit        │ Credit        │ Net Balance  │
├──────────┼─────────────────────┼──────────────┼───────────────┼──────────────┤
│ 1000     │ Cash & Equivalents  │ $2,500,000   │               │ $2,500,000   │
│          │  └ USA              │   $1,000,000 │               │              │
│          │  └ UK (translated)  │     $750,000 │               │              │
│          │  └ GER (translated) │     $750,000 │               │              │
├──────────┼─────────────────────┼──────────────┼───────────────┼──────────────┤
│ 1100     │ Accounts Receivable │ $1,800,000   │               │ $1,800,000   │
│ 1100-IC  │ AR - Intercompany   │   $500,000   │ ($500,000)    │ $0 ELIMINATED│
├──────────┼─────────────────────┼──────────────┼───────────────┼──────────────┤
│          │ TOTAL ASSETS        │ $4,800,000   │               │ $4,800,000   │
└──────────┴─────────────────────┴──────────────┴───────────────┴──────────────┘

┌─────────────────────────────────────────────────────────────────────────────┐
│ LIABILITIES                                                                  │
├──────────┬─────────────────────┬──────────────┬───────────────┬──────────────┤
│ 2100     │ Accounts Payable    │              │ $900,000      │ ($900,000)   │
│ 2100-IC  │ AP - Intercompany   │              │ $500,000      │ $0 ELIMINATED│
│          │ TOTAL LIABILITIES   │              │ $1,400,000    │ ($1,400,000) │
└──────────┴─────────────────────┴──────────────┴───────────────┴──────────────┘

[Click any account to drill down to source companies and transactions]
```

---

## 6. KEY TAKEAWAYS

✅ **Trial Balance is the Foundation** - Everything else derives from it
✅ **Currency Translation** - Use closing for BS, average for P&L
✅ **Account-Level Elimination** - Tag intercompany accounts, not transactions
✅ **Consolidated COA** - Single chart for all companies to map to
✅ **Ownership Adjustment** - Apply after translation, before aggregation
✅ **Validation** - Debits must equal credits at every step
✅ **Drill-Down** - Keep detail records to trace back to source

This design ensures:
- IFRS compliance
- Accurate currency translation
- Clean intercompany eliminations
- Full audit trail
- Drill-down capability
