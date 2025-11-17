# Journal Entries Tab - Comprehensive Implementation Plan

Based on the existing codebase structure and the requested features, here's a detailed plan:

## 1. Database Schema Updates

First, we need to extend the existing schema to support the new features:

### Add to schema.prisma:

```prisma
// Journal Entry Status and Workflow
enum JournalEntryStatus {
  DRAFT
  PENDING_APPROVAL
  APPROVED
  POSTED
  REJECTED
  REVERSED
}

// Extend FinancialTransaction model
model FinancialTransaction {
  // ... existing fields ...

  // New fields for manual journal entries
  status                  JournalEntryStatus @default(DRAFT)
  approvedBy              String?
  approvedAt              DateTime?
  rejectedBy              String?
  rejectedAt              DateTime?
  rejectionReason         String?
  reversedFromId          String?            // Links to original entry if this is a reversal
  reversalEntryId         String?            // Links to the reversal entry
  isRecurring             Boolean            @default(false)
  recurringTemplateId     String?

  // Relations
  attachments             JournalAttachment[]
  reversedFrom            FinancialTransaction? @relation("ReversalRelation", fields: [reversedFromId], references: [id])
  reversalEntry           FinancialTransaction? @relation("ReversalRelation")
  recurringTemplate       RecurringJournalTemplate? @relation(fields: [recurringTemplateId], references: [id])
}

// Attachments for journal entries
model JournalAttachment {
  id                String               @id @default(cuid())
  transactionId     String
  fileName          String
  fileSize          Int
  fileType          String
  fileUrl           String
  uploadedBy        String
  uploadedAt        DateTime             @default(now())
  description       String?

  transaction       FinancialTransaction @relation(fields: [transactionId], references: [id], onDelete: Cascade)

  @@index([transactionId])
  @@map("journal_attachments")
}

// Recurring journal entry templates
model RecurringJournalTemplate {
  id                String               @id @default(cuid())
  companyId         String
  templateName      String
  description       String?
  frequency         RecurringFrequency
  startDate         DateTime             @db.Date
  endDate           DateTime?            @db.Date
  nextRunDate       DateTime?            @db.Date
  isActive          Boolean              @default(true)

  // Template details (JSON stored as template)
  referencePrefix   String               // e.g., "DEPREC" -> DEPREC-2025-01
  templateDescription String
  department        String?
  projectCode       String?

  // Template lines (stored as JSON)
  templateLines     Json                 // Array of line templates

  createdBy         String
  createdAt         DateTime             @default(now())
  updatedAt         DateTime             @updatedAt
  lastGeneratedAt   DateTime?

  company           Company              @relation(fields: [companyId], references: [id], onDelete: Cascade)
  generatedEntries  FinancialTransaction[]

  @@index([companyId])
  @@index([nextRunDate])
  @@map("recurring_journal_templates")
}

enum RecurringFrequency {
  DAILY
  WEEKLY
  MONTHLY
  QUARTERLY
  YEARLY
}
```

## 2. Frontend Component Structure

### JournalEntriesTab.tsx - Main Component Structure:

```
JournalEntriesTab/
├── List View
│   ├── Filters (Status, Date Range, Created By, Source)
│   ├── Search (Reference Number, Description)
│   ├── Action Buttons (New Entry, Import, Export)
│   └── Entries Table
│       ├── Status Badge
│       ├── Date
│       ├── Reference Number (clickable)
│       ├── Description
│       ├── Total Amount
│       ├── Created By
│       └── Actions Menu (View, Edit, Approve, Reverse, Delete)
│
├── Modals
│   ├── NewJournalEntryModal
│   ├── EditJournalEntryModal
│   ├── ViewJournalEntryModal (read-only)
│   ├── ApprovalModal
│   ├── ReverseEntryModal
│   └── RecurringTemplateModal
│
└── Components
    ├── JournalEntryForm
    ├── JournalLineEditor (multi-line debit/credit)
    ├── AttachmentManager
    ├── ApprovalWorkflow
    └── RecurringScheduler
```

