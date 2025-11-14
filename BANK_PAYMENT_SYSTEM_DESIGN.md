# Bank Payment File Generation System - Design Document

## Executive Summary
This document outlines a robust, error-proof system for generating bank payment files for payroll. Given that bank payment errors are **absolutely unacceptable**, this design prioritizes accuracy, validation, auditability, and fail-safe mechanisms.

---

## Requirements Analysis

### Business Requirements
1. **Two Separate Payment Files** per payroll period:
   - **File 1**: Stanbic staff salaries + ALL staff savings/investments
   - **File 2**: Non-Stanbic staff salaries

2. **Payment Types**:
   - **Salary Payments**: Direct to individual employee bank accounts
   - **Savings/Investments**: ALL consolidated to single investment account with employee-specific narrations

3. **Critical Data**:
   - Bank name and sort code for each bank
   - Employee bank details (account number, bank name)
   - Investment account number for each employee (captured in personal savings upload)
   - Net pay amounts
   - Personal savings amounts

### Technical Requirements
1. **File Format**: CSV with specific column structure
2. **Amount Format**: Whole numbers (UGX, no decimals)
3. **Narration Format**:
   - Salary: `XENO SALARY [Employee Name]`
   - Savings: `Savings [Employee Name] [Account Reference]`
   - Investment: `Investment [Employee Name] [Account Reference]`

---

## Database Schema Extensions

### 1. Bank Configuration Table
```prisma
model Bank {
  id          String   @id @default(cuid())
  bankName    String   @unique
  sortCode    String   @unique
  bankCode    String?  // Optional: SWIFT/routing code
  country     String   @default("Uganda")
  isActive    Boolean  @default(true)
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  @@map("banks")
}
```

### 2. Company Payment Configuration
```prisma
model CompanyPaymentConfig {
  id                         String   @id @default(cuid())
  companyId                  String   @unique
  primaryBankId              String   // The bank from which payments are made (e.g., Stanbic)
  investmentAccountNumber    String   // Single account for all savings/investments
  investmentAccountName      String   // e.g., "XENO Uganda Client Inflows Account"
  salaryNarrationPrefix      String   @default("XENO SALARY")
  savingsNarrationPrefix     String   @default("Savings")
  investmentNarrationPrefix  String   @default("Investment")
  createdAt                  DateTime @default(now())
  updatedAt                  DateTime @updatedAt
  company                    Company  @relation(fields: [companyId], references: [id])
  primaryBank                Bank     @relation(fields: [primaryBankId], references: [id])

  @@map("company_payment_configs")
}
```

### 3. Employee Table Extensions
Add to existing Employee model:
```prisma
// Add these fields to Employee model
bankId                String?  // Foreign key to Bank
bank                  Bank?    @relation(fields: [bankId], references: [id])
```

### 4. Bank File Enhancement
```prisma
model BankFile {
  id                    String   @id @default(cuid())
  companyId             String
  period                String
  fileName              String
  fileType              String   // "primary_bank" or "other_banks"
  fileHash              String   // SHA-256 hash for integrity
  fileContent           String   @db.Text
  paymentMethod         String
  bankName              String?
  bankId                String?
  recordCount           Int
  salaryRecordCount     Int      @default(0)
  savingsRecordCount    Int      @default(0)
  totalSalaryAmount     Decimal  @db.Decimal(12, 2)
  totalSavingsAmount    Decimal  @db.Decimal(12, 2)
  totalAmount           Decimal  @db.Decimal(12, 2)
  generatedAt           DateTime @default(now())
  generatedBy           String
  approvedBy            String?
  approvedAt            DateTime?
  uploadedToBank        Boolean  @default(false)
  uploadedAt            DateTime?
  uploadedBy            String?
  processingStatus      String   @default("pending")
  validationErrors      Json?    // Store any validation warnings/errors
  company               Company  @relation(fields: [companyId], references: [id])
  bank                  Bank?    @relation(fields: [bankId], references: [id])

  @@index([companyId, period])
  @@index([fileType])
  @@map("bank_files")
}
```

### 5. Bank File Line Items (Audit Trail)
```prisma
model BankFileLineItem {
  id                  String    @id @default(cuid())
  bankFileId          String
  lineNumber          Int
  paymentType         String    // "salary" or "savings"
  employeeId          String?
  payrollRecordId     String?
  recipientName       String
  accountNumber       String
  sortCode            String
  amount              Decimal   @db.Decimal(12, 2)
  narration           String
  accountReference    String?   // Investment/SACCO account reference
  createdAt           DateTime  @default(now())
  bankFile            BankFile  @relation(fields: [bankFileId], references: [id], onDelete: Cascade)
  employee            Employee? @relation(fields: [employeeId], references: [id])

  @@index([bankFileId])
  @@index([employeeId])
  @@map("bank_file_line_items")
}
```

