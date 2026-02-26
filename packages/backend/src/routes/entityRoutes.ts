/**
 * Entity Routes
 *
 * Responsible for: CRUD operations for Vendors, Customers, and Counterparties, including contacts, aliases, mapping rules, and Excel import
 * NOT responsible for: Transaction processing or GL posting (delegated to GL and journal entry modules)
 *
 * Key functions:
 *   - GET /: List entities with filtering, pagination, and search
 *   - POST /: Create a new entity (vendor, customer, or counterparty)
 *   - PUT /:entityId: Update an existing entity's details
 *   - POST /import/preview: Preview an Excel file for bulk entity import
 *   - POST /match: Match transaction descriptions to entities using mapping rules
 *
 * Dependencies: config/database, middleware/validate, middleware/errorHandler, validation/entitySchemas, utils/logger
 *
 * Notes: Supports Excel (.xlsx/.xls) file uploads for bulk import. Stats endpoint must be defined before /:entityId to avoid route conflicts.
 */

import express from "express";
import prisma from "../config/database";
import * as XLSX from "xlsx";
import multer from "multer";
import { validateBody } from "../middleware/validate";
import { asyncHandler } from "../middleware/errorHandler";
import { loggers } from "../utils/logger";
import {
  createEntitySchema,
  updateEntitySchema,
  createEntityContactSchema,
  createEntityAliasSchema,
  createMappingRuleSchema,
} from "../validation/entitySchemas";

const router = express.Router();
const log = loggers.service;

// Configure multer for file uploads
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

// Log all incoming requests
router.use((req, res, next) => {
  log.debug({ method: req.method, url: req.originalUrl }, "Entity route request");
  next();
});

// ===================================================================
// ENTITY CRUD OPERATIONS
// ===================================================================

// ===================================================================
// ENTITY STATISTICS (MUST be before /:entityId to avoid route conflict)
// ===================================================================

// Get entity statistics for a company
router.get("/stats", asyncHandler(async (req, res) => {
  const { companyId } = req.query;

  if (!companyId) {
    return res.status(400).json({ success: false, error: "companyId is required" });
  }

  const [
    totalEntities,
    byType,
    byStatus,
    withTransactions,
    recentlyCreated,
  ] = await Promise.all([
    // Total count
    prisma.entity.count({
      where: { companyId: companyId as string },
    }),

    // Count by type
    prisma.entity.groupBy({
      by: ["entityType"],
      where: { companyId: companyId as string, isActive: true },
      _count: { id: true },
    }),

    // Count by status
    prisma.entity.groupBy({
      by: ["status"],
      where: { companyId: companyId as string },
      _count: { id: true },
    }),

    // Entities with transactions
    prisma.entity.count({
      where: {
        companyId: companyId as string,
        transactionLines: { some: {} },
      },
    }),

    // Recently created (last 30 days)
    prisma.entity.count({
      where: {
        companyId: companyId as string,
        createdAt: {
          gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
        },
      },
    }),
  ]);

  res.json({
    success: true,
    stats: {
      totalEntities,
      byType: byType.reduce((acc, item) => {
        acc[item.entityType] = item._count.id;
        return acc;
      }, {} as Record<string, number>),
      byStatus: byStatus.reduce((acc, item) => {
        acc[item.status] = item._count.id;
        return acc;
      }, {} as Record<string, number>),
      withTransactions,
      recentlyCreated,
    },
  });
}));

// ===================================================================
// ENTITY CRUD OPERATIONS
// ===================================================================

// GET all entities for a company
router.get("/", asyncHandler(async (req, res) => {
  const { companyId, entityType, status, search, includeInactive } = req.query;

  if (!companyId) {
    return res.status(400).json({ success: false, error: "companyId is required" });
  }

  const whereClause: any = {
    companyId: companyId as string,
  };

  // Filter by entity type
  if (entityType && entityType !== "all") {
    whereClause.entityType = entityType as string;
  }

  // Filter by status
  if (status && status !== "all") {
    whereClause.status = status as string;
  }

  // Filter inactive unless requested
  if (includeInactive !== "true") {
    whereClause.isActive = true;
  }

  // Search by name or code
  if (search) {
    whereClause.OR = [
      { entityName: { contains: search as string, mode: "insensitive" } },
      { entityCode: { contains: search as string, mode: "insensitive" } },
    ];
  }

  const entities = await prisma.entity.findMany({
    where: whereClause,
    include: {
      defaultAccount: {
        select: {
          id: true,
          accountCode: true,
          accountName: true,
        },
      },
      relatedCompany: {
        select: {
          id: true,
          name: true,
        },
      },
      _count: {
        select: {
          transactionLines: true,
          contacts: true,
          aliases: true,
        },
      },
    },
    orderBy: [{ entityType: "asc" }, { entityName: "asc" }],
  });

  res.json({
    success: true,
    entities,
    count: entities.length,
  });
}));