## 3. Core Features Implementation

### Feature 1: Create Multi-line Journal Entries

#### UI Components:

**Header Section:**

- Date picker
- Reference number (auto-generated or manual)
- Description
- Department/Project selector

**Line Items Grid:**

- Account selector (searchable dropdown with account code + name)
- Line description
- Debit amount input
- Credit amount input
- Dimensional attributes (Expense Function, Revenue Type, Department, etc.)
- Add/Remove line buttons
- Drag-to-reorder rows (similar to Edit Transaction modal)

**Footer:**

- Total Debits
- Total Credits
- Balance indicator (must equal 0 to save)
- Save as Draft / Submit for Approval / Post buttons

#### Validation Rules:

- Total debits must equal total credits
- At least 2 lines required
- Each line must have either debit or credit (not both)
- Date cannot be in a closed period
- Reference number must be unique per period

### Feature 2: Attachments & Supporting Documentation

#### Implementation:

- File upload component (drag-and-drop or browse)
- Supported formats: PDF, Excel, images, Word docs
- File size limit: 10MB per file
- Storage: AWS S3 or local storage with secure URLs

**Attachment list with:**

- File name
- File size
- Upload date/time
- Uploaded by
- Preview/Download buttons
- Delete button (only for drafts)

#### Backend:

- Upload endpoint: `POST /api/journal-entries/:id/attachments`
- Download endpoint: `GET /api/journal-entries/attachments/:attachmentId`
- Delete endpoint: `DELETE /api/journal-entries/attachments/:attachmentId`

### Feature 3: Approval Workflow

#### Workflow States:

```
DRAFT → PENDING_APPROVAL → APPROVED/REJECTED → POSTED
  ↓            ↓                ↓
Save      Submit for      Approve/Reject
         Approval
```

#### Permissions:

- **Creator:** Can create, edit drafts, submit for approval
- **Approver:** Can approve/reject pending entries
- **Admin:** Can override and post directly

#### UI Elements:

**Status badges with color coding:**

- Draft: Gray
- Pending Approval: Yellow
- Approved: Green
- Posted: Blue
- Rejected: Red
- Reversed: Purple

**Approval modal with:**

- Entry details preview
- Comments field
- Approve/Reject buttons
- Approval history log

#### Business Rules:

- Draft entries can be edited/deleted
- Pending entries cannot be edited
- Approved entries must be posted before appearing in ledgers
- Posted entries cannot be edited (only reversed)
- Rejected entries revert to draft with rejection reason

### Feature 4: Reverse Journal Entries

#### Reverse Entry Modal:

- Shows original entry details
- Date picker for reversal date
- Option to select reversal type:
  - **Same Day Reversal:** Reversal dated same as original
  - **Current Period Reversal:** Reversal dated in current period
  - **Custom Date Reversal:** User selects reversal date
- Auto-generates reference: `REV-[ORIGINAL-REF]`
- Description: `Reversal of [ORIGINAL DESCRIPTION]`
- Automatically flips debits to credits and vice versa
- Creates bidirectional link between original and reversal

#### Reversal Display:

- Original entry shows "Reversed on [DATE]" badge
- Reversal entry shows "Reversal of [REF]" link
- Both entries remain in system for audit trail

### Feature 5: Recurring Journal Entries

#### Recurring Template Setup:

**Template Information:**

- Template name (e.g., "Monthly Depreciation")
- Description
- Frequency: Daily/Weekly/Monthly/Quarterly/Yearly
- Start date
- End date (optional, or run indefinitely)
- Reference number prefix (e.g., "DEPREC" → "DEPREC-2025-01")

**Template Lines:**

- Same structure as manual journal entry
- Can use placeholders for amounts if needed
- Define all account lines

**Scheduling:**