---

## Error Prevention Strategies

### 1. Pre-Generation Validation (CRITICAL)
Before generating any file, run comprehensive validation:

```typescript
interface ValidationResult {
  isValid: boolean;
  errors: ValidationError[];
  warnings: ValidationWarning[];
  summary: {
    totalEmployees: number;
    employeesWithMissingBankDetails: number;
    employeesWithMissingSavingsRef: number;
    totalSalaryAmount: number;
    totalSavingsAmount: number;
    grandTotal: number;
  };
}

interface ValidationError {
  severity: 'critical' | 'high' | 'medium';
  employeeId?: string;
  employeeName?: string;
  field: string;
  message: string;
  suggestedAction: string;
}
```

**Critical Validations**:
- ✅ All approved payroll records have valid employee data
- ✅ No missing bank account numbers for salary payments
- ✅ No missing bank names for employees
- ✅ Bank sort codes exist in system
- ✅ Investment account configured for company
- ✅ All amounts are positive and non-zero
- ✅ Total salary matches sum of net pay
- ✅ Total savings matches sum of personal savings
- ✅ No duplicate employee payments
- ✅ Employee names match payroll records exactly

### 2. Amount Validation
```typescript
// Triple-check amount calculations
const validations = {
  netPayMatchesCalculation: (record) => {
    const calculated = record.grossSalary -
                      (record.nssf + record.paye + record.wht +
                       record.savings + record.advanceRepayment +
                       record.otherDeductions);
    return Math.abs(calculated - record.netPay) < 0.01; // Allow 1 cent variance
  },

  totalMatchesSum: (records) => {
    const sum = records.reduce((total, r) => total + r.amount, 0);
    const declared = records.totalAmount;
    return Math.abs(sum - declared) < 0.01;
  }
};
```

### 3. Data Integrity Checks
```typescript
interface IntegrityCheck {
  checksum: string;           // SHA-256 of file content
  recordCount: number;        // Line count verification
  totalAmount: number;        // Sum verification
  employeeIds: string[];      // List of all employees included
  generatedAt: Date;
  generatedBy: string;
}
```

---

## Implementation Architecture

### Service Layer Structure

```
packages/backend/src/services/payroll/
├── BankFileService.ts              # Main orchestrator
├── BankFileValidationService.ts    # Pre-generation validation
├── BankFileGenerationService.ts    # File generation logic
├── BankFileAuditService.ts         # Audit trail and logging
└── BankConfigurationService.ts     # Bank settings management
```

### Core Flow

```
1. User clicks "Generate Bank File" (only available for APPROVED records)
   ↓
2. BankFileValidationService.validatePayroll()
   - Check all employee bank details
   - Check all savings have account references
   - Validate amounts and totals
   - Check for duplicates
   ↓
3. [IF VALIDATION FAILS]
   → Return detailed error report to user
   → DO NOT PROCEED
   ↓
4. [IF VALIDATION PASSES]
   → Show validation summary to user for confirmation
   → Require explicit user approval
   ↓
5. BankFileGenerationService.generate()
   - Group employees by bank
   - Generate File 1: Primary bank salaries + ALL savings
   - Generate File 2: Other banks salaries
   - Calculate checksums
   ↓
6. BankFileAuditService.createAuditTrail()
   - Store line items in database
   - Record file hashes
   - Log generation event
   ↓
7. Transaction: Mark payroll records as PAID
   - Update status to 'paid'
   - Lock records (immutable)
   - Record payment date
   ↓
8. Return file download links + verification report
```

---

## File Generation Logic

### File 1: Primary Bank (Stanbic) + All Savings

```typescript
interface BankFileEntry {
  recipientName: string;
  accountNumber: string;
  sortCode: string;
  amount: number;        // In whole numbers (UGX cents or main unit)
  narration: string;
}

function generatePrimaryBankFile(
  payrollRecords: PayrollRecord[],
  savingsDeductions: PersonalSavingsDeduction[],
  config: CompanyPaymentConfig,
  primaryBank: Bank
): BankFileEntry[] {
  const entries: BankFileEntry[] = [];

  // 1. Add salaries for primary bank employees
  const primaryBankEmployees = payrollRecords.filter(
    record => record.employee.bank?.id === primaryBank.id
  );

  for (const record of primaryBankEmployees) {
    entries.push({
      recipientName: `${record.employee.firstName} ${record.employee.lastName}`,
      accountNumber: record.employee.bankAccountNumber!,
      sortCode: primaryBank.sortCode,
      amount: Math.round(record.netPay),  // Convert to whole number
      narration: `${config.salaryNarrationPrefix} ${record.employee.firstName} ${record.employee.lastName}`
    });
  }

  // 2. Add ALL employee savings to investment account
  for (const saving of savingsDeductions) {
    if (saving.amount > 0) {
      const employee = saving.employee;
      const accountRef = saving.accountReference || '';

      entries.push({
        recipientName: config.investmentAccountName,
        accountNumber: config.investmentAccountNumber,
        sortCode: primaryBank.sortCode,
        amount: Math.round(saving.amount),
        narration: `${config.savingsNarrationPrefix} ${employee.firstName} ${employee.lastName} ${accountRef}`.trim()
      });
    }
  }

  return entries;
}
```

