/**
 * DimensionService
 *
 * Responsible for: Managing dimension values (revenue types, departments, project codes) per company,
 *                  including creation, normalization, merging, bulk remapping, and usage tracking.
 * NOT responsible for: Applying dimensions to financial transactions (handled by GL upload and journal
 *                      entry routes) or dimensional reporting (handled by reporting services).
 *
 * Key functions:
 *   - getDimensionValues: Retrieves active dimension values for a company, ordered by usage frequency.
 *   - createDimensionValue: Creates or reactivates a dimension value with type-specific normalization.
 *   - mergeDimensionValues: Merges multiple dimension values into a target, updating all transaction lines.
 *   - bulkRemapDimensionValues: Remaps old dimension values to new ones across transaction lines.
 *   - generateCleanupReport: Identifies potential duplicates, unused values, and inactive values.
 *
 * Dependencies: config/database (Prisma)
 *
 * Notes: Values are normalized by type -- Title Case for revenue types and departments, UPPERCASE for
 *        project codes. Deactivation is a soft delete; deactivated values can be reactivated.
 *        Duplicate detection uses Levenshtein distance < 3 and substring containment checks.
 */
import { Prisma } from "@prisma/client";
import prisma from '../config/database';

// Dimension type constants
export const DIMENSION_TYPES = {
  REVENUE_TYPE: "revenueType",
  DEPARTMENT: "department",
  PROJECT_CODE: "projectCode",
} as const;

export type DimensionType =
  (typeof DIMENSION_TYPES)[keyof typeof DIMENSION_TYPES];

// ==============================================================================
// GET DIMENSION VALUES
// ==============================================================================

/**
 * Get all active dimension values for a company and type
 */
export async function getDimensionValues(
  companyId: string,
  dimensionType: DimensionType
) {
  return prisma.dimensionValue.findMany({
    where: {
      companyId,
      dimensionType,
      isActive: true,
    },
    orderBy: [{ usageCount: "desc" }, { value: "asc" }],
  });
}

/**
 * Get all dimension values (including inactive) for admin management
 */
export async function getAllDimensionValues(
  companyId: string,
  dimensionType: DimensionType
) {
  return prisma.dimensionValue.findMany({
    where: {
      companyId,
      dimensionType,
    },
    orderBy: [{ isActive: "desc" }, { usageCount: "desc" }, { value: "asc" }],
  });
}

/**
 * Get a specific dimension value by ID
 */
export async function getDimensionValueById(id: string) {
  return prisma.dimensionValue.findUnique({
    where: { id },
  });
}

// ==============================================================================
// CREATE DIMENSION VALUES
// ==============================================================================

/**
 * Create a new dimension value
 */
export async function createDimensionValue(data: {
  companyId: string;
  dimensionType: DimensionType;
  value: string;
  createdBy?: string;
}) {
  // Normalize the value before creating
  const normalizedValue = normalizeDimensionValue(
    data.dimensionType,
    data.value
  );

  // Check if it already exists (active or inactive)
  const existing = await prisma.dimensionValue.findUnique({
    where: {
      companyId_dimensionType_value: {
        companyId: data.companyId,
        dimensionType: data.dimensionType,
        value: normalizedValue,
      },
    },
  });

  if (existing) {
    // If it exists but is inactive, reactivate it
    if (!existing.isActive) {
      return prisma.dimensionValue.update({
        where: { id: existing.id },
        data: {
          isActive: true,
          updatedAt: new Date(),
        },
      });
    }
    // If active, return existing
    return existing;
  }

  // Create new dimension value
  return prisma.dimensionValue.create({
    data: {
      companyId: data.companyId,
      dimensionType: data.dimensionType,
      value: normalizedValue,
      createdBy: data.createdBy,
    },
  });
}

/**
 * Create dimension value if it doesn't exist (auto-creation during data entry)
 */
