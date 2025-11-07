// FILE: packages/frontend/src/components/companies/utils/companyUtils.ts
// Utility functions for company management

import { Company } from "../types/company.types";

// Company type styling utilities
export const getCompanyTypeColor = (type: string): string => {
  switch (type) {
    case "parent":
      return "bg-blue-100 text-blue-800";
    case "subsidiary":
      return "bg-green-100 text-green-800";
    case "standalone":
      return "bg-purple-100 text-purple-800";
    case "both":
      return "bg-orange-100 text-orange-800";
    default:
      return "bg-gray-100 text-gray-800";
  }
};

// Status styling utilities
export const getStatusColor = (status: string): string => {
  switch (status) {
    case "active":
      return "bg-green-100 text-green-800";
    case "inactive":
      return "bg-red-100 text-red-800";
    case "pending":
      return "bg-yellow-100 text-yellow-800";
    default:
      return "bg-gray-100 text-gray-800";
  }
};

// Status icon utilities
export const getStatusIcon = (status: string): string => {
  switch (status) {
    case "active":
      return "●";
    case "inactive":
      return "○";
    case "pending":
      return "◐";
    default:
      return "○";
  }
};

// Company description utilities
export const getCompanyTypeDescription = (company: Company): string => {
  switch (company.companyType) {
    case "parent":
      const count = company.subsidiaryCount || 0;
      if (count === 0) return "Parent company (no active subsidiaries)";
      return count === 1
        ? "Parent of 1 company"
        : `Parent of ${count} companies`;

    case "subsidiary":
      if (company.parentCompanyName && company.ownershipDetails) {
        return `Subsidiary of ${company.parentCompanyName} (${company.ownershipDetails})`;
      } else if (company.parentCompanyName) {
        return `Subsidiary of ${company.parentCompanyName}`;
      }
      return "Subsidiary company";

    case "both":
      const subCount = company.subsidiaryCount || 0;
      const parentCount = company.parentCompanies || 0;
      let description = "";

      if (subCount > 0) {
        description +=
          subCount === 1
            ? "Parent of 1 company"
            : `Parent of ${subCount} companies`;
      }
      if (parentCount > 0) {
        if (description) description += ", ";
        description +=
          parentCount === 1
            ? "subsidiary of 1 company"
            : `subsidiary of ${parentCount} companies`;
      }

      return description || "Both parent and subsidiary";

    case "standalone":
      return "Independent company";

    default:
      return company.companyType;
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

// Export utility for CSV generation
export const generateCompanyCSV = (companies: Company[]): string => {
  const headers = "Name,Type,Currency,Country,Status,Created";
  const rows = companies.map(
    (c) =>
      `"${c.name}","${c.companyType}","${c.functionalCurrency}","${
        c.countryCode
      }","${c.consolidationStatus}","${formatDate(c.createdAt)}"`
  );
  return [headers, ...rows].join("\n");
};

// CSV download utility
export const downloadCSV = (
  csvContent: string,
  filename: string = "companies.csv"
): void => {
  const blob = new Blob([csvContent], { type: "text/csv" });
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  window.URL.revokeObjectURL(url);
};

// Status color for text (not background)
export const getStatusTextColor = (status: string): string => {
  switch (status) {
    case "active":
      return "text-green-600";
    case "inactive":
      return "text-red-600";
    case "pending":
      return "text-yellow-600";
    default:
      return "text-gray-600";
  }
};
