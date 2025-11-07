import express from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import prisma from "../config/database";
import { FileProcessor } from "../services/fileProcessor";
import { ClassificationEngine } from "../services/classificationEngine";

const router = express.Router();

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = "uploads/";
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  },
});

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB limit
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = [".xlsx", ".xls", ".csv"];
    const fileExt = path.extname(file.originalname).toLowerCase();

    if (allowedTypes.includes(fileExt)) {
      cb(null, true);
    } else {
      cb(new Error("Only Excel and CSV files are allowed"));
    }
  },
});

// Test endpoint
router.get("/test", (req, res) => {
  res.json({
    message: "Upload routes working!",
    timestamp: new Date().toISOString(),
  });
});

// GL Upload endpoint
router.post("/gl", upload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No file uploaded" });
    }

    const { companyId } = req.body;

    if (!companyId) {
      return res.status(400).json({ error: "Company ID is required" });
    }

    // Create upload batch record
    const uploadBatch = await prisma.uploadBatch.create({
      data: {
        companyId: companyId,
        uploadType: "gl_upload",
        fileName: req.file.originalname,
        fileSize: req.file.size,
        processingStatus: "uploaded",
        validationStatus: "pending",
      },
    });

    res.json({
      success: true,
      message: "File uploaded successfully",
      uploadBatch: {
        id: uploadBatch.id,
        fileName: uploadBatch.fileName,
        fileSize: uploadBatch.fileSize,
        status: uploadBatch.processingStatus,
      },
    });
  } catch (error) {
    console.error("Upload error:", error);
    res.status(500).json({
      error: "Upload failed",
      details: error instanceof Error ? error.message : "Unknown error",
    });
  }
});

// Process uploaded GL file
router.post("/process/:uploadId", async (req, res) => {
  try {
    const { uploadId } = req.params;

    // Get the upload batch record
    const uploadBatch = await prisma.uploadBatch.findUnique({
      where: { id: uploadId },
      include: { company: true },
    });

    if (!uploadBatch) {
      return res.status(404).json({ error: "Upload batch not found" });
    }

    if (!uploadBatch.fileName) {
      return res
        .status(400)
        .json({ error: "No file associated with this upload" });
    }

    // Check if file exists (files are saved with unique names)
    // Check if file exists (files are saved with unique names)
    const uploadDir = "uploads/";
    const files = fs.readdirSync(uploadDir);

    // Find file by creation time matching upload time (within 5 seconds)
    let uploadFile: string | undefined;
    const uploadTime = new Date(uploadBatch.uploadedAt).getTime();

    for (const file of files) {
      const stats = fs.statSync(`${uploadDir}${file}`);
      const fileTime = stats.birthtime.getTime();
      const timeDiff = Math.abs(uploadTime - fileTime);

      // If file was created within 5 seconds of upload and has correct extension
      if (timeDiff <= 5000 && file.endsWith(".csv")) {
        uploadFile = file;
        break;
      }
    }

    console.log(
      `Looking for file for upload at ${uploadBatch.uploadedAt}, found: ${uploadFile}`
    );
    const actualFilePath = `uploads/${uploadFile}`;

    // Process the file
    const processor = new FileProcessor();
    const result = await processor.processGLFile(
      actualFilePath,
      uploadBatch.fileName
    );

    // If processing was successful, save transactions to database
    if (result.success) {
      await processor.saveTransactionsToDatabase(
        result.transactions,
        uploadBatch.companyId,
        uploadBatch.id
      );
    }

    // Update upload batch with processing results
    await prisma.uploadBatch.update({
      where: { id: uploadId },
      data: {
        processingStatus: result.success ? "completed" : "failed",
        validationStatus: result.errors.length === 0 ? "passed" : "failed",
        totalRecords: result.summary.totalRecords,
        processedRecords: result.success ? result.summary.totalRecords : 0,
        failedRecords: result.success ? 0 : result.summary.totalRecords,
        validationErrors: result.errors.length > 0 ? result.errors : undefined,
        validationWarnings:
          result.warnings.length > 0 ? result.warnings : undefined,
        processedAt: new Date(),
        metadata: {
          period:
            result.transactions.length > 0
              ? result.transactions[0].transaction_date.substring(0, 7)
              : "2024-07",
        },
      },
    });

    res.json({
      success: result.success,
      message: result.success
        ? "File processed successfully"
        : "File processing failed",
      uploadBatch: {
        id: uploadBatch.id,
        fileName: uploadBatch.fileName,
        company: uploadBatch.company.name,
        processingStatus: result.success ? "completed" : "failed",
      },
      processingResult: {
        summary: result.summary,
        errors: result.errors,
        warnings: result.warnings,
        sampleTransactions: result.transactions.slice(0, 5), // Show first 5 transactions
      },
    });
  } catch (error) {
    console.error("File processing error:", error);
    res.status(500).json({
      error: "Processing failed",
      details: error instanceof Error ? error.message : "Unknown error",
    });
  }
});