### File 2: Other Banks (Salaries Only)

```typescript
function generateOtherBanksFile(
  payrollRecords: PayrollRecord[],
  config: CompanyPaymentConfig,
  primaryBank: Bank
): BankFileEntry[] {
  const entries: BankFileEntry[] = [];

  // Only employees from non-primary banks
  const otherBankEmployees = payrollRecords.filter(
    record => record.employee.bank?.id !== primaryBank.id
  );

  for (const record of otherBankEmployees) {
    const employeeBank = record.employee.bank;
    if (!employeeBank) {
      throw new Error(`Employee ${record.employee.employeeId} has no bank configured`);
    }

    entries.push({
      recipientName: `${record.employee.firstName} ${record.employee.lastName}`,
      accountNumber: record.employee.bankAccountNumber!,
      sortCode: employeeBank.sortCode,
      amount: Math.round(record.netPay),
      narration: `${config.salaryNarrationPrefix} ${record.employee.firstName} ${record.employee.lastName}`
    });
  }

  return entries;
}
```

### CSV Generation

```typescript
function generateCSV(entries: BankFileEntry[]): string {
  const lines = entries.map(entry => {
    return [
      entry.recipientName,
      entry.accountNumber,
      entry.sortCode,
      entry.amount.toString(),
      entry.narration
    ].join(',');
  });

  return lines.join('\n');
}
```

---

## User Interface Flow

### 1. Pre-Generation Review Screen

```
┌─────────────────────────────────────────────────────────┐
│  Bank File Generation - Validation Report                │
├─────────────────────────────────────────────────────────┤
│  Period: December 2025                                    │
│  Status: ✅ All validation checks passed                  │
│                                                           │
│  Summary:                                                 │
│  • Total Employees: 45                                    │
│  • Primary Bank (Stanbic): 35 employees                   │
│  • Other Banks: 10 employees                              │
│  • Total Salary Payments: UGX 245,678,000                 │
│  • Total Savings Payments: UGX 12,450,000                 │
│  • Grand Total: UGX 258,128,000                           │
│                                                           │
│  Files to be generated:                                   │
│  📄 File 1: Stanbic_Salaries_Savings_2025-12.csv          │
│     - 35 salary payments                                  │
│     - 45 savings payments                                 │
│     - Total: UGX 223,128,000                              │
│                                                           │
│  📄 File 2: OtherBanks_Salaries_2025-12.csv               │
│     - 10 salary payments                                  │
│     - Total: UGX 35,000,000                               │
│                                                           │
│  ⚠️  WARNING: This action will:                           │
│  • Lock all 45 payroll records as PAID                    │
│  • Make records IMMUTABLE and non-deletable               │
│  • Generate irreversible bank payment files               │
│                                                           │
│  [ Cancel ]  [ Generate Bank Files ]                      │
└─────────────────────────────────────────────────────────┘
```

### 2. Post-Generation Verification Screen

```
┌─────────────────────────────────────────────────────────┐
│  Bank Files Generated Successfully ✅                     │
├─────────────────────────────────────────────────────────┤
│  Generated at: 2025-12-15 14:30:45                        │
│  Generated by: admin@xeno.com                             │
│                                                           │
│  📥 File 1: Stanbic_Salaries_Savings_2025-12.csv          │
│     Records: 80 lines                                     │
│     Amount: UGX 223,128,000                               │
│     Checksum: a3f5b8c2...                                 │
│     [ Download ] [ Preview ]                              │
│                                                           │
│  📥 File 2: OtherBanks_Salaries_2025-12.csv               │
│     Records: 10 lines                                     │
│     Amount: UGX 35,000,000                                │
│     Checksum: 7d9e4f1a...                                 │
│     [ Download ] [ Preview ]                              │
│                                                           │
│  ✅ Verification Steps:                                   │
│  1. Download both files                                   │
│  2. Open in Excel/CSV viewer                              │
│  3. Verify employee names and amounts                     │
│  4. Check totals match summary above                      │
│  5. Upload to bank portal                                 │
│                                                           │
│  [ View Audit Trail ] [ Close ]                           │
└─────────────────────────────────────────────────────────┘
```

