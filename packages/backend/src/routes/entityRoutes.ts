// FILE: packages/backend/src/routes/entityRoutes.ts
// Entity Management CRUD routes for Vendors, Customers, and Counterparties

import express from "express";
import prisma from "../config/database";

const router = express.Router();

// DEBUG: Log all requests
router.use((req, res, next) => {
  console.log(`🏢 Entity Route: ${req.method} ${req.originalUrl}`);
  next();
});

// ===================================================================
// ENTITY CRUD OPERATIONS
// ===================================================================

// GET all entities for a company
router.get("/", async (req, res) => {
  try {
    const { companyId, entityType, status, search, includeInactive } = req.query;

    if (!companyId) {
      return res.status(400).json({ error: "companyId is required" });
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
  } catch (error) {
    console.error("❌ GET /entities error:", error);
    res.status(500).json({ error: "Failed to fetch entities" });
  }
});

// GET single entity by ID
router.get("/:entityId", async (req, res) => {
  try {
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
      return res.status(404).json({ error: "Entity not found" });
    }

    res.json({ success: true, entity });
  } catch (error) {
    console.error("❌ GET /entities/:entityId error:", error);
    res.status(500).json({ error: "Failed to fetch entity" });
  }
});

// CREATE new entity
router.post("/", async (req, res) => {
  try {
    const {
      companyId,
      entityCode,
      entityName,
      entityType,
      category,
      status = "ACTIVE",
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

    // Validate required fields
    if (!companyId || !entityCode || !entityName || !entityType) {
      return res.status(400).json({
        error: "companyId, entityCode, entityName, and entityType are required",
      });
    }

    // Validate entity type
    const validTypes = [
      "VENDOR",
      "CUSTOMER",
      "EMPLOYEE",
      "INTERCOMPANY",
      "GOVERNMENT",
      "FINANCIAL",
      "OTHER",
    ];
    if (!validTypes.includes(entityType)) {
      return res.status(400).json({
        error: `entityType must be one of: ${validTypes.join(", ")}`,
      });
    }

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
  } catch (error) {
    console.error("❌ POST /entities error:", error);
    res.status(500).json({ error: "Failed to create entity" });
  }
});

// UPDATE entity
router.put("/:entityId", async (req, res) => {
  try {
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
  } catch (error: any) {
    console.error("❌ PUT /entities/:entityId error:", error);
    if (error.code === "P2025") {
      return res.status(404).json({ error: "Entity not found" });
    }
    res.status(500).json({ error: "Failed to update entity" });
  }
});

// DELETE entity (soft delete by setting isActive = false)
router.delete("/:entityId", async (req, res) => {
  try {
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
      return res.status(404).json({ error: "Entity not found" });
    }

    // If entity has transactions, only allow soft delete
    if (entity._count.transactionLines > 0 && permanent === "true") {
      return res.status(400).json({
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
  } catch (error: any) {
    console.error("❌ DELETE /entities/:entityId error:", error);
    if (error.code === "P2025") {
      return res.status(404).json({ error: "Entity not found" });
    }
    res.status(500).json({ error: "Failed to delete entity" });
  }
});

// ===================================================================
// ENTITY CONTACTS
// ===================================================================

// GET contacts for an entity
router.get("/:entityId/contacts", async (req, res) => {
  try {
    const { entityId } = req.params;

    const contacts = await prisma.entityContact.findMany({
      where: { entityId },
      orderBy: [{ isPrimary: "desc" }, { contactName: "asc" }],
    });

    res.json({ success: true, contacts });
  } catch (error) {
    console.error("❌ GET /entities/:entityId/contacts error:", error);
    res.status(500).json({ error: "Failed to fetch contacts" });
  }
});

// ADD contact to entity
router.post("/:entityId/contacts", async (req, res) => {
  try {
    const { entityId } = req.params;
    const { contactName, title, email, phone, isPrimary, department, notes } =
      req.body;

    if (!contactName) {
      return res.status(400).json({ error: "contactName is required" });
    }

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
  } catch (error) {
    console.error("❌ POST /entities/:entityId/contacts error:", error);
    res.status(500).json({ error: "Failed to add contact" });
  }
});

// UPDATE contact
router.put("/:entityId/contacts/:contactId", async (req, res) => {
  try {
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
  } catch (error: any) {
    console.error("❌ PUT /entities/:entityId/contacts/:contactId error:", error);
    if (error.code === "P2025") {
      return res.status(404).json({ error: "Contact not found" });
    }
    res.status(500).json({ error: "Failed to update contact" });
  }
});

// DELETE contact
router.delete("/:entityId/contacts/:contactId", async (req, res) => {
  try {
    const { contactId } = req.params;

    await prisma.entityContact.delete({
      where: { id: contactId },
    });

    res.json({
      success: true,
      message: "Contact deleted successfully",
    });
  } catch (error: any) {
    console.error("❌ DELETE /entities/:entityId/contacts/:contactId error:", error);
    if (error.code === "P2025") {
      return res.status(404).json({ error: "Contact not found" });
    }
    res.status(500).json({ error: "Failed to delete contact" });
  }
});

// ===================================================================
// ENTITY ALIASES (for GL Upload matching)
// ===================================================================

// GET aliases for an entity
router.get("/:entityId/aliases", async (req, res) => {
  try {
    const { entityId } = req.params;

    const aliases = await prisma.entityAlias.findMany({
      where: { entityId },
      orderBy: [{ aliasType: "asc" }, { createdAt: "desc" }],
    });

    res.json({ success: true, aliases });
  } catch (error) {
    console.error("❌ GET /entities/:entityId/aliases error:", error);
    res.status(500).json({ error: "Failed to fetch aliases" });
  }
});

// ADD alias to entity
router.post("/:entityId/aliases", async (req, res) => {
  try {
    const { entityId } = req.params;
    const { aliasType, aliasValue, source } = req.body;

    if (!aliasType || !aliasValue) {
      return res.status(400).json({
        error: "aliasType and aliasValue are required",
      });
    }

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
  } catch (error: any) {
    console.error("❌ POST /entities/:entityId/aliases error:", error);
    if (error.code === "P2002") {
      return res.status(400).json({
        error: "This alias already exists for this entity",
      });
    }
    res.status(500).json({ error: "Failed to add alias" });
  }
});

// DELETE alias
router.delete("/:entityId/aliases/:aliasId", async (req, res) => {
  try {
    const { aliasId } = req.params;

    await prisma.entityAlias.delete({
      where: { id: aliasId },
    });

    res.json({
      success: true,
      message: "Alias deleted successfully",
    });
  } catch (error: any) {
    console.error("❌ DELETE /entities/:entityId/aliases/:aliasId error:", error);
    if (error.code === "P2025") {
      return res.status(404).json({ error: "Alias not found" });
    }
    res.status(500).json({ error: "Failed to delete alias" });
  }
});

// ===================================================================
// ENTITY MAPPING RULES (for automatic entity assignment)
// ===================================================================

// GET mapping rules for a company
router.get("/mapping-rules", async (req, res) => {
  try {
    const { companyId, entityId, includeInactive } = req.query;

    if (!companyId) {
      return res.status(400).json({ error: "companyId is required" });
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
  } catch (error) {
    console.error("❌ GET /entities/mapping-rules error:", error);
    res.status(500).json({ error: "Failed to fetch mapping rules" });
  }
});

// CREATE mapping rule
router.post("/mapping-rules", async (req, res) => {
  try {
    const {
      companyId,
      entityId,
      descriptionPattern,
      referencePattern,
      accountCodePattern,
      amountMin,
      amountMax,
      priority = 50,
      createdBy,
    } = req.body;

    if (!companyId || !entityId) {
      return res.status(400).json({
        error: "companyId and entityId are required",
      });
    }

    // At least one pattern must be specified
    if (!descriptionPattern && !referencePattern && !accountCodePattern) {
      return res.status(400).json({
        error: "At least one pattern (description, reference, or accountCode) is required",
      });
    }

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
  } catch (error) {
    console.error("❌ POST /entities/mapping-rules error:", error);
    res.status(500).json({ error: "Failed to create mapping rule" });
  }
});

// UPDATE mapping rule
router.put("/mapping-rules/:ruleId", async (req, res) => {
  try {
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
  } catch (error: any) {
    console.error("❌ PUT /entities/mapping-rules/:ruleId error:", error);
    if (error.code === "P2025") {
      return res.status(404).json({ error: "Mapping rule not found" });
    }
    res.status(500).json({ error: "Failed to update mapping rule" });
  }
});

// DELETE mapping rule
router.delete("/mapping-rules/:ruleId", async (req, res) => {
  try {
    const { ruleId } = req.params;

    await prisma.entityMappingRule.delete({
      where: { id: ruleId },
    });

    res.json({
      success: true,
      message: "Mapping rule deleted successfully",
    });
  } catch (error: any) {
    console.error("❌ DELETE /entities/mapping-rules/:ruleId error:", error);
    if (error.code === "P2025") {
      return res.status(404).json({ error: "Mapping rule not found" });
    }
    res.status(500).json({ error: "Failed to delete mapping rule" });
  }
});

// ===================================================================
// ENTITY MATCHING (for GL Upload integration)
// ===================================================================

// Match a description/reference to an entity using mapping rules
router.post("/match", async (req, res) => {
  try {
    const { companyId, description, reference, accountCode, amount } = req.body;

    if (!companyId) {
      return res.status(400).json({ error: "companyId is required" });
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
  } catch (error) {
    console.error("❌ POST /entities/match error:", error);
    res.status(500).json({ error: "Failed to match entity" });
  }
});

// ===================================================================
// ENTITY STATISTICS
// ===================================================================

// Get entity statistics for a company
router.get("/stats", async (req, res) => {
  try {
    const { companyId } = req.query;

    if (!companyId) {
      return res.status(400).json({ error: "companyId is required" });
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
  } catch (error) {
    console.error("❌ GET /entities/stats error:", error);
    res.status(500).json({ error: "Failed to fetch entity statistics" });
  }
});

export default router;