// Debug endpoint to see uploaded files
router.get("/debug/files", (req, res) => {
  try {
    const uploadDir = "uploads/";
    if (!fs.existsSync(uploadDir)) {
      return res.json({ error: "Upload directory does not exist", files: [] });
    }

    const files = fs.readdirSync(uploadDir);
    const fileDetails = files.map((file) => {
      const stats = fs.statSync(`${uploadDir}${file}`);
      return {
        name: file,
        size: stats.size,
        created: stats.birthtime,
      };
    });

    res.json({
      uploadDir: uploadDir,
      totalFiles: files.length,
      files: fileDetails,
    });
  } catch (error) {
    res
      .status(500)
      .json({ error: "Failed to read upload directory", details: error });
  }
});

// Classify processed transactions
router.post("/classify/:uploadId", async (req, res) => {
  try {
    const { uploadId } = req.params;

    // Verify upload batch exists and is processed
    const uploadBatch = await prisma.uploadBatch.findUnique({
      where: { id: uploadId },
      include: { company: true },
    });

    if (!uploadBatch) {
      return res.status(404).json({ error: "Upload batch not found" });
    }

    if (uploadBatch.processingStatus !== "completed") {
      return res.status(400).json({
        error: "Upload must be processed before classification",
        currentStatus: uploadBatch.processingStatus,
      });
    }

    // Run classification engine
    const classificationEngine = new ClassificationEngine();
    const result = await classificationEngine.processTransactionClassifications(
      uploadBatch.companyId,
      uploadId
    );

    // Generate function-based summary
    const metadata = uploadBatch.metadata as any;
    const period = metadata?.period || "2024-07"; // Default period
    const summary = await classificationEngine.generateFunctionBasedSummary(
      uploadBatch.companyId,
      period
    );

    res.json({
      success: result.success,
      message: result.success
        ? "Transactions classified successfully"
        : "Classification completed with errors",
      uploadBatch: {
        id: uploadBatch.id,
        fileName: uploadBatch.fileName,
        company: uploadBatch.company.name,
      },
      classificationResult: {
        processedLines: result.processedLines,
        classifications: result.classifications,
        summary: result.summary,
        errors: result.errors,
        warnings: result.warnings,
      },
      functionBasedSummary: summary,
    });
  } catch (error) {
    console.error("Classification error:", error);
    res.status(500).json({
      error: "Classification failed",
      details: error instanceof Error ? error.message : "Unknown error",
    });
  }
});

// Generate function-based P&L report
router.get("/report/function-pl/:companyId/:period", async (req, res) => {
  try {
    const { companyId, period } = req.params;

    const classificationEngine = new ClassificationEngine();
    const summary = await classificationEngine.generateFunctionBasedSummary(
      companyId,
      period
    );

    // Calculate key metrics
    const totalOperatingExpenses =
      summary.rdExpenses + summary.smExpenses + summary.gaExpenses;
    const grossProfit = summary.totalRevenue - summary.cogsExpenses;
    const operatingIncome = grossProfit - totalOperatingExpenses;
    const netIncome = operatingIncome; // Simplified for now

    const report = {
      company: await prisma.company.findUnique({ where: { id: companyId } }),
      period: period,

      // Revenue section
      revenue: {
        productSales: summary.productSales,
        serviceRevenue: summary.serviceRevenue,
        licenseRevenue: summary.licenseRevenue,
        otherRevenue: summary.otherRevenue,
        totalRevenue: summary.totalRevenue,
      },

      // Cost of goods sold
      costOfGoodsSold: summary.cogsExpenses,
      grossProfit: grossProfit,
      grossMargin:
        summary.totalRevenue > 0
          ? (grossProfit / summary.totalRevenue) * 100
          : 0,

      // Operating expenses by function
      operatingExpenses: {
        researchAndDevelopment: {
          amount: summary.rdExpenses,
          transactions: summary.rdTransactions,
          percentage:
            totalOperatingExpenses > 0
              ? (summary.rdExpenses / totalOperatingExpenses) * 100
              : 0,
        },
        salesAndMarketing: {
          amount: summary.smExpenses,
          transactions: summary.smTransactions,
          percentage:
            totalOperatingExpenses > 0
              ? (summary.smExpenses / totalOperatingExpenses) * 100
              : 0,
        },
        generalAndAdministrative: {
          amount: summary.gaExpenses,
          transactions: summary.gaTransactions,
          percentage:
            totalOperatingExpenses > 0
              ? (summary.gaExpenses / totalOperatingExpenses) * 100
              : 0,
        },
        totalOperatingExpenses: totalOperatingExpenses,
      },

      // Profitability metrics
      operatingIncome: operatingIncome,
      operatingMargin:
        summary.totalRevenue > 0
          ? (operatingIncome / summary.totalRevenue) * 100
          : 0,
      netIncome: netIncome,
      netMargin:
        summary.totalRevenue > 0 ? (netIncome / summary.totalRevenue) * 100 : 0,
    };

    res.json({
      success: true,
      report: report,
    });
  } catch (error) {
    console.error("Report generation error:", error);
    res.status(500).json({
      error: "Report generation failed",
      details: error instanceof Error ? error.message : "Unknown error",
    });
  }
});

export default router;
