// FILE: packages/backend/src/routes/bulkEditorRoutes.ts
// Bulk Data Editor API Routes - For flexible data querying and bulk updates

import { Router, Request, Response } from "express";
import { PrismaClient } from "@prisma/client";

const router = Router();
const prisma = new PrismaClient();

/**
 * Filter operator types
 */
type FilterOperator =
  | "equals"
  | "not_equals"
  | "contains"
  | "not_contains"
  | "starts_with"
  | "ends_with"
  | "greater_than"
  | "less_than"
  | "greater_or_equal"
  | "less_or_equal"
  | "between"
  | "is_blank"
  | "is_not_blank"
  | "in_list";

interface FilterCondition {
  field: string;
  operator: FilterOperator;
  value?: string | number | string[] | number[];
  value2?: string | number; // For "between" operator
}

interface BulkUpdateField {
  field: string;
  value: string | number | null;
}

/**
 * Build Prisma where clause from filter conditions
 */
const buildWhereClause = (filters: FilterCondition[]): any => {
  const conditions: any[] = [];

  for (const filter of filters) {
    const { field, operator, value, value2 } = filter;

    // Map field names to database columns
    const fieldMap: Record<string, string> = {
      description: "lineDescription",
      debit: "debitAmountFunctional",
      credit: "creditAmountFunctional",
      accountCode: "account.accountCode",
      accountName: "account.accountName",
      entityName: "entity.entityName",
      transactionDate: "transaction.transactionDate",
      referenceNumber: "transaction.referenceNumber",
      period: "transaction.period",
      status: "transaction.status",
    };

    const dbField = fieldMap[field] || field;
    let condition: any = {};

    // Handle nested fields (e.g., account.accountCode)
    const isNested = dbField.includes(".");
    const [parentField, childField] = isNested ? dbField.split(".") : [null, null];

    switch (operator) {
      case "equals":
        if (isNested) {
          condition[parentField!] = { [childField!]: value };
        } else {
          condition[dbField] = value;
        }
        break;

      case "not_equals":
        if (isNested) {
          condition[parentField!] = { [childField!]: { not: value } };
        } else {
          condition[dbField] = { not: value };
        }
        break;

      case "contains":
        if (isNested) {
          condition[parentField!] = { [childField!]: { contains: value, mode: "insensitive" } };
        } else {
          condition[dbField] = { contains: value, mode: "insensitive" };
        }
        break;

      case "not_contains":
        condition.NOT = isNested
          ? { [parentField!]: { [childField!]: { contains: value, mode: "insensitive" } } }
          : { [dbField]: { contains: value, mode: "insensitive" } };
        break;

      case "starts_with":
        if (isNested) {
          condition[parentField!] = { [childField!]: { startsWith: value, mode: "insensitive" } };
        } else {
          condition[dbField] = { startsWith: value, mode: "insensitive" };
        }
        break;

      case "ends_with":
        if (isNested) {
          condition[parentField!] = { [childField!]: { endsWith: value, mode: "insensitive" } };
        } else {
          condition[dbField] = { endsWith: value, mode: "insensitive" };
        }
        break;

      case "greater_than":
        condition[dbField] = { gt: Number(value) };
        break;

      case "less_than":
        condition[dbField] = { lt: Number(value) };
        break;

      case "greater_or_equal":
        condition[dbField] = { gte: Number(value) };
        break;

      case "less_or_equal":
        condition[dbField] = { lte: Number(value) };
        break;

      case "between":
        condition[dbField] = {
          gte: Number(value),
          lte: Number(value2),
        };
        break;

      case "is_blank":
        condition.OR = [{ [dbField]: null }, { [dbField]: "" }];
        break;

      case "is_not_blank":
        condition.AND = [{ [dbField]: { not: null } }, { [dbField]: { not: "" } }];
        break;

      case "in_list":
        if (isNested) {
          condition[parentField!] = { [childField!]: { in: Array.isArray(value) ? value : [value] } };
        } else {
          condition[dbField] = { in: Array.isArray(value) ? value : [value] };
        }
        break;
    }

    if (Object.keys(condition).length > 0) {
      conditions.push(condition);
    }
  }

  return conditions.length > 0 ? { AND: conditions } : {};
};

/**
 * GET /api/admin/bulk-editor/transaction-lines
 * Fetch transaction lines with flexible filtering
 */
