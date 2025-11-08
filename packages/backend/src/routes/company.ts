// FILE: packages/backend/src/routes/company.ts
// Updated to use dynamic company roles based on relationships

import express from "express";
import prisma from "../config/database";
import { ConsolidationEngine } from "../services/consolidationEngine";

const router = express.Router();

// DEBUG: Log all requests
router.use((req, res, next) => {
  console.log(`📡 ${req.method} ${req.originalUrl}`);
  next();
});

// ===================================================================
// UTILITY FUNCTIONS FOR DYNAMIC ROLES
// ===================================================================

// Helper function to determine company role dynamically
const getCompanyRole = async (companyId: string) => {
  const [asParent, asSubsidiary] = await Promise.all([
    prisma.companyRelationship.findFirst({
      where: {
        parentCompanyId: companyId,
        disposalDate: null,
      },
    }),
    prisma.companyRelationship.findFirst({
      where: {
        subsidiaryCompanyId: companyId,
        disposalDate: null,
      },
    }),
  ]);

  if (asParent && asSubsidiary) return "both";
  if (asParent) return "parent";
  if (asSubsidiary) return "subsidiary";
  return "standalone";
};

// Helper function to add computed role to company object
const addComputedRole = async (company: any) => {
  const role = await getCompanyRole(company.id);
  return {
    ...company,
    companyType: role, // For backward compatibility
  };
};

// Helper function to add computed roles to multiple companies
const addComputedRoles = async (companies: any[]) => {
  return Promise.all(companies.map(addComputedRole));
};

// ===================================================================
// SPECIFIC ROUTES FIRST (before /:companyId)
// ===================================================================

// CONSOLIDATION GROUPS - MUST come before /:companyId
router.get("/consolidation-groups", async (req, res) => {
  console.log("🔍 GET /consolidation-groups called");
  try {
    const groups = await prisma.consolidationGroup.findMany({
      include: {
        parentCompany: true,
      },
      orderBy: { groupName: "asc" },
    });

    res.json({
      success: true,
      consolidationGroups: groups,
    });
  } catch (error) {
    console.error("❌ GET /consolidation-groups error:", error);
    res.status(500).json({ error: "Failed to fetch consolidation groups" });
  }
});

router.post("/consolidation-groups", async (req, res) => {
  console.log("🔍 POST /consolidation-groups called with body:", req.body);
  try {
    const {
      name,
      groupName,
      groupCode = "TEST_GRP",
      parentCompanyId,
    } = req.body;

    const finalName = groupName || name;

    if (!finalName || !parentCompanyId) {
      return res.status(400).json({
        error: "Group name and parent company ID are required",
      });
    }

    // Verify the parent company exists and can be a parent
    const parentCompany = await prisma.company.findUnique({
      where: { id: parentCompanyId },
    });

    if (!parentCompany) {
      return res.status(404).json({
        error: "Parent company not found",
      });
    }

    const group = await prisma.consolidationGroup.create({
      data: {
        groupName: finalName,
        groupCode,
        parentCompanyId,
        consolidationCurrency: "USD",
        reportingStandard: "IFRS",
        fiscalYearEndMonth: 12,
        isActive: true,
      },
    });

    res.json({
      success: true,
      message: "Consolidation group created successfully",
      consolidationGroup: group,
    });
  } catch (error) {
    console.error("❌ POST /consolidation-groups error:", error);
    res.status(500).json({ error: "Failed to create consolidation group" });
  }
});

router.put("/consolidation-groups/:groupId", async (req, res) => {
  console.log(
    "🔍 PUT /consolidation-groups/:groupId called with body:",
    req.body
  );
  try {
    const { groupId } = req.params;
    const {
      groupName,
      groupCode,
      parentCompanyId,
      consolidationCurrency,
      isActive,
    } = req.body;

    // Validate required fields
    if (
      !groupName ||
      !groupCode ||
      !parentCompanyId ||
      !consolidationCurrency
    ) {
      return res.status(400).json({
        error:
          "Group name, code, parent company ID, and consolidation currency are required",
      });
    }

    // Check if group exists
    const existingGroup = await prisma.consolidationGroup.findUnique({
      where: { id: groupId },
    });

    if (!existingGroup) {
      return res.status(404).json({
        error: "Consolidation group not found",
      });
    }

    // Update the group
    const updatedGroup = await prisma.consolidationGroup.update({
      where: { id: groupId },
      data: {
        groupName,
        groupCode,
        parentCompanyId,
        consolidationCurrency,
        isActive: isActive !== undefined ? isActive : existingGroup.isActive,
      },
      include: {
        parentCompany: true,
      },
    });

    res.json({
      success: true,
      message: "Consolidation group updated successfully",
      consolidationGroup: updatedGroup,
    });
  } catch (error) {
    console.error("❌ PUT /consolidation-groups/:groupId error:", error);
    res.status(500).json({ error: "Failed to update consolidation group" });
  }
});

