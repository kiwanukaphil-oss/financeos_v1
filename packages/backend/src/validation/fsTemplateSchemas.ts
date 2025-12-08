// FILE: packages/backend/src/validation/fsTemplateSchemas.ts
// Zod schemas for financial statement template routes

import { z } from "zod";

/**
 * Common schemas
 */
const idSchema = z.string().min(1, "ID is required");

const periodSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Period must be in YYYY-MM format");

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format")
  .refine((date) => !isNaN(Date.parse(date)), "Invalid date");

/**
 * Schema for creating a financial statement template
 */
export const createFSTemplateSchema = z.object({
  companyId: idSchema,
  templateName: z
    .string()
    .min(1, "Template name is required")
    .max(200, "Template name must be less than 200 characters")
    .trim(),
  templateType: z.enum([
    "balance_sheet",
    "income_statement",
    "cash_flow",
    "changes_in_equity",
    "trial_balance",
    "custom",
  ]),
  description: z.string().max(1000).optional(),
  reportingStandard: z.enum(["IFRS", "US_GAAP", "LOCAL_GAAP"]).optional().default("IFRS"),
  isDefault: z.boolean().optional().default(false),
  isActive: z.boolean().optional().default(true),
});

/**
 * Schema for updating a financial statement template
 */
export const updateFSTemplateSchema = createFSTemplateSchema.partial().omit({ companyId: true });

/**
 * Schema for creating a template section
 */
export const createTemplateSectionSchema = z.object({
  sectionName: z
    .string()
    .min(1, "Section name is required")
    .max(200, "Section name must be less than 200 characters")
    .trim(),
  sectionType: z.enum([
    "header",
    "subtotal",
    "total",
    "line_items",
    "spacer",
    "note",
  ]),
  displayOrder: z.coerce.number().int().min(0).optional(),
  parentSectionId: idSchema.optional(),
  isSubtotal: z.boolean().optional().default(false),
  subtotalOf: z.array(idSchema).optional(),
  formatting: z.object({
    bold: z.boolean().optional(),
    italic: z.boolean().optional(),
    indent: z.coerce.number().int().min(0).max(5).optional(),
    showBorder: z.boolean().optional(),
    backgroundColor: z.string().max(20).optional(),
  }).optional(),
});

/**
 * Schema for updating a template section
 */
export const updateTemplateSectionSchema = createTemplateSectionSchema.partial();

/**
 * Schema for creating a line item
 */
export const createLineItemSchema = z.object({
  lineItemName: z
    .string()
    .min(1, "Line item name is required")
    .max(200, "Line item name must be less than 200 characters")
    .trim(),
  displayOrder: z.coerce.number().int().min(0).optional(),
  lineItemType: z.enum([
    "account",
    "formula",
    "constant",
    "reference",
    "subtotal",
  ]),
  formula: z.string().max(500).optional(),
  constantValue: z.coerce.number().optional(),
  referenceLineItemId: idSchema.optional(),
  normalBalance: z.enum(["debit", "credit"]).optional(),
  reverseSign: z.boolean().optional().default(false),
  formatting: z.object({
    bold: z.boolean().optional(),
    italic: z.boolean().optional(),
    indent: z.coerce.number().int().min(0).max(5).optional(),
    numberFormat: z.enum(["number", "currency", "percentage"]).optional(),
    decimals: z.coerce.number().int().min(0).max(4).optional(),
  }).optional(),
});

/**
 * Schema for updating a line item
 */
export const updateLineItemSchema = createLineItemSchema.partial();

/**
 * Schema for creating an account mapping
 */
export const createAccountMappingSchema = z.object({
  accountId: idSchema,
  accountCode: z.string().max(50).optional(),
  weight: z.coerce.number().optional().default(1),
  isAddition: z.boolean().optional().default(true),
});

/**
 * Schema for generating a financial statement
 */
export const generateStatementSchema = z.object({
  templateId: idSchema,
  companyId: idSchema,
  period: periodSchema,
  asOfDate: dateSchema.optional(),
  includeComparatives: z.boolean().optional().default(false),
  comparativePeriods: z.array(periodSchema).optional(),
  currency: z
    .string()
    .length(3)
    .regex(/^[A-Z]{3}$/)
    .optional(),
  showZeroBalances: z.boolean().optional().default(false),
});

/**
 * Schema for generating comparative statements
 */
export const generateComparativeStatementSchema = z.object({
  templateId: idSchema,
  companyId: idSchema,
  periods: z.array(periodSchema).min(2, "At least 2 periods required for comparison"),
  showVariance: z.boolean().optional().default(true),
  showPercentageChange: z.boolean().optional().default(true),
});

/**
 * Schema for duplicating a template
 */
export const duplicateTemplateSchema = z.object({
  newTemplateName: z
    .string()
    .min(1, "New template name is required")
    .max(200, "Template name must be less than 200 characters")
    .trim(),
  targetCompanyId: idSchema.optional(),
});

/**
 * Schema for reordering sections/line items
 */
export const reorderItemsSchema = z.object({
  items: z.array(z.object({
    id: idSchema,
    displayOrder: z.coerce.number().int().min(0),
  })).min(1, "At least one item required"),
});

// Export types derived from schemas
export type CreateFSTemplateInput = z.infer<typeof createFSTemplateSchema>;
export type UpdateFSTemplateInput = z.infer<typeof updateFSTemplateSchema>;
export type CreateTemplateSectionInput = z.infer<typeof createTemplateSectionSchema>;
export type CreateLineItemInput = z.infer<typeof createLineItemSchema>;
export type CreateAccountMappingInput = z.infer<typeof createAccountMappingSchema>;
export type GenerateStatementInput = z.infer<typeof generateStatementSchema>;