// GET single entity by ID
router.get("/:entityId", asyncHandler(async (req, res) => {
  const { entityId } = req.params;

  const entity = await prisma.entity.findUnique({
    where: { id: entityId },
    include: {
      company: {
        select: { id: true, name: true },
      },
      defaultAccount: {
        select: { id: true, accountCode: true, accountName: true },
      },
      relatedCompany: {
        select: { id: true, name: true },
      },
      contacts: {
        orderBy: [{ isPrimary: "desc" }, { contactName: "asc" }],
      },
      aliases: {
        orderBy: { createdAt: "desc" },
      },
      mappingRules: {
        where: { isActive: true },
        orderBy: { priority: "desc" },
      },
      _count: {
        select: { transactionLines: true },
      },
    },
  });

  if (!entity) {
    return res.status(404).json({ success: false, error: "Entity not found" });
  }

  res.json({ success: true, entity });
}));

// CREATE new entity
router.post("/", validateBody(createEntitySchema), asyncHandler(async (req, res) => {
  const {
    companyId,
    entityCode,
    entityName,
    entityType,
    category,
    status,
    contactName,
    email,
    phone,
    website,
    addressLine1,
    addressLine2,
    city,
    state,
    postalCode,
    country,
    taxId,
    currency,
    paymentTerms,
    creditLimit,
    bankName,
    bankAccountNumber,
    bankRoutingNumber,
    bankSwiftCode,
    relatedCompanyId,
    defaultAccountId,
    notes,
    createdBy,
  } = req.body;

  // Check for duplicate entity code in same company
  const existing = await prisma.entity.findUnique({
    where: {
      companyId_entityCode: {
        companyId,
        entityCode,
      },
    },
  });

  if (existing) {
    return res.status(400).json({
      success: false,
      error: `Entity code "${entityCode}" already exists for this company`,
    });
  }

  const entity = await prisma.entity.create({
    data: {
      companyId,
      entityCode,
      entityName,
      entityType,
      category,
      status,
      contactName,
      email,
      phone,
      website,
      addressLine1,
      addressLine2,
      city,
      state,
      postalCode,
      country,
      taxId,
      currency,
      paymentTerms,
      creditLimit: creditLimit ? parseFloat(creditLimit) : null,
      bankName,
      bankAccountNumber,
      bankRoutingNumber,
      bankSwiftCode,
      relatedCompanyId: entityType === "INTERCOMPANY" ? relatedCompanyId : null,
      defaultAccountId,
      notes,
      createdBy,
      isActive: true,
    },
    include: {
      defaultAccount: {
        select: { id: true, accountCode: true, accountName: true },
      },
      relatedCompany: {
        select: { id: true, name: true },
      },
    },
  });

  res.status(201).json({
    success: true,
    message: "Entity created successfully",
    entity,
  });
}));

// UPDATE entity
router.put("/:entityId", asyncHandler(async (req, res) => {
  const { entityId } = req.params;
  const updateData = req.body;

  // Remove fields that shouldn't be updated directly
  delete updateData.id;
  delete updateData.companyId;
  delete updateData.createdAt;

  // Handle creditLimit conversion
  if (updateData.creditLimit !== undefined) {
    updateData.creditLimit = updateData.creditLimit
      ? parseFloat(updateData.creditLimit)
      : null;
  }

  // Handle defaultAccountId - convert empty string to null for foreign key
  if (updateData.defaultAccountId !== undefined) {
    updateData.defaultAccountId = updateData.defaultAccountId || null;
  }

  // Handle relatedCompanyId - convert empty string to null for foreign key
  if (updateData.relatedCompanyId !== undefined) {
    updateData.relatedCompanyId = updateData.relatedCompanyId || null;
  }

  // Clear relatedCompanyId if not INTERCOMPANY type
  if (updateData.entityType && updateData.entityType !== "INTERCOMPANY") {
    updateData.relatedCompanyId = null;
  }

  const entity = await prisma.entity.update({
    where: { id: entityId },
    data: updateData,
    include: {
      defaultAccount: {
        select: { id: true, accountCode: true, accountName: true },
      },
      relatedCompany: {
        select: { id: true, name: true },
      },
    },
  });

  res.json({
    success: true,
    message: "Entity updated successfully",
    entity,
  });
}));

