// FILE: packages/backend/src/validation/companySchemas.ts
// Zod schemas for company and consolidation routes

import { z } from "zod";

/**
 * Common reusable schemas
 */
const currencyCodeSchema = z
  .string()
  .length(3, "Currency code must be exactly 3 characters")
  .regex(/^[A-Z]{3}$/, "Currency code must be uppercase letters (e.g., USD, EUR)");

const countryCodeSchema = z
  .string()
  .length(2, "Country code must be exactly 2 characters")
  .regex(/^[A-Z]{2}$/, "Country code must be uppercase letters (e.g., US, UG)");

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format")
  .refine((date) => !isNaN(Date.parse(date)), "Invalid date");

const periodSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Period must be in YYYY-MM format");

const positiveNumberSchema = z.coerce.number().min(0, "Value must be non-negative");

const percentageSchema = z.coerce
  .number()
  .min(0, "Percentage must be at least 0")
  .max(100, "Percentage cannot exceed 100");

const idSchema = z.string().min(1, "ID is required");

/**
 * Schema for creating a company
 */
export const createCompanySchema = z.object({
  name: z
    .string()
    .min(1, "Company name is required")
    .max(200, "Company name must be less than 200 characters")
    .trim(),
  functionalCurrency: currencyCodeSchema,
  presentationCurrency: currencyCodeSchema.optional(),
  countryCode: countryCodeSchema,
  reportingStandard: z.enum(["IFRS", "US_GAAP", "LOCAL_GAAP"]).optional().default("IFRS"),
  fiscalYearEnd: z
    .string()
    .regex(/^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, "Fiscal year end must be MM-DD format")
    .optional(),
  companyType: z.enum(["parent", "subsidiary", "standalone"]).optional().default("standalone"),
});

/**
 * Schema for updating a company
 */
export const updateCompanySchema = createCompanySchema.partial();

/**
 * Schema for creating a consolidation group
 * Supports both 'groupName' and 'name' for backward compatibility
 */
export const createConsolidationGroupSchema = z.object({
  groupName: z
    .string()
    .min(1, "Group name is required")
    .max(200, "Group name must be less than 200 characters")
    .trim()
    .optional(),
  name: z.string().max(200).optional(), // Legacy field
  groupCode: z
    .string()
    .max(50, "Group code must be less than 50 characters")
    .regex(/^[A-Z0-9_-]+$/i, "Group code can only contain letters, numbers, hyphens, and underscores")
    .optional()
    .default("GRP"),
  parentCompanyId: idSchema,
  consolidationCurrency: currencyCodeSchema.optional().default("USD"),
  isActive: z.boolean().optional().default(true),
}).refine(
  (data) => data.groupName || data.name,
  { message: "Either groupName or name is required", path: ["groupName"] }
).transform((data) => ({
  ...data,
  groupName: data.groupName || data.name || "",
}));

/**
 * Schema for updating a consolidation group
 */
export const updateConsolidationGroupSchema = z.object({
  groupName: z.string().max(200).trim().optional(),
  groupCode: z.string().max(50).regex(/^[A-Z0-9_-]+$/i).optional(),
  parentCompanyId: idSchema.optional(),
  consolidationCurrency: currencyCodeSchema.optional(),
  isActive: z.boolean().optional(),
});

/**
 * Schema for adding a subsidiary relationship
 */
export const addSubsidiarySchema = z.object({
  subsidiaryCompanyId: idSchema,
  ownershipPercentage: percentageSchema,
  acquisitionDate: dateSchema,
  controlType: z.enum(["full", "majority", "significant_influence", "joint_control"]).optional(),
  consolidationMethod: z.enum(["full", "proportional", "equity"]).optional(),
});

/**
 * Schema for exiting a subsidiary
 */
export const exitSubsidiarySchema = z.object({
  exitDate: dateSchema,
  exitType: z.enum(["sale", "liquidation", "merger", "spin_off", "other"]),
  exitNotes: z.string().max(1000, "Exit notes must be less than 1000 characters").optional(),
});

/**
 * Schema for creating an exchange rate
 */
export const createExchangeRateSchema = z.object({
  fromCurrency: currencyCodeSchema,
  toCurrency: currencyCodeSchema,
  rate: z.coerce.number().positive("Exchange rate must be positive"),
  effectiveDate: dateSchema,
  rateType: z.enum(["spot", "average", "closing"]).optional().default("spot"),
  source: z.string().max(100).optional(),
});

/**
 * Schema for updating an exchange rate
 */
export const updateExchangeRateSchema = createExchangeRateSchema.partial().extend({
  rate: z.coerce.number().positive("Exchange rate must be positive").optional(),
});

/**
 * Schema for auto-calculating average exchange rates
 */
export const autoCalculateAverageRatesSchema = z.object({
  fromCurrency: currencyCodeSchema,
  toCurrency: currencyCodeSchema,
  period: periodSchema,
});

/**
 * Schema for creating a chart of accounts entry
 */
export const createAccountSchema = z.object({
  accountCode: z
    .string()
    .min(1, "Account code is required")
    .max(50, "Account code must be less than 50 characters"),
  accountName: z
    .string()
    .min(1, "Account name is required")
    .max(200, "Account name must be less than 200 characters")
    .trim(),
  accountType: z.enum([
    "asset",
    "liability",
    "equity",
    "revenue",
    "expense",
    "contra_asset",
    "contra_liability",
    "contra_equity",
  ]),
  normalBalance: z.enum(["debit", "credit"]),
  parentAccountId: idSchema.optional(),
  isActive: z.boolean().optional().default(true),
  description: z.string().max(500).optional(),
});

/**
 * Schema for updating an account
 */
export const updateAccountSchema = createAccountSchema.partial();

/**
 * Schema for running consolidation
 */
export const runConsolidationSchema = z.object({
  period: periodSchema,
  consolidationType: z.enum(["trial_balance", "full"]).optional().default("trial_balance"),
  includeEliminations: z.boolean().optional().default(true),
});

/**
 * Schema for bulk importing companies
 */
export const bulkImportCompaniesSchema = z.object({
  companies: z.array(createCompanySchema).min(1, "At least one company is required"),
});

// Export types derived from schemas
export type CreateCompanyInput = z.infer<typeof createCompanySchema>;
export type UpdateCompanyInput = z.infer<typeof updateCompanySchema>;
export type CreateConsolidationGroupInput = z.infer<typeof createConsolidationGroupSchema>;
export type AddSubsidiaryInput = z.infer<typeof addSubsidiarySchema>;
export type CreateExchangeRateInput = z.infer<typeof createExchangeRateSchema>;
export type CreateAccountInput = z.infer<typeof createAccountSchema>;