// Also add a DELETE endpoint while we're at it
router.delete("/consolidation-groups/:groupId", async (req, res) => {
  console.log("🔍 DELETE /consolidation-groups/:groupId called");
  try {
    const { groupId } = req.params;

    // Check if group exists
    const existingGroup = await prisma.consolidationGroup.findUnique({
      where: { id: groupId },
    });

    if (!existingGroup) {
      return res.status(404).json({
        error: "Consolidation group not found",
      });
    }

    // Delete the group
    await prisma.consolidationGroup.delete({
      where: { id: groupId },
    });

    res.json({
      success: true,
      message: "Consolidation group deleted successfully",
    });
  } catch (error) {
    console.error("❌ DELETE /consolidation-groups/:groupId error:", error);
    res.status(500).json({ error: "Failed to delete consolidation group" });
  }
});

// EXCHANGE RATES - MUST come before /:companyId
router.get("/exchange-rates", async (req, res) => {
  console.log("🔍 GET /exchange-rates called");
  try {
    const rates = await prisma.globalExchangeRate.findMany({
      where: { isActive: true },
      orderBy: [{ fromCurrency: "asc" }, { period: "desc" }],
    });

    res.json({
      success: true,
      exchangeRates: rates,
    });
  } catch (error) {
    console.error("❌ GET /exchange-rates error:", error);
    res.status(500).json({ error: "Failed to fetch exchange rates" });
  }
});

router.post("/exchange-rates", async (req, res) => {
  console.log("🔍 POST /exchange-rates called");
  try {
    const {
      fromCurrency,
      toCurrency,
      period,
      exchangeRate,
      rateDate,
      rateType = "closing",
      rateSource = "manual",
      confidenceLevel = "high",
    } = req.body;

    if (!fromCurrency || !toCurrency || !period || !exchangeRate) {
      return res.status(400).json({
        error:
          "All fields are required: fromCurrency, toCurrency, period, exchangeRate",
      });
    }

    const rate = await prisma.globalExchangeRate.upsert({
      where: {
        fromCurrency_toCurrency_period_rateType: {
          fromCurrency,
          toCurrency,
          period,
          rateType,
        },
      },
      update: {
        exchangeRate: parseFloat(exchangeRate),
        rateDate: rateDate ? new Date(rateDate) : new Date(),
        rateSource,
        confidenceLevel,
        updatedAt: new Date(),
      },
      create: {
        fromCurrency,
        toCurrency,
        period,
        exchangeRate: parseFloat(exchangeRate),
        rateDate: rateDate ? new Date(rateDate) : new Date(),
        rateType,
        rateSource,
        confidenceLevel,
        isActive: true,
        isOfficial: rateSource !== "manual",
      },
    });

    res.json({
      success: true,
      message: "Exchange rate updated successfully",
      exchangeRate: rate,
    });
  } catch (error) {
    console.error("❌ POST /exchange-rates error:", error);
    res.status(500).json({ error: "Failed to create/update exchange rate" });
  }
});