// DELETE entity (soft delete by setting isActive = false)
router.delete("/:entityId", asyncHandler(async (req, res) => {
  const { entityId } = req.params;
  const { permanent } = req.query;

  // Check if entity has transaction lines
  const entity = await prisma.entity.findUnique({
    where: { id: entityId },
    include: {
      _count: {
        select: { transactionLines: true },
      },
    },
  });

  if (!entity) {
    return res.status(404).json({ success: false, error: "Entity not found" });
  }

  // If entity has transactions, only allow soft delete
  if (entity._count.transactionLines > 0 && permanent === "true") {
    return res.status(400).json({
      success: false,
      error: "Cannot permanently delete entity with associated transactions. Use soft delete instead.",
    });
  }

  if (permanent === "true") {
    // Permanent delete - also deletes contacts, aliases, and mapping rules due to cascade
    await prisma.entity.delete({
      where: { id: entityId },
    });

    res.json({
      success: true,
      message: "Entity permanently deleted",
    });
  } else {
    // Soft delete
    await prisma.entity.update({
      where: { id: entityId },
      data: {
        isActive: false,
        status: "INACTIVE",
      },
    });

    res.json({
      success: true,
      message: "Entity deactivated",
    });
  }
}));

// ===================================================================
// ENTITY CONTACTS
// ===================================================================

// GET contacts for an entity
router.get("/:entityId/contacts", asyncHandler(async (req, res) => {
  const { entityId } = req.params;

  const contacts = await prisma.entityContact.findMany({
    where: { entityId },
    orderBy: [{ isPrimary: "desc" }, { contactName: "asc" }],
  });

  res.json({ success: true, contacts });
}));

// ADD contact to entity
router.post("/:entityId/contacts", validateBody(createEntityContactSchema), asyncHandler(async (req, res) => {
  const { entityId } = req.params;
  const { contactName, title, email, phone, isPrimary, department, notes } =
    req.body;

  // If setting as primary, unset other primary contacts
  if (isPrimary) {
    await prisma.entityContact.updateMany({
      where: { entityId, isPrimary: true },
      data: { isPrimary: false },
    });
  }

  const contact = await prisma.entityContact.create({
    data: {
      entityId,
      contactName,
      title,
      email,
      phone,
      isPrimary: isPrimary || false,
      department,
      notes,
    },
  });

  res.status(201).json({
    success: true,
    message: "Contact added successfully",
    contact,
  });
}));

// UPDATE contact
router.put("/:entityId/contacts/:contactId", asyncHandler(async (req, res) => {
  const { entityId, contactId } = req.params;
  const updateData = req.body;

  delete updateData.id;
  delete updateData.entityId;
  delete updateData.createdAt;

  // If setting as primary, unset other primary contacts
  if (updateData.isPrimary) {
    await prisma.entityContact.updateMany({
      where: { entityId, isPrimary: true, id: { not: contactId } },
      data: { isPrimary: false },
    });
  }

  const contact = await prisma.entityContact.update({
    where: { id: contactId },
    data: updateData,
  });

  res.json({
    success: true,
    message: "Contact updated successfully",
    contact,
  });
}));

// DELETE contact
router.delete("/:entityId/contacts/:contactId", asyncHandler(async (req, res) => {
  const { contactId } = req.params;

  await prisma.entityContact.delete({
    where: { id: contactId },
  });

  res.json({
    success: true,
    message: "Contact deleted successfully",
  });
}));

// ===================================================================
// ENTITY ALIASES (for GL Upload matching)
// ===================================================================

// GET aliases for an entity
router.get("/:entityId/aliases", asyncHandler(async (req, res) => {
  const { entityId } = req.params;

  const aliases = await prisma.entityAlias.findMany({
    where: { entityId },
    orderBy: [{ aliasType: "asc" }, { createdAt: "desc" }],
  });

  res.json({ success: true, aliases });
}));

// ADD alias to entity
router.post("/:entityId/aliases", validateBody(createEntityAliasSchema), asyncHandler(async (req, res) => {
  const { entityId } = req.params;
  const { aliasType, aliasValue, source } = req.body;

  const alias = await prisma.entityAlias.create({
    data: {
      entityId,
      aliasType,
      aliasValue,
      source: source || "MANUAL",
    },
  });

  res.status(201).json({
    success: true,
    message: "Alias added successfully",
    alias,
  });
}));