---

## Safety Mechanisms

### 1. Double-Entry Verification
```typescript
// Before finalizing, verify that the sum of all line items
// exactly matches the declared total
function verifyFileIntegrity(
  lineItems: BankFileLineItem[],
  declaredTotal: number
): boolean {
  const calculatedTotal = lineItems.reduce(
    (sum, item) => sum + Number(item.amount),
    0
  );

  const difference = Math.abs(calculatedTotal - declaredTotal);
  if (difference > 0.01) {
    throw new Error(
      `File integrity check failed: ` +
      `Calculated total (${calculatedTotal}) ` +
      `does not match declared total (${declaredTotal}). ` +
      `Difference: ${difference}`
    );
  }

  return true;
}
```

### 2. Rollback Capability (Before Bank Upload)
```typescript
// Allow file deletion ONLY if not yet uploaded to bank
async function deleteBankFile(bankFileId: string, userId: string) {
  const bankFile = await prisma.bankFile.findUnique({
    where: { id: bankFileId }
  });

  if (!bankFile) {
    throw new Error('Bank file not found');
  }

  if (bankFile.uploadedToBank) {
    throw new Error(
      'Cannot delete bank file that has been uploaded to bank. ' +
      'Contact system administrator for emergency corrections.'
    );
  }

  // Rollback transaction: revert payroll records to 'approved' status
  await prisma.$transaction(async (tx) => {
    // Find all payroll records in this period
    const records = await tx.payrollRecord.updateMany({
      where: {
        companyId: bankFile.companyId,
        period: bankFile.period,
        status: 'paid'
      },
      data: {
        status: 'approved',
        // Keep audit trail of rollback
        notes: `Rolled back from paid to approved due to bank file deletion by ${userId} at ${new Date()}`
      }
    });

    // Delete line items
    await tx.bankFileLineItem.deleteMany({
      where: { bankFileId }
    });

    // Delete bank file
    await tx.bankFile.delete({
      where: { id: bankFileId }
    });

    // Log the rollback
    await tx.auditLog.create({
      data: {
        action: 'BANK_FILE_DELETED_AND_ROLLED_BACK',
        entityType: 'BankFile',
        entityId: bankFileId,
        userId,
        metadata: {
          period: bankFile.period,
          recordsAffected: records.count,
          reason: 'Bank file deleted before bank upload'
        }
      }
    });
  });
}
```

### 3. Amount Precision Handling
```typescript
// Always round to eliminate floating-point errors
function sanitizeAmount(amount: Decimal | number): number {
  const num = typeof amount === 'number' ? amount : Number(amount);

  // Round to nearest whole number (UGX doesn't use decimals)
  const rounded = Math.round(num);

  if (rounded <= 0) {
    throw new Error('Amount must be positive and non-zero');
  }

  return rounded;
}
```

---

## Audit Trail Requirements

Every bank file generation must create:

1. **BankFile record** with:
   - File hash (SHA-256)
   - Generation timestamp
   - Generated by user
   - Total amounts (salary + savings separately)
   - Record counts

2. **BankFileLineItem records** for each payment:
   - Link to employee
   - Link to payroll record
   - Exact amount
   - Exact narration
   - Account details

3. **Audit log entry**:
   - Action: BANK_FILE_GENERATED
   - Metadata: Period, totals, file names, validation results

---

## Testing Strategy

### 1. Unit Tests
- Amount calculation accuracy
- CSV formatting correctness
- Validation logic completeness

### 2. Integration Tests
- Full flow from payroll → bank file
- Rollback scenarios
- Error handling

### 3. End-to-End Tests
- Generate files for test payroll
- Verify file format matches bank requirements
- Test with bank's validation tool (if available)

### 4. Manual Verification Checklist
```
Before FIRST Production Use:
□ Generate test file with 5 employees
□ Verify all names are correct
□ Verify all account numbers are correct
□ Verify all amounts match payroll
□ Verify sort codes are correct
□ Verify narrations follow bank format
□ Test upload to bank portal (test environment)
□ Verify with bank that format is accepted
```

---

## Configuration Setup Flow

### 1. Bank Configuration (Admin Settings)

```typescript
// API: POST /api/admin/banks
interface BankConfiguration {
  bankName: string;      // "Stanbic Bank"
  sortCode: string;      // "040147"
  bankCode?: string;     // Optional SWIFT code
  country: string;       // "Uganda"
}
```