router.post("/exchange-rates/sample", async (req, res) => {
  console.log("🔍 POST /exchange-rates/sample called");
  try {
    const sampleRates = [
      {
        fromCurrency: "USD",
        toCurrency: "EUR",
        period: "2024-08",
        exchangeRate: 0.85,
        rateDate: new Date(),
        rateType: "closing",
        rateSource: "manual",
        confidenceLevel: "high",
        isActive: true,
        isOfficial: true,
      },
      {
        fromCurrency: "GBP",
        toCurrency: "USD",
        period: "2024-08",
        exchangeRate: 1.27,
        rateDate: new Date(),
        rateType: "closing",
        rateSource: "manual",
        confidenceLevel: "high",
        isActive: true,
        isOfficial: true,
      },
      {
        fromCurrency: "EUR",
        toCurrency: "GBP",
        period: "2024-08",
        exchangeRate: 0.86,
        rateDate: new Date(),
        rateType: "closing",
        rateSource: "manual",
        confidenceLevel: "high",
        isActive: true,
        isOfficial: true,
      },
    ];

    let created = 0;
    let updated = 0;

    for (const rateData of sampleRates) {
      try {
        const existingRate = await prisma.globalExchangeRate.findUnique({
          where: {
            fromCurrency_toCurrency_period_rateType: {
              fromCurrency: rateData.fromCurrency,
              toCurrency: rateData.toCurrency,
              period: rateData.period,
              rateType: rateData.rateType,
            },
          },
        });

        if (existingRate) {
          await prisma.globalExchangeRate.update({
            where: { id: existingRate.id },
            data: {
              exchangeRate: rateData.exchangeRate,
              rateDate: rateData.rateDate,
              updatedAt: new Date(),
            },
          });
          updated++;
        } else {
          await prisma.globalExchangeRate.create({
            data: rateData,
          });
          created++;
        }
      } catch (rateError) {
        console.error(
          `Error processing rate ${rateData.fromCurrency}/${rateData.toCurrency}:`,
          rateError
        );
      }
    }

    const rates = await prisma.globalExchangeRate.findMany({
      where: { isActive: true },
      orderBy: [{ fromCurrency: "asc" }, { period: "desc" }],
    });

    res.json({
      success: true,
      message: `Processed ${sampleRates.length} exchange rates`,
      summary: {
        created,
        updated,
        total: created + updated,
      },
      rates: rates,
    });
  } catch (err: any) {
    console.error("❌ POST /exchange-rates/sample error:", err);
    res.status(500).json({
      error: "Failed to process sample rates",
      details: err.message,
      code: err.code,
    });
  }
});

// PUT (update) exchange rate
router.put("/exchange-rates/:id", async (req, res) => {
  console.log("🔍 PUT /exchange-rates/:id called");
  try {
    const { id } = req.params;
    const {
      fromCurrency,
      toCurrency,
      period,
      exchangeRate,
      rateDate,
      rateType = "closing",
      rateSource = "manual",
      confidenceLevel = "high",
    } = req.body;

    const rate = await prisma.globalExchangeRate.update({
      where: { id },
      data: {
        fromCurrency,
        toCurrency,
        period,
        exchangeRate: parseFloat(exchangeRate),
        rateDate: rateDate ? new Date(rateDate) : new Date(),
        rateType,
        rateSource,
        confidenceLevel,
        isOfficial: rateSource !== "manual",
        updatedAt: new Date(),
      },
    });

    console.log(`✅ Exchange rate updated: ${id}`);
    res.json({
      success: true,
      message: "Exchange rate updated successfully",
      exchangeRate: rate,
    });
  } catch (error: any) {
    console.error("❌ PUT /exchange-rates/:id error:", error);
    if (error.code === "P2025") {
      res.status(404).json({
        success: false,
        error: "Exchange rate not found",
      });
    } else {
      res.status(500).json({
        success: false,
        error: "Failed to update exchange rate",
        details: error.message,
      });
    }
  }
});

// DELETE exchange rate
router.delete("/exchange-rates/:id", async (req, res) => {
  console.log("🔍 DELETE /exchange-rates/:id called");
  try {
    const { id } = req.params;

    // Delete the exchange rate
    await prisma.globalExchangeRate.delete({
      where: { id },
    });

    console.log(`✅ Exchange rate deleted: ${id}`);
    res.json({
      success: true,
      message: "Exchange rate deleted successfully",
    });
  } catch (error: any) {
    console.error("❌ DELETE /exchange-rates/:id error:", error);
    if (error.code === "P2025") {
      res.status(404).json({
        success: false,
        error: "Exchange rate not found",
      });
    } else {
      res.status(500).json({
        success: false,
        error: "Failed to delete exchange rate",
        details: error.message,
      });
    }
  }
});