// DELETE alias
router.delete("/:entityId/aliases/:aliasId", asyncHandler(async (req, res) => {
  const { aliasId } = req.params;

  await prisma.entityAlias.delete({
    where: { id: aliasId },
  });

  res.json({
    success: true,
    message: "Alias deleted successfully",
  });
}));

// ===================================================================
// ENTITY MAPPING RULES (for automatic entity assignment)
// ===================================================================

// GET mapping rules for a company
router.get("/mapping-rules", asyncHandler(async (req, res) => {
  const { companyId, entityId, includeInactive } = req.query;

  if (!companyId) {
    return res.status(400).json({ success: false, error: "companyId is required" });
  }

  const whereClause: any = {
    companyId: companyId as string,
  };

  if (entityId) {
    whereClause.entityId = entityId as string;
  }

  if (includeInactive !== "true") {
    whereClause.isActive = true;
  }

  const rules = await prisma.entityMappingRule.findMany({
    where: whereClause,
    include: {
      entity: {
        select: {
          id: true,
          entityCode: true,
          entityName: true,
          entityType: true,
        },
      },
    },
    orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
  });

  res.json({ success: true, rules });
}));

// CREATE mapping rule
router.post("/mapping-rules", validateBody(createMappingRuleSchema), asyncHandler(async (req, res) => {
  const {
    companyId,
    entityId,
    descriptionPattern,
    referencePattern,
    accountCodePattern,
    amountMin,
    amountMax,
    priority,
    createdBy,
  } = req.body;

  const rule = await prisma.entityMappingRule.create({
    data: {
      companyId,
      entityId,
      descriptionPattern,
      referencePattern,
      accountCodePattern,
      amountMin: amountMin ? parseFloat(amountMin) : null,
      amountMax: amountMax ? parseFloat(amountMax) : null,
      priority,
      isActive: true,
      createdBy,
    },
    include: {
      entity: {
        select: {
          id: true,
          entityCode: true,
          entityName: true,
          entityType: true,
        },
      },
    },
  });

  res.status(201).json({
    success: true,
    message: "Mapping rule created successfully",
    rule,
  });
}));

// UPDATE mapping rule
router.put("/mapping-rules/:ruleId", asyncHandler(async (req, res) => {
  const { ruleId } = req.params;
  const updateData = req.body;

  delete updateData.id;
  delete updateData.companyId;
  delete updateData.createdAt;
  delete updateData.hitCount;
  delete updateData.lastHitAt;

  // Handle decimal conversions
  if (updateData.amountMin !== undefined) {
    updateData.amountMin = updateData.amountMin
      ? parseFloat(updateData.amountMin)
      : null;
  }
  if (updateData.amountMax !== undefined) {
    updateData.amountMax = updateData.amountMax
      ? parseFloat(updateData.amountMax)
      : null;
  }

  const rule = await prisma.entityMappingRule.update({
    where: { id: ruleId },
    data: updateData,
    include: {
      entity: {
        select: {
          id: true,
          entityCode: true,
          entityName: true,
          entityType: true,
        },
      },
    },
  });

  res.json({
    success: true,
    message: "Mapping rule updated successfully",
    rule,
  });
}));

// DELETE mapping rule
router.delete("/mapping-rules/:ruleId", asyncHandler(async (req, res) => {
  const { ruleId } = req.params;

  await prisma.entityMappingRule.delete({
    where: { id: ruleId },
  });

  res.json({
    success: true,
    message: "Mapping rule deleted successfully",
  });
}));

// ===================================================================
// ENTITY MATCHING (for GL Upload integration)
// ===================================================================

