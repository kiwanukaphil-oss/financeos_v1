// FILE: packages/backend/src/routes/company.ts
// Updated to use dynamic company roles based on relationships

import express from "express";
import prisma from "../config/database";
import { ConsolidationEngine } from "../services/consolidationEngine";
import xlsx from "xlsx";
import multer from "multer";
import { validateBody } from "../middleware/validate";
import {
  createCompanySchema,
  updateCompanySchema,
  createConsolidationGroupSchema,
  updateConsolidationGroupSchema,
  addSubsidiarySchema,
  exitSubsidiarySchema,
  createExchangeRateSchema,
  updateExchangeRateSchema,
  createAccountSchema,
  updateAccountSchema,
  runConsolidationSchema,
} from "../validation/companySchemas";

const router = express.Router();

// Configure multer for file uploads (memory storage)
const upload = multer({ storage: multer.memoryStorage() });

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

router.post("/consolidation-groups", validateBody(createConsolidationGroupSchema), async (req, res) => {
  console.log("🔍 POST /consolidation-groups called with body:", req.body);
  try {
    const { groupName, groupCode, parentCompanyId, consolidationCurrency } = req.body;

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
        groupName,
        groupCode,
        parentCompanyId,
        consolidationCurrency: consolidationCurrency || "USD",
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

// AUTO-CALCULATE AVERAGE RATES from closing rates
router.post("/exchange-rates/auto-calculate-average", async (req, res) => {
  console.log("🔍 POST /exchange-rates/auto-calculate-average called");
  try {
    const { periods } = req.body; // Optional: specific periods to calculate

    // Get all closing rates, ordered by period
    const closingRates = await prisma.globalExchangeRate.findMany({
      where: {
        rateType: "closing",
        isActive: true,
      },
      orderBy: [
        { fromCurrency: "asc" },
        { toCurrency: "asc" },
        { period: "asc" },
      ],
    });

    // Group by currency pair
    const ratesByCurrencyPair = new Map<string, any[]>();
    for (const rate of closingRates) {
      const pairKey = `${rate.fromCurrency}/${rate.toCurrency}`;
      if (!ratesByCurrencyPair.has(pairKey)) {
        ratesByCurrencyPair.set(pairKey, []);
      }
      ratesByCurrencyPair.get(pairKey)!.push(rate);
    }

    const createdAverageRates = [];
    const skippedRates = [];

    // For each currency pair, calculate average rates
    for (const [pairKey, rates] of ratesByCurrencyPair.entries()) {
      // Sort by period to ensure chronological order
      rates.sort((a, b) => a.period.localeCompare(b.period));

      // Calculate average for each period (except first)
      for (let i = 1; i < rates.length; i++) {
        const currentPeriod = rates[i];
        const previousPeriod = rates[i - 1];

        // Check if average already exists for this period
        const existingAverage = await prisma.globalExchangeRate.findFirst({
          where: {
            fromCurrency: currentPeriod.fromCurrency,
            toCurrency: currentPeriod.toCurrency,
            period: currentPeriod.period,
            rateType: "average",
          },
        });

        if (existingAverage) {
          skippedRates.push({
            pair: pairKey,
            period: currentPeriod.period,
            reason: "Average rate already exists",
          });
          continue;
        }

        // Calculate simple average: (Previous Closing + Current Closing) / 2
        const averageRate =
          (Number(previousPeriod.exchangeRate) + Number(currentPeriod.exchangeRate)) / 2;

        // Create the average rate
        const newAverageRate = await prisma.globalExchangeRate.create({
          data: {
            fromCurrency: currentPeriod.fromCurrency,
            toCurrency: currentPeriod.toCurrency,
            period: currentPeriod.period,
            rateDate: currentPeriod.rateDate, // Use same date as closing rate
            rateType: "average",
            exchangeRate: averageRate,
            rateSource: `auto-calculated from closing rates (${previousPeriod.rateSource})`,
            confidenceLevel: "high",
            isActive: true,
            isOfficial: false,
          },
        });

        createdAverageRates.push({
          pair: pairKey,
          period: currentPeriod.period,
          rate: averageRate,
          calculation: `(${previousPeriod.exchangeRate} + ${currentPeriod.exchangeRate}) / 2`,
        });
      }
    }

    console.log(`✅ Auto-calculated ${createdAverageRates.length} average rates`);
    res.json({
      success: true,
      message: `Successfully auto-calculated ${createdAverageRates.length} average rates`,
      createdRates: createdAverageRates,
      skippedRates: skippedRates,
      summary: {
        created: createdAverageRates.length,
        skipped: skippedRates.length,
        currencyPairs: ratesByCurrencyPair.size,
      },
    });
  } catch (error: any) {
    console.error("❌ POST /exchange-rates/auto-calculate-average error:", error);
    res.status(500).json({
      success: false,
      error: "Failed to auto-calculate average rates",
      details: error.message,
    });
  }
});

// DOWNLOAD EXCEL TEMPLATE for bulk upload
router.get("/exchange-rates/template", async (req, res) => {
  console.log("📥 GET /exchange-rates/template called");
  try {
    // Create workbook
    const workbook = xlsx.utils.book_new();

    // Sheet 1: Exchange Rates (with example data)
    const exampleData = [
      {
        "From Currency": "KES",
        "To Currency": "USD",
        "Rate Type": "closing",
        "Period": "2024-01",
        "Rate Date": "2024-01-31",
        "Exchange Rate": 0.0076,
        "Rate Source": "CBK",
        "Confidence": "high",
      },
      {
        "From Currency": "KES",
        "To Currency": "USD",
        "Rate Type": "closing",
        "Period": "2024-02",
        "Rate Date": "2024-02-29",
        "Exchange Rate": 0.0075,
        "Rate Source": "CBK",
        "Confidence": "high",
      },
      {
        "From Currency": "EUR",
        "To Currency": "USD",
        "Rate Type": "closing",
        "Period": "2024-01",
        "Rate Date": "2024-01-31",
        "Exchange Rate": 1.085,
        "Rate Source": "ECB",
        "Confidence": "high",
      },
    ];

    const worksheet = xlsx.utils.json_to_sheet(exampleData);

    // Set column widths
    worksheet["!cols"] = [
      { wch: 15 }, // From Currency
      { wch: 15 }, // To Currency
      { wch: 12 }, // Rate Type
      { wch: 10 }, // Period
      { wch: 12 }, // Rate Date
      { wch: 15 }, // Exchange Rate
      { wch: 15 }, // Rate Source
      { wch: 12 }, // Confidence
    ];

    xlsx.utils.book_append_sheet(workbook, worksheet, "Exchange Rates");

    // Sheet 2: Instructions
    const instructions = [
      ["Exchange Rate Bulk Upload - Instructions"],
      [""],
      ["Column Definitions:"],
      ["From Currency", "3-letter currency code (e.g., KES, USD, EUR) - ISO 4217"],
      ["To Currency", "3-letter currency code (e.g., USD, EUR, GBP) - ISO 4217"],
      ["Rate Type", "Must be one of: closing, average, spot"],
      ["Period", "Format: YYYY-MM (e.g., 2024-01 for January 2024)"],
      ["Rate Date", "Format: YYYY-MM-DD (e.g., 2024-01-31)"],
      ["Exchange Rate", "Decimal number (e.g., 0.0076 means 1 FROM = 0.0076 TO)"],
      ["Rate Source", "Optional: Source of rate (e.g., CBK, ECB, manual)"],
      ["Confidence", "Optional: high, medium, or low"],
      [""],
      ["Important Notes:"],
      ["1. Delete the example rows before uploading your data"],
      ["2. Period is automatically derived from Rate Date if not provided"],
      ["3. Duplicate rates (same FROM/TO/Period/Type) will be skipped"],
      ["4. All dates must be in YYYY-MM-DD format"],
      ["5. Exchange rates must be positive decimals"],
      ["6. Currency codes must be valid ISO 4217 codes"],
      [""],
      ["Tips:"],
      ["- Upload only closing rates, then use Auto-Calculate for averages"],
      ["- One row per exchange rate"],
      ["- No empty rows between data"],
      ["- Save file as .xlsx or .xls before uploading"],
    ];

    const instructionsSheet = xlsx.utils.aoa_to_sheet(instructions);
    instructionsSheet["!cols"] = [{ wch: 20 }, { wch: 60 }];
    xlsx.utils.book_append_sheet(workbook, instructionsSheet, "Instructions");

    // Generate buffer
    const buffer = xlsx.write(workbook, { type: "buffer", bookType: "xlsx" });

    // Send file
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", "attachment; filename=exchange_rates_template.xlsx");
    res.send(buffer);

    console.log("✅ Template downloaded successfully");
  } catch (error: any) {
    console.error("❌ GET /exchange-rates/template error:", error);
    res.status(500).json({
      success: false,
      error: "Failed to generate template",
      details: error.message,
    });
  }
});

// VALIDATE BULK UPLOAD (preview before import)
router.post("/exchange-rates/validate-upload", upload.single("file"), async (req, res) => {
  console.log("🔍 POST /exchange-rates/validate-upload called");
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: "No file uploaded",
      });
    }

    // Get overwrite mode flag
    const overwriteMode = req.body.overwriteMode === 'true';
    console.log(`📝 Overwrite mode: ${overwriteMode}`);

    // Parse Excel file
    const workbook = xlsx.read(req.file.buffer, { type: "buffer" });

    // Validate workbook has at least one sheet
    if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
      return res.status(400).json({
        success: false,
        error: "Excel file has no sheets. Please upload a valid Excel file.",
      });
    }

    const sheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];
    const data = xlsx.utils.sheet_to_json(worksheet);

    if (data.length === 0) {
      return res.status(400).json({
        success: false,
        error: "Excel file is empty",
      });
    }

    const validRows: any[] = [];
    const invalidRows: any[] = [];
    const duplicates: any[] = [];

    // Validate each row
    for (let i = 0; i < data.length; i++) {
      const row: any = data[i];
      const rowNumber = i + 2; // Excel row number (1-indexed + header)

      const errors: string[] = [];

      // Required fields validation
      if (!row["From Currency"]) errors.push("From Currency is required");
      if (!row["To Currency"]) errors.push("To Currency is required");
      if (!row["Rate Type"]) errors.push("Rate Type is required");
      if (!row["Rate Date"]) errors.push("Rate Date is required");
      if (!row["Exchange Rate"]) errors.push("Exchange Rate is required");

      // Rate type validation
      const validRateTypes = ["closing", "average", "spot"];
      if (row["Rate Type"] && !validRateTypes.includes(row["Rate Type"].toLowerCase())) {
        errors.push(`Invalid Rate Type. Must be one of: ${validRateTypes.join(", ")}`);
      }

      // Exchange rate validation
      const rate = parseFloat(row["Exchange Rate"]);
      if (isNaN(rate) || rate <= 0) {
        errors.push("Exchange Rate must be a positive number");
      }

      // Date validation
      if (row["Rate Date"]) {
        const dateStr = row["Rate Date"].toString();
        const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
        if (!dateRegex.test(dateStr)) {
          errors.push("Rate Date must be in YYYY-MM-DD format");
        }
      }

      // Period validation (if provided)
      let period = row["Period"];
      if (!period && row["Rate Date"]) {
        // Auto-derive period from rate date
        const dateStr = row["Rate Date"].toString();
        if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
          period = dateStr.substring(0, 7); // Extract YYYY-MM
        }
      }

      if (period) {
        const periodRegex = /^\d{4}-\d{2}$/;
        if (!periodRegex.test(period)) {
          errors.push("Period must be in YYYY-MM format");
        }
      }

      // Check for duplicates in database
      if (errors.length === 0) {
        const existingRate = await prisma.globalExchangeRate.findFirst({
          where: {
            fromCurrency: row["From Currency"].toUpperCase(),
            toCurrency: row["To Currency"].toUpperCase(),
            period: period,
            rateType: row["Rate Type"].toLowerCase(),
          },
        });

        if (existingRate) {
          duplicates.push({
            row: rowNumber,
            pair: `${row["From Currency"]}/${row["To Currency"]}`,
            period,
            rateType: row["Rate Type"],
            reason: "Rate already exists",
          });
        }
      }

      if (errors.length > 0) {
        invalidRows.push({
          row: rowNumber,
          data: row,
          errors,
        });
      } else {
        validRows.push({
          row: rowNumber,
          fromCurrency: row["From Currency"].toUpperCase(),
          toCurrency: row["To Currency"].toUpperCase(),
          rateType: row["Rate Type"].toLowerCase(),
          period,
          rateDate: row["Rate Date"],
          exchangeRate: rate,
          rateSource: row["Rate Source"] || "manual",
          confidence: row["Confidence"] || "high",
        });
      }
    }

    // Generate preview
    const currencyPairs = new Set(validRows.map((r) => `${r.fromCurrency}/${r.toCurrency}`));
    const periods = new Set(validRows.map((r) => r.period));

    res.json({
      success: true,
      validation: {
        totalRows: data.length,
        validRows: validRows.length,
        invalidRows: invalidRows.length,
        duplicates: duplicates.length,
      },
      preview: {
        currencyPairs: Array.from(currencyPairs),
        periods: Array.from(periods).sort(),
        validRates: validRows.slice(0, 10), // First 10 for preview
      },
      invalidRows,
      duplicates,
      canImport: invalidRows.length === 0,
    });
  } catch (error: any) {
    console.error("❌ POST /exchange-rates/validate-upload error:", error);
    res.status(500).json({
      success: false,
      error: "Failed to validate upload",
      details: error.message,
    });
  }
});

