/**
 * GL Processor Interfaces
 *
 * Responsible for: Defining the shared TypeScript interfaces used across all GL processor modules — transaction rows, validation errors, processing results, and new account info.
 * NOT responsible for: Implementing any business logic; this module is purely type definitions.
 *
 * Key functions:
 *   - GLTransactionRow: Represents a single parsed row from a GL upload file with required and optional fields.
 *   - ValidationError: Describes a validation issue with severity, error code, and suggested action.
 *   - ProcessingResult: The final result object returned after GL file processing completes.
 *   - NewAccountInfo: Describes a detected new account with suggested classification for user approval.
 *
 * Dependencies: None
 *
 * Notes: Classification override fields (expenseFunction, revenueType, businessSegment, costCenter) on GLTransactionRow are Phase 2+ additions. The suggestedAction field on ValidationError allows null to accommodate database-driven error types that may not always have suggestions.
 */
export interface GLTransactionRow {
  // Required fields (exactly as agreed)
  date: string;
  accountCode: string;
  accountName: string;
  description: string;
  debitAmount: number | null;
  creditAmount: number | null;
  reference: string;

  // Optional fields (Phase 1) - now including classification overrides
  department?: string;
  projectCode?: string;
  notes?: string; // Keep notes as a general optional field

  // NEW: Classification Override Fields (Phase 2+)
  expenseFunction?: string; // R&D, S&M, G&A, COGS
  revenueType?: string; // Product Sales, Service Revenue, License Revenue, Other
  businessSegment?: string; // Geographic or business unit
  costCenter?: string; // Detailed cost allocation

  // Internal processing fields
  rowNumber: number;
  period?: string;
}

export interface ValidationError {
  rowNumber: number;
  field: string;
  errorCode: string;
  message: string;
  severity: "critical" | "warning" | "info";
  suggestedAction?: string | null; // <-- CHANGED THIS LINE: Allow null or undefined
}

export interface ProcessingResult {
  success: boolean;
  uploadBatchId: string;
  fileName: string;
  totalRows: number;
  validRows: number;
  invalidRows: number;
  totalDebits: number;
  totalCredits: number;
  trialBalanceVariance: number;
  isBalanced: boolean;
  newAccountsDetected: number;
  newAccountsReport: NewAccountInfo[];
  errors: ValidationError[];
  warnings: ValidationError[];
  period: string;
  processingTimeMs: number;
}

export interface NewAccountInfo {
  accountCode: string;
  accountName: string;
  suggestedType: string;
  suggestedFunction?: string;
  suggestedNormalBalance: string;
  transactionCount: number;
  totalAmount: number;
}

export interface ValidationResult {
  validTransactions: GLTransactionRow[];
  invalidTransactions: GLTransactionRow[];
  criticalErrors: ValidationError[];
  warnings: ValidationError[];
  period: string;
}
