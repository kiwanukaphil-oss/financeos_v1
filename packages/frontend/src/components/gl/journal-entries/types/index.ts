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
