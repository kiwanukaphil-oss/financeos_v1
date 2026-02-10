// FILE: packages/frontend/src/components/gl/journal-entries/types/index.ts
// Type definitions for journal entries

export interface JournalLine {
  id?: string;
  accountId: string;
  accountCode?: string;
  accountName?: string;
  accountType?: string;
  description: string;
  debit: number | string;
  credit: number | string;
  expenseFunction?: string;
  revenueType?: string;
  department?: string;
  projectCode?: string;
  entityId?: string;
  entityName?: string;
  entityReference?: string;
}

export interface JournalEntry {
  id: string;
  transactionDate: string;
  referenceNumber: string;
  description: string;
  status: JournalEntryStatus;
  totalAmountFunctional: number;
  department?: string;
  projectCode?: string;
  createdBy?: string;
  createdAt: string;
  lines: JournalLine[];
  attachments?: any[];
  reversedFrom?: {
    id: string;
    referenceNumber: string;
    transactionDate: string;
  };
  reversalEntry?: {
    id: string;
    referenceNumber: string;
    transactionDate: string;
  };
}

export type JournalEntryStatus =
  | "DRAFT"
  | "PENDING_APPROVAL"
  | "POSTED"
  | "REJECTED"
  | "REVERSED";

export interface Account {
  id: string;
  accountCode: string;
  accountName: string;
  accountType: string;
  normalBalance: string;
  defaultExpenseFunction?: string;
  defaultRevenueType?: string;
}

export interface StatusConfig {
  bg: string;
  text: string;
  label: string;
}

export interface JournalEntriesListResponse {
  success: boolean;
  entries: JournalEntry[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface JournalEntryFormData {
  transactionDate: string;
  referenceNumber: string;
  description: string;
  department?: string;
  projectCode?: string;
  lines: JournalLine[];
}


export interface Entity {
  id: string;
  entityCode: string;
  entityName: string;
  entityType: string;
}

// Bulk Journal Entry Types
export interface BulkJournalEntryRow {
  rowId: string;              // Temporary UI ID
  date: string;               // YYYY-MM-DD format
  description: string;        // Entry description
  amount: number | string;    // Variable amount
  department?: string;        // Optional dimension
  projectCode?: string;       // Optional dimension
  expenseFunction?: string;   // Optional dimension
  revenueType?: string;       // Optional dimension
  entityId?: string;          // Optional entity
  referenceNumber?: string;   // Preview only (auto-generated)
  isValid: boolean;           // Validation state
  validationErrors: string[]; // Error messages
}

export interface BulkJournalEntryTemplate {
  id: string;
  name: string;              // e.g., "Monthly Interest"
  debitAccountId: string;    // Fixed DR account
  creditAccountId: string;   // Fixed CR account
  descriptionTemplate?: string; // e.g., "Interest for {MONTH}"
}

export interface BulkCreateRequest {
  companyId: string;
  entries: Array<{
    transactionDate: string;
    description: string;
    amount: number;
    debitAccountId: string;
    creditAccountId: string;
    department?: string;
    projectCode?: string;
    expenseFunction?: string;
    revenueType?: string;
    entityId?: string;
  }>;
  template: {
    debitAccountId: string;
    creditAccountId: string;
  };
}

export interface BulkCreateResponse {
  success: boolean;
  created: number;
  failed: number;
  results: Array<{
    index: number;
    success: boolean;
    entryId?: string;
    referenceNumber?: string;
    error?: string;
  }>;
}