// HIERARCHY - MUST come before /:companyId
router.get("/hierarchy", async (req, res) => {
  console.log("🔍 GET /hierarchy called");
  try {
    const companies = await prisma.company.findMany({
      orderBy: { name: "asc" },
    });

    // Add computed roles to each company
    const companiesWithRoles = await addComputedRoles(companies);

    // Build hierarchy structure
    const hierarchy = companiesWithRoles.map((company) => ({
      id: company.id,
      name: company.name,
      companyType: company.companyType, // This is the computed role we added
      functionalCurrency: company.functionalCurrency,
      consolidationStatus: company.consolidationStatus,
      children: [], // Could be enhanced to show actual hierarchy
    }));

    res.json({
      success: true,
      hierarchy: hierarchy,
      totalCompanies: companies.length,
    });
  } catch (error) {
    console.error("❌ GET /hierarchy error:", error);
    res.status(500).json({ error: "Failed to fetch hierarchy" });
  }
});

// CONSOLIDATION - MUST come before /:companyId
router.post("/consolidation-groups/:groupId/consolidate", async (req, res) => {
  console.log("🔍 POST /consolidation-groups/:groupId/consolidate called");
  try {
    const { groupId } = req.params;
    const { period } = req.body;

    const consolidationEngine = new ConsolidationEngine();
    const result = await consolidationEngine.consolidateGroup(groupId, period);

    res.json({
      success: true,
      message: "Consolidation completed successfully",
      consolidation: result,
    });
  } catch (error) {
    console.error("❌ Consolidation error:", error);
    res.status(500).json({ error: "Consolidation failed" });
  }
});

// ===================================================================
// GENERAL ROUTES (after specific routes)
// ===================================================================

// Get all companies - NOW WITH DYNAMIC ROLES
router.get("/", async (req, res) => {
  console.log("🔍 GET / called");
  try {
    const companies = await prisma.company.findMany({
      orderBy: { name: "asc" },
    });

    // Add computed roles for backward compatibility
    const companiesWithRoles = await addComputedRoles(companies);

    res.json({
      success: true,
      companies: companiesWithRoles,
      count: companies.length,
    });
  } catch (error) {
    console.error("❌ GET / error:", error);
    res.status(500).json({ error: "Failed to fetch companies" });
  }
});

// Create company - SIMPLIFIED (no more companyType required)
router.post("/", async (req, res) => {
  console.log("🔍 POST / called with body:", req.body);
  try {
    const {
      name,
      functionalCurrency = "USD",
      presentationCurrency = "USD",
      countryCode = "US",
      reportingStandard = "IFRS",
    } = req.body;

    if (!name) {
      return res.status(400).json({ error: "Name is required" });
    }

    // Create company without rigid type - role determined by relationships
    const company = await prisma.company.create({
      data: {
        name,
        currency: functionalCurrency,
        functionalCurrency,
        presentationCurrency,
        countryCode,
        reportingStandard,
        consolidationStatus: "active",
        isActive: true,
      },
    });

    // Add computed role for response
    const companyWithRole = await addComputedRole(company);

    res.json({
      success: true,
      message: "Company created successfully",
      company: companyWithRole,
    });
  } catch (error) {
    console.error("❌ POST / error:", error);
    res.status(500).json({ error: "Failed to create company" });
  }
});

// Update company - SIMPLIFIED
router.put("/:companyId", async (req, res) => {
  console.log("🔍 PUT /:companyId called");
  try {
    const { companyId } = req.params;
    const updateData = { ...req.body };

    // Remove companyType from update data since it's computed
    delete updateData.companyType;
    delete updateData.id;
    delete updateData.createdAt;
    delete updateData.updatedAt;

    const company = await prisma.company.update({
      where: { id: companyId },
      data: {
        ...updateData,
        updatedAt: new Date(),
      },
    });

    // Add computed role for response
    const companyWithRole = await addComputedRole(company);

    res.json({
      success: true,
      message: "Company updated successfully",
      company: companyWithRole,
    });
  } catch (error) {
    console.error("❌ PUT /:companyId error:", error);
    res.status(500).json({ error: "Failed to update company" });
  }
});

