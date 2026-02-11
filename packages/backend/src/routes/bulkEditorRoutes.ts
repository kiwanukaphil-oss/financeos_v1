// FILE: packages/backend/src/routes/bulkEditorRoutes.ts
// Bulk Data Editor API Routes - For flexible data querying and bulk updates

import { Router, Request, Response } from "express";
import { PrismaClient } from "@prisma/client";
import * as XLSX from "xlsx";
import multer from "multer";

const router = Router();
const prisma = new PrismaClient();

// Configure multer for file uploads (memory storage for Excel processing)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
  fileFilter: (req, file, cb) => {
    const allowedMimes = [
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "application/vnd.ms-excel",
    ];
    if (allowedMimes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Only Excel files (.xlsx, .xls) are allowed"));
    }
  },
});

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

  // Define enum fields that should only check null (not empty string) for is_blank/is_not_blank
  const enumFields = ['expenseFunction', 'cashFlowTag'];

  // Define date fields that need Date conversion instead of Number for comparisons
  const dateFields = ['transactionDate'];

  for (const filter of filters) {
    const { field, operator, value, value2 } = filter;

    // Special handling for description field - search both lineDescription AND transaction.description
    if (field === "description") {
      let condition: any = {};
      switch (operator) {
        case "equals":
          condition.OR = [
            { lineDescription: value },
            { transaction: { description: value } },
          ];
          break;
        case "not_equals":
          condition.AND = [
            { lineDescription: { not: value } },
            { transaction: { description: { not: value } } },
          ];
          break;
        case "contains":
          condition.OR = [
            { lineDescription: { contains: value, mode: "insensitive" } },
            { transaction: { description: { contains: value, mode: "insensitive" } } },
          ];
          break;
        case "not_contains":
          condition.AND = [
            { NOT: { lineDescription: { contains: value, mode: "insensitive" } } },
            { NOT: { transaction: { description: { contains: value, mode: "insensitive" } } } },
          ];
          break;
        case "starts_with":
          condition.OR = [
            { lineDescription: { startsWith: value, mode: "insensitive" } },
            { transaction: { description: { startsWith: value, mode: "insensitive" } } },
          ];
          break;
        case "ends_with":
          condition.OR = [
            { lineDescription: { endsWith: value, mode: "insensitive" } },
            { transaction: { description: { endsWith: value, mode: "insensitive" } } },
          ];
          break;
        case "is_blank":
          condition.AND = [
            { OR: [{ lineDescription: null }, { lineDescription: "" }] },
            { transaction: { OR: [{ description: null }, { description: "" }] } },
          ];
          break;
        case "is_not_blank":
          condition.OR = [
            { AND: [{ lineDescription: { not: null } }, { lineDescription: { not: "" } }] },
            { transaction: { AND: [{ description: { not: null } }, { description: { not: "" } }] } },
          ];
          break;
        default:
          // For other operators, just search lineDescription
          condition.lineDescription = { contains: value, mode: "insensitive" };
      }
      if (Object.keys(condition).length > 0) {
        conditions.push(condition);
      }
      continue;
    }

    // Map field names to database columns
    const fieldMap: Record<string, string> = {
      debit: "debitAmountFunctional",
      credit: "creditAmountFunctional",
      accountCode: "account.accountCode",
      accountName: "account.accountName",
      entityName: "entity.entityName",
      transactionDate: "transaction.transactionDate",
      transactionDescription: "transaction.description",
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

      case "greater_than": {
        const gtVal = dateFields.includes(field) ? String(value) : Number(value);
        if (isNested) {
          condition[parentField!] = { [childField!]: { gt: gtVal } };
        } else {
          condition[dbField] = { gt: gtVal };
        }
        break;
      }

      case "less_than": {
        const ltVal = dateFields.includes(field) ? String(value) : Number(value);
        if (isNested) {
          condition[parentField!] = { [childField!]: { lt: ltVal } };
        } else {
          condition[dbField] = { lt: ltVal };
        }
        break;
      }

      case "greater_or_equal": {
        const gteVal = dateFields.includes(field) ? String(value) : Number(value);
        if (isNested) {
          condition[parentField!] = { [childField!]: { gte: gteVal } };
        } else {
          condition[dbField] = { gte: gteVal };
        }
        break;
      }

      case "less_or_equal": {
        const lteVal = dateFields.includes(field) ? String(value) : Number(value);
        if (isNested) {
          condition[parentField!] = { [childField!]: { lte: lteVal } };
        } else {
          condition[dbField] = { lte: lteVal };
        }
        break;
      }

      case "between": {
        const betweenGte = dateFields.includes(field) ? String(value) : Number(value);
        const betweenLte = dateFields.includes(field) ? String(value2) : Number(value2);
        if (isNested) {
          condition[parentField!] = { [childField!]: { gte: betweenGte, lte: betweenLte } };
        } else {
          condition[dbField] = { gte: betweenGte, lte: betweenLte };
        }
        break;
      }

      case "is_blank":
        // For enum fields, only check null (not empty string)
        if (enumFields.includes(field)) {
          condition[dbField] = null;
        } else {
          condition.OR = [{ [dbField]: null }, { [dbField]: "" }];
        }
        break;

      case "is_not_blank":
        // For enum fields, only check not null (not empty string)
        if (enumFields.includes(field)) {
          condition[dbField] = { not: null };
        } else {
          condition.AND = [{ [dbField]: { not: null } }, { [dbField]: { not: "" } }];
        }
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

    // Debug: Log the filters and where clause
    console.log("Filters received:", JSON.stringify(filters, null, 2));
    console.log("Filter conditions:", JSON.stringify(filterConditions, null, 2));
    console.log("Full where clause:", JSON.stringify(whereClause, null, 2));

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
      cashFlowTag: line.cashFlowTag,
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
 * Bulk update selected transaction lines OR all lines matching a filter
 *
 * Modes:
 * 1. By IDs: { lineIds: [...], updates: [...] }
 * 2. By Filter: { filters: [...], companyId: "...", updates: [...] }
 */
router.put("/transaction-lines/bulk", async (req: Request, res: Response) => {
  try {
    const { lineIds, filters, companyId, updates, reason } = req.body;

    // Validate: need either lineIds OR (filters + companyId)
    const hasLineIds = lineIds && Array.isArray(lineIds) && lineIds.length > 0;
    const hasFilters = filters && Array.isArray(filters) && companyId;

    if (!hasLineIds && !hasFilters) {
      return res.status(400).json({
        success: false,
        message: "Provide either lineIds or filters with companyId",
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
      "cashFlowTag",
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

    let whereClause: any;
    let updateMode: string;

    if (hasLineIds) {
      // Mode 1: Update by specific IDs
      whereClause = { id: { in: lineIds } };
      updateMode = `by IDs (${lineIds.length} specified)`;
    } else {
      // Mode 2: Update by filter
      const filterConditions = buildWhereClause(filters);
      whereClause = {
        transaction: {
          companyId,
          isArchived: false,
        },
        ...filterConditions,
      };
      updateMode = `by filter (${filters.length} conditions)`;
    }

    // Perform bulk update
    const result = await prisma.transactionLine.updateMany({
      where: whereClause,
      data: updateData,
    });

    // Log the bulk update for audit
    console.log(`Bulk update ${updateMode}: ${result.count} lines updated`, {
      mode: hasLineIds ? "by_ids" : "by_filter",
      lineIds: hasLineIds ? lineIds : undefined,
      filters: hasFilters ? filters : undefined,
      companyId: hasFilters ? companyId : undefined,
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
 * GET /api/admin/bulk-editor/export
 * Export filtered transaction lines to Excel
 * Uses same filter logic as transaction-lines query, but returns ALL matching rows
 */
router.get("/export", async (req: Request, res: Response) => {
  try {
    const { companyId, filters: filtersJson } = req.query;

    if (!companyId || typeof companyId !== "string") {
      return res.status(400).json({
        success: false,
        message: 'Missing required parameter "companyId"',
      });
    }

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

    // Build where clause (same as transaction-lines endpoint)
    const filterConditions = buildWhereClause(filters);
    const whereClause = {
      transaction: {
        companyId,
        isArchived: false,
      },
      ...filterConditions,
    };

    // Fetch ALL matching transaction lines (no pagination)
    const lines = await prisma.transactionLine.findMany({
      where: whereClause,
      include: {
        account: {
          select: {
            accountCode: true,
            accountName: true,
          },
        },
        entity: {
          select: {
            id: true,
            entityCode: true,
            entityName: true,
          },
        },
        transaction: {
          select: {
            transactionDate: true,
            referenceNumber: true,
            description: true,
            status: true,
            period: true,
          },
        },
      },
      orderBy: {
        transaction: { transactionDate: "desc" },
      },
    });

    // Get all entities for the entity mapping sheet
    const allEntities = await prisma.entity.findMany({
      where: { companyId, status: "ACTIVE" },
      select: { id: true, entityCode: true, entityName: true, entityType: true },
      orderBy: { entityName: "asc" },
    });

    // Transform data for Excel
    const excelData = lines.map((line) => ({
      // ID column (for matching on import) - first column
      "Line ID": line.id,
      // Reference columns (read-only)
      "Date": line.transaction.transactionDate || "", // Already ISO string YYYY-MM-DD
      "Reference": line.transaction.referenceNumber || "",
      "Account Code": line.account?.accountCode || "",
      "Account Name": line.account?.accountName || "",
      "Transaction Description": line.transaction.description || "",
      "Debit": line.debitAmountFunctional ? Number(line.debitAmountFunctional) : 0,
      "Credit": line.creditAmountFunctional ? Number(line.creditAmountFunctional) : 0,
      "Status": line.transaction.status || "",
      "Period": line.transaction.period || "",
      // Editable columns
      "Line Description": line.lineDescription || "",
      "Entity ID": line.entityId || "",
      "Entity Name": line.entity?.entityName || "",
      "Department": line.department || "",
      "Project Code": line.projectCode || "",
      "Expense Function": line.expenseFunction || "",
      "Revenue Type": line.revenueType || "",
      "Cash Flow Tag": line.cashFlowTag || "",
    }));

    // Create workbook
    const workbook = XLSX.utils.book_new();

    // Main data sheet
    const dataSheet = XLSX.utils.json_to_sheet(excelData);

    // Set column widths
    dataSheet["!cols"] = [
      { wch: 28 }, // Line ID
      { wch: 12 }, // Date
      { wch: 15 }, // Reference
      { wch: 12 }, // Account Code
      { wch: 30 }, // Account Name
      { wch: 40 }, // Transaction Description
      { wch: 15 }, // Debit
      { wch: 15 }, // Credit
      { wch: 12 }, // Status
      { wch: 10 }, // Period
      { wch: 40 }, // Line Description (editable)
      { wch: 28 }, // Entity ID (editable)
      { wch: 30 }, // Entity Name (reference)
      { wch: 15 }, // Department (editable)
      { wch: 15 }, // Project Code (editable)
      { wch: 18 }, // Expense Function (editable)
      { wch: 15 }, // Revenue Type (editable)
      { wch: 18 }, // Cash Flow Tag (editable)
    ];

    XLSX.utils.book_append_sheet(workbook, dataSheet, "Transaction Lines");

    // Entity reference sheet (for looking up Entity IDs)
    const entityData = allEntities.map((e) => ({
      "Entity ID": e.id,
      "Entity Code": e.entityCode,
      "Entity Name": e.entityName,
      "Entity Type": e.entityType,
    }));
    const entitySheet = XLSX.utils.json_to_sheet(entityData);
    entitySheet["!cols"] = [
      { wch: 28 }, // Entity ID
      { wch: 15 }, // Entity Code
      { wch: 30 }, // Entity Name
      { wch: 15 }, // Entity Type
    ];
    XLSX.utils.book_append_sheet(workbook, entitySheet, "Entities Reference");

    // Instructions sheet
    const instructions = [
      { "Instructions": "BULK DATA EDITOR - EXPORT/IMPORT INSTRUCTIONS" },
      { "Instructions": "" },
      { "Instructions": "EDITABLE COLUMNS (you can modify these):" },
      { "Instructions": "  - Line Description" },
      { "Instructions": "  - Entity ID (use IDs from 'Entities Reference' sheet)" },
      { "Instructions": "  - Department" },
      { "Instructions": "  - Project Code" },
      { "Instructions": "  - Expense Function" },
      { "Instructions": "  - Revenue Type" },
      { "Instructions": "  - Cash Flow Tag (INTEREST_PAID, LOAN_DRAWDOWN, LOAN_REPAYMENT, PPE_PURCHASE, etc.)" },
      { "Instructions": "" },
      { "Instructions": "READ-ONLY COLUMNS (for reference only, changes ignored):" },
      { "Instructions": "  - Line ID (DO NOT MODIFY - used for matching)" },
      { "Instructions": "  - Date, Reference, Account Code, Account Name" },
      { "Instructions": "  - Transaction Description, Debit, Credit, Status, Period" },
      { "Instructions": "  - Entity Name (auto-populated from Entity ID)" },
      { "Instructions": "" },
      { "Instructions": "TO CLEAR A FIELD: Delete the cell content (leave empty)" },
      { "Instructions": "TO SET ENTITY: Copy Entity ID from 'Entities Reference' sheet" },
      { "Instructions": "" },
      { "Instructions": "IMPORT PROCESS:" },
      { "Instructions": "1. Make your changes to editable columns" },
      { "Instructions": "2. Save the file" },
      { "Instructions": "3. Go to Bulk Data Editor and click 'Import Excel'" },
      { "Instructions": "4. Review the changes preview" },
      { "Instructions": "5. Click 'Apply Changes' to update the database" },
    ];
    const instructionsSheet = XLSX.utils.json_to_sheet(instructions);
    instructionsSheet["!cols"] = [{ wch: 70 }];
    XLSX.utils.book_append_sheet(workbook, instructionsSheet, "Instructions");

    // Generate buffer
    const excelBuffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });

    // Set response headers for file download
    const timestamp = new Date().toISOString().split("T")[0];
    const filename = `bulk-editor-export-${timestamp}.xlsx`;

    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("Content-Length", excelBuffer.length);

    res.send(excelBuffer);

    console.log(`Exported ${lines.length} transaction lines to Excel for company ${companyId}`);
  } catch (error: any) {
    console.error("Error exporting to Excel:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to export data",
    });
  }
});

/**
 * POST /api/admin/bulk-editor/import/preview
 * Parse uploaded Excel and return preview of changes (without applying them)
 */
router.post("/import/preview", upload.single("file"), async (req: Request, res: Response) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "No file uploaded",
      });
    }

    const { companyId } = req.body;
    if (!companyId) {
      return res.status(400).json({
        success: false,
        message: "Missing companyId",
      });
    }

    // Parse Excel file
    const workbook = XLSX.read(req.file.buffer, { type: "buffer" });

    // Validate workbook has at least one sheet
    if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Excel file has no sheets. Please upload a valid Excel file.",
      });
    }

    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    const data = XLSX.utils.sheet_to_json(sheet) as any[];

    if (data.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Excel file is empty",
      });
    }

    // Validate that Line ID column exists
    if (!data[0]["Line ID"]) {
      return res.status(400).json({
        success: false,
        message: "Excel file must have 'Line ID' column. Please use a file exported from Bulk Data Editor.",
      });
    }

    // Get line IDs from Excel
    const lineIds = data.map((row) => row["Line ID"]).filter(Boolean);

    // Fetch current data from database
    const currentLines = await prisma.transactionLine.findMany({
      where: {
        id: { in: lineIds },
        transaction: { companyId, isArchived: false },
      },
      include: {
        entity: { select: { entityName: true } },
        transaction: { select: { referenceNumber: true } },
      },
    });

    // Create lookup map
    const currentLinesMap = new Map(currentLines.map((line) => [line.id, line]));

    // Compare and find changes
    const changes: any[] = [];
    const errors: string[] = [];
    let unchangedCount = 0;

    for (const row of data) {
      const lineId = row["Line ID"];
      if (!lineId) continue;

      const currentLine = currentLinesMap.get(lineId);
      if (!currentLine) {
        errors.push(`Line ID "${lineId}" not found in database (row may have been deleted or belongs to different company)`);
        continue;
      }

      // Check each editable field for changes
      const rowChanges: any = {
        lineId,
        reference: currentLine.transaction.referenceNumber,
        fields: [],
      };

      // Line Description
      const newLineDesc = row["Line Description"] ?? "";
      const oldLineDesc = currentLine.lineDescription ?? "";
      if (newLineDesc !== oldLineDesc) {
        rowChanges.fields.push({
          field: "lineDescription",
          label: "Line Description",
          oldValue: oldLineDesc || "(empty)",
          newValue: newLineDesc || "(empty)",
        });
      }

      // Entity ID
      const newEntityId = row["Entity ID"] ?? "";
      const oldEntityId = currentLine.entityId ?? "";
      if (newEntityId !== oldEntityId) {
        rowChanges.fields.push({
          field: "entityId",
          label: "Entity",
          oldValue: currentLine.entity?.entityName || oldEntityId || "(empty)",
          newValue: newEntityId || "(empty)",
        });
      }

      // Department
      const newDept = row["Department"] ?? "";
      const oldDept = currentLine.department ?? "";
      if (newDept !== oldDept) {
        rowChanges.fields.push({
          field: "department",
          label: "Department",
          oldValue: oldDept || "(empty)",
          newValue: newDept || "(empty)",
        });
      }

      // Project Code
      const newProject = row["Project Code"] ?? "";
      const oldProject = currentLine.projectCode ?? "";
      if (newProject !== oldProject) {
        rowChanges.fields.push({
          field: "projectCode",
          label: "Project Code",
          oldValue: oldProject || "(empty)",
          newValue: newProject || "(empty)",
        });
      }

      // Expense Function
      const newExpFunc = row["Expense Function"] ?? "";
      const oldExpFunc = currentLine.expenseFunction ?? "";
      if (newExpFunc !== oldExpFunc) {
        rowChanges.fields.push({
          field: "expenseFunction",
          label: "Expense Function",
          oldValue: oldExpFunc || "(empty)",
          newValue: newExpFunc || "(empty)",
        });
      }

      // Revenue Type
      const newRevType = row["Revenue Type"] ?? "";
      const oldRevType = currentLine.revenueType ?? "";
      if (newRevType !== oldRevType) {
        rowChanges.fields.push({
          field: "revenueType",
          label: "Revenue Type",
          oldValue: oldRevType || "(empty)",
          newValue: newRevType || "(empty)",
        });
      }

      // Cash Flow Tag
      const newCashFlowTag = row["Cash Flow Tag"] ?? "";
      const oldCashFlowTag = currentLine.cashFlowTag ?? "";
      if (newCashFlowTag !== oldCashFlowTag) {
        rowChanges.fields.push({
          field: "cashFlowTag",
          label: "Cash Flow Tag",
          oldValue: oldCashFlowTag || "(empty)",
          newValue: newCashFlowTag || "(empty)",
        });
      }

      if (rowChanges.fields.length > 0) {
        changes.push(rowChanges);
      } else {
        unchangedCount++;
      }
    }

    res.json({
      success: true,
      preview: {
        totalRows: data.length,
        changesCount: changes.length,
        unchangedCount,
        errorsCount: errors.length,
        changes,
        errors,
      },
    });
  } catch (error: any) {
    console.error("Error parsing import file:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to parse import file",
    });
  }
});