// Match a description/reference to an entity using mapping rules
router.post("/match", asyncHandler(async (req, res) => {
  const { companyId, description, reference, accountCode, amount } = req.body;

  if (!companyId) {
    return res.status(400).json({ success: false, error: "companyId is required" });
  }

  // Get active mapping rules for this company, ordered by priority
  const rules = await prisma.entityMappingRule.findMany({
    where: {
      companyId,
      isActive: true,
    },
    include: {
      entity: {
        select: {
          id: true,
          entityCode: true,
          entityName: true,
          entityType: true,
        },
      },
    },
    orderBy: { priority: "desc" },
  });

  // Try to match against rules
  for (const rule of rules) {
    let matched = false;

    // Check description pattern
    if (rule.descriptionPattern && description) {
      try {
        const regex = new RegExp(rule.descriptionPattern, "i");
        if (regex.test(description)) {
          matched = true;
        }
      } catch {
        // If pattern is not a valid regex, try contains match
        if (
          description
            .toLowerCase()
            .includes(rule.descriptionPattern.toLowerCase())
        ) {
          matched = true;
        }
      }
    }

    // Check reference pattern
    if (rule.referencePattern && reference) {
      try {
        const regex = new RegExp(rule.referencePattern, "i");
        if (regex.test(reference)) {
          matched = true;
        }
      } catch {
        if (
          reference
            .toLowerCase()
            .includes(rule.referencePattern.toLowerCase())
        ) {
          matched = true;
        }
      }
    }

    // Check account code pattern
    if (rule.accountCodePattern && accountCode) {
      try {
        const regex = new RegExp(rule.accountCodePattern, "i");
        if (regex.test(accountCode)) {
          matched = true;
        }
      } catch {
        if (
          accountCode
            .toLowerCase()
            .includes(rule.accountCodePattern.toLowerCase())
        ) {
          matched = true;
        }
      }
    }

    // Check amount range
    if (matched && amount !== undefined) {
      const numAmount = parseFloat(amount);
      if (rule.amountMin !== null && numAmount < Number(rule.amountMin)) {
        matched = false;
      }
      if (rule.amountMax !== null && numAmount > Number(rule.amountMax)) {
        matched = false;
      }
    }

    // If matched, update hit count and return
    if (matched) {
      await prisma.entityMappingRule.update({
        where: { id: rule.id },
        data: {
          hitCount: { increment: 1 },
          lastHitAt: new Date(),
        },
      });

      return res.json({
        success: true,
        matched: true,
        entity: rule.entity,
        rule: {
          id: rule.id,
          priority: rule.priority,
        },
      });
    }
  }

  // No match found - try alias matching
  const searchTerms = [description, reference].filter(Boolean);

  if (searchTerms.length > 0) {
    for (const term of searchTerms) {
      const aliasMatch = await prisma.entityAlias.findFirst({
        where: {
          aliasValue: {
            equals: term,
            mode: "insensitive",
          },
          entity: {
            companyId,
            isActive: true,
          },
        },
        include: {
          entity: {
            select: {
              id: true,
              entityCode: true,
              entityName: true,
              entityType: true,
            },
          },
        },
      });

      if (aliasMatch) {
        return res.json({
          success: true,
          matched: true,
          entity: aliasMatch.entity,
          matchedVia: "alias",
          alias: {
            type: aliasMatch.aliasType,
            value: aliasMatch.aliasValue,
          },
        });
      }
    }
  }

  res.json({
    success: true,
    matched: false,
    entity: null,
  });
}));

// ===================================================================
// EXCEL IMPORT/EXPORT
// ===================================================================

// Valid entity types for validation
const VALID_ENTITY_TYPES = [
  "VENDOR",
  "CUSTOMER",
  "EMPLOYEE",
  "INTERCOMPANY",
  "GOVERNMENT",
  "FINANCIAL",
  "OTHER",
];

const VALID_STATUSES = ["ACTIVE", "INACTIVE", "BLOCKED", "PENDING"];