### 2. Company Payment Configuration

```typescript
// API: POST /api/admin/company-payment-config
interface CompanyPaymentConfiguration {
  companyId: string;
  primaryBankId: string;               // The bank we pay FROM (e.g., Stanbic)
  investmentAccountNumber: string;     // "9030013821932"
  investmentAccountName: string;       // "XENO Uganda Client Inflows Account"
  salaryNarrationPrefix: string;       // "XENO SALARY"
  savingsNarrationPrefix: string;      // "Savings"
  investmentNarrationPrefix: string;   // "Investment"
}
```

---

## Error Messages and User Guidance

### Critical Errors (Block Generation)
```
❌ Cannot generate bank file: 5 employees missing bank details

Employee ID | Name             | Issue
─────────────────────────────────────────────────
EMP023      | John Doe         | No bank account number
EMP045      | Jane Smith       | No bank name specified
EMP067      | Bob Johnson      | Bank not in system (Bank XYZ)

Action Required:
1. Go to Employee Management
2. Update bank details for listed employees
3. Return to generate bank file
```

### Validation Warnings (Allow with confirmation)
```
⚠️  Warning: 3 employees have no savings deductions for this period

These employees will receive salary only, no savings payment:
• EMP012 - Alice Brown
• EMP034 - Charlie Davis
• EMP056 - Diana Evans

This may be intentional. Continue anyway?
[ Go Back ] [ Yes, Continue ]
```

---

## Recommendations

### Phase 1: Essential (Must Have)
1. ✅ Implement Bank table and configuration
2. ✅ Implement CompanyPaymentConfig
3. ✅ Add bankId to Employee model
4. ✅ Implement BankFileValidationService
5. ✅ Implement file generation with dual-file logic
6. ✅ Implement audit trail (BankFileLineItem)
7. ✅ Add comprehensive validation checks

### Phase 2: Enhanced Safety (Recommended)
1. ✅ Add pre-generation preview screen
2. ✅ Add post-generation verification screen
3. ✅ Implement rollback capability
4. ✅ Add file integrity checksums
5. ✅ Email notifications to approvers

### Phase 3: Advanced (Nice to Have)
1. Bank file templates for multiple banks
2. Auto-matching against bank statements (reconciliation)
3. Integration with bank APIs (if available)
4. SMS notifications to employees after payment
5. Payment status tracking

---

## Risk Mitigation Summary

| Risk | Mitigation Strategy |
|------|---------------------|
| Wrong amounts | Triple validation: calculation check, sum check, manual verification screen |
| Wrong bank accounts | Mandatory bank details validation before file generation |
| Missing employees | Complete employee list verification with warning if anyone excluded |
| Duplicate payments | Unique constraint checks and duplicate detection |
| File corruption | SHA-256 checksums, line count verification |
| Accidental regeneration | Status-based guards: only APPROVED records can be processed |
| Wrong period | Prominent period display, confirmation dialogs |
| Lost audit trail | Complete line-item storage in database before file download |
| Irreversible errors | Rollback capability before bank upload, clear warnings |
| Format errors | CSV validation, test with bank's validation tool |

---

## Next Steps

1. **Review and approve this design**
2. **Create database migrations** for new tables
3. **Implement BankConfigurationService**
4. **Implement BankFileValidationService**
5. **Implement BankFileGenerationService**
6. **Create admin UI for bank configuration**
7. **Update employee form to include bank selection**
8. **Create bank file generation UI with validation screens**
9. **Test thoroughly with sample data**
10. **Validate with bank before production use**

---

## Questions for Clarification

1. **Currency Format**: The sample shows whole numbers (9623000). Is this:
   - UGX in smallest unit (cents)? OR
   - UGX in main unit (shillings)?
   - Recommendation: Confirm with bank documentation

2. **Savings vs Investment**: Are these separate categories or the same?
   - Sample shows both "Savings" and "Investment" narrations
   - Both go to same account (9030013821932)
   - Recommendation: Clarify business logic for when to use each prefix

3. **Account Reference Format**:
   - Sample shows formats like "701_7215723101a"
   - Where does this come from? Personal savings upload?
   - Is this mandatory or optional?

4. **Primary Bank Detection**:
   - How do we identify which bank is "primary" (Stanbic)?
   - Recommendation: Add this to CompanyPaymentConfig

5. **Multiple Companies**:
   - Does each company have its own investment account?
   - Recommendation: Yes, per the design above

---

**Document Version**: 1.0
**Last Updated**: 2025-01-14
**Author**: Claude
**Status**: Draft for Review
