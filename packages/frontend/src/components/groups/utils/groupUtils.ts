// FILE: packages/frontend/src/components/groups/utils/groupUtils.ts
// Utility functions for group management

import { ConsolidationGroup, Company } from "../types/group.types";

// Status styling utilities
export const getStatusColor = (isActive: boolean): string => {
  return isActive ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800";
};

export const getStatusTextColor = (isActive: boolean): string => {
  return isActive ? "text-green-600" : "text-red-600";
};

export const getStatusIcon = (isActive: boolean): string => {
  return isActive ? "●" : "○";
};

export const getStatusText = (isActive: boolean): string => {
  return isActive ? "Active" : "Inactive";
};

// Currency styling
export const getCurrencyColor = (currency: string): string => {
  switch (currency) {
    case "USD":
      return "bg-blue-100 text-blue-800";
    case "EUR":
      return "bg-purple-100 text-purple-800";
    case "GBP":
      return "bg-indigo-100 text-indigo-800";
    case "UGX":
      return "bg-orange-100 text-orange-800";
    case "KES":
      return "bg-green-100 text-green-800";
    case "SGD":
      return "bg-pink-100 text-pink-800";
    default:
      return "bg-gray-100 text-gray-800";
  }
};

// Date formatting utility
export const formatDate = (dateString: string): string => {
  return new Date(dateString).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
};

// Get company by ID utility
export const getCompanyById = (
  companies: Company[],
  id: string
): Company | undefined => {
  return companies.find((c) => c.id === id);
};

// Group member count utility
export const getGroupMemberCount = (
  groupRelationships: Record<string, any[]>,
  groupId: string
): number => {
  return groupRelationships[groupId]?.length || 0;
};

// Active member count utility
export const getActiveMemberCount = (
  groupRelationships: Record<string, any[]>,
  groupId: string
): number => {
  const relationships = groupRelationships[groupId] || [];
  return relationships.filter((r) => !r.disposalDate).length;
};

// Historical member count utility
export const getHistoricalMemberCount = (
  groupRelationships: Record<string, any[]>,
  groupId: string
): number => {
  const relationships = groupRelationships[groupId] || [];
  return relationships.filter((r) => r.disposalDate).length;
};

// Export utility for CSV generation
export const generateGroupCSV = (groups: ConsolidationGroup[]): string => {
  const headers =
    "Group Name,Group Code,Parent Company,Currency,Status,Members,Created";
  const rows = groups.map(
    (g) =>
      `"${g.groupName}","${g.groupCode}","${
        g.parentCompany?.name || "Unknown"
      }","${g.consolidationCurrency}","${getStatusText(g.isActive)}","${
        g.memberCount || 0
      }","${formatDate(g.createdAt)}"`
  );
  return [headers, ...rows].join("\n");
};

// CSV download utility
export const downloadCSV = (
  csvContent: string,
  filename: string = "consolidation-groups.csv"
): void => {
  const blob = new Blob([csvContent], { type: "text/csv" });
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  window.URL.revokeObjectURL(url);
};

// Group type description utility
export const getGroupDescription = (
  group: ConsolidationGroup,
  memberCount: number
): string => {
  if (memberCount === 0) {
    return "No members yet";
  } else if (memberCount === 1) {
    return "1 member company";
  } else {
    return `${memberCount} member companies`;
  }
};

// Exit type label utility
export const getExitTypeLabel = (exitType: string): string => {
  const exitTypes = {
    sale_to_third_party: "Sale to Third Party",
    management_buyout: "Management Buyout",
    spinoff_divestiture: "Spin-off/Divestiture",
    liquidation_closure: "Liquidation/Closure",
    merger_acquisition: "Merger/Acquisition",
    other: "Other",
  };
  return exitTypes[exitType as keyof typeof exitTypes] || exitType;
};

// Group expansion utility
export const isGroupExpanded = (
  expandedGroups: Set<string>,
  groupId: string
): boolean => {
  return expandedGroups.has(groupId);
};

// Parent company display utility
export const getParentCompanyDisplay = (group: ConsolidationGroup): string => {
  return group.parentCompany?.name || "Unknown Parent";
};