export async function ensureDimensionValue(
  companyId: string,
  dimensionType: DimensionType,
  value: string,
  userId?: string
): Promise<{ id: string; value: string }> {
  if (!value || value.trim() === "") {
    throw new Error("Dimension value cannot be empty");
  }

  const normalized = normalizeDimensionValue(dimensionType, value);

  const dimensionValue = await createDimensionValue({
    companyId,
    dimensionType,
    value: normalized,
    createdBy: userId,
  });

  return dimensionValue;
}

// ==============================================================================
// UPDATE DIMENSION VALUES
// ==============================================================================

/**
 * Update a dimension value (rename)
 */
export async function updateDimensionValue(
  id: string,
  newValue: string,
  dimensionType: DimensionType
) {
  const normalized = normalizeDimensionValue(dimensionType, newValue);

  return prisma.dimensionValue.update({
    where: { id },
    data: {
      value: normalized,
      updatedAt: new Date(),
    },
  });
}

/**
 * Increment usage count for a dimension value
 */
export async function incrementUsageCount(
  companyId: string,
  dimensionType: DimensionType,
  value: string
) {
  const normalized = normalizeDimensionValue(dimensionType, value);

  try {
    await prisma.dimensionValue.update({
      where: {
        companyId_dimensionType_value: {
          companyId,
          dimensionType,
          value: normalized,
        },
      },
      data: {
        usageCount: { increment: 1 },
        lastUsedAt: new Date(),
      },
    });
  } catch (error) {
    // If dimension value doesn't exist, create it
    await createDimensionValue({
      companyId,
      dimensionType,
      value: normalized,
    });
  }
}

// ==============================================================================
// DEACTIVATE / REACTIVATE
// ==============================================================================

/**
 * Deactivate a dimension value (soft delete)
 */
export async function deactivateDimensionValue(id: string) {
  return prisma.dimensionValue.update({
    where: { id },
    data: {
      isActive: false,
      updatedAt: new Date(),
    },
  });
}

/**
 * Reactivate a dimension value
 */
export async function reactivateDimensionValue(id: string) {
  return prisma.dimensionValue.update({
    where: { id },
    data: {
      isActive: true,
      updatedAt: new Date(),
    },
  });
}

// ==============================================================================
// MERGE DIMENSION VALUES
// ==============================================================================

/**
 * Merge multiple dimension values into a target value
 * Updates all transaction lines to use the target value
 */
export async function mergeDimensionValues(
  companyId: string,
  dimensionType: DimensionType,
  targetValueId: string,
  sourceValueIds: string[]
) {
  // Get the target and source values
  const targetValue = await prisma.dimensionValue.findUnique({
    where: { id: targetValueId },
  });

  if (!targetValue) {
    throw new Error("Target dimension value not found");
  }

  const sourceValues = await prisma.dimensionValue.findMany({
    where: {
      id: { in: sourceValueIds },
      companyId,
      dimensionType,
    },
  });

  if (sourceValues.length !== sourceValueIds.length) {
    throw new Error("One or more source dimension values not found");
  }

  // Build the update data for transaction lines
  const sourceValuesArray = sourceValues.map((v) => v.value);

  // Update transaction lines based on dimension type
  const updateData: any = {};
  updateData[dimensionType] = targetValue.value;

  await prisma.transactionLine.updateMany({
    where: {
      transaction: { companyId },
      [dimensionType]: { in: sourceValuesArray },
    },
    data: updateData,
  });

  // Calculate total usage count from source values
  const totalUsageCount = sourceValues.reduce(
    (sum, v) => sum + v.usageCount,
    targetValue.usageCount
  );

  // Update target value usage count
  await prisma.dimensionValue.update({
    where: { id: targetValueId },
    data: {
      usageCount: totalUsageCount,
      lastUsedAt: new Date(),
    },
  });

  // Deactivate source values
  await prisma.dimensionValue.updateMany({
    where: {
      id: { in: sourceValueIds },
    },
    data: {
      isActive: false,
      updatedAt: new Date(),
    },
  });

  return {
    targetValue: targetValue.value,
    mergedCount: sourceValues.length,
    updatedTransactionLines: sourceValuesArray.length,
  };
}

