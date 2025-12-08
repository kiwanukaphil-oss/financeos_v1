// FILE: packages/backend/src/validation/entitySchemas.ts
// Zod schemas for entity routes (unified entity model)

import { z } from "zod";

/**
 * Common schemas
 */
const idSchema = z.string().min(1, "ID is required");

const currencyCodeSchema = z
  .string()
  .length(3, "Currency code must be exactly 3 characters")
  .regex(/^[A-Z]{3}$/, "Currency code must be uppercase letters")
  .optional();

/**
 * Entity types enum matching Prisma EntityType
 */
const entityTypeSchema = z.enum([
  "VENDOR",
  "CUSTOMER",
  "EMPLOYEE",
  "INTERCOMPANY",
  "GOVERNMENT",
  "FINANCIAL",
  "OTHER",
]);

/**
 * Entity status enum
 */
const entityStatusSchema = z.enum([
  "ACTIVE",
  "INACTIVE",
  "PENDING",
  "BLOCKED",
]).optional().default("ACTIVE");

/**
 * Schema for creating an entity
 */
export const createEntitySchema = z.object({
  companyId: idSchema,
  entityCode: z
    .string()
    .min(1, "Entity code is required")
    .max(50, "Entity code must be less than 50 characters"),
  entityName: z
    .string()
    .min(1, "Entity name is required")
    .max(200, "Entity name must be less than 200 characters")
    .trim(),
  entityType: entityTypeSchema,
  category: z.string().max(100).optional(),
  status: entityStatusSchema,
  contactName: z.string().max(200).optional(),
  email: z.string().email("Invalid email format").max(255).optional().or(z.literal("")),
  phone: z.string().max(50).optional(),
  website: z.string().url("Invalid URL format").max(255).optional().or(z.literal("")),
  addressLine1: z.string().max(500).optional(),
  addressLine2: z.string().max(500).optional(),
  city: z.string().max(100).optional(),
  state: z.string().max(100).optional(),
  postalCode: z.string().max(20).optional(),
  country: z.string().max(100).optional(),
  taxId: z.string().max(50).optional(),
  currency: currencyCodeSchema,
  paymentTerms: z.string().max(50).optional(),
  creditLimit: z.coerce.number().min(0).optional(),
  bankName: z.string().max(200).optional(),
  bankAccountNumber: z.string().max(50).optional(),
  bankRoutingNumber: z.string().max(50).optional(),
  bankSwiftCode: z.string().max(20).optional(),
  relatedCompanyId: idSchema.optional(),
  defaultAccountId: idSchema.optional(),
  notes: z.string().max(2000).optional(),
  createdBy: z.string().max(100).optional(),
});

/**
 * Schema for updating an entity
 */
export const updateEntitySchema = createEntitySchema.partial().omit({ companyId: true });

/**
 * Schema for creating an entity contact
 */
export const createEntityContactSchema = z.object({
  contactName: z.string().min(1, "Contact name is required").max(200),
  title: z.string().max(100).optional(),
  email: z.string().email("Invalid email format").max(255).optional().or(z.literal("")),
  phone: z.string().max(50).optional(),
  mobile: z.string().max(50).optional(),
  department: z.string().max(100).optional(),
  isPrimary: z.boolean().optional().default(false),
  notes: z.string().max(1000).optional(),
});

/**
 * Schema for updating an entity contact
 */
export const updateEntityContactSchema = createEntityContactSchema.partial();

/**
 * Schema for creating an entity alias
 */
export const createEntityAliasSchema = z.object({
  aliasType: z.string().min(1, "Alias type is required").max(50),
  aliasValue: z.string().min(1, "Alias value is required").max(200),
  source: z.enum(["MANUAL", "IMPORT", "SYSTEM"]).optional().default("MANUAL"),
});

/**
 * Schema for creating a mapping rule
 */
export const createMappingRuleSchema = z.object({
  companyId: idSchema,
  entityId: idSchema,
  descriptionPattern: z.string().max(500).optional(),
  referencePattern: z.string().max(500).optional(),
  accountCodePattern: z.string().max(100).optional(),
  amountMin: z.coerce.number().optional(),
  amountMax: z.coerce.number().optional(),
  priority: z.coerce.number().int().min(0).max(100).optional().default(50),
  createdBy: z.string().max(100).optional(),
}).refine(
  (data) => data.descriptionPattern || data.referencePattern || data.accountCodePattern,
  { message: "At least one pattern (description, reference, or accountCode) is required" }
);

/**
 * Schema for bulk entity operations
 */
export const bulkEntityOperationSchema = z.object({
  entityIds: z.array(idSchema).min(1, "At least one entity ID is required"),
  operation: z.enum(["activate", "deactivate", "delete"]),
});

/**
 * Schema for entity search/filter query
 */
export const entityQuerySchema = z.object({
  companyId: idSchema.optional(),
  entityType: entityTypeSchema.optional(),
  status: entityStatusSchema.optional(),
  search: z.string().max(100).optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  sortBy: z.string().optional(),
  sortOrder: z.enum(["asc", "desc"]).optional().default("asc"),
});

// Export types derived from schemas
export type CreateEntityInput = z.infer<typeof createEntitySchema>;
export type UpdateEntityInput = z.infer<typeof updateEntitySchema>;
export type CreateEntityContactInput = z.infer<typeof createEntityContactSchema>;
export type CreateEntityAliasInput = z.infer<typeof createEntityAliasSchema>;
export type CreateMappingRuleInput = z.infer<typeof createMappingRuleSchema>;
export type EntityQueryInput = z.infer<typeof entityQuerySchema>;
