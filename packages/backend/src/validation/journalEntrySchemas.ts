// FILE: packages/backend/src/validation/journalEntrySchemas.ts
// Zod schemas for journal entry routes

import { z } from "zod";
import { expenseFunctionSchema } from "./dimensionSchemas";

/**
 * Common schemas
 */
const idSchema = z.string().min(1, "ID is required");

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format")
  .refine((date) => !isNaN(Date.parse(date)), "Invalid date");

const amountSchema = z.coerce.number().refine((val) => val !== 0, "Amount cannot be zero");

const positiveAmountSchema = z.coerce.number().positive("Amount must be positive");

const currencyCodeSchema = z
  .string()
  .length(3, "Currency code must be exactly 3 characters")
  .regex(/^[A-Z]{3}$/, "Currency code must be uppercase letters");

const periodSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Period must be in YYYY-MM format");

/**
 * Schema for a journal entry line
 */
export const journalEntryLineSchema = z.object({
  accountId: idSchema,
  accountCode: z.string().optional(),
  description: z.string().max(500).optional(),
  debit: z.coerce.number().min(0).optional().default(0),
  credit: z.coerce.number().min(0).optional().default(0),
  entityId: idSchema.optional(),
  entityType: z.enum(["vendor", "customer", "counterparty"]).optional(),
  departmentId: idSchema.optional(),
  projectId: idSchema.optional(),
  taxCode: z.string().max(20).optional(),
}).refine(
  (data) => (data.debit > 0 && data.credit === 0) || (data.credit > 0 && data.debit === 0),
  "Each line must have either a debit or credit amount, not both"
);

/**
 * Schema for journal entry line (matches actual API contract)
 */
export const journalEntryLineInputSchema = z.object({
  accountId: idSchema,
  debit: z.coerce.number().min(0).optional().default(0),
  credit: z.coerce.number().min(0).optional().default(0),
  description: z.string().max(500).optional(),
  expenseFunction: expenseFunctionSchema.optional(),
  revenueType: z.string().max(100).trim().optional(),
  department: z.string().max(100).trim().optional(),
  projectCode: z.string().max(100).trim().optional(),
  entityId: idSchema.optional().nullable(),
}).refine(
  (data) => (data.debit > 0 && data.credit === 0) || (data.credit > 0 && data.debit === 0) || (data.debit === 0 && data.credit === 0),
  "Each line must have either a debit or credit amount, not both"
);

/**
 * Schema for creating a journal entry (matches actual API contract)
 */
export const createJournalEntrySchema = z.object({
  companyId: idSchema,
  transactionDate: dateSchema,
  referenceNumber: z.string().max(100).optional(),
  description: z
    .string()
    .min(1, "Description is required")
    .max(500, "Description must be less than 500 characters"),
  department: z.string().optional(),
  projectCode: z.string().optional(),
  status: z.enum(["DRAFT", "PENDING_APPROVAL", "POSTED"]).optional().default("DRAFT"),
  lines: z
    .array(journalEntryLineInputSchema)
    .min(2, "Journal entry must have at least 2 lines"),
}).refine(
  (data) => {
    const totalDebits = data.lines.reduce((sum, line) => sum + (line.debit || 0), 0);
    const totalCredits = data.lines.reduce((sum, line) => sum + (line.credit || 0), 0);
    return Math.abs(totalDebits - totalCredits) < 0.01; // Allow small rounding difference
  },
  "Journal entry must be balanced (total debits must equal total credits)"
);

/**
 * Schema for updating a journal entry (matches actual API contract)
 */
export const updateJournalEntrySchema = z.object({
  transactionDate: dateSchema.optional(),
  referenceNumber: z.string().max(100).optional().nullable(),
  description: z.string().min(1, "Description is required").max(500),
  department: z.string().optional().nullable(),
  projectCode: z.string().optional().nullable(),
  lines: z.array(journalEntryLineInputSchema).min(2),
}).refine(
  (data) => {
    if (!data.lines) return true;
    const totalDebits = data.lines.reduce((sum, line) => sum + (line.debit || 0), 0);
    const totalCredits = data.lines.reduce((sum, line) => sum + (line.credit || 0), 0);
    return Math.abs(totalDebits - totalCredits) < 0.01;
  },
  "Journal entry must be balanced (total debits must equal total credits)"
);

