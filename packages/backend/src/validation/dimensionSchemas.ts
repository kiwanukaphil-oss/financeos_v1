// FILE: packages/backend/src/validation/dimensionSchemas.ts
// Zod validation schemas for dimension value management

import { z } from "zod";

// ==============================================================================
// DIMENSION TYPE ENUM
// ==============================================================================

export const dimensionTypeSchema = z.enum([
  "revenueType",
  "department",
  "projectCode",
]);

export type DimensionType = z.infer<typeof dimensionTypeSchema>;

// ==============================================================================
// EXPENSE FUNCTION ENUM (for transaction lines)
// ==============================================================================

export const expenseFunctionSchema = z.enum([
  "COGS",  // Cost of Revenue
  "RD",    // R&D
  "SM",    // Sales & Marketing
  "GA",    // General & Administrative
  "INT",   // Interest / Finance
  "DEPR",  // Depreciation & Amortization
  "TAX",   // Income Tax
  "OTHER", // Other / Miscellaneous
]);

export type ExpenseFunction = z.infer<typeof expenseFunctionSchema>;

// ==============================================================================
// CREATE DIMENSION VALUE
// ==============================================================================

export const createDimensionValueSchema = z.object({
  value: z
    .string()
    .min(1, "Dimension value cannot be empty")
    .max(100, "Dimension value must be 100 characters or less")
    .trim(),
  createdBy: z.string().optional(),
});

export type CreateDimensionValueInput = z.infer<
  typeof createDimensionValueSchema
>;

// ==============================================================================
// UPDATE DIMENSION VALUE
// ==============================================================================

export const updateDimensionValueSchema = z.object({
  value: z
    .string()
    .min(1, "Dimension value cannot be empty")
    .max(100, "Dimension value must be 100 characters or less")
    .trim(),
});

export type UpdateDimensionValueInput = z.infer<
  typeof updateDimensionValueSchema
>;

// ==============================================================================
// MERGE DIMENSION VALUES
// ==============================================================================

export const mergeDimensionValuesSchema = z.object({
  targetValueId: z.string().cuid("Invalid target value ID"),
  sourceValueIds: z
    .array(z.string().cuid("Invalid source value ID"))
    .min(1, "At least one source value must be provided"),
});

export type MergeDimensionValuesInput = z.infer<
  typeof mergeDimensionValuesSchema
>;

// ==============================================================================
// BULK REMAP
// ==============================================================================

export const bulkRemapSchema = z.object({
  mappings: z
    .array(
      z.object({
        oldValue: z.string().trim(),
        newValue: z.string().min(1, "New value cannot be empty").trim(),
      })
    )
    .min(1, "At least one mapping must be provided"),
});

export type BulkRemapInput = z.infer<typeof bulkRemapSchema>;

// ==============================================================================
// QUERY PARAMETERS
// ==============================================================================

export const getDimensionValuesQuerySchema = z.object({
  includeInactive: z
    .string()
    .optional()
    .transform((val) => val === "true"),
});

export type GetDimensionValuesQuery = z.infer<
  typeof getDimensionValuesQuerySchema
>;