// GET template for entity import
router.get("/import/template", asyncHandler(async (req, res) => {
  // Create sample data
  const sampleData = [
    {
      "Entity Code*": "VEND-001",
      "Entity Name*": "Acme Corporation",
      "Entity Type*": "VENDOR",
      "Status": "ACTIVE",
      "Category": "Supplier",
      "Contact Name": "John Smith",
      "Email": "john@acme.com",
      "Phone": "+1-555-123-4567",
      "Website": "https://acme.com",
      "Address Line 1": "123 Main Street",
      "Address Line 2": "Suite 100",
      "City": "New York",
      "State": "NY",
      "Postal Code": "10001",
      "Country": "USA",
      "Tax ID": "12-3456789",
      "Currency": "USD",
      "Payment Terms": "Net 30",
      "Credit Limit": 50000,
      "Bank Name": "First National Bank",
      "Bank Account Number": "1234567890",
      "Bank Routing Number": "021000021",
      "Bank SWIFT Code": "FNBKUS33",
      "Notes": "Preferred vendor for office supplies",
    },
    {
      "Entity Code*": "CUST-001",
      "Entity Name*": "Smith Industries",
      "Entity Type*": "CUSTOMER",
      "Status": "ACTIVE",
      "Category": "Enterprise",
      "Contact Name": "Jane Doe",
      "Email": "jane@smithind.com",
      "Phone": "+1-555-987-6543",
      "Website": "",
      "Address Line 1": "456 Oak Avenue",
      "Address Line 2": "",
      "City": "Los Angeles",
      "State": "CA",
      "Postal Code": "90001",
      "Country": "USA",
      "Tax ID": "",
      "Currency": "USD",
      "Payment Terms": "Net 15",
      "Credit Limit": 100000,
      "Bank Name": "",
      "Bank Account Number": "",
      "Bank Routing Number": "",
      "Bank SWIFT Code": "",
      "Notes": "",
    },
  ];

  // Create workbook
  const workbook = XLSX.utils.book_new();

  // Main data sheet
  const dataSheet = XLSX.utils.json_to_sheet(sampleData);
  dataSheet["!cols"] = [
    { wch: 15 }, // Entity Code
    { wch: 25 }, // Entity Name
    { wch: 15 }, // Entity Type
    { wch: 10 }, // Status
    { wch: 15 }, // Category
    { wch: 20 }, // Contact Name
    { wch: 25 }, // Email
    { wch: 18 }, // Phone
    { wch: 25 }, // Website
    { wch: 25 }, // Address Line 1
    { wch: 20 }, // Address Line 2
    { wch: 15 }, // City
    { wch: 10 }, // State
    { wch: 12 }, // Postal Code
    { wch: 10 }, // Country
    { wch: 15 }, // Tax ID
    { wch: 8 },  // Currency
    { wch: 12 }, // Payment Terms
    { wch: 12 }, // Credit Limit
    { wch: 20 }, // Bank Name
    { wch: 20 }, // Bank Account Number
    { wch: 18 }, // Bank Routing Number
    { wch: 15 }, // Bank SWIFT Code
    { wch: 30 }, // Notes
  ];
  XLSX.utils.book_append_sheet(workbook, dataSheet, "Entities");

  // Instructions sheet
  const instructions = [
    { "Instructions": "ENTITY IMPORT TEMPLATE - INSTRUCTIONS" },
    { "Instructions": "" },
    { "Instructions": "REQUIRED FIELDS (marked with *):" },
    { "Instructions": "  - Entity Code*: Unique identifier for the entity" },
    { "Instructions": "  - Entity Name*: Full name of the entity" },
    { "Instructions": "  - Entity Type*: Must be one of: VENDOR, CUSTOMER, EMPLOYEE, INTERCOMPANY, GOVERNMENT, FINANCIAL, OTHER" },
    { "Instructions": "" },
    { "Instructions": "OPTIONAL FIELDS:" },
    { "Instructions": "  - Status: ACTIVE (default), INACTIVE, BLOCKED, PENDING" },
    { "Instructions": "  - Category: Custom category for grouping" },
    { "Instructions": "  - Contact details: Name, Email, Phone, Website" },
    { "Instructions": "  - Address: Line 1, Line 2, City, State, Postal Code, Country" },
    { "Instructions": "  - Tax ID: Tax identification number" },
    { "Instructions": "  - Currency: 3-letter currency code (e.g., USD, EUR)" },
    { "Instructions": "  - Payment Terms: e.g., Net 30, Net 15" },
    { "Instructions": "  - Credit Limit: Numeric value" },
    { "Instructions": "  - Bank details: Name, Account Number, Routing Number, SWIFT Code" },
    { "Instructions": "  - Notes: Any additional notes" },
    { "Instructions": "" },
    { "Instructions": "IMPORT RULES:" },
    { "Instructions": "  - Entity Codes must be unique within the company" },
    { "Instructions": "  - If an Entity Code already exists, that row will be skipped (no updates)" },
    { "Instructions": "  - Delete the sample rows before adding your data" },
    { "Instructions": "" },
    { "Instructions": "ENTITY TYPES:" },
    { "Instructions": "  - VENDOR: Suppliers and service providers" },
    { "Instructions": "  - CUSTOMER: Clients and buyers" },
    { "Instructions": "  - EMPLOYEE: Staff members" },
    { "Instructions": "  - INTERCOMPANY: Related companies" },
    { "Instructions": "  - GOVERNMENT: Government agencies" },
    { "Instructions": "  - FINANCIAL: Banks and financial institutions" },
    { "Instructions": "  - OTHER: Any other entity type" },
  ];
  const instructionsSheet = XLSX.utils.json_to_sheet(instructions);
  instructionsSheet["!cols"] = [{ wch: 80 }];
  XLSX.utils.book_append_sheet(workbook, instructionsSheet, "Instructions");

  // Generate buffer
  const excelBuffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });

  // Set response headers
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", 'attachment; filename="entity-import-template.xlsx"');
  res.setHeader("Content-Length", excelBuffer.length);

  res.send(excelBuffer);
}));