router.get("/transaction-lines", async (req: Request, res: Response) => {
  try {
    const {
      companyId,
      filters: filtersJson,
      page = "1",
      limit = "100",
      sortField = "transaction.transactionDate",
      sortOrder = "desc",
    } = req.query;

    if (!companyId || typeof companyId !== "string") {
      return res.status(400).json({
        success: false,
        message: 'Missing required parameter "companyId"',
      });
    }

    const pageNum = parseInt(page as string);
    const limitNum = Math.min(parseInt(limit as string), 500); // Max 500 rows per request
    const skip = (pageNum - 1) * limitNum;

    // Parse filters
    let filters: FilterCondition[] = [];
    if (filtersJson && typeof filtersJson === "string") {
      try {
        filters = JSON.parse(filtersJson);
      } catch (e) {
        return res.status(400).json({
          success: false,
          message: "Invalid filters JSON",
        });
      }
    }

    // Build where clause
    const filterConditions = buildWhereClause(filters);
    const whereClause = {
      transaction: {
        companyId,
        isArchived: false,
      },
      ...filterConditions,
    };

    // Get total count
    const totalCount = await prisma.transactionLine.count({
      where: whereClause,
    });

    // Fetch transaction lines
    const lines = await prisma.transactionLine.findMany({
      where: whereClause,
      include: {
        account: {
          select: {
            id: true,
            accountCode: true,
            accountName: true,
            accountType: true,
          },
        },
        entity: {
          select: {
            id: true,
            entityCode: true,
            entityName: true,
            entityType: true,
          },
        },
        transaction: {
          select: {
            id: true,
            transactionDate: true,
            referenceNumber: true,
            description: true,
            status: true,
            period: true,
          },
        },
      },
      orderBy: {
        transaction: { transactionDate: sortOrder === "asc" ? "asc" : "desc" },
      },
      skip,
      take: limitNum,
    });

    // Transform for frontend
    const transformedLines = lines.map((line) => ({
      id: line.id,
      transactionId: line.transactionId,
      transactionDate: line.transaction.transactionDate,
      referenceNumber: line.transaction.referenceNumber,
      transactionDescription: line.transaction.description,
      status: line.transaction.status,
      period: line.transaction.period,
      lineNumber: line.lineNumber,
      accountId: line.accountId,
      accountCode: line.account?.accountCode || "",
      accountName: line.account?.accountName || "",
      accountType: line.account?.accountType || "",
      description: line.lineDescription || "",
      debit: line.debitAmountFunctional,
      credit: line.creditAmountFunctional,
      entityId: line.entityId,
      entityCode: line.entity?.entityCode || "",
      entityName: line.entity?.entityName || "",
      entityType: line.entity?.entityType || "",
      department: line.department,
      projectCode: line.projectCode,
      expenseFunction: line.expenseFunction,
      revenueType: line.revenueType,
    }));

    res.json({
      success: true,
      lines: transformedLines,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total: totalCount,
        totalPages: Math.ceil(totalCount / limitNum),
      },
    });
  } catch (error: any) {
    console.error("Error fetching transaction lines:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to fetch transaction lines",
    });
  }
});

/**
 * GET /api/admin/bulk-editor/stats
 * Get statistics about data (blanks, etc.)
 */
router.get("/stats", async (req: Request, res: Response) => {
  try {
    const { companyId } = req.query;

    if (!companyId || typeof companyId !== "string") {
      return res.status(400).json({
        success: false,
        message: 'Missing required parameter "companyId"',
      });
    }

    // Count total lines
    const totalLines = await prisma.transactionLine.count({
      where: {
        transaction: { companyId, isArchived: false },
      },
    });

    // Count lines with blank entity
    const blankEntityLines = await prisma.transactionLine.count({
      where: {
        transaction: { companyId, isArchived: false },
        entityId: null,
      },
    });

    // Count lines with blank department
    const blankDepartmentLines = await prisma.transactionLine.count({
      where: {
        transaction: { companyId, isArchived: false },
        OR: [{ department: null }, { department: "" }],
      },
    });

    // Count lines with blank project code
    const blankProjectCodeLines = await prisma.transactionLine.count({
      where: {
        transaction: { companyId, isArchived: false },
        OR: [{ projectCode: null }, { projectCode: "" }],
      },
    });

    // Count by status
    const byStatus = await prisma.financialTransaction.groupBy({
      by: ["status"],
      where: { companyId, isArchived: false },
      _count: { id: true },
    });

    res.json({
      success: true,
      stats: {
        totalLines,
        blankEntityLines,
        blankDepartmentLines,
        blankProjectCodeLines,
        byStatus: byStatus.reduce((acc, s) => {
          acc[s.status] = s._count.id;
          return acc;
        }, {} as Record<string, number>),
      },
    });
  } catch (error: any) {
    console.error("Error fetching stats:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to fetch stats",
    });
  }
});