/**
 * POST /api/admin/bulk-editor/import/apply
 * Apply changes from uploaded Excel file
 */
router.post("/import/apply", upload.single("file"), async (req: Request, res: Response) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "No file uploaded",
      });
    }

    const { companyId } = req.body;
    if (!companyId) {
      return res.status(400).json({
        success: false,
        message: "Missing companyId",
      });
    }

    // Parse Excel file
    const workbook = XLSX.read(req.file.buffer, { type: "buffer" });

    // Validate workbook has at least one sheet
    if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Excel file has no sheets. Please upload a valid Excel file.",
      });
    }

    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    const data = XLSX.utils.sheet_to_json(sheet) as any[];

    if (data.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Excel file is empty",
      });
    }

    // Get line IDs from Excel
    const lineIds = data.map((row) => row["Line ID"]).filter(Boolean);

    // Fetch current data from database to compare
    const currentLines = await prisma.transactionLine.findMany({
      where: {
        id: { in: lineIds },
        transaction: { companyId, isArchived: false },
      },
    });

    const currentLinesMap = new Map(currentLines.map((line) => [line.id, line]));

    // Process updates
    let updatedCount = 0;
    let skippedCount = 0;
    const updatePromises: Promise<any>[] = [];

    for (const row of data) {
      const lineId = row["Line ID"];
      if (!lineId) continue;

      const currentLine = currentLinesMap.get(lineId);
      if (!currentLine) {
        skippedCount++;
        continue;
      }

      // Build update object only for changed fields
      const updateData: any = {};

      const newLineDesc = row["Line Description"] ?? "";
      if (newLineDesc !== (currentLine.lineDescription ?? "")) {
        updateData.lineDescription = newLineDesc || null;
      }

      const newEntityId = row["Entity ID"] ?? "";
      if (newEntityId !== (currentLine.entityId ?? "")) {
        updateData.entityId = newEntityId || null;
      }

      const newDept = row["Department"] ?? "";
      if (newDept !== (currentLine.department ?? "")) {
        updateData.department = newDept || null;
      }

      const newProject = row["Project Code"] ?? "";
      if (newProject !== (currentLine.projectCode ?? "")) {
        updateData.projectCode = newProject || null;
      }

      const newExpFunc = row["Expense Function"] ?? "";
      if (newExpFunc !== (currentLine.expenseFunction ?? "")) {
        updateData.expenseFunction = newExpFunc || null;
      }

      const newRevType = row["Revenue Type"] ?? "";
      if (newRevType !== (currentLine.revenueType ?? "")) {
        updateData.revenueType = newRevType || null;
      }

      const newCashFlowTag = row["Cash Flow Tag"] ?? "";
      if (newCashFlowTag !== (currentLine.cashFlowTag ?? "")) {
        updateData.cashFlowTag = newCashFlowTag || null;
      }

      // Only update if there are changes
      if (Object.keys(updateData).length > 0) {
        updatePromises.push(
          prisma.transactionLine.update({
            where: { id: lineId },
            data: updateData,
          })
        );
        updatedCount++;
      }
    }

    // Execute all updates
    await Promise.all(updatePromises);

    console.log(`Import applied: ${updatedCount} lines updated, ${skippedCount} skipped for company ${companyId}`);

    res.json({
      success: true,
      message: `Successfully updated ${updatedCount} transaction lines`,
      updatedCount,
      skippedCount,
    });
  } catch (error: any) {
    console.error("Error applying import:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to apply import",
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
    const allowedFields = ["department", "projectCode", "expenseFunction", "revenueType", "cashFlowTag"];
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
