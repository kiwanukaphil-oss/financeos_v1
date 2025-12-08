// FILE: packages/backend/src/validation/entitySchemas.ts
// Zod schemas for entity routes (vendors, customers, counterparties)

import { z } from "zod";

/**
 * Common entity fields
 */
const entityNameSchema = z
  .string()
  .min(1, "Name is required")
  .max(200, "Name must be less than 200 characters")
  .trim();

const entityCodeSchema = z
  .string()
  .min(1, "Code is required")
  .max(50, "Code must be less than 50 characters")
  .regex(/^[A-Z0-9_-]+$/i, "Code can only contain letters, numbers, hyphens, and underscores");

const emailSchema = z
  .string()
  .email("Invalid email format")
  .max(255)
  .optional()
  .or(z.literal(""));

const phoneSchema = z
  .string()
  .max(50, "Phone number must be less than 50 characters")
  .optional();

const addressSchema = z.object({
  street: z.string().max(500).optional(),
  city: z.string().max(100).optional(),
  state: z.string().max(100).optional(),
  postalCode: z.string().max(20).optional(),
  country: z.string().max(100).optional(),
});

const currencyCodeSchema = z
  .string()
  .length(3, "Currency code must be exactly 3 characters")
  .regex(/^[A-Z]{3}$/, "Currency code must be uppercase letters");

const idSchema = z.string().min(1, "ID is required");

/**
 * Schema for creating a vendor
 */
export const createVendorSchema = z.object({
  name: entityNameSchema,
  vendorCode: entityCodeSchema.optional(),
  companyId: idSchema,
  email: emailSchema,
  phone: phoneSchema,
  address: addressSchema.optional(),
  taxId: z.string().max(50).optional(),
  paymentTerms: z.enum(["net_15", "net_30", "net_45", "net_60", "due_on_receipt"]).optional(),
  currency: currencyCodeSchema.optional(),
  bankName: z.string().max(100).optional(),
  bankAccountNumber: z.string().max(50).optional(),
  bankRoutingNumber: z.string().max(50).optional(),
  notes: z.string().max(1000).optional(),
  isActive: z.boolean().optional().default(true),
});

/**
 * Schema for updating a vendor
 */
export const updateVendorSchema = createVendorSchema.partial().omit({ companyId: true });

/**
 * Schema for creating a customer
 */
export const createCustomerSchema = z.object({
  name: entityNameSchema,
  customerCode: entityCodeSchema.optional(),
  companyId: idSchema,
  email: emailSchema,
  phone: phoneSchema,
  address: addressSchema.optional(),
  taxId: z.string().max(50).optional(),
  paymentTerms: z.enum(["net_15", "net_30", "net_45", "net_60", "due_on_receipt"]).optional(),
  creditLimit: z.coerce.number().min(0).optional(),
  currency: currencyCodeSchema.optional(),
  notes: z.string().max(1000).optional(),
  isActive: z.boolean().optional().default(true),
});

/**
 * Schema for updating a customer
 */
export const updateCustomerSchema = createCustomerSchema.partial().omit({ companyId: true });

/**
 * Schema for creating a counterparty (intercompany)
 */
export const createCounterpartySchema = z.object({
  name: entityNameSchema,
  counterpartyCode: entityCodeSchema.optional(),
  companyId: idSchema,
  relatedCompanyId: idSchema,
  relationshipType: z.enum(["parent", "subsidiary", "affiliate", "joint_venture"]),
  intercompanyAccountId: idSchema.optional(),
  notes: z.string().max(1000).optional(),
  isActive: z.boolean().optional().default(true),
});

/**
 * Schema for updating a counterparty
 */
export const updateCounterpartySchema = createCounterpartySchema.partial().omit({ companyId: true });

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
  search: z.string().max(100).optional(),
  isActive: z.coerce.boolean().optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  sortBy: z.string().optional(),
  sortOrder: z.enum(["asc", "desc"]).optional().default("asc"),
});

// Export types derived from schemas
export type CreateVendorInput = z.infer<typeof createVendorSchema>;
export type UpdateVendorInput = z.infer<typeof updateVendorSchema>;
export type CreateCustomerInput = z.infer<typeof createCustomerSchema>;
export type UpdateCustomerInput = z.infer<typeof updateCustomerSchema>;
export type CreateCounterpartyInput = z.infer<typeof createCounterpartySchema>;
export type EntityQueryInput = z.infer<typeof entityQuerySchema>;