// Delete company
router.delete("/:companyId", async (req, res) => {
  console.log("🔍 DELETE /:companyId called");
  try {
    const { companyId } = req.params;

    // Check if company has relationships that would prevent deletion
    const [asParent, asSubsidiary] = await Promise.all([
      prisma.companyRelationship.findFirst({
        where: { parentCompanyId: companyId, disposalDate: null },
      }),
      prisma.companyRelationship.findFirst({
        where: { subsidiaryCompanyId: companyId, disposalDate: null },
      }),
    ]);

    if (asParent || asSubsidiary) {
      return res.status(400).json({
        error:
          "Cannot delete company with active relationships. Please remove relationships first.",
        hasParentRelationships: !!asParent,
        hasSubsidiaryRelationships: !!asSubsidiary,
      });
    }

    await prisma.company.delete({
      where: { id: companyId },
    });

    res.json({
      success: true,
      message: "Company deleted successfully",
    });
  } catch (error) {
    console.error("❌ DELETE /:companyId error:", error);
    res.status(500).json({ error: "Failed to delete company" });
  }
});

// ===================================================================
// PARAMETER ROUTES (MUST BE LAST)
// ===================================================================

// Get company relationships
router.get("/:companyId/relationships", async (req, res) => {
  console.log("🔍 GET /:companyId/relationships called");
  try {
    const { companyId } = req.params;

    const [parentRelationships, subsidiaryRelationships] = await Promise.all([
      prisma.companyRelationship.findMany({
        where: {
          parentCompanyId: companyId,
          disposalDate: null,
        },
        include: {
          subsidiaryCompany: true,
        },
      }),
      prisma.companyRelationship.findMany({
        where: {
          subsidiaryCompanyId: companyId,
          disposalDate: null,
        },
        include: {
          parentCompany: true,
        },
      }),
    ]);

    res.json({
      success: true,
      relationships: {
        asParent: parentRelationships,
        asSubsidiary: subsidiaryRelationships,
      },
    });
  } catch (error) {
    console.error("❌ GET /:companyId/relationships error:", error);
    res.status(500).json({ error: "Failed to fetch relationships" });
  }
});

// Create parent-subsidiary relationship
router.post("/:parentId/subsidiaries", async (req, res) => {
  console.log("🔍 POST /:parentId/subsidiaries called");
  try {
    const { parentId } = req.params;
    const { subsidiaryId, subsidiaryCompanyId, ownershipPercentage } = req.body;

    const subId = subsidiaryCompanyId || subsidiaryId;

    if (!subId || !ownershipPercentage) {
      return res.status(400).json({
        error: "Subsidiary ID and ownership percentage are required",
      });
    }

    // Validate ownership percentage
    const ownership = parseFloat(ownershipPercentage);
    if (ownership <= 0 || ownership > 100) {
      return res.status(400).json({
        error: "Ownership percentage must be between 0 and 100",
      });
    }

    // Check if relationship already exists
    const existingRelationship = await prisma.companyRelationship.findFirst({
      where: {
        parentCompanyId: parentId,
        subsidiaryCompanyId: subId,
        disposalDate: null,
      },
    });

    if (existingRelationship) {
      return res.status(400).json({
        error: "Relationship already exists between these companies",
      });
    }

    // Prevent circular relationships
    if (parentId === subId) {
      return res.status(400).json({
        error: "A company cannot be its own parent",
      });
    }

    const relationship = await prisma.companyRelationship.create({
      data: {
        parentCompanyId: parentId,
        subsidiaryCompanyId: subId,
        ownershipPercentage: ownership,
        acquisitionDate: new Date(),
        consolidationMethod: "full",
        investmentCurrency: "USD",
        eliminationRequired: true,
        relationshipStatus: "active",
      },
      include: {
        parentCompany: { select: { name: true } },
        subsidiaryCompany: { select: { name: true } },
      },
    });

    res.json({
      success: true,
      message: "Parent-subsidiary relationship created successfully",
      relationship: relationship,
    });
  } catch (error) {
    console.error("❌ POST /:parentId/subsidiaries error:", error);
    res.status(500).json({ error: "Failed to create relationship" });
  }
});

// Get company accounts
router.get("/:companyId/accounts", async (req, res) => {
  console.log("🔍 GET /:companyId/accounts called");
  try {
    const { companyId } = req.params;
    const { includeInactive } = req.query;

    const accounts = await prisma.account.findMany({
      where: {
        companyId,
        ...(includeInactive !== "true" && { isActive: true }),
      },
      orderBy: { accountCode: "asc" },
    });

    res.json({
      success: true,
      accounts,
    });
  } catch (error) {
    console.error("❌ GET /:companyId/accounts error:", error);
    res.status(500).json({ error: "Failed to fetch accounts" });
  }
});