/**
 * PUT /api/admin/bulk-editor/transaction-lines/bulk
 * Bulk update selected transaction lines
 */
router.put("/transaction-lines/bulk", async (req: Request, res: Response) => {
  try {
    const { lineIds, updates, reason } = req.body;

    if (!lineIds || !Array.isArray(lineIds) || lineIds.length === 0) {
      return res.status(400).json({
        success: false,
        message: "No line IDs provided",
      });
    }

    if (!updates || !Array.isArray(updates) || updates.length === 0) {
      return res.status(400).json({
        success: false,
        message: "No updates provided",
      });
    }

    // Build update data
    const updateData: any = {};
    const allowedFields = [
      "entityId",
      "department",
      "projectCode",
      "expenseFunction",
      "revenueType",
      "lineDescription",
    ];

    for (const update of updates as BulkUpdateField[]) {
      if (allowedFields.includes(update.field)) {
        // Handle null values for clearing fields
        updateData[update.field] = update.value === "" ? null : update.value;
      }
    }

    if (Object.keys(updateData).length === 0) {
      return res.status(400).json({
        success: false,
        message: "No valid fields to update",
      });
    }

    // Perform bulk update
    const result = await prisma.transactionLine.updateMany({
      where: {
        id: { in: lineIds },
      },
      data: updateData,
    });

    // Log the bulk update for audit
    console.log(`Bulk update: ${result.count} lines updated`, {
      lineIds,
      updates: updateData,
      reason,
      timestamp: new Date().toISOString(),
    });

    res.json({
      success: true,
      message: `Successfully updated ${result.count} transaction lines`,
      updatedCount: result.count,
    });
  } catch (error: any) {
    console.error("Error performing bulk update:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to perform bulk update",
    });
  }
});

/**
 * GET /api/admin/bulk-editor/entities
 * Get all entities for a company (for entity selector)
 */
router.get("/entities", async (req: Request, res: Response) => {
  try {
    const { companyId } = req.query;

    if (!companyId || typeof companyId !== "string") {
      return res.status(400).json({
        success: false,
        message: 'Missing required parameter "companyId"',
      });
    }

    const entities = await prisma.entity.findMany({
      where: {
        companyId,
        status: "ACTIVE",
      },
      select: {
        id: true,
        entityCode: true,
        entityName: true,
        entityType: true,
      },
      orderBy: { entityName: "asc" },
    });

    res.json({
      success: true,
      entities,
    });
  } catch (error: any) {
    console.error("Error fetching entities:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to fetch entities",
    });
  }
});

/**
 * GET /api/admin/bulk-editor/field-values
 * Get distinct values for a field (for autocomplete/suggestions)
 */
router.get("/field-values", async (req: Request, res: Response) => {
  try {
    const { companyId, field } = req.query;

    if (!companyId || typeof companyId !== "string") {
      return res.status(400).json({
        success: false,
        message: 'Missing required parameter "companyId"',
      });
    }

    if (!field || typeof field !== "string") {
      return res.status(400).json({
        success: false,
        message: 'Missing required parameter "field"',
      });
    }

    // Only allow specific fields
    const allowedFields = ["department", "projectCode", "expenseFunction", "revenueType"];
    if (!allowedFields.includes(field)) {
      return res.status(400).json({
        success: false,
        message: `Field "${field}" is not allowed`,
      });
    }

    const values = await prisma.transactionLine.groupBy({
      by: [field as any],
      where: {
        transaction: { companyId, isArchived: false },
        [field]: { not: null },
      },
      _count: { id: true },
      orderBy: { _count: { id: "desc" } },
      take: 100,
    });

    res.json({
      success: true,
      values: values
        .filter((v: any) => v[field] && v[field] !== "")
        .map((v: any) => ({
          value: v[field],
          count: v._count.id,
        })),
    });
  } catch (error: any) {
    console.error("Error fetching field values:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to fetch field values",
    });
  }
});

export default router;