// BULK UPLOAD exchange rates
router.post("/exchange-rates/bulk-upload", upload.single("file"), async (req, res) => {
  console.log("📤 POST /exchange-rates/bulk-upload called");
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: "No file uploaded",
      });
    }

    // Get overwrite mode flag
    const overwriteMode = req.body.overwriteMode === 'true';
    console.log(`📝 Overwrite mode: ${overwriteMode}`);

    // Parse Excel file
    const workbook = xlsx.read(req.file.buffer, { type: "buffer" });

    // Validate workbook has at least one sheet
    if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
      return res.status(400).json({
        success: false,
        error: "Excel file has no sheets. Please upload a valid Excel file.",
      });
    }

    const sheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];
    const data = xlsx.utils.sheet_to_json(worksheet);

    if (data.length === 0) {
      return res.status(400).json({
        success: false,
        error: "Excel file is empty",
      });
    }

    const created: any[] = [];
    const updated: any[] = [];
    const skipped: any[] = [];
    const errors: any[] = [];

    // Process each row
    for (let i = 0; i < data.length; i++) {
      const row: any = data[i];
      const rowNumber = i + 2;

      try {
        // Validate required fields
        if (!row["From Currency"] || !row["To Currency"] || !row["Rate Type"] || !row["Rate Date"] || !row["Exchange Rate"]) {
          errors.push({
            row: rowNumber,
            error: "Missing required fields",
          });
          continue;
        }

        // Derive period from rate date
        const dateStr = row["Rate Date"].toString();
        let period = row["Period"];
        if (!period && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
          period = dateStr.substring(0, 7);
        }

        const fromCurrency = row["From Currency"].toUpperCase();
        const toCurrency = row["To Currency"].toUpperCase();
        const rateType = row["Rate Type"].toLowerCase();
        const exchangeRate = parseFloat(row["Exchange Rate"]);

        // Check if rate already exists
        const existingRate = await prisma.globalExchangeRate.findFirst({
          where: {
            fromCurrency,
            toCurrency,
            period,
            rateType,
          },
        });

        if (existingRate) {
          if (overwriteMode) {
            // Update existing rate
            const updatedRate = await prisma.globalExchangeRate.update({
              where: {
                id: existingRate.id,
              },
              data: {
                rateDate: new Date(dateStr),
                exchangeRate,
                rateSource: row["Rate Source"] || existingRate.rateSource,
                confidenceLevel: row["Confidence"] || existingRate.confidenceLevel,
                isActive: true,
              },
            });

            updated.push({
              row: rowNumber,
              pair: `${fromCurrency}/${toCurrency}`,
              period,
              rateType,
              rate: exchangeRate,
              oldRate: existingRate.exchangeRate,
            });
          } else {
            // Skip if not in overwrite mode
            skipped.push({
              row: rowNumber,
              pair: `${fromCurrency}/${toCurrency}`,
              period,
              rateType,
              reason: "Already exists",
            });
          }
          continue;
        }

        // Create new rate (doesn't exist yet)
        const newRate = await prisma.globalExchangeRate.create({
          data: {
            fromCurrency,
            toCurrency,
            period,
            rateDate: new Date(dateStr),
            rateType,
            exchangeRate,
            rateSource: row["Rate Source"] || "bulk upload",
            confidenceLevel: row["Confidence"] || "high",
            isActive: true,
            isOfficial: false,
          },
        });

        created.push({
          row: rowNumber,
          pair: `${fromCurrency}/${toCurrency}`,
          period,
          rateType,
          rate: exchangeRate,
        });
      } catch (rowError: any) {
        errors.push({
          row: rowNumber,
          error: rowError.message,
        });
      }
    }

    console.log(`✅ Bulk upload complete: ${created.length} created, ${updated.length} updated, ${skipped.length} skipped, ${errors.length} errors`);

    res.json({
      success: true,
      message: `Successfully processed ${created.length + updated.length} exchange rates`,
      summary: {
        created: created.length,
        updated: updated.length,
        skipped: skipped.length,
        errors: errors.length,
        total: data.length,
      },
      created,
      updated,
      skipped,
      errors,
    });
  } catch (error: any) {
    console.error("❌ POST /exchange-rates/bulk-upload error:", error);
    res.status(500).json({
      success: false,
      error: "Failed to bulk upload rates",
      details: error.message,
    });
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

// VALIDATE EXCHANGE RATES - MUST come before /:companyId
router.post("/consolidation-groups/:groupId/validate-exchange-rates", async (req, res) => {
  console.log("🔍 POST /consolidation-groups/:groupId/validate-exchange-rates called");
  try {
    const { groupId } = req.params;
    const { period } = req.body;

    if (!period) {
      return res.status(400).json({ error: "Period is required" });
    }

    const consolidationEngine = new ConsolidationEngine();
    const validation = await consolidationEngine.validateExchangeRates(groupId, period);

    res.json({
      success: true,
      validation,
    });
  } catch (error) {
    console.error("❌ Exchange rate validation error:", error);
    res.status(500).json({
      error: "Failed to validate exchange rates",
      details: error instanceof Error ? error.message : "Unknown error"
    });
  }
});

// CONSOLIDATION - MUST come before /:companyId
router.post("/consolidation-groups/:groupId/consolidate", async (req, res) => {
  console.log("🔍 POST /consolidation-groups/:groupId/consolidate called");
  try {
    const { groupId } = req.params;
    const { period } = req.body;

    if (!period) {
      return res.status(400).json({ error: "Period is required" });
    }

    const consolidationEngine = new ConsolidationEngine();
    const result = await consolidationEngine.consolidateGroup(groupId, period);

    res.json({
      success: true,
      message: "Consolidation completed successfully",
      consolidation: result,
    });
  } catch (error) {
    console.error("❌ Consolidation error:", error);
    res.status(500).json({
      error: "Consolidation failed",
      details: error instanceof Error ? error.message : "Unknown error"
    });
  }
});

// Get consolidated trial balance for a group
router.get("/consolidation-groups/:groupId/trial-balance", async (req, res) => {
  console.log("🔍 GET /consolidation-groups/:groupId/trial-balance called");
  try {
    const { groupId } = req.params;
    const { period } = req.query;

    if (!period) {
      return res.status(400).json({ error: "Period is required" });
    }

    const { ConsolidatedTrialBalanceService } = await import("../services/ConsolidatedTrialBalanceService");
    const tbService = new ConsolidatedTrialBalanceService();
    const result = await tbService.generateConsolidatedTB(groupId, period as string);

    res.json({
      success: true,
      trialBalance: result,
    });
  } catch (error) {
    console.error("❌ Consolidated TB error:", error);
    res.status(500).json({
      error: "Failed to generate consolidated trial balance",
      details: error instanceof Error ? error.message : "Unknown error"
    });
  }
});

// ===================================================================
// GROUP CHART OF ACCOUNTS (GROUP COA) ROUTES
// ===================================================================

// Get Group COA for a consolidation group
router.get("/consolidation-groups/:groupId/chart-of-accounts", async (req, res) => {
  console.log("🔍 GET /consolidation-groups/:groupId/chart-of-accounts called");
  try {
    const { groupId } = req.params;

    const { GroupCOAService } = await import("../services/GroupCOAService");
    const coaService = new GroupCOAService();
    const accounts = await coaService.getGroupCOA(groupId);

    res.json({
      success: true,
      accounts,
      count: accounts.length,
    });
  } catch (error) {
    console.error("❌ Get Group COA error:", error);
    res.status(500).json({
      error: "Failed to get Group COA",
      details: error instanceof Error ? error.message : "Unknown error"
    });
  }
});

// Sync Group COA from member companies
router.post("/consolidation-groups/:groupId/chart-of-accounts/sync", async (req, res) => {
  console.log("🔄 POST /consolidation-groups/:groupId/chart-of-accounts/sync called");
  try {
    const { groupId } = req.params;

    const { GroupCOAService } = await import("../services/GroupCOAService");
    const coaService = new GroupCOAService();
    const result = await coaService.syncGroupCOAFromMembers(groupId);

    res.json({
      success: result.success,
      syncResult: result,
    });
  } catch (error) {
    console.error("❌ Sync Group COA error:", error);
    res.status(500).json({
      error: "Failed to sync Group COA",
      details: error instanceof Error ? error.message : "Unknown error"
    });
  }
});

// Get Group COA statistics
router.get("/consolidation-groups/:groupId/chart-of-accounts/stats", async (req, res) => {
  console.log("📊 GET /consolidation-groups/:groupId/chart-of-accounts/stats called");
  try {
    const { groupId } = req.params;

    const { GroupCOAService } = await import("../services/GroupCOAService");
    const coaService = new GroupCOAService();
    const stats = await coaService.getGroupCOAStats(groupId);

    res.json({
      success: true,
      stats,
    });
  } catch (error) {
    console.error("❌ Get Group COA stats error:", error);
    res.status(500).json({
      error: "Failed to get Group COA statistics",
      details: error instanceof Error ? error.message : "Unknown error"
    });
  }
});

// Create new account in Group COA
router.post("/consolidation-groups/:groupId/chart-of-accounts", async (req, res) => {
  console.log("➕ POST /consolidation-groups/:groupId/chart-of-accounts called");
  try {
    const { groupId } = req.params;
    const accountData = req.body;

    const { GroupCOAService } = await import("../services/GroupCOAService");
    const coaService = new GroupCOAService();
    const account = await coaService.createGroupCOAAccount(groupId, accountData);

    res.json({
      success: true,
      account,
    });
  } catch (error) {
    console.error("❌ Create Group COA account error:", error);
    res.status(500).json({
      error: "Failed to create Group COA account",
      details: error instanceof Error ? error.message : "Unknown error"
    });
  }
});

// Update Group COA account
router.put("/consolidation-groups/:groupId/chart-of-accounts/:accountId", async (req, res) => {
  console.log("✏️ PUT /consolidation-groups/:groupId/chart-of-accounts/:accountId called");
  try {
    const { accountId } = req.params;
    const updateData = req.body;

    const { GroupCOAService } = await import("../services/GroupCOAService");
    const coaService = new GroupCOAService();
    const account = await coaService.updateGroupCOAAccount(accountId, updateData);

    res.json({
      success: true,
      account,
    });
  } catch (error) {
    console.error("❌ Update Group COA account error:", error);
    res.status(500).json({
      error: "Failed to update Group COA account",
      details: error instanceof Error ? error.message : "Unknown error"
    });
  }
});

// Delete (deactivate) Group COA account
router.delete("/consolidation-groups/:groupId/chart-of-accounts/:accountId", async (req, res) => {
  console.log("🗑️ DELETE /consolidation-groups/:groupId/chart-of-accounts/:accountId called");
  try {
    const { accountId } = req.params;

    const { GroupCOAService } = await import("../services/GroupCOAService");
    const coaService = new GroupCOAService();
    await coaService.deleteGroupCOAAccount(accountId);

    res.json({
      success: true,
      message: "Account deactivated successfully",
    });
  } catch (error) {
    console.error("❌ Delete Group COA account error:", error);
    res.status(500).json({
      error: "Failed to delete Group COA account",
      details: error instanceof Error ? error.message : "Unknown error"
    });
  }
});

// Propagate balance sheet tags from Group COA to member companies
router.post("/consolidation-groups/:groupId/chart-of-accounts/propagate-tags", async (req, res) => {
  console.log("🔄 POST /consolidation-groups/:groupId/chart-of-accounts/propagate-tags called");
  try {
    const { groupId } = req.params;

    const { GroupCOAService } = await import("../services/GroupCOAService");
    const coaService = new GroupCOAService();
    const result = await coaService.propagateTagsToMembers(groupId);

    res.json({
      success: true,
      message: `Successfully propagated tags to ${result.totalCompanies} companies`,
      propagationResult: result,
    });
  } catch (error) {
    console.error("❌ Propagate tags error:", error);
    res.status(500).json({
      error: "Failed to propagate tags",
      details: error instanceof Error ? error.message : "Unknown error"
    });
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

// Clear company data (transactions and optionally COA)
router.post("/:companyId/clear-data", async (req, res) => {
  console.log("🔍 POST /:companyId/clear-data called");
  try {
    const { companyId } = req.params;
    const { clearTransactions = true, clearAccounts = false, confirm = false } = req.body;

    // Safety check - require explicit confirmation
    if (!confirm) {
      return res.status(400).json({
        success: false,
        error: "Data clearing requires explicit confirmation. Set 'confirm: true' in request body.",
      });
    }

    // Verify company exists
    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: { id: true, name: true },
    });

    if (!company) {
      return res.status(404).json({
        success: false,
        error: `Company with ID '${companyId}' not found.`,
      });
    }

    const deletedData: any = {
      companyId,
      companyName: company.name,
      transactionsDeleted: 0,
      accountsDeleted: 0,
    };

    // Use transaction to ensure atomicity
    await prisma.$transaction(async (tx) => {
      if (clearTransactions) {
        console.log(`🗑️  Deleting transactions for company ${company.name}...`);

        // Delete transaction lines first (foreign key constraint)
        const deletedLines = await tx.transactionLine.deleteMany({
          where: {
            transaction: {
              companyId,
            },
          },
        });
        console.log(`   Deleted ${deletedLines.count} transaction lines`);

        // Delete financial transactions
        const deletedTransactions = await tx.financialTransaction.deleteMany({
          where: { companyId },
        });
        console.log(`   Deleted ${deletedTransactions.count} transactions`);

        // Delete invalid transaction records
        const deletedInvalid = await tx.invalidTransactionRecord.deleteMany({
          where: {
            uploadBatch: {
              companyId,
            },
          },
        });
        console.log(`   Deleted ${deletedInvalid.count} invalid records`);

        // Delete upload batches
        const deletedBatches = await tx.uploadBatch.deleteMany({
          where: { companyId },
        });
        console.log(`   Deleted ${deletedBatches.count} upload batches`);

        deletedData.transactionsDeleted = deletedTransactions.count;
        deletedData.transactionLinesDeleted = deletedLines.count;
        deletedData.uploadBatchesDeleted = deletedBatches.count;
      }

      if (clearAccounts) {
        console.log(`🗑️  Deleting accounts for company ${company.name}...`);

        // Only delete accounts if transactions have been cleared first
        if (!clearTransactions) {
          throw new Error(
            "Cannot delete accounts while transactions exist. Set 'clearTransactions: true' to delete both."
          );
        }

        const deletedAccounts = await tx.account.deleteMany({
          where: { companyId },
        });
        console.log(`   Deleted ${deletedAccounts.count} accounts`);

        deletedData.accountsDeleted = deletedAccounts.count;
      }
    });

    console.log(`✅ Data cleared for company ${company.name}`);

    res.json({
      success: true,
      message: `Data cleared successfully for company '${company.name}'`,
      details: deletedData,
    });
  } catch (error: any) {
    console.error("❌ POST /:companyId/clear-data error:", error);
    res.status(500).json({
      success: false,
      error: error.message || "Failed to clear company data",
    });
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

    // IMPORTANT: Also add to consolidation_group_members if parent is in a consolidation group
    const consolidationGroup = await prisma.consolidationGroup.findFirst({
      where: {
        parentCompanyId: parentId,
        isActive: true,
      },
    });

    if (consolidationGroup) {
      console.log(`✅ Parent company is in consolidation group ${consolidationGroup.id}, adding subsidiary to group members...`);

      // Check if member already exists
      const existingMember = await prisma.consolidationGroupMember.findFirst({
        where: {
          consolidationGroupId: consolidationGroup.id,
          companyId: subId,
        },
      });

      if (!existingMember) {
        await prisma.consolidationGroupMember.create({
          data: {
            consolidationGroupId: consolidationGroup.id,
            companyId: subId,
            consolidationPercentage: ownership,
            memberStatus: "active",
            inclusionDate: new Date(),
          },
        });
        console.log(`✅ Added subsidiary to consolidation group members`);
      } else {
        console.log(`⚠️  Subsidiary already exists in consolidation group members`);
      }
    }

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

// Create a new account manually
router.post("/:companyId/accounts", async (req, res) => {
  console.log("🔧 POST /:companyId/accounts called");
  try {
    const { companyId } = req.params;
    const {
      accountCode,
      accountName,
      accountType,
      normalBalance,
      defaultExpenseFunction,
      defaultRevenueType,
      defaultBusinessSegment,
      defaultDepartment,
      balanceSheetCategory,
      financialStatementCategory,
    } = req.body;

    // Validate required fields
    if (!accountCode || !accountName || !accountType) {
      return res.status(400).json({
        success: false,
        message: "Account code, account name, and account type are required",
      });
    }

    // Normalize account type to standard plural forms
    const normalizeAccountType = (type: string): string => {
      const normalizeMap: Record<string, string> = {
        "Asset": "Assets",
        "asset": "Assets",
        "Liability": "Liabilities",
        "liability": "Liabilities",
        "equity": "Equity",
        "revenue": "Revenue",
        "expense": "Expense",
        "cogs": "COGS",
        "Cost of Revenue": "COGS",
      };
      return normalizeMap[type] || type;
    };

    const normalizedAccountType = normalizeAccountType(accountType);

    // Validate account type
    const validAccountTypes = [
      "Assets",
      "Liabilities",
      "Equity",
      "Revenue",
      "Expense",
      "COGS",
      "Retained Earnings",
    ];
    if (!validAccountTypes.includes(normalizedAccountType)) {
      return res.status(400).json({
        success: false,
        message: `Invalid account type. Must be one of: ${validAccountTypes.join(", ")}`,
      });
    }

    // SINGLETON VALIDATION: Only one Retained Earnings account per company
    if (normalizedAccountType === "Retained Earnings") {
      const existingRE = await prisma.account.findFirst({
        where: {
          companyId,
          accountType: "Retained Earnings",
          isActive: true,
        },
      });

      if (existingRE) {
        return res.status(400).json({
          success: false,
          message:
            "Only one Retained Earnings account is allowed per company. An active Retained Earnings account already exists.",
          existingAccount: {
            id: existingRE.id,
            accountCode: existingRE.accountCode,
            accountName: existingRE.accountName,
          },
        });
      }
    }

    // Check if account code already exists for this company
    const existingAccount = await prisma.account.findFirst({
      where: {
        companyId,
        accountCode,
      },
    });

    if (existingAccount) {
      return res.status(400).json({
        success: false,
        message: `Account code ${accountCode} already exists for this company`,
      });
    }

    // Determine normal balance if not provided
    let finalNormalBalance = normalBalance;
    if (!finalNormalBalance) {
      if (["Assets", "Expense", "COGS"].includes(normalizedAccountType)) {
        finalNormalBalance = "debit";
      } else {
        finalNormalBalance = "credit";
      }
    }

    // Create the account
    const newAccount = await prisma.account.create({
      data: {
        companyId,
        accountCode,
        accountName,
        accountType: normalizedAccountType,
        normalBalance: finalNormalBalance,
        isActive: true,
        defaultExpenseFunction: defaultExpenseFunction || null,
        defaultRevenueType: defaultRevenueType || null,
        defaultBusinessSegment: defaultBusinessSegment || null,
        defaultDepartment: defaultDepartment || null,
        balanceSheetCategory: balanceSheetCategory || null,
        financialStatementCategory: financialStatementCategory || null,
        approvalStatus: "approved",
      },
    });

    res.json({
      success: true,
      message: "Account created successfully",
      account: newAccount,
    });
  } catch (error: any) {
    console.error("❌ POST /:companyId/accounts error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to create account",
      error: error.message,
    });
  }
});

// Update a specific account
router.patch("/:companyId/accounts/:accountId", async (req, res) => {
  console.log("🔧 PATCH /:companyId/accounts/:accountId called");
  try {
    const { companyId, accountId } = req.params;
    const {
      accountCode,
      accountName,
      accountType,
      defaultExpenseFunction,
      defaultRevenueType,
      defaultBusinessSegment,
      defaultDepartment,
      balanceSheetCategory,
      financialStatementCategory,
      cashFlowCategory,
      cashFlowLineItem,
      expenseSubCategory,
      isActive,
      isIntercompany,
      intercompanyType,
      intercompanyCounterparty,
      eliminateOnConsolidation,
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

    // If changing account code, check uniqueness within the company
    if (accountCode && accountCode !== existingAccount.accountCode) {
      const duplicate = await prisma.account.findFirst({
        where: {
          companyId,
          accountCode,
          id: { not: accountId },
        },
      });
      if (duplicate) {
        return res.status(409).json({
          success: false,
          message: `Account code "${accountCode}" is already used by another account (${duplicate.accountName})`,
        });
      }
    }

    // Normalize account type if provided
    const normalizeAccountType = (type: string): string => {
      const normalizeMap: Record<string, string> = {
        "Asset": "Assets",
        "asset": "Assets",
        "Liability": "Liabilities",
        "liability": "Liabilities",
        "equity": "Equity",
        "revenue": "Revenue",
        "expense": "Expense",
        "cogs": "COGS",
        "Cost of Revenue": "COGS",
      };
      return normalizeMap[type] || type;
    };

    const normalizedAccountType = accountType ? normalizeAccountType(accountType) : undefined;

    // If changing account type to Retained Earnings, validate singleton rule
    if (normalizedAccountType === "Retained Earnings" && existingAccount.accountType !== "Retained Earnings") {
      const existingRE = await prisma.account.findFirst({
        where: {
          companyId,
          accountType: "Retained Earnings",
          isActive: true,
          id: { not: accountId }, // Exclude current account
        },
      });

      if (existingRE) {
        return res.status(400).json({
          success: false,
          message:
            "Only one Retained Earnings account is allowed per company. An active Retained Earnings account already exists.",
          existingAccount: {
            id: existingRE.id,
            accountCode: existingRE.accountCode,
            accountName: existingRE.accountName,
          },
        });
      }
    }

    // Update the account
    const updatedAccount = await prisma.account.update({
      where: { id: accountId },
      data: {
        ...(accountCode && { accountCode }),
        ...(accountName && { accountName }),
        ...(normalizedAccountType && { accountType: normalizedAccountType }),
        ...(defaultExpenseFunction !== undefined && {
          defaultExpenseFunction: defaultExpenseFunction || null,
        }),
        ...(defaultRevenueType !== undefined && {
          defaultRevenueType: defaultRevenueType || null,
        }),
        ...(defaultBusinessSegment !== undefined && {
          defaultBusinessSegment: defaultBusinessSegment || null,
        }),
        ...(defaultDepartment !== undefined && {
          defaultDepartment: defaultDepartment || null,
        }),
        ...(balanceSheetCategory !== undefined && {
          balanceSheetCategory: balanceSheetCategory || null,
        }),
        ...(financialStatementCategory !== undefined && {
          financialStatementCategory: financialStatementCategory || null,
        }),
        ...(cashFlowCategory !== undefined && {
          cashFlowCategory: cashFlowCategory || null,
        }),
        ...(cashFlowLineItem !== undefined && {
          cashFlowLineItem: cashFlowLineItem || null,
        }),
        ...(expenseSubCategory !== undefined && {
          expenseSubCategory: expenseSubCategory || null,
        }),
        ...(isActive !== undefined && { isActive }),
        ...(isIntercompany !== undefined && { isIntercompany }),
        ...(intercompanyType !== undefined && {
          intercompanyType: intercompanyType || null,
        }),
        ...(intercompanyCounterparty !== undefined && {
          intercompanyCounterparty: intercompanyCounterparty || null,
        }),
        ...(eliminateOnConsolidation !== undefined && { eliminateOnConsolidation }),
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

// Delete a specific account (only if no activity)
router.delete("/:companyId/accounts/:accountId", async (req, res) => {
  console.log("🗑️ DELETE /:companyId/accounts/:accountId called");
  try {
    const { companyId, accountId } = req.params;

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

    // Check if account has any transaction lines (activity)
    const transactionLineCount = await prisma.transactionLine.count({
      where: {
        accountId,
      },
    });

    if (transactionLineCount > 0) {
      return res.status(400).json({
        success: false,
        message: `Cannot delete account with activity. This account has ${transactionLineCount} transaction line(s). Consider marking it as inactive instead.`,
        transactionCount: transactionLineCount,
      });
    }

    // Delete the account
    await prisma.account.delete({
      where: { id: accountId },
    });

    res.json({
      success: true,
      message: `Account ${existingAccount.accountCode} - ${existingAccount.accountName} deleted successfully`,
      deletedAccount: {
        id: existingAccount.id,
        accountCode: existingAccount.accountCode,
        accountName: existingAccount.accountName,
      },
    });
  } catch (error) {
    console.error("❌ DELETE /:companyId/accounts/:accountId error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to delete account",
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
