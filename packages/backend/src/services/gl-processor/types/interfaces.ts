// services/gl-processor/types/interfaces.ts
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