// POST preview entity import
router.post("/import/preview", upload.single("file"), asyncHandler(async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, error: "No file uploaded" });
  }

  const { companyId } = req.body;
  if (!companyId) {
    return res.status(400).json({ success: false, error: "companyId is required" });
  }

  // Parse Excel file
  const workbook = XLSX.read(req.file.buffer, { type: "buffer" });

  // Validate workbook has at least one sheet
  if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
    return res.status(400).json({
      success: false,
      error: "Excel file has no sheets. Please upload a valid Excel file.",
    });
  }

  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  const data = XLSX.utils.sheet_to_json(sheet) as any[];

  if (data.length === 0) {
    return res.status(400).json({ success: false, error: "Excel file is empty" });
  }

  // Get existing entity codes for this company
  const existingEntities = await prisma.entity.findMany({
    where: { companyId },
    select: { entityCode: true },
  });
  const existingCodes = new Set(existingEntities.map(e => e.entityCode.toUpperCase()));

  // Validate and categorize rows
  const validRows: any[] = [];
  const errors: string[] = [];
  const duplicates: string[] = [];

  for (let i = 0; i < data.length; i++) {
    const row = data[i];
    const rowNum = i + 2; // Excel row number (1-indexed, plus header)

    const entityCode = row["Entity Code*"]?.toString().trim();
    const entityName = row["Entity Name*"]?.toString().trim();
    const entityType = row["Entity Type*"]?.toString().trim().toUpperCase();

    // Validate required fields
    if (!entityCode) {
      errors.push(`Row ${rowNum}: Entity Code is required`);
      continue;
    }
    if (!entityName) {
      errors.push(`Row ${rowNum}: Entity Name is required`);
      continue;
    }
    if (!entityType) {
      errors.push(`Row ${rowNum}: Entity Type is required`);
      continue;
    }
    if (!VALID_ENTITY_TYPES.includes(entityType)) {
      errors.push(`Row ${rowNum}: Invalid Entity Type "${entityType}". Must be one of: ${VALID_ENTITY_TYPES.join(", ")}`);
      continue;
    }

    // Check for duplicates
    if (existingCodes.has(entityCode.toUpperCase())) {
      duplicates.push(`Row ${rowNum}: Entity Code "${entityCode}" already exists`);
      continue;
    }

    // Validate status if provided
    const status = row["Status"]?.toString().trim().toUpperCase() || "ACTIVE";
    if (!VALID_STATUSES.includes(status)) {
      errors.push(`Row ${rowNum}: Invalid Status "${status}". Must be one of: ${VALID_STATUSES.join(", ")}`);
      continue;
    }

    // Build valid row
    validRows.push({
      rowNum,
      entityCode,
      entityName,
      entityType,
      status,
      category: row["Category"]?.toString().trim() || null,
      contactName: row["Contact Name"]?.toString().trim() || null,
      email: row["Email"]?.toString().trim() || null,
      phone: row["Phone"]?.toString().trim() || null,
      website: row["Website"]?.toString().trim() || null,
      addressLine1: row["Address Line 1"]?.toString().trim() || null,
      addressLine2: row["Address Line 2"]?.toString().trim() || null,
      city: row["City"]?.toString().trim() || null,
      state: row["State"]?.toString().trim() || null,
      postalCode: row["Postal Code"]?.toString().trim() || null,
      country: row["Country"]?.toString().trim() || null,
      taxId: row["Tax ID"]?.toString().trim() || null,
      currency: row["Currency"]?.toString().trim() || null,
      paymentTerms: row["Payment Terms"]?.toString().trim() || null,
      creditLimit: row["Credit Limit"] ? parseFloat(row["Credit Limit"]) : null,
      bankName: row["Bank Name"]?.toString().trim() || null,
      bankAccountNumber: row["Bank Account Number"]?.toString().trim() || null,
      bankRoutingNumber: row["Bank Routing Number"]?.toString().trim() || null,
      bankSwiftCode: row["Bank SWIFT Code"]?.toString().trim() || null,
      notes: row["Notes"]?.toString().trim() || null,
    });

    // Add to existing codes set to catch duplicates within the file
    existingCodes.add(entityCode.toUpperCase());
  }

  res.json({
    success: true,
    preview: {
      totalRows: data.length,
      validCount: validRows.length,
      errorCount: errors.length,
      duplicateCount: duplicates.length,
      validRows: validRows.slice(0, 50), // Limit preview to first 50
      errors: errors.slice(0, 20),
      duplicates: duplicates.slice(0, 20),
    },
  });
}));