// ==============================================================================
// VALIDATION
// ==============================================================================

/**
 * Validate if a dimension value exists for a company
 */
export async function validateDimensionValue(
  companyId: string,
  dimensionType: DimensionType,
  value: string
): Promise<boolean> {
  if (!value || value.trim() === "") return true; // Null/empty is allowed

  const normalized = normalizeDimensionValue(dimensionType, value);

  const exists = await prisma.dimensionValue.findUnique({
    where: {
      companyId_dimensionType_value: {
        companyId,
        dimensionType,
        value: normalized,
      },
    },
  });

  return !!exists;
}

// ==============================================================================
// NORMALIZATION
// ==============================================================================

/**
 * Normalize dimension values based on type-specific rules
 */
export function normalizeDimensionValue(
  dimensionType: DimensionType,
  value: string
): string {
  if (!value) return value;

  // Trim whitespace
  let normalized = value.trim();

  switch (dimensionType) {
    case DIMENSION_TYPES.REVENUE_TYPE:
      // Title Case for revenue types (e.g., "SaaS Revenue")
      normalized = toTitleCase(normalized);
      break;

    case DIMENSION_TYPES.DEPARTMENT:
      // Title Case for departments (e.g., "Engineering")
      normalized = toTitleCase(normalized);
      break;

    case DIMENSION_TYPES.PROJECT_CODE:
      // UPPERCASE for project codes (e.g., "PROJ-2024-001")
      normalized = normalized.toUpperCase();
      break;

    default:
      // Default: Title Case
      normalized = toTitleCase(normalized);
  }

  return normalized;
}

/**
 * Convert string to Title Case
 */
function toTitleCase(str: string): string {
  return str
    .toLowerCase()
    .split(" ")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

// ==============================================================================
// STATISTICS & REPORTING
// ==============================================================================

/**
 * Get dimension value statistics for a company
 */
export async function getDimensionValueStats(companyId: string) {
  const stats = await prisma.dimensionValue.groupBy({
    by: ["dimensionType"],
    where: { companyId },
    _count: {
      id: true,
    },
    _sum: {
      usageCount: true,
    },
  });

  return stats.map((stat) => ({
    dimensionType: stat.dimensionType,
    totalValues: stat._count.id,
    totalUsage: stat._sum.usageCount || 0,
  }));
}

/**
 * Generate cleanup report showing potential duplicates and unused values
 */
export async function generateCleanupReport(companyId: string) {
  const allValues = await prisma.dimensionValue.findMany({
    where: { companyId },
    orderBy: [{ dimensionType: "asc" }, { value: "asc" }],
  });

  // Group by dimension type
  const byType: Record<string, typeof allValues> = {};
  allValues.forEach((v) => {
    if (!byType[v.dimensionType]) byType[v.dimensionType] = [];
    byType[v.dimensionType].push(v);
  });

  const report: any = {};

  Object.entries(byType).forEach(([dimensionType, values]) => {
    // Find potential duplicates (similar names)
    const potentialDuplicates: Array<{
      values: typeof values;
      reason: string;
    }> = [];

    values.forEach((value, i) => {
      const similar = values.filter((other, j) => {
        if (i >= j) return false; // Avoid duplicates and self-comparison
        return areSimilar(value.value, other.value);
      });

      if (similar.length > 0) {
        potentialDuplicates.push({
          values: [value, ...similar],
          reason: "Similar names",
        });
      }
    });

    // Find unused values (zero usage)
    const unusedValues = values.filter((v) => v.usageCount === 0);

    // Find inactive values
    const inactiveValues = values.filter((v) => !v.isActive);

    report[dimensionType] = {
      totalValues: values.length,
      activeValues: values.filter((v) => v.isActive).length,
      potentialDuplicates,
      unusedValues,
      inactiveValues,
    };
  });

  return report;
}

/**
 * Check if two strings are similar (potential duplicates)
 */
function areSimilar(str1: string, str2: string): boolean {
  const s1 = str1.toLowerCase().replace(/[^a-z0-9]/g, "");
  const s2 = str2.toLowerCase().replace(/[^a-z0-9]/g, "");

  // Exact match after normalization
  if (s1 === s2) return true;

  // One contains the other
  if (s1.includes(s2) || s2.includes(s1)) return true;

  // Levenshtein distance < 3
  if (levenshteinDistance(s1, s2) < 3) return true;

  return false;
}

/**
 * Calculate Levenshtein distance between two strings
 */
function levenshteinDistance(str1: string, str2: string): number {
  const m = str1.length;
  const n = str2.length;
  const dp: number[][] = Array(m + 1)
    .fill(null)
    .map(() => Array(n + 1).fill(0));

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (str1[i - 1] === str2[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1];
      } else {
        dp[i][j] = Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]) + 1;
      }
    }
  }

  return dp[m][n];
}