- Next run date calculated automatically
- Option to manually generate entries
- View history of generated entries
- Pause/Resume templates
- Edit templates (applies to future entries only)

**Generated Entries:**

- Created as DRAFT by default
- Option to auto-post (for trusted templates)
- Link back to template
- Reference includes period (e.g., "DEPREC-2025-01", "DEPREC-2025-02")

**Template Management:**

- List all templates with status (Active/Paused)
- Show last run date and next run date
- Edit/Delete templates
- View generated entries from template

## 4. Backend API Endpoints

```
// Journal Entry CRUD
GET    /api/gl-upload/journal-entries                    // List all with filters
GET    /api/gl-upload/journal-entries/:id                 // Get single entry
POST   /api/gl-upload/journal-entries                     // Create new entry
PUT    /api/gl-upload/journal-entries/:id                 // Update entry (draft only)
DELETE /api/gl-upload/journal-entries/:id                 // Delete entry (draft only)

// Workflow
POST   /api/gl-upload/journal-entries/:id/submit          // Submit for approval
POST   /api/gl-upload/journal-entries/:id/approve         // Approve entry
POST   /api/gl-upload/journal-entries/:id/reject          // Reject entry
POST   /api/gl-upload/journal-entries/:id/post            // Post to GL

// Reversal
POST   /api/gl-upload/journal-entries/:id/reverse         // Create reversal entry

// Attachments
POST   /api/gl-upload/journal-entries/:id/attachments     // Upload attachment
GET    /api/gl-upload/journal-entries/attachments/:attachmentId // Download
DELETE /api/gl-upload/journal-entries/attachments/:attachmentId // Delete

// Recurring Templates
GET    /api/gl-upload/recurring-templates                 // List templates
GET    /api/gl-upload/recurring-templates/:id             // Get template
POST   /api/gl-upload/recurring-templates                 // Create template
PUT    /api/gl-upload/recurring-templates/:id             // Update template
DELETE /api/gl-upload/recurring-templates/:id             // Delete template
POST   /api/gl-upload/recurring-templates/:id/generate    // Manually generate entry
POST   /api/gl-upload/recurring-templates/:id/pause       // Pause template
POST   /api/gl-upload/recurring-templates/:id/resume      // Resume template
GET    /api/gl-upload/recurring-templates/:id/entries     // View generated entries
```

## 5. UI/UX Features

### List View Enhancements:

- Pagination (50 entries per page)
- Column sorting
- Multi-column filtering
- Export to Excel/CSV
- Bulk actions (for drafts: delete, submit for approval)
- Quick view panel (click entry shows preview without opening modal)

### Smart Features:

- Auto-save drafts every 30 seconds
- Keyboard shortcuts:
  - `Ctrl+S`: Save draft
  - `Ctrl+Enter`: Submit/Post
  - `Ctrl+N`: New entry
  - `Tab`: Navigate between line items
- Recent accounts dropdown (shows frequently used accounts)
- Copy from previous entry
- Templates/favorites for common journal entries
- Validation indicators in real-time (balance check)

### Accessibility:

- Clear error messages
- Focus management in modals
- Screen reader support
- Color-blind friendly status badges

## 6. Implementation Phases

### Phase 1: Core Functionality (Week 1)

- Basic list view with filters
- Create/Edit journal entry modal
- Multi-line debit/credit entry
- Balance validation
- Save as draft
- Backend API for CRUD operations

### Phase 2: Workflow & Status (Week 2)

- Approval workflow implementation
- Status transitions
- Permissions and role-based access
- View-only mode for posted entries

### Phase 3: Attachments (Week 3)

- File upload/download
- Attachment management
- Storage integration
- Preview functionality

### Phase 4: Advanced Features (Week 4)

- Reverse journal entries
- Copy entry functionality
- Audit trail and history
- Export functionality

### Phase 5: Recurring Entries (Week 5)

- Recurring template creation
- Scheduling engine
- Auto-generation logic
- Template management UI
