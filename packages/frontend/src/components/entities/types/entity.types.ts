// FILE: packages/frontend/src/components/entities/types/entity.types.ts
// Entity types for the Entity Management module

export interface Entity {
  id: string;
  companyId: string;
  entityCode: string;
  entityName: string;
  entityType: EntityType;
  category?: string;
  status: EntityStatus;
  contactName?: string;
  email?: string;
  phone?: string;
  website?: string;
  addressLine1?: string;
  addressLine2?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
  taxId?: string;
  currency?: string;
  paymentTerms?: string;
  creditLimit?: number;
  bankName?: string;
  bankAccountNumber?: string;
  bankRoutingNumber?: string;
  bankSwiftCode?: string;
  relatedCompanyId?: string;
  relatedCompany?: { id: string; name: string };
  defaultAccountId?: string;
  defaultAccount?: { id: string; accountCode: string; accountName: string };
  notes?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
  _count?: {
    transactionLines: number;
    contacts: number;
    aliases: number;
  };
}

export interface EntityContact {
  id: string;
  entityId: string;
  contactName: string;
  title?: string;
  email?: string;
  phone?: string;
  isPrimary: boolean;
  department?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface EntityAlias {
  id: string;
  entityId: string;
  aliasType: string;
  aliasValue: string;
  source?: string;
  createdAt: string;
}

export interface EntityMappingRule {
  id: string;
  companyId: string;
  entityId: string;
  entity?: {
    id: string;
    entityCode: string;
    entityName: string;
    entityType: string;
  };
  descriptionPattern?: string;
  referencePattern?: string;
  accountCodePattern?: string;
  amountMin?: number;
  amountMax?: number;
  priority: number;
  isActive: boolean;
  hitCount: number;
  lastHitAt?: string;
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
}

export type EntityType =
  | "VENDOR"
  | "CUSTOMER"
  | "EMPLOYEE"
  | "INTERCOMPANY"
  | "GOVERNMENT"
  | "FINANCIAL"
  | "OTHER";

export type EntityStatus = "ACTIVE" | "INACTIVE" | "BLOCKED" | "PENDING";

export interface EntityFormData {
  entityCode: string;
  entityName: string;
  entityType: EntityType;
  category?: string;
  status: EntityStatus;
  contactName?: string;
  email?: string;
  phone?: string;
  website?: string;
  addressLine1?: string;
  addressLine2?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
  taxId?: string;
  currency?: string;
  paymentTerms?: string;
  creditLimit?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankRoutingNumber?: string;
  bankSwiftCode?: string;
  relatedCompanyId?: string;
  defaultAccountId?: string;
  notes?: string;
}

export interface EntityFilters {
  entityType: string;
  status: string;
  search: string;
}

export const ENTITY_TYPES: { value: EntityType; label: string }[] = [
  { value: "VENDOR", label: "Vendor" },
  { value: "CUSTOMER", label: "Customer" },
  { value: "EMPLOYEE", label: "Employee" },
  { value: "INTERCOMPANY", label: "Intercompany" },
  { value: "GOVERNMENT", label: "Government" },
  { value: "FINANCIAL", label: "Financial Institution" },
  { value: "OTHER", label: "Other" },
];

export const ENTITY_STATUSES: { value: EntityStatus; label: string }[] = [
  { value: "ACTIVE", label: "Active" },
  { value: "INACTIVE", label: "Inactive" },
  { value: "BLOCKED", label: "Blocked" },
  { value: "PENDING", label: "Pending" },
];

export const PAYMENT_TERMS = [
  "NET7",
  "NET15",
  "NET30",
  "NET45",
  "NET60",
  "NET90",
  "DUE_ON_RECEIPT",
  "2/10_NET30",
  "PREPAID",
];

export const ALIAS_TYPES = [
  { value: "name", label: "Alternative Name" },
  { value: "code", label: "Alternative Code" },
  { value: "taxId", label: "Tax ID" },
  { value: "description", label: "Description Pattern" },
];

export const DEFAULT_ENTITY_FORM: EntityFormData = {
  entityCode: "",
  entityName: "",
  entityType: "VENDOR",
  status: "ACTIVE",
};