// POST apply entity import
router.post("/import/apply", upload.single("file"), asyncHandler(async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, error: "No file uploaded" });
  }

  const { companyId } = req.body;
  if (!companyId) {
    return res.status(400).json({ success: false, error: "companyId is required" });
  }

  // Parse Excel file
  const workbook = XLSX.read(req.file.buffer, { type: "buffer" });

  // Validate workbook has at least one sheet
  if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
    return res.status(400).json({
      success: false,
      error: "Excel file has no sheets. Please upload a valid Excel file.",
    });
  }

  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  const data = XLSX.utils.sheet_to_json(sheet) as any[];

  if (data.length === 0) {
    return res.status(400).json({ success: false, error: "Excel file is empty" });
  }

  // Get existing entity codes for this company
  const existingEntities = await prisma.entity.findMany({
    where: { companyId },
    select: { entityCode: true },
  });
  const existingCodes = new Set(existingEntities.map(e => e.entityCode.toUpperCase()));

  // Process valid rows
  let createdCount = 0;
  let skippedCount = 0;
  const createPromises: Promise<any>[] = [];

  for (const row of data) {
    const entityCode = row["Entity Code*"]?.toString().trim();
    const entityName = row["Entity Name*"]?.toString().trim();
    const entityType = row["Entity Type*"]?.toString().trim().toUpperCase();

    // Skip invalid rows
    if (!entityCode || !entityName || !entityType || !VALID_ENTITY_TYPES.includes(entityType)) {
      skippedCount++;
      continue;
    }

    // Skip duplicates
    if (existingCodes.has(entityCode.toUpperCase())) {
      skippedCount++;
      continue;
    }

    // Validate status
    const status = row["Status"]?.toString().trim().toUpperCase() || "ACTIVE";
    if (!VALID_STATUSES.includes(status)) {
      skippedCount++;
      continue;
    }

    // Create entity
    createPromises.push(
      prisma.entity.create({
        data: {
          companyId,
          entityCode,
          entityName,
          entityType,
          status,
          category: row["Category"]?.toString().trim() || null,
          contactName: row["Contact Name"]?.toString().trim() || null,
          email: row["Email"]?.toString().trim() || null,
          phone: row["Phone"]?.toString().trim() || null,
          website: row["Website"]?.toString().trim() || null,
          addressLine1: row["Address Line 1"]?.toString().trim() || null,
          addressLine2: row["Address Line 2"]?.toString().trim() || null,
          city: row["City"]?.toString().trim() || null,
          state: row["State"]?.toString().trim() || null,
          postalCode: row["Postal Code"]?.toString().trim() || null,
          country: row["Country"]?.toString().trim() || null,
          taxId: row["Tax ID"]?.toString().trim() || null,
          currency: row["Currency"]?.toString().trim() || null,
          paymentTerms: row["Payment Terms"]?.toString().trim() || null,
          creditLimit: row["Credit Limit"] ? parseFloat(row["Credit Limit"]) : null,
          bankName: row["Bank Name"]?.toString().trim() || null,
          bankAccountNumber: row["Bank Account Number"]?.toString().trim() || null,
          bankRoutingNumber: row["Bank Routing Number"]?.toString().trim() || null,
          bankSwiftCode: row["Bank SWIFT Code"]?.toString().trim() || null,
          notes: row["Notes"]?.toString().trim() || null,
          isActive: true,
        },
      })
    );

    // Add to existing codes to prevent duplicates within the file
    existingCodes.add(entityCode.toUpperCase());
    createdCount++;
  }

  // Execute all creates
  await Promise.all(createPromises);

  log.info({ createdCount, skippedCount, companyId }, "Entity import completed");

  res.json({
    success: true,
    message: `Successfully created ${createdCount} entities`,
    createdCount,
    skippedCount,
  });
}));

export default router;
