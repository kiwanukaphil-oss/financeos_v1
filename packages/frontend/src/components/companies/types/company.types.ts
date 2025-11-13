// FILE: packages/frontend/src/components/companies/types/company.types.ts
// Shared types for company management

export interface Company {
  id: string;
  name: string;
  currency: string;
  functionalCurrency: string;
  presentationCurrency: string;
  defaultPayrollCurrency: string;
  countryCode: string;
  companyType: string;
  consolidationStatus: string;
  createdAt: string;
  parentCompanies?: number;
  subsidiaryCount?: number;
  ownershipDetails?: string;
  parentCompanyName?: string;
}

export interface CompanyFormData {
  name: string;
  functionalCurrency: string;
  presentationCurrency: string;
  defaultPayrollCurrency: string;
  countryCode: string;
  reportingStandard: string;
}

export interface Country {
  code: string;
  name: string;
}

export interface CompanyFilters {
  type: string;
  currency: string;
  status: string;
  country: string;
  dateRange: string;
}

export type SortField =
  | "name"
  | "companyType"
  | "functionalCurrency"
  | "countryCode"
  | "consolidationStatus"
  | "createdAt";
export type SortDirection = "asc" | "desc";

export interface SortConfig {
  field: SortField;
  direction: SortDirection;
}

export type ViewMode = "list" | "cards";

// Constants
export const CURRENCIES = ["USD", "EUR", "GBP", "UGX", "KES", "SGD"] as const;

export const COUNTRIES: Country[] = [
  { code: "US", name: "United States" },
  { code: "GB", name: "United Kingdom" },
  { code: "UG", name: "Uganda" },
  { code: "KE", name: "Kenya" },
  { code: "SG", name: "Singapore" },
  { code: "DE", name: "Germany" },
] as const;

export const COMPANY_TYPES = [
  "all",
  "parent",
  "subsidiary",
  "standalone",
  "both",
] as const;
export const STATUS_OPTIONS = ["all", "active", "inactive", "pending"] as const;
