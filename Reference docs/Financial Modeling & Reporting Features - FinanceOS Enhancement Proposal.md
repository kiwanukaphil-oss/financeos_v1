# Financial Modeling & Reporting Features
## FinanceOS Enhancement Proposal

*Based on insights from Troy Henikoff's Financial Modeling lecture (TechStars Managing Director)*

---

## Executive Summary

This document outlines a comprehensive set of financial modeling and reporting features to enhance FinanceOS. These features transform the system from a transaction recording tool into a **financial simulation platform** that enables:

- Scenario planning and sensitivity analysis
- Actuals vs. projections comparison
- Cash flow forecasting and runway analysis
- Key performance indicator tracking
- Investor-ready financial reporting

The core philosophy: **"A financial model is a simulation of your business"** - not just projections, but a tool to test hypotheses and understand business dynamics before committing real resources.

---

## Table of Contents

1. [Assumptions Engine](#1-assumptions-engine)
2. [Scenario Modeling & Sensitivity Analysis](#2-scenario-modeling--sensitivity-analysis)
3. [Budget vs. Actuals Variance Reporting](#3-budget-vs-actuals-variance-reporting)
4. [Cash Flow Forecasting & Runway Analysis](#4-cash-flow-forecasting--runway-analysis)
5. [Revenue Analytics Dashboard](#5-revenue-analytics-dashboard)
6. [KPI Tracking System](#6-kpi-tracking-system)
7. [Multi-View Financial Statements](#7-multi-view-financial-statements)
8. [Validation & Reference Metrics](#8-validation--reference-metrics)
9. [Implementation Roadmap](#9-implementation-roadmap)

---

## 1. Assumptions Engine

### Overview

The Assumptions Engine is the foundation of financial modeling. All projections and scenarios are driven by a centralized set of configurable inputs. As Troy stated: *"There is not a single number typed into any one of these cells... every single cell is a formula that refers back to assumptions."*

### Features

#### 1.1 Centralized Assumptions Dashboard
- Single page where all business assumptions are defined
- Organized by category: Revenue, Expenses, Staffing, Operations
- Clear labels and descriptions for each assumption
- Historical tracking of assumption changes

#### 1.2 Assumption Categories

| Category | Example Assumptions |
|----------|---------------------|
| **Revenue** | Average revenue per customer, customers per sales rep, growth rate |
| **Payroll** | Base salary by role, commission rates, benefits percentage |
| **Operations** | Rent per sqft, utilities per employee, software costs |
| **Sales** | Customer acquisition cost, conversion rate, churn rate |
| **Finance** | Tax rate, interest rate, payment terms |

#### 1.3 Data Sources for Assumptions
- Industry benchmarks (imported or manual)
- Historical company data (auto-calculated from actuals)
- Comparable public company data
- User-defined estimates

### Database Schema Additions

```prisma
model Assumption {
  id           String   @id @default(cuid())
  companyId    String
  company      Company  @relation(fields: [companyId], references: [id])

  category     String   // Revenue, Payroll, Operations, Sales, Finance
  name         String   // e.g., "average_revenue_per_customer"
  displayName  String   // e.g., "Average Revenue per Customer"
  description  String?  // Detailed explanation

  value        Decimal  @db.Decimal(15, 4)
  unit         String   // "currency", "percentage", "count", "days"

  source       String?  // "historical", "benchmark", "estimate"
  sourceNotes  String?  // Where this number came from

  effectiveFrom DateTime @default(now())
  effectiveTo   DateTime?

  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt
  createdBy    String?

  @@unique([companyId, name, effectiveFrom])
  @@index([companyId, category])
  @@map("assumptions")
}

model AssumptionHistory {
  id           String   @id @default(cuid())
  assumptionId String
  assumption   Assumption @relation(fields: [assumptionId], references: [id])

  oldValue     Decimal  @db.Decimal(15, 4)
  newValue     Decimal  @db.Decimal(15, 4)
  changedAt    DateTime @default(now())
  changedBy    String?
  reason       String?

  @@map("assumption_history")
}
```

### UI Components

1. **Assumptions Grid**: Editable table with inline editing
2. **Category Tabs**: Filter by Revenue, Expenses, etc.
3. **History Sidebar**: See who changed what and when
4. **Import/Export**: Excel compatibility for bulk updates

### Requirements

- [ ] Database migrations for Assumption tables
- [ ] Backend CRUD API for assumptions
- [ ] Frontend assumptions management page
- [ ] Assumption versioning and audit trail
- [ ] Integration with projection calculations

### Value to Users

- **Single source of truth** for all business planning
- **Transparency** - investors can see exactly what drives projections
- **Easy updates** - change one assumption, all projections update
- **Audit trail** - track how assumptions evolved over time

---

## 2. Scenario Modeling & Sensitivity Analysis

### Overview

This is the most powerful feature from the lecture. Troy demonstrated how changing a single assumption (stores per sales rep from 1.5 to 2.0) more than doubled ending cash from $1.3M to $2.9M. This feature allows users to ask "what if?" questions safely.

### Features

#### 2.1 Scenario Manager
- Create named scenarios (Conservative, Realistic, Optimistic, Custom)
- Each scenario has its own set of assumption overrides
- Side-by-side scenario comparison
- Scenario versioning and history

#### 2.2 Sensitivity Analysis
- Identify which assumptions have the biggest impact
- One-variable sensitivity: vary one assumption, see impact
- Two-variable sensitivity: heat map showing interaction of two variables
- Automatic identification of "critical assumptions"

#### 2.3 Break-Even Analysis
- Calculate break-even point for any assumption
- Example: "At what revenue per customer do we become profitable?"
- Visual display of break-even thresholds

#### 2.4 Monte Carlo Simulation (Advanced)
- Run thousands of random scenarios
- Probability distribution of outcomes
- Risk quantification (e.g., "80% chance of positive cash flow")

### Database Schema Additions

```prisma
model Scenario {
  id           String   @id @default(cuid())
  companyId    String
  company      Company  @relation(fields: [companyId], references: [id])

  name         String   // "Conservative", "Optimistic", etc.
  description  String?
  isBaseline   Boolean  @default(false) // The "default" scenario

  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt
  createdBy    String?

  overrides    ScenarioAssumptionOverride[]
  results      ScenarioResult[]

  @@unique([companyId, name])
  @@map("scenarios")
}

model ScenarioAssumptionOverride {
  id           String   @id @default(cuid())
  scenarioId   String
  scenario     Scenario @relation(fields: [scenarioId], references: [id])

  assumptionId String
  assumption   Assumption @relation(fields: [assumptionId], references: [id])

  overrideValue Decimal @db.Decimal(15, 4)

  @@unique([scenarioId, assumptionId])
  @@map("scenario_assumption_overrides")
}

model ScenarioResult {
  id           String   @id @default(cuid())
  scenarioId   String
  scenario     Scenario @relation(fields: [scenarioId], references: [id])

  period       String   // "2025-01", "2025-Q1", "2025"

  // Cached calculation results
  revenue              Decimal @db.Decimal(15, 2)
  grossProfit          Decimal @db.Decimal(15, 2)
  operatingIncome      Decimal @db.Decimal(15, 2)
  netIncome            Decimal @db.Decimal(15, 2)
  cashFlow             Decimal @db.Decimal(15, 2)
  endingCash           Decimal @db.Decimal(15, 2)

  calculatedAt DateTime @default(now())

  @@unique([scenarioId, period])
  @@map("scenario_results")
}

model SensitivityAnalysis {
  id           String   @id @default(cuid())
  companyId    String
  company      Company  @relation(fields: [companyId], references: [id])

  name         String
  assumptionId String   // The assumption being varied
  assumption   Assumption @relation(fields: [assumptionId], references: [id])

  targetMetric String   // "ending_cash", "net_income", "break_even_months"

  minValue     Decimal  @db.Decimal(15, 4)
  maxValue     Decimal  @db.Decimal(15, 4)
  steps        Int      @default(10)

  results      Json     // Array of {value, result} pairs

  createdAt    DateTime @default(now())

  @@map("sensitivity_analyses")
}
```

### UI Components

1. **Scenario Comparison View**: Side-by-side Income Statement/Cash Flow for multiple scenarios
2. **Assumption Slider**: Real-time adjustment with instant recalculation
3. **Sensitivity Chart**: Line/bar chart showing impact of assumption changes
4. **Heat Map**: Two-variable sensitivity with color gradient
5. **Break-Even Finder**: Interactive tool to find critical thresholds

### Sample UI Wireframe - Sensitivity Analysis

```
┌─────────────────────────────────────────────────────────────────────┐
│  Sensitivity Analysis - Stores per Sales Rep                        │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  Assumption: Stores per Sales Rep per Month                         │
│  Current Value: 1.5                                                 │
│  Range: 1.0 ─────────────────●───────────────────── 3.0            │
│                                                                     │
│  Impact on Ending Cash (Year 5):                                    │
│                                                                     │
│  $4M ┤                                           ██                 │
│      │                                        ██                    │
│  $3M ┤                                     ██                       │
│      │                                  ██                          │
│  $2M ┤                              ██                              │
│      │                          ██                                  │
│  $1M ┤                      ████                                    │
│      │                  ████                                        │
│   $0 ┼──────────────████────────────────────────────────            │
│      │          ████                                                │
│ -$1M ┤      ████         BREAK-EVEN: 1.4 stores/rep                │
│      └──────────────────────────────────────────────────            │
│        1.0   1.5   2.0   2.5   3.0                                  │
│                                                                     │
│  ⚠️ Critical Finding: Below 1.4 stores/rep, business is unprofitable│
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

### Requirements

- [ ] Database migrations for Scenario tables
- [ ] Projection calculation engine (server-side)
- [ ] Real-time recalculation API
- [ ] Caching layer for scenario results
- [ ] Frontend scenario management
- [ ] Interactive sensitivity charts (Recharts/D3)
- [ ] Export scenarios to Excel

### Value to Users

- **Test before you invest**: Simulate outcomes without real-world risk
- **Identify critical assumptions**: Know where to focus validation efforts
- **Investor confidence**: Demonstrate understanding of business dynamics
- **Strategic planning**: Model acquisition scenarios, pricing changes, etc.

---

## 3. Budget vs. Actuals Variance Reporting

### Overview

Troy emphasized the importance of comparing projections to actuals and refining assumptions: *"At the end of my first month... I insert a row and put the actuals in between... then I start tweaking my assumptions."*

### Features

#### 3.1 Budget Creation
- Create annual/monthly budgets based on scenario projections
- Lock budgets at a point in time
- Budget versions (Original, Revised Q1, etc.)

#### 3.2 Variance Analysis
- Automatic comparison of actual vs. budget
- Variance calculation ($ amount and %)
- Favorable/unfavorable highlighting
- Drill-down from summary to detail

#### 3.3 Trend Analysis
- Track how variances change over time
- Identify systematic over/under-estimation
- Automatic assumption refinement suggestions

#### 3.4 Rolling Forecast
- Combine actuals (past months) with projections (future months)
- "Re-forecast" remaining periods based on YTD actuals

### Database Schema Additions

```prisma
model Budget {
  id           String   @id @default(cuid())
  companyId    String
  company      Company  @relation(fields: [companyId], references: [id])

  name         String   // "2025 Original Budget", "2025 Q2 Revised"
  fiscalYear   Int
  version      Int      @default(1)
  status       String   @default("draft") // draft, approved, locked

  scenarioId   String?  // Budget may be based on a scenario
  scenario     Scenario? @relation(fields: [scenarioId], references: [id])

  approvedAt   DateTime?
  approvedBy   String?
  lockedAt     DateTime?

  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt

  lines        BudgetLine[]

  @@unique([companyId, fiscalYear, version])
  @@map("budgets")
}

model BudgetLine {
  id           String   @id @default(cuid())
  budgetId     String
  budget       Budget   @relation(fields: [budgetId], references: [id])

  accountId    String
  account      Account  @relation(fields: [accountId], references: [id])

  period       String   // "2025-01", "2025-02", etc.

  amount       Decimal  @db.Decimal(15, 2)
  notes        String?

  @@unique([budgetId, accountId, period])
  @@index([budgetId, period])
  @@map("budget_lines")
}

model VarianceReport {
  id           String   @id @default(cuid())
  companyId    String
  company      Company  @relation(fields: [companyId], references: [id])
  budgetId     String
  budget       Budget   @relation(fields: [budgetId], references: [id])

  period       String   // Period being analyzed
  generatedAt  DateTime @default(now())

  // Summary metrics
  totalBudgetedRevenue    Decimal @db.Decimal(15, 2)
  totalActualRevenue      Decimal @db.Decimal(15, 2)
  revenueVariance         Decimal @db.Decimal(15, 2)
  revenueVariancePct      Decimal @db.Decimal(8, 4)

  totalBudgetedExpenses   Decimal @db.Decimal(15, 2)
  totalActualExpenses     Decimal @db.Decimal(15, 2)
  expenseVariance         Decimal @db.Decimal(15, 2)
  expenseVariancePct      Decimal @db.Decimal(8, 4)

  lines        VarianceReportLine[]

  @@map("variance_reports")
}

model VarianceReportLine {
  id           String   @id @default(cuid())
  reportId     String
  report       VarianceReport @relation(fields: [reportId], references: [id])

  accountId    String
  account      Account  @relation(fields: [accountId], references: [id])

  budgetAmount Decimal  @db.Decimal(15, 2)
  actualAmount Decimal  @db.Decimal(15, 2)
  variance     Decimal  @db.Decimal(15, 2)
  variancePct  Decimal  @db.Decimal(8, 4)

  isFavorable  Boolean
  notes        String?

  @@map("variance_report_lines")
}
```

### UI Components

1. **Budget Builder**: Create budgets from scratch or from scenarios
2. **Variance Dashboard**: Summary view with key metrics
3. **Variance Detail Table**: Account-by-account comparison
4. **Trend Charts**: Variance trends over time
5. **Drill-Down**: Click on variance to see underlying transactions

### Sample UI - Variance Dashboard

```
┌─────────────────────────────────────────────────────────────────────┐
│  Budget vs. Actuals - September 2025                                │
│  Budget: 2025 Original Budget (v1)                                  │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐                 │
│  │  REVENUE    │  │  EXPENSES   │  │  NET INCOME │                 │
│  │             │  │             │  │             │                 │
│  │  Budget:    │  │  Budget:    │  │  Budget:    │                 │
│  │  $125,000   │  │  $95,000    │  │  $30,000    │                 │
│  │             │  │             │  │             │                 │
│  │  Actual:    │  │  Actual:    │  │  Actual:    │                 │
│  │  $142,300   │  │  $98,200    │  │  $44,100    │                 │
│  │             │  │             │  │             │                 │
│  │  Variance:  │  │  Variance:  │  │  Variance:  │                 │
│  │  +$17,300   │  │  -$3,200    │  │  +$14,100   │                 │
│  │  ▲ 13.8%    │  │  ▼ 3.4%    │  │  ▲ 47.0%    │                 │
│  │  FAVORABLE  │  │  UNFAVORABLE│  │  FAVORABLE  │                 │
│  └─────────────┘  └─────────────┘  └─────────────┘                 │
│                                                                     │
│  Top Variances:                                                     │
│  ┌──────────────────────────────────────────────────────────────┐  │
│  │ Account              │ Budget  │ Actual  │ Var $   │ Var %   │  │
│  ├──────────────────────┼─────────┼─────────┼─────────┼─────────┤  │
│  │ 4100 - Product Sales │ $95,000 │$112,500 │+$17,500 │ +18.4%  │  │
│  │ 6200 - Marketing     │ $15,000 │ $18,200 │ -$3,200 │ -21.3%  │  │
│  │ 4200 - Service Rev   │ $30,000 │ $29,800 │   -$200 │  -0.7%  │  │
│  └──────────────────────┴─────────┴─────────┴─────────┴─────────┘  │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

### Requirements

- [ ] Database migrations for Budget/Variance tables
- [ ] Budget creation API
- [ ] Variance calculation service
- [ ] Frontend budget builder
- [ ] Variance dashboard component
- [ ] Excel export for variance reports
- [ ] Automated variance alerts (email/notification)

### Value to Users

- **Performance tracking**: Know if you're on track
- **Early warning**: Catch problems before they become crises
- **Continuous improvement**: Refine assumptions based on reality
- **Accountability**: Clear view of where variances occurred

---

## 4. Cash Flow Forecasting & Runway Analysis

### Overview

Troy emphasized: *"Profit is a matter of opinion but cash is fact. Cash is the most important thing."* This feature provides comprehensive cash flow analysis and forecasting.

### Features

#### 4.1 Cash Flow Statement Generation
- Automatic generation from GL transactions
- Operating, Investing, Financing activities
- Direct and indirect methods

#### 4.2 Cash Runway Calculator
- Current cash balance
- Average monthly burn rate (3-month, 6-month, 12-month)
- Projected runway in months
- Alert when runway drops below threshold

#### 4.3 Cash Flow Forecast
- Project future cash flows based on:
  - Budgeted/projected income statement
  - AR aging and expected collections
  - AP aging and payment schedule
  - Known future commitments (payroll, rent, etc.)

#### 4.4 Minimum Cash Tracking
- Track historical low cash points
- Project future minimum cash balance
- Capital requirement forecasting

### Database Schema Additions

```prisma
model CashFlowForecast {
  id           String   @id @default(cuid())
  companyId    String
  company      Company  @relation(fields: [companyId], references: [id])

  forecastDate DateTime // When this forecast was generated
  periodStart  DateTime
  periodEnd    DateTime

  // Summary metrics
  beginningCash        Decimal @db.Decimal(15, 2)
  projectedEndingCash  Decimal @db.Decimal(15, 2)
  minimumCashPoint     Decimal @db.Decimal(15, 2)
  minimumCashDate      DateTime
  runwayMonths         Decimal @db.Decimal(5, 1)

  assumptions  Json     // Snapshot of assumptions used

  createdAt    DateTime @default(now())

  periods      CashFlowForecastPeriod[]

  @@map("cash_flow_forecasts")
}

model CashFlowForecastPeriod {
  id           String   @id @default(cuid())
  forecastId   String
  forecast     CashFlowForecast @relation(fields: [forecastId], references: [id])

  period       String   // "2025-01", "2025-W04", etc.

  // Cash flow categories
  operatingCashIn     Decimal @db.Decimal(15, 2)
  operatingCashOut    Decimal @db.Decimal(15, 2)
  investingCashIn     Decimal @db.Decimal(15, 2)
  investingCashOut    Decimal @db.Decimal(15, 2)
  financingCashIn     Decimal @db.Decimal(15, 2)
  financingCashOut    Decimal @db.Decimal(15, 2)

  netCashFlow         Decimal @db.Decimal(15, 2)
  endingCash          Decimal @db.Decimal(15, 2)

  @@map("cash_flow_forecast_periods")
}

model CashRunwayAlert {
  id           String   @id @default(cuid())
  companyId    String
  company      Company  @relation(fields: [companyId], references: [id])

  thresholdMonths Int      // Alert when runway drops below this
  isActive        Boolean  @default(true)

  lastTriggered   DateTime?
  lastRunway      Decimal? @db.Decimal(5, 1)

  notifyEmails    String[] // Array of email addresses

  @@map("cash_runway_alerts")
}
```

### UI Components

1. **Cash Dashboard**: Current balance, burn rate, runway
2. **Cash Flow Waterfall**: Visual representation of cash in/out
3. **Runway Gauge**: Visual indicator of months of runway
4. **Forecast Chart**: Line chart of projected cash over time
5. **Alert Configuration**: Set runway thresholds

### Sample UI - Cash Flow Dashboard

```
┌─────────────────────────────────────────────────────────────────────┐
│  Cash Flow Dashboard - XENO Corporation                             │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  Current Cash Balance         Monthly Burn Rate       Runway        │
│  ┌─────────────────┐         ┌─────────────────┐   ┌────────────┐  │
│  │    $487,250     │         │    $42,300      │   │ 11.5 mos   │  │
│  │                 │         │    avg (3-mo)   │   │            │  │
│  │   As of today   │         │                 │   │  ████████  │  │
│  └─────────────────┘         └─────────────────┘   └────────────┘  │
│                                                                     │
│  Cash Flow Forecast (Next 12 Months)                                │
│  ─────────────────────────────────────────────────────────────────  │
│                                                                     │
│  $600K ┤                                                            │
│        │  ●───●                                                     │
│  $500K ┤       ╲                                                    │
│        │        ●───●                                               │
│  $400K ┤             ╲                                              │
│        │              ●───●───●                                     │
│  $300K ┤                       ╲                                    │
│        │                        ●───●───●                           │
│  $200K ┤                                 ╲        ● Projected       │
│        │                                  ●───●───●                 │
│  $100K ┤                                          ↑                 │
│        │                               Minimum: $98,200             │
│     $0 ┼──────────────────────────────────────────────────────────  │
│        Oct Nov Dec Jan Feb Mar Apr May Jun Jul Aug Sep              │
│                                                                     │
│  ⚠️ Warning: Cash projected to drop below $100K in August 2025      │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

### Requirements

- [ ] Database migrations for CashFlow tables
- [ ] Cash flow statement generation service
- [ ] Burn rate calculation engine
- [ ] Runway projection algorithm
- [ ] Frontend cash dashboard
- [ ] Alert system integration
- [ ] Weekly forecast email reports

### Value to Users

- **Avoid surprises**: Know when you'll need capital
- **Negotiate from strength**: Raise money before you're desperate
- **Operational planning**: Time major purchases appropriately
- **Investor confidence**: Show you understand cash dynamics

---

## 5. Revenue Analytics Dashboard

### Overview

Troy emphasized revenue as the most critical metric: *"Revenue is the most important thing... without revenue nothing else matters."* This dashboard provides deep insights into revenue patterns and growth.

### Features

#### 5.1 Revenue Breakdown
- By product/service line
- By customer/client
- By sales channel
- By geography/region
- By time period

#### 5.2 Growth Analysis
- Month-over-month growth rate
- Year-over-year comparison
- Cohort analysis (revenue by customer cohort)
- Trend identification

#### 5.3 Revenue Quality Metrics
- Recurring vs. one-time revenue
- Customer concentration (top 10 customers %)
- Revenue per employee
- Average revenue per customer

#### 5.4 Predictive Indicators
- Leading indicators tracking
- Pipeline to revenue conversion
- Seasonal pattern recognition

### Database Schema Additions

```prisma
model RevenueAnalytics {
  id           String   @id @default(cuid())
  companyId    String
  company      Company  @relation(fields: [companyId], references: [id])

  period       String   // "2025-01"

  // Revenue breakdown
  totalRevenue         Decimal @db.Decimal(15, 2)
  recurringRevenue     Decimal @db.Decimal(15, 2)
  oneTimeRevenue       Decimal @db.Decimal(15, 2)

  // Growth metrics
  momGrowthRate        Decimal? @db.Decimal(8, 4)
  yoyGrowthRate        Decimal? @db.Decimal(8, 4)

  // Quality metrics
  customerCount        Int
  avgRevenuePerCustomer Decimal @db.Decimal(15, 2)
  top10CustomerPct     Decimal @db.Decimal(8, 4)

  calculatedAt DateTime @default(now())

  @@unique([companyId, period])
  @@map("revenue_analytics")
}

model RevenueBySegment {
  id           String   @id @default(cuid())
  companyId    String
  company      Company  @relation(fields: [companyId], references: [id])

  period       String
  segmentType  String   // "product", "customer", "channel", "region"
  segmentValue String   // "Product A", "Customer XYZ", etc.

  revenue      Decimal  @db.Decimal(15, 2)
  percentage   Decimal  @db.Decimal(8, 4)

  @@unique([companyId, period, segmentType, segmentValue])
  @@map("revenue_by_segment")
}
```

### Requirements

- [ ] Database migrations for Revenue Analytics tables
- [ ] Revenue analytics calculation service
- [ ] Automated monthly analytics generation
- [ ] Frontend revenue dashboard
- [ ] Segment drill-down capabilities
- [ ] Export to PDF/Excel

### Value to Users

- **Focus on what matters**: Revenue drives everything
- **Identify opportunities**: See which segments are growing
- **Risk awareness**: Customer concentration analysis
- **Investor communication**: Professional revenue reporting

---

## 6. KPI Tracking System

### Overview

Troy distinguished between **vanity metrics** (cumulative metrics that only go up) and **engagement metrics** (metrics that show real activity). This system tracks meaningful KPIs that drive business decisions.

### Features

#### 6.1 Custom KPI Definition
- Define KPIs with formulas
- Set targets and thresholds
- Historical tracking

#### 6.2 KPI Categories

| Category | Example KPIs |
|----------|--------------|
| **Financial** | Gross margin, operating margin, EBITDA |
| **Sales** | Customer acquisition cost, lifetime value, churn rate |
| **Operations** | Revenue per employee, utilization rate |
| **Cash** | Days sales outstanding, days payable outstanding |

#### 6.3 Engagement Metrics Focus
- Weekly/monthly activity metrics (not cumulative)
- Trend analysis and anomaly detection
- Period-over-period comparisons

#### 6.4 KPI Dashboard
- Configurable dashboard with key metrics
- Sparklines for trends
- Status indicators (on track, warning, critical)

### Database Schema Additions

```prisma
model KPIDefinition {
  id           String   @id @default(cuid())
  companyId    String
  company      Company  @relation(fields: [companyId], references: [id])

  name         String   // "Gross Margin %"
  code         String   // "gross_margin_pct"
  description  String?
  category     String   // "financial", "sales", "operations", "cash"

  formula      String?  // How to calculate (for reference)
  unit         String   // "percentage", "currency", "days", "ratio"

  target       Decimal? @db.Decimal(15, 4)
  warningThreshold Decimal? @db.Decimal(15, 4)
  criticalThreshold Decimal? @db.Decimal(15, 4)
  higherIsBetter Boolean @default(true)

  displayOrder Int      @default(0)
  isActive     Boolean  @default(true)

  values       KPIValue[]

  @@unique([companyId, code])
  @@map("kpi_definitions")
}

model KPIValue {
  id           String   @id @default(cuid())
  kpiId        String
  kpi          KPIDefinition @relation(fields: [kpiId], references: [id])

  period       String   // "2025-01"
  value        Decimal  @db.Decimal(15, 4)

  status       String?  // "on_track", "warning", "critical"
  notes        String?

  calculatedAt DateTime @default(now())

  @@unique([kpiId, period])
  @@map("kpi_values")
}
```

### Requirements

- [ ] Database migrations for KPI tables
- [ ] KPI calculation engine
- [ ] Automated KPI calculation (daily/weekly/monthly)
- [ ] Frontend KPI dashboard
- [ ] KPI configuration UI
- [ ] Alert system for threshold breaches

### Value to Users

- **Focus on what matters**: Track metrics that drive decisions
- **Early warning**: Automated alerts when KPIs breach thresholds
- **Trend visibility**: See patterns over time
- **Team alignment**: Shared view of key metrics

---

## 7. Multi-View Financial Statements

### Overview

Troy showed how financial models need both detailed monthly views and summarized annual views with drill-down capability. This feature provides flexible financial statement viewing.

### Features

#### 7.1 Time Period Flexibility
- Monthly detail
- Quarterly rollup
- Annual summary
- Custom date ranges

#### 7.2 Drill-Down Capability
- Annual → Quarterly → Monthly → Transactions
- Click on any number to see components
- Audit trail to source documents

#### 7.3 Comparison Views
- Period-over-period (this month vs. last month)
- Year-over-year (this month vs. same month last year)
- Budget vs. actual
- Multiple scenario comparison

#### 7.4 Statement Types
- Income Statement (P&L)
- Balance Sheet
- Cash Flow Statement
- Trial Balance
- Custom reports

### UI Components

1. **Period Selector**: Toggle between monthly/quarterly/annual
2. **Comparison Dropdown**: Select comparison period or budget
3. **Drill-Down Links**: Click any number to see detail
4. **Export Options**: Excel, PDF, CSV

### Requirements

- [ ] Financial statement generation service (already partially exists)
- [ ] Multi-period comparison API
- [ ] Frontend statement viewer with drill-down
- [ ] Export functionality
- [ ] Print-optimized layouts

### Value to Users

- **Flexibility**: View data at any level of detail
- **Understanding**: Drill down to understand any number
- **Communication**: Generate investor-ready reports
- **Efficiency**: One system for all reporting needs

---

## 8. Validation & Reference Metrics

### Overview

Troy showed the use of "reference rows" - calculated metrics that don't roll into totals but help validate that numbers make sense. For example, average compensation per sales rep to sanity-check payroll assumptions.

### Features

#### 8.1 Reference Metrics
- Calculated fields for validation
- Industry benchmark comparisons
- Reasonableness checks

#### 8.2 Examples of Reference Metrics

| Metric | Formula | Purpose |
|--------|---------|---------|
| Revenue per Employee | Total Revenue / Employee Count | Validate staffing efficiency |
| Payroll as % of Revenue | Total Payroll / Total Revenue | Check if payroll is reasonable |
| Avg. Salary by Department | Dept Payroll / Dept Headcount | Validate comp assumptions |
| CAC Payback Period | CAC / Monthly Revenue per Customer | Validate sales economics |

#### 8.3 Benchmark Library
- Pre-loaded industry benchmarks
- Custom benchmark entry
- Source citation

### Database Schema Additions

```prisma
model ReferenceMetric {
  id           String   @id @default(cuid())
  companyId    String
  company      Company  @relation(fields: [companyId], references: [id])

  name         String   // "Revenue per Employee"
  code         String   // "revenue_per_employee"
  formula      String   // Description of calculation

  period       String
  value        Decimal  @db.Decimal(15, 4)

  benchmarkValue Decimal? @db.Decimal(15, 4)
  benchmarkSource String?

  isReasonable Boolean? // User/system validation
  notes        String?

  @@unique([companyId, code, period])
  @@map("reference_metrics")
}

model IndustryBenchmark {
  id           String   @id @default(cuid())

  industry     String   // "SaaS", "Professional Services", etc.
  metricCode   String   // "gross_margin", "revenue_per_employee"
  metricName   String

  percentile25 Decimal? @db.Decimal(15, 4)
  percentile50 Decimal  @db.Decimal(15, 4) // Median
  percentile75 Decimal? @db.Decimal(15, 4)

  source       String   // Where this data came from
  year         Int

  @@unique([industry, metricCode, year])
  @@map("industry_benchmarks")
}
```

### Requirements

- [ ] Database migrations for Reference Metrics
- [ ] Reference metric calculation engine
- [ ] Benchmark library seeding
- [ ] Frontend display in financial statements
- [ ] Reasonableness check automation

### Value to Users

- **Sanity checks**: Catch errors in assumptions
- **Benchmark context**: Know how you compare to industry
- **Investor confidence**: Show you validate your numbers
- **Learning**: Understand business dynamics better

---

## 9. Implementation Roadmap

### Phase 1: Foundation (Weeks 1-4)

**Goal**: Establish the assumptions engine and basic scenario support

| Week | Tasks |
|------|-------|
| 1 | Database migrations for Assumptions, Scenarios |
| 2 | Backend APIs for assumption CRUD |
| 3 | Frontend assumptions management page |
| 4 | Basic scenario creation and comparison |

**Deliverables**:
- Assumptions dashboard
- Create/edit/delete assumptions
- Basic scenario creation

### Phase 2: Budgeting & Variance (Weeks 5-8)

**Goal**: Enable budget creation and variance analysis

| Week | Tasks |
|------|-------|
| 5 | Database migrations for Budgets, Variance |
| 6 | Budget creation API and service |
| 7 | Variance calculation engine |
| 8 | Frontend variance dashboard |

**Deliverables**:
- Budget builder
- Variance reports
- Period-over-period comparison

### Phase 3: Cash Flow & Forecasting (Weeks 9-12)

**Goal**: Comprehensive cash flow analysis

| Week | Tasks |
|------|-------|
| 9 | Cash flow statement generation |
| 10 | Runway calculation and forecasting |
| 11 | Cash flow dashboard frontend |
| 12 | Alert system integration |

**Deliverables**:
- Cash flow statement
- Runway calculator
- Cash forecast
- Automated alerts

### Phase 4: Analytics & KPIs (Weeks 13-16)

**Goal**: Advanced analytics and KPI tracking

| Week | Tasks |
|------|-------|
| 13 | Revenue analytics engine |
| 14 | KPI definition and calculation |
| 15 | KPI dashboard frontend |
| 16 | Reference metrics and benchmarks |

**Deliverables**:
- Revenue analytics dashboard
- KPI tracking system
- Benchmark comparisons

### Phase 5: Sensitivity & Simulation (Weeks 17-20)

**Goal**: Advanced scenario modeling

| Week | Tasks |
|------|-------|
| 17 | Sensitivity analysis engine |
| 18 | Break-even calculator |
| 19 | Interactive scenario adjustment UI |
| 20 | Monte Carlo simulation (optional) |

**Deliverables**:
- Sensitivity analysis charts
- Break-even finder
- Interactive assumption sliders

---

## Technical Requirements Summary

### Backend Requirements

- **Node.js/Express** API extensions
- **Prisma** schema additions (see each section)
- **Calculation engine** for projections, scenarios, KPIs
- **Caching layer** (Redis recommended) for scenario results
- **Job scheduler** for automated calculations (daily KPIs, etc.)
- **Email service** for alerts and reports

### Frontend Requirements

- **React** components for dashboards
- **Recharts** or **D3** for interactive charts
- **AG Grid** or similar for complex data tables
- **Excel export** library (xlsx)
- **PDF generation** for reports

### Infrastructure Requirements

- **Database**: PostgreSQL (existing)
- **Cache**: Redis (recommended for scenario results)
- **Job Queue**: Bull or similar (for background calculations)
- **File Storage**: S3 or similar (for exported reports)

---

## Conclusion

These features transform FinanceOS from a transaction recording system into a **financial intelligence platform**. Users gain the ability to:

1. **Simulate** different business scenarios without real-world risk
2. **Understand** which variables drive business outcomes
3. **Track** actual performance against plans
4. **Forecast** cash needs and runway
5. **Communicate** financial information to investors professionally

As Troy Henikoff emphasized: *"A financial model is a simulation of your business... if you could do that in the safety and comfort of your office without having to waste hundreds of thousands of dollars and years of your life, that would be cool."*

This proposal brings that vision to FinanceOS users.

---

*Document Version: 1.0*
*Created: December 2024*
*Based on: Troy Henikoff's Financial Modeling lecture (TechStars)*