// ==============================================================================
// BULK REMAP
// ==============================================================================

/**
 * Bulk remap dimension values from old to new values
 */
export async function bulkRemapDimensionValues(
  companyId: string,
  dimensionType: DimensionType,
  mappings: Array<{ oldValue: string; newValue: string }>
) {
  const results = [];

  for (const mapping of mappings) {
    const normalizedOld = normalizeDimensionValue(
      dimensionType,
      mapping.oldValue
    );
    const normalizedNew = normalizeDimensionValue(
      dimensionType,
      mapping.newValue
    );

    // Ensure new value exists
    await ensureDimensionValue(companyId, dimensionType, normalizedNew);

    // Update transaction lines
    const updateData: any = {};
    updateData[dimensionType] = normalizedNew;

    const updateResult = await prisma.transactionLine.updateMany({
      where: {
        transaction: { companyId },
        [dimensionType]: normalizedOld,
      },
      data: updateData,
    });

    results.push({
      oldValue: normalizedOld,
      newValue: normalizedNew,
      updatedLines: updateResult.count,
    });

    // Find and deactivate old value if it exists
    const oldDimensionValue = await prisma.dimensionValue.findUnique({
      where: {
        companyId_dimensionType_value: {
          companyId,
          dimensionType,
          value: normalizedOld,
        },
      },
    });

    if (oldDimensionValue) {
      await deactivateDimensionValue(oldDimensionValue.id);
    }
  }

  return results;
}

// ==============================================================================
// COPY FROM ANOTHER COMPANY
// ==============================================================================

/**
 * Copy dimension values from source company to target company
 * Only copies active values, skips duplicates
 */
export async function copyDimensionValuesFromCompany(
  targetCompanyId: string,
  sourceCompanyId: string,
  dimensionType: DimensionType,
  userId?: string
) {
  // Get all active dimension values from source company
  const sourceValues = await prisma.dimensionValue.findMany({
    where: {
      companyId: sourceCompanyId,
      dimensionType,
      isActive: true,
    },
    orderBy: { value: "asc" },
  });

  const results = {
    total: sourceValues.length,
    copied: 0,
    skipped: 0,
    skippedValues: [] as string[],
  };

  for (const sourceValue of sourceValues) {
    // Check if value already exists in target company
    const existing = await prisma.dimensionValue.findUnique({
      where: {
        companyId_dimensionType_value: {
          companyId: targetCompanyId,
          dimensionType,
          value: sourceValue.value,
        },
      },
    });

    if (existing) {
      // If it exists but is inactive, reactivate it
      if (!existing.isActive) {
        await prisma.dimensionValue.update({
          where: { id: existing.id },
          data: {
            isActive: true,
            updatedAt: new Date(),
          },
        });
        results.copied++;
      } else {
        // If already active, skip
        results.skipped++;
        results.skippedValues.push(sourceValue.value);
      }
    } else {
      // Create new dimension value in target company
      await prisma.dimensionValue.create({
        data: {
          companyId: targetCompanyId,
          dimensionType,
          value: sourceValue.value,
          createdBy: userId,
        },
      });
      results.copied++;
    }
  }

  return results;
}