/**
 * Schema for posting/approving a journal entry
 */
export const postJournalEntrySchema = z.object({
  postingDate: dateSchema.optional(),
  notes: z.string().max(500).optional(),
});

/**
 * Schema for reversing a journal entry (matches actual API)
 */
export const reverseJournalEntrySchema = z.object({
  reversalDate: dateSchema,
  description: z.string().max(500).optional(),
});

/**
 * Schema for rejecting a journal entry
 */
export const rejectJournalEntrySchema = z.object({
  reason: z.string().min(1, "Rejection reason is required").max(500),
});

/**
 * Schema for ID param validation
 */
export const idParamSchema = z.object({
  id: z.string().min(1, "ID is required"),
});

/**
 * Schema for bulk journal entry operations
 */
export const bulkJournalEntryOperationSchema = z.object({
  entryIds: z.array(idSchema).min(1, "At least one entry ID is required"),
  operation: z.enum(["post", "approve", "reject", "delete"]),
  notes: z.string().max(500).optional(),
});

/**
 * Schema for journal entry query/filter
 */
export const journalEntryQuerySchema = z.object({
  companyId: idSchema.optional(),
  startDate: dateSchema.optional(),
  endDate: dateSchema.optional(),
  period: periodSchema.optional(),
  entryType: z.enum([
    "standard",
    "adjusting",
    "closing",
    "reversing",
    "recurring",
    "intercompany",
    "consolidation",
  ]).optional(),
  status: z.enum(["draft", "pending", "approved", "posted", "rejected"]).optional(),
  search: z.string().max(100).optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});

/**
 * Entry template schema for recurring templates (without balance validation)
 */
const entryTemplateSchema = z.object({
  description: z.string().min(1).max(500),
  reference: z.string().max(100).optional(),
  entryType: z.enum([
    "standard",
    "adjusting",
    "closing",
    "reversing",
    "recurring",
    "intercompany",
    "consolidation",
  ]).optional().default("recurring"),
  currency: z.string().length(3).regex(/^[A-Z]{3}$/).optional(),
  lines: z.array(journalEntryLineSchema).min(2),
  tags: z.array(z.string().max(50)).optional(),
});

/**
 * Schema for recurring template
 */
export const createRecurringTemplateSchema = z.object({
  companyId: idSchema,
  templateName: z
    .string()
    .min(1, "Template name is required")
    .max(200, "Template name must be less than 200 characters"),
  description: z.string().max(500).optional(),
  frequency: z.enum(["daily", "weekly", "biweekly", "monthly", "quarterly", "annually"]),
  startDate: dateSchema,
  endDate: dateSchema.optional(),
  nextRunDate: dateSchema.optional(),
  entryTemplate: entryTemplateSchema,
  isActive: z.boolean().optional().default(true),
});

/**
 * Schema for updating a recurring template
 */
export const updateRecurringTemplateSchema = z.object({
  templateName: z.string().max(200).optional(),
  description: z.string().max(500).optional(),
  frequency: z.enum(["daily", "weekly", "biweekly", "monthly", "quarterly", "annually"]).optional(),
  startDate: dateSchema.optional(),
  endDate: dateSchema.optional(),
  nextRunDate: dateSchema.optional(),
  entryTemplate: entryTemplateSchema.optional(),
  isActive: z.boolean().optional(),
});

// Export types derived from schemas
export type CreateJournalEntryInput = z.infer<typeof createJournalEntrySchema>;
export type UpdateJournalEntryInput = z.infer<typeof updateJournalEntrySchema>;
export type JournalEntryQueryInput = z.infer<typeof journalEntryQuerySchema>;
export type CreateRecurringTemplateInput = z.infer<typeof createRecurringTemplateSchema>;
