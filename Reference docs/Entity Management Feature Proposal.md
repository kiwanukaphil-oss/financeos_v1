# Entity Management Feature Proposal
## Tracking Counterparties for Accruals, Receivables & Payables

---

## Executive Summary

This proposal introduces a comprehensive **Entity Management** system to FinanceOS, enabling users to:

1. Track **who** they owe money to (vendors, suppliers, employees)
2. Track **who** owes them money (customers, clients)
3. Associate entities with transaction lines for better reporting
4. Import entity assignments during GL Upload
5. Generate aging reports and reconciliations by entity

This transforms FinanceOS from a transaction-centric system to one that understands the **counterparties** behind each balance.

---

## Table of Contents

1. [Problem Statement](#1-problem-statement)
2. [Entity Types & Classification](#2-entity-types--classification)
3. [Database Schema Design](#3-database-schema-design)
4. [Core Features](#4-core-features)
5. [GL Upload Integration](#5-gl-upload-integration)
6. [Reporting & Analytics](#6-reporting--analytics)
7. [Potential Enhancements](#7-potential-enhancements)
8. [Implementation Plan](#8-implementation-plan)

---

## 1. Problem Statement

### Current Limitations

Currently, FinanceOS tracks transactions at the account level but lacks visibility into:

- **Who do we owe?** Accrued expenses and accounts payable show a total balance, but not the breakdown by vendor
- **Who owes us?** Accounts receivable shows a total, but not by customer
- **Aging analysis** - Cannot age balances by counterparty
- **Reconciliation** - Cannot reconcile statements from vendors/customers
- **Intercompany** - Limited tracking of intercompany counterparties (only at account level)

### Business Impact

Without entity tracking:
- Finance teams maintain separate spreadsheets for vendor/customer balances
- Month-end close requires manual reconciliation
- Audit requests for aged payables/receivables are labor-intensive
- Cash flow forecasting lacks visibility into timing by counterparty

### Solution

Introduce an **Entity** concept that:
- Can be assigned to any transaction line
- Supports multiple entity types (Vendor, Customer, Employee, Intercompany, Other)
- Integrates with GL Upload for bulk assignment
- Enables entity-level reporting and aging

---

## 2. Entity Types & Classification

### 2.1 Primary Entity Types

| Type | Code | Description | Typical Accounts |
|------|------|-------------|------------------|
| **Vendor** | `VENDOR` | External suppliers of goods/services | Accounts Payable, Accrued Expenses |
| **Customer** | `CUSTOMER` | External buyers of goods/services | Accounts Receivable, Deferred Revenue |
| **Employee** | `EMPLOYEE` | Company employees | Accrued Payroll, Expense Reimbursements |
| **Intercompany** | `INTERCOMPANY` | Related legal entities | Intercompany Receivables/Payables |
| **Government** | `GOVERNMENT` | Tax authorities, regulators | Tax Payables, VAT Receivable |
| **Financial Institution** | `FINANCIAL` | Banks, lenders | Loans Payable, Interest Payable |
| **Other** | `OTHER` | Miscellaneous counterparties | Various |

### 2.2 Entity Categories (Sub-classification)

Entities can be further categorized for reporting:

**Vendor Categories:**
- Professional Services
- Software/Technology
- Office Supplies
- Utilities
- Travel & Entertainment
- Marketing
- Legal
- Other

**Customer Categories:**
- Enterprise
- Mid-Market
- SMB
- Individual
- Government

### 2.3 Entity Status

| Status | Description |
|--------|-------------|
| `ACTIVE` | Currently doing business |
| `INACTIVE` | No longer active but has historical transactions |
| `BLOCKED` | Blocked from new transactions (e.g., credit issues) |
| `PENDING` | Awaiting approval/verification |

---

## 3. Database Schema Design

### 3.1 Core Entity Model

```prisma
model Entity {
  id              String   @id @default(cuid())
  companyId       String
  company         Company  @relation(fields: [companyId], references: [id], onDelete: Cascade)

  // Identification
  entityCode      String   // User-defined code (e.g., "VEND-001", "CUST-ABC")
  entityName      String   // Display name
  entityType      String   // VENDOR, CUSTOMER, EMPLOYEE, INTERCOMPANY, GOVERNMENT, FINANCIAL, OTHER
  category        String?  // Sub-category for reporting

  // Status
  status          String   @default("ACTIVE") // ACTIVE, INACTIVE, BLOCKED, PENDING

  // Contact Information
  contactName     String?
  email           String?
  phone           String?
  website         String?

  // Address
  addressLine1    String?
  addressLine2    String?
  city            String?
  state           String?
  postalCode      String?
  country         String?

  // Financial Information
  taxId           String?  // Tax ID / VAT number
  currency        String?  // Preferred currency
  paymentTerms    String?  // NET30, NET60, etc.
  creditLimit     Decimal? @db.Decimal(15, 2)

  // Banking (for vendors)
  bankName        String?
  bankAccountNumber String?
  bankRoutingNumber String?
  bankSwiftCode   String?

  // Intercompany Specific
  relatedCompanyId String? // If INTERCOMPANY type, link to the related company
  relatedCompany   Company? @relation("IntercompanyEntity", fields: [relatedCompanyId], references: [id])

  // Default Account Mapping
  defaultAccountId String?  // Default GL account for this entity
  defaultAccount   Account? @relation(fields: [defaultAccountId], references: [id])

  // Metadata
  notes           String?
  isActive        Boolean  @default(true)
  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt
  createdBy       String?

  // Relations
  transactionLines TransactionLine[]
  entityBalances   EntityBalance[]
  entityContacts   EntityContact[]

  @@unique([companyId, entityCode])
  @@index([companyId, entityType])
  @@index([companyId, status])
  @@index([entityName])
  @@map("entities")
}

model EntityContact {
  id          String   @id @default(cuid())
  entityId    String
  entity      Entity   @relation(fields: [entityId], references: [id], onDelete: Cascade)

  contactName String
  title       String?
  email       String?
  phone       String?
  isPrimary   Boolean  @default(false)
  department  String?  // AP, AR, Sales, etc.
  notes       String?

  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  @@map("entity_contacts")
}

model EntityAlias {
  id          String   @id @default(cuid())
  entityId    String
  entity      Entity   @relation(fields: [entityId], references: [id], onDelete: Cascade)

  aliasType   String   // "name", "code", "taxId"
  aliasValue  String   // The alternative identifier
  source      String?  // Where this alias came from (e.g., "GL_UPLOAD", "MANUAL")

  createdAt   DateTime @default(now())

  @@unique([entityId, aliasType, aliasValue])
  @@index([aliasValue])
  @@map("entity_aliases")
}
```

### 3.2 Transaction Line Extension

```prisma
model TransactionLine {
  id                       String               @id @default(cuid())
  transactionId            String
  accountId                String

  // NEW: Entity Reference
  entityId                 String?              // Link to counterparty
  entity                   Entity?              @relation(fields: [entityId], references: [id])
  entityReference          String?              // External reference (invoice #, PO #)

  debitAmountFunctional    Decimal              @default(0) @db.Decimal(15, 2)
  creditAmountFunctional   Decimal              @default(0) @db.Decimal(15, 2)
  debitAmountPresentation  Decimal              @default(0) @db.Decimal(15, 2)
  creditAmountPresentation Decimal              @default(0) @db.Decimal(15, 2)
  lineDescription          String?
  lineNumber               Int                  @default(1)

  // Existing classification fields
  expenseFunction          String?
  revenueType              String?
  businessSegment          String?
  department               String?
  projectCode              String?
  costCenter               String?
  ifrsClassification       String?
  gaapClassification       String?
  managementReporting      String?
  notes                    String?

  createdAt                DateTime             @default(now())
  account                  Account              @relation(fields: [accountId], references: [id])
  transaction              FinancialTransaction @relation(fields: [transactionId], references: [id], onDelete: Cascade)

  @@index([transactionId])
  @@index([accountId])
  @@index([entityId])  // NEW INDEX
  @@index([expenseFunction])
  @@index([revenueType])
  @@index([businessSegment])
  @@index([department])
  @@map("transaction_lines")
}
```

### 3.3 Entity Balance Tracking (Pre-calculated for Performance)

```prisma
model EntityBalance {
  id              String   @id @default(cuid())
  companyId       String
  company         Company  @relation(fields: [companyId], references: [id])
  entityId        String
  entity          Entity   @relation(fields: [entityId], references: [id])
  accountId       String
  account         Account  @relation(fields: [accountId], references: [id])

  period          String   // "2025-01"

  // Balances
  openingBalance  Decimal  @db.Decimal(15, 2)
  debits          Decimal  @db.Decimal(15, 2)
  credits         Decimal  @db.Decimal(15, 2)
  closingBalance  Decimal  @db.Decimal(15, 2)

  // Calculated at
  calculatedAt    DateTime @default(now())

  @@unique([entityId, accountId, period])
  @@index([companyId, period])
  @@index([entityId])
  @@map("entity_balances")
}

model EntityAgingBucket {
  id              String   @id @default(cuid())
  companyId       String
  company         Company  @relation(fields: [companyId], references: [id])
  entityId        String
  entity          Entity   @relation(fields: [entityId], references: [id])

  asOfDate        DateTime @db.Date

  // Aging buckets (configurable thresholds)
  current         Decimal  @db.Decimal(15, 2) // 0-30 days
  days31To60      Decimal  @db.Decimal(15, 2)
  days61To90      Decimal  @db.Decimal(15, 2)
  days91To120     Decimal  @db.Decimal(15, 2)
  over120Days     Decimal  @db.Decimal(15, 2)
  totalBalance    Decimal  @db.Decimal(15, 2)

  calculatedAt    DateTime @default(now())

  @@unique([entityId, asOfDate])
  @@index([companyId, asOfDate])
  @@map("entity_aging_buckets")
}
```

### 3.4 Entity Mapping Rules (for GL Upload)

```prisma
model EntityMappingRule {
  id              String   @id @default(cuid())
  companyId       String
  company         Company  @relation(fields: [companyId], references: [id])

  // Matching criteria (any combination)
  descriptionPattern    String?  // Regex or contains pattern
  referencePattern      String?  // Invoice/reference number pattern
  accountCodePattern    String?  // Account codes this rule applies to
  amountMin             Decimal? @db.Decimal(15, 2)
  amountMax             Decimal? @db.Decimal(15, 2)

  // Result
  entityId              String
  entity                Entity   @relation(fields: [entityId], references: [id])

  // Rule metadata
  priority              Int      @default(50) // Higher = more specific
  isActive              Boolean  @default(true)
  hitCount              Int      @default(0)  // How many times this rule matched
  lastHitAt             DateTime?

  createdAt             DateTime @default(now())
  updatedAt             DateTime @updatedAt
  createdBy             String?

  @@index([companyId, isActive])
  @@map("entity_mapping_rules")
}
```

---

## 4. Core Features

### 4.1 Entity Master Management

#### Features:
- **Create/Edit/Delete** entities with full details
- **Import entities** from Excel/CSV
- **Merge entities** (combine duplicates)
- **Entity search** with autocomplete
- **Entity validation** (check for duplicates, required fields)

#### UI Components:
1. **Entity List** - Searchable, filterable grid
2. **Entity Detail** - Full edit form with tabs (General, Contacts, Banking, History)
3. **Entity Quick Add** - Modal for fast entity creation during transaction entry
4. **Entity Import** - Bulk import wizard

### 4.2 Entity Assignment on Transactions

#### Manual Assignment:
- Searchable entity selector on transaction line edit
- Show entity suggestions based on account type
- Auto-populate based on previous transactions

#### Bulk Assignment:
- Select multiple transaction lines
- Assign same entity to all selected
- Pattern-based assignment rules

### 4.3 Entity Auto-Matching

The system learns from manual assignments and suggests entities:

```typescript
interface EntitySuggestion {
  entityId: string;
  entityName: string;
  confidence: number;  // 0-100
  matchReason: string; // "Description match", "Previous transaction", "Mapping rule"
}

// Matching logic:
// 1. Check EntityMappingRule table for pattern matches
// 2. Check EntityAlias for exact matches on description/reference
// 3. Find similar transactions with entity assigned
// 4. Suggest based on account default entity
```

---

## 5. GL Upload Integration

### 5.1 New Upload Columns

Add optional columns to the GL Upload template:

| Column | Required | Description |
|--------|----------|-------------|
| `entityCode` | No | Entity identifier code |
| `entityName` | No | Entity name (for matching/creation) |
| `entityReference` | No | Invoice/PO number for this line |

### 5.2 Upload Processing Logic

```typescript
async function processEntityDuringUpload(
  line: GLUploadLine,
  companyId: string
): Promise<{ entityId: string | null; isNew: boolean; warning?: string }> {

  // 1. If entityCode provided, try exact match
  if (line.entityCode) {
    const entity = await findEntityByCode(companyId, line.entityCode);
    if (entity) return { entityId: entity.id, isNew: false };

    // Create new entity if doesn't exist (optional setting)
    if (settings.autoCreateEntities) {
      const newEntity = await createEntity({
        companyId,
        entityCode: line.entityCode,
        entityName: line.entityName || line.entityCode,
        entityType: inferEntityType(line.accountCode),
        status: 'PENDING' // Requires review
      });
      return { entityId: newEntity.id, isNew: true };
    }

    return {
      entityId: null,
      isNew: false,
      warning: `Entity code "${line.entityCode}" not found`
    };
  }

  // 2. If entityName provided, try fuzzy match
  if (line.entityName) {
    const matches = await findEntitiesByName(companyId, line.entityName);
    if (matches.length === 1) {
      return { entityId: matches[0].id, isNew: false };
    }
    if (matches.length > 1) {
      return {
        entityId: null,
        isNew: false,
        warning: `Multiple entities match "${line.entityName}"`
      };
    }
  }

  // 3. Apply mapping rules
  const ruleMatch = await applyEntityMappingRules(companyId, line);
  if (ruleMatch) {
    return { entityId: ruleMatch.entityId, isNew: false };
  }

  // 4. No match found
  return { entityId: null, isNew: false };
}
```

### 5.3 Entity Upload Summary Report

After GL upload, show entity assignment summary:

```
Entity Assignment Summary
─────────────────────────────────────────
Total Lines Processed:      1,247
Lines with Entity Assigned:   892 (71.5%)
  - Exact Code Match:         654
  - Name Match:               187
  - Rule Match:                51

Lines Without Entity:         355 (28.5%)
  - No Identifier Provided:   312
  - No Match Found:            43

New Entities Created:           8
Entities Requiring Review:      8
```

### 5.4 Pending Entity Review Queue

When entities are auto-created or uncertain matches occur:

```typescript
model EntityReviewItem {
  id              String   @id @default(cuid())
  companyId       String
  uploadBatchId   String
  transactionLineId String

  // What was in the upload
  uploadedEntityCode String?
  uploadedEntityName String?
  uploadedDescription String?

  // Suggested matches
  suggestedEntityId String?
  confidence        Int?
  matchReason       String?

  // Status
  status            String   @default("PENDING") // PENDING, APPROVED, REJECTED, MERGED
  resolvedEntityId  String?
  resolvedBy        String?
  resolvedAt        DateTime?

  createdAt         DateTime @default(now())

  @@index([companyId, status])
  @@map("entity_review_items")
}
```

---

## 6. Reporting & Analytics

### 6.1 Entity Balance Report

**Purpose:** Show current balances by entity for a given account or account type.

**Parameters:**
- Company
- Account(s) or Account Type (e.g., "Accounts Payable")
- As of Date
- Entity Type filter
- Entity Status filter

**Output:**
```
Accounts Payable by Vendor - As of December 31, 2025
────────────────────────────────────────────────────────────────────
Entity Code    Entity Name              Current    30 Days   60 Days   90+ Days    Total
──────────────────────────────────────────────────────────────────────────────────────────
VEND-001      ABC Consulting           12,500          -         -          -    12,500
VEND-002      Cloud Services Inc.       8,200      3,400         -          -    11,600
VEND-003      Office Depot              1,245        890       450        200     2,785
VEND-004      Legal Partners LLP            -          -    15,000          -    15,000
...
──────────────────────────────────────────────────────────────────────────────────────────
TOTAL                                  45,320     12,890    18,450      4,200    80,860
```

### 6.2 Aging Analysis Report

**Purpose:** Detailed aging analysis for AR/AP management.

**Features:**
- Configurable aging buckets (Current, 31-60, 61-90, 91-120, 120+)
- Group by entity, account, or both
- Drill-down to individual transactions
- Export to Excel

### 6.3 Entity Transaction History

**Purpose:** Show all transactions for a specific entity.

**Features:**
- Date range filter
- Account filter
- Running balance calculation
- Transaction detail drill-down
- Statement generation (PDF)

### 6.4 Entity Reconciliation Worksheet

**Purpose:** Compare internal entity balance with external statement.

**Features:**
- Import vendor/customer statement
- Match transactions automatically
- Flag discrepancies
- Track reconciling items

### 6.5 Unassigned Transaction Report

**Purpose:** Identify transaction lines without entity assignment.

**Use Case:** Ensure completeness of entity data for balance sheet accounts that should have counterparties.

---

## 7. Potential Enhancements

### 7.1 Intelligent Entity Matching (ML-Based)

**Concept:** Use machine learning to improve entity suggestions over time.

**Features:**
- Learn from user corrections
- Pattern recognition in descriptions
- Cross-company entity database (anonymized patterns)
- Confidence scoring improvement

**Implementation:**
```typescript
// Example: Learning from corrections
async function recordEntityCorrection(
  transactionLineId: string,
  suggestedEntityId: string | null,
  actualEntityId: string
) {
  // Record the correction for ML training
  await prisma.entityMatchFeedback.create({
    data: {
      transactionLineId,
      description: transactionLine.description,
      suggestedEntityId,
      actualEntityId,
      isCorrection: suggestedEntityId !== actualEntityId
    }
  });

  // Update mapping rules if pattern detected
  await analyzeAndCreateMappingRule(transactionLineId, actualEntityId);
}
```

### 7.2 Vendor/Customer Portal Integration

**Concept:** Allow external entities to view their account status.

**Features:**
- Secure portal for vendors to view outstanding invoices
- Customer portal for invoice payment status
- Statement download
- Dispute management

### 7.3 Payment Automation Integration

**Concept:** Use entity data to automate payment processing.

**Features:**
- Generate payment runs by entity
- Match payments to invoices
- Bank file generation with entity details
- Payment confirmation tracking

### 7.4 Credit Management

**Concept:** Track and enforce credit limits for customers.

**Features:**
- Credit limit assignment
- Real-time credit availability calculation
- Credit hold alerts
- Credit history tracking

**Schema Addition:**
```prisma
model EntityCreditHistory {
  id              String   @id @default(cuid())
  entityId        String
  entity          Entity   @relation(fields: [entityId], references: [id])

  effectiveDate   DateTime
  creditLimit     Decimal  @db.Decimal(15, 2)
  reason          String?  // "Initial setup", "Review increase", etc.
  approvedBy      String?

  createdAt       DateTime @default(now())

  @@map("entity_credit_history")
}
```

### 7.5 Entity Merge & Duplicate Detection

**Concept:** Identify and merge duplicate entities.

**Features:**
- Automatic duplicate detection (fuzzy name matching, same tax ID)
- Merge workflow with transaction reassignment
- Audit trail of merges
- Alias preservation

**UI Flow:**
```
Potential Duplicates Detected
─────────────────────────────────────────────
Entity A: VEND-001 "ABC Consulting LLC"
Entity B: VEND-047 "A.B.C. Consulting"

Similarity: 89% (Name match)
Both have transactions in account 2100 - Accounts Payable

Entity A: 45 transactions, $125,000 total
Entity B: 3 transactions, $8,500 total

[Keep A, Merge B into A] [Keep Both] [Review Transactions]
```

### 7.6 Intercompany Entity Auto-Linking

**Concept:** Automatically link intercompany entities across subsidiaries.

**Features:**
- When Company A creates Entity "Company B", auto-create reciprocal
- Balance reconciliation between intercompany entities
- Elimination entry suggestions

### 7.7 Entity Performance Analytics

**Concept:** Track vendor/customer performance over time.

**Metrics:**
- **Vendors:** Average payment terms used, on-time payment %, spend trends
- **Customers:** Average days to pay, collection rate, revenue trends

### 7.8 Document Management Integration

**Concept:** Attach documents to entities and transactions.

**Features:**
- W-9 / vendor setup forms
- Customer contracts
- Invoice images
- Statement copies

### 7.9 API Integration for External Systems

**Concept:** Sync entities with external systems.

**Integrations:**
- ERP systems (NetSuite, QuickBooks)
- CRM systems (Salesforce, HubSpot)
- Procurement systems
- Banking systems

**API Endpoints:**
```
GET    /api/entities
GET    /api/entities/:id
POST   /api/entities
PUT    /api/entities/:id
DELETE /api/entities/:id
GET    /api/entities/:id/transactions
GET    /api/entities/:id/balance
POST   /api/entities/sync  (webhook for external updates)
```

### 7.10 Multi-Company Entity Registry

**Concept:** Share entity master data across companies in a group.

**Features:**
- Global entity registry at group level
- Local overrides (different payment terms per company)
- Centralized vendor management
- Cross-company reporting

---

## 8. Implementation Plan

### Phase 1: Core Entity Management (Weeks 1-4)

| Week | Tasks |
|------|-------|
| 1 | Database schema creation, Prisma migration |
| 2 | Backend CRUD APIs for entities |
| 3 | Frontend entity list and detail pages |
| 4 | Entity search/autocomplete component |

**Deliverables:**
- Entity master data management
- Basic entity CRUD operations
- Entity type and status management

### Phase 2: Transaction Integration (Weeks 5-8)

| Week | Tasks |
|------|-------|
| 5 | Add entityId to TransactionLine, migration |
| 6 | Update journal entry modals with entity selector |
| 7 | Entity assignment in account ledger view |
| 8 | Bulk entity assignment tool |

**Deliverables:**
- Entity selector on transaction lines
- Manual entity assignment capability
- Bulk assignment feature

### Phase 3: GL Upload Integration (Weeks 9-12)

| Week | Tasks |
|------|-------|
| 9 | Update GL template with entity columns |
| 10 | Entity matching logic during upload |
| 11 | Entity review queue implementation |
| 12 | Mapping rules management |

**Deliverables:**
- Entity columns in GL upload
- Auto-matching during import
- Review queue for uncertain matches
- Mapping rule configuration

### Phase 4: Reporting (Weeks 13-16)

| Week | Tasks |
|------|-------|
| 13 | Entity balance calculation service |
| 14 | Aging analysis report |
| 15 | Entity transaction history report |
| 16 | Export and PDF generation |

**Deliverables:**
- Entity balance report
- Aging analysis
- Transaction history
- Export capabilities

### Phase 5: Advanced Features (Weeks 17-20)

| Week | Tasks |
|------|-------|
| 17 | Duplicate detection and merge |
| 18 | Credit management |
| 19 | Reconciliation worksheet |
| 20 | Performance optimization, testing |

**Deliverables:**
- Duplicate management
- Credit limits
- Reconciliation tools
- Production-ready release

---

## Summary

The Entity Management feature transforms FinanceOS into a **counterparty-aware** financial system. Key benefits:

| Benefit | Description |
|---------|-------------|
| **Visibility** | Know exactly who you owe and who owes you |
| **Efficiency** | Automate entity assignment during GL upload |
| **Compliance** | Complete audit trail of counterparty relationships |
| **Analytics** | Aging, performance, and trend analysis by entity |
| **Scalability** | Foundation for payment automation, portals, and integrations |

This feature is essential for any organization that needs to manage relationships with vendors, customers, and other counterparties beyond simple account-level reporting.

---

*Document Version: 1.0*
*Created: December 2024*
