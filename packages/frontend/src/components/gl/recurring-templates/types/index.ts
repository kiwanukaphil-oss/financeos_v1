// FILE: packages/frontend/src/components/gl/recurring-templates/types/index.ts
// Type definitions for recurring journal templates

export interface TemplateLine {
  accountId: string;
  accountCode?: string;
  accountName?: string;
  description: string;
  debit: number | string;
  credit: number | string;
}

export interface RecurringTemplate {
  id: string;
  companyId: string;
  templateName: string;
  description?: string;
  frequency: RecurringFrequency;
  startDate: string;
  endDate?: string;
  nextRunDate?: string;
  isActive: boolean;
  referencePrefix: string;
  templateDescription: string;
  department?: string;
  projectCode?: string;
  templateLines: TemplateLine[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  lastGeneratedAt?: string;
  company?: {
    name: string;
    currency: string;
  };
  generatedEntries?: GeneratedEntry[];
}

export type RecurringFrequency = "DAILY" | "WEEKLY" | "MONTHLY" | "QUARTERLY" | "YEARLY";

export interface GeneratedEntry {
  id: string;
  transactionDate: string;
  referenceNumber: string;
  description: string;
  status: string;
  totalAmountFunctional: number;
  createdAt: string;
}

export interface FrequencyOption {
  value: RecurringFrequency;
  label: string;
}

export const FREQUENCY_OPTIONS: FrequencyOption[] = [
  { value: "DAILY", label: "Daily" },
  { value: "WEEKLY", label: "Weekly" },
  { value: "MONTHLY", label: "Monthly" },
  { value: "QUARTERLY", label: "Quarterly" },
  { value: "YEARLY", label: "Yearly" },
];
