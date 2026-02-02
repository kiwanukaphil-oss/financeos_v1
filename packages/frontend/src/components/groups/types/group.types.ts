// FILE: packages/frontend/src/components/groups/types/group.types.ts
// Shared types for group management

export interface Company {
  id: string;
  name: string;
  functionalCurrency: string;
  consolidationStatus: string;
  countryCode?: string;
}

export interface ConsolidationGroup {
  id: string;
  groupName: string;
  groupCode: string;
  parentCompanyId: string;
  parentCompany?: Company;
  consolidationCurrency: string;
  isActive: boolean;
  createdAt: string;
  memberCount?: number;
}

export interface GroupRelationship {
  id: string;
  subsidiaryCompany: Company;
  ownershipPercentage: number;
  acquisitionDate: string;
  relationshipStatus: string;
  disposalDate?: string;
  exitType?: string;
  exitNotes?: string;
}

export interface CompanyRelationship {
  id: string;
  subsidiaryCompany: Company;
  ownershipPercentage: number;
  acquisitionDate: string;
  relationshipStatus: string;
  disposalDate?: string;
  exitType?: string;
  exitNotes?: string;
}

export interface GroupFormData {
  groupName: string;
  groupCode: string;
  parentCompanyId: string;
  consolidationCurrency: string;
  selectedSubsidiaries: Array<{
    tempId?: string;
    companyId: string;
    ownershipPercentage: number;
    joiningDate: string;
  }>;
}

export interface GroupFilters {
  status: string;
  currency: string;
  parentCompany: string;
  dateRange: string;
}

export type GroupSortField =
  | "groupName"
  | "groupCode"
  | "consolidationCurrency"
  | "isActive"
  | "createdAt"
  | "memberCount";
export type SortDirection = "asc" | "desc";

export interface GroupSortConfig {
  field: GroupSortField;
  direction: SortDirection;
}

export type ViewMode = "list" | "cards";

// Constants
export const CURRENCIES = ["USD", "EUR", "GBP", "UGX", "KES", "SGD"] as const;

export const EXIT_TYPES = [
  { value: "sale_to_third_party", label: "Sale to Third Party" },
  { value: "management_buyout", label: "Management Buyout" },
  { value: "spinoff_divestiture", label: "Spin-off/Divestiture" },
  { value: "liquidation_closure", label: "Liquidation/Closure" },
  { value: "merger_acquisition", label: "Merger/Acquisition" },
  { value: "other", label: "Other" },
] as const;

export const GROUP_STATUS_OPTIONS = ["all", "active", "inactive"] as const;

export interface ConsolidationOptions {
  includeCurrencyTranslation: boolean;
  includeEliminations: boolean;
  asOfDate: string;
  reportingCurrency?: string;
}

export interface ConsolidationResult {
  groupId: string;
  period: string;
  timestamp: string;
  status: "completed" | "failed" | "in_progress";
  consolidatedFinancials?: {
    totalAssets?: number;
    totalLiabilities?: number;
    totalEquity?: number;
    revenue?: number;
    totalExpenses?: number;
    netIncome?: number;
  };
  participatingCompanies: string[];
  eliminationEntries?: any[];
  currencyTranslations?: any[];
  dimensionalPL?: any; // Dimensional P&L report data
  dimensionalBS?: any; // Dimensional Balance Sheet report data
  warnings?: string[];
  errors?: string[];
}