// Update a specific account
router.patch("/:companyId/accounts/:accountId", async (req, res) => {
  console.log("🔧 PATCH /:companyId/accounts/:accountId called");
  try {
    const { companyId, accountId } = req.params;
    const {
      accountType,
      subType,
      expenseFunction,
      revenueType,
      businessSegment,
      costCenter,
      department,
      isActive,
    } = req.body;

    // Verify the account belongs to the company
    const existingAccount = await prisma.account.findFirst({
      where: {
        id: accountId,
        companyId,
      },
    });

    if (!existingAccount) {
      return res.status(404).json({
        success: false,
        message: "Account not found or does not belong to this company",
      });
    }

    // Update the account
    const updatedAccount = await prisma.account.update({
      where: { id: accountId },
      data: {
        ...(accountType && { accountType }),
        ...(subType !== undefined && { subType: subType || null }),
        ...(expenseFunction !== undefined && {
          expenseFunction: expenseFunction || null,
        }),
        ...(revenueType !== undefined && { revenueType: revenueType || null }),
        ...(businessSegment !== undefined && {
          businessSegment: businessSegment || null,
        }),
        ...(costCenter !== undefined && { costCenter: costCenter || null }),
        ...(department !== undefined && { department: department || null }),
        ...(isActive !== undefined && { isActive }),
        updatedAt: new Date(),
      },
    });

    res.json({
      success: true,
      message: "Account updated successfully",
      account: updatedAccount,
    });
  } catch (error) {
    console.error("❌ PATCH /:companyId/accounts/:accountId error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to update account",
    });
  }
});

// Get company transactions
router.get("/:companyId/transactions", async (req, res) => {
  console.log("🔍 GET /:companyId/transactions called");
  try {
    const { companyId } = req.params;
    const { period, startDate, endDate, limit = 100 } = req.query;

    // Build where clause
    const where: any = { companyId };

    if (period) {
      where.period = period;
    } else if (startDate || endDate) {
      where.transactionDate = {};
      if (startDate) {
        where.transactionDate.gte = new Date(startDate as string);
      }
      if (endDate) {
        where.transactionDate.lte = new Date(endDate as string);
      }
    }

    const transactions = await prisma.financialTransaction.findMany({
      where,
      include: {
        lines: {
          include: {
            account: {
              select: {
                accountCode: true,
                accountName: true,
                accountType: true,
              },
            },
          },
        },
      },
      orderBy: { transactionDate: "desc" },
      take: parseInt(limit as string),
    });

    // Convert Decimal fields to numbers for JSON serialization
    const serializedTransactions = transactions.map((txn) => ({
      ...txn,
      lines: txn.lines.map((line) => ({
        ...line,
        debitAmountFunctional: line.debitAmountFunctional ? Number(line.debitAmountFunctional) : 0,
        creditAmountFunctional: line.creditAmountFunctional ? Number(line.creditAmountFunctional) : 0,
        debitAmountPresentation: line.debitAmountPresentation ? Number(line.debitAmountPresentation) : 0,
        creditAmountPresentation: line.creditAmountPresentation ? Number(line.creditAmountPresentation) : 0,
      })),
    }));

    res.json({
      success: true,
      transactions: serializedTransactions,
      count: transactions.length,
    });
  } catch (error) {
    console.error("❌ GET /:companyId/transactions error:", error);
    res.status(500).json({ error: "Failed to fetch transactions" });
  }
});

// Get single company (MUST BE LAST - it's a catch-all!)
router.get("/:companyId", async (req, res) => {
  console.log("🔍 GET /:companyId called with ID:", req.params.companyId);
  try {
    const { companyId } = req.params;

    const company = await prisma.company.findUnique({
      where: { id: companyId },
    });

    if (!company) {
      console.log("❌ Company not found:", companyId);
      return res.status(404).json({ error: "Company not found" });
    }

    // Add computed role for response
    const companyWithRole = await addComputedRole(company);

    res.json({
      success: true,
      company: companyWithRole,
    });
  } catch (error) {
    console.error("❌ GET /:companyId error:", error);
    res.status(500).json({ error: "Failed to fetch company" });
  }
});

export default router;
