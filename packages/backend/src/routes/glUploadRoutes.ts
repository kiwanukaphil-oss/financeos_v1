// routes/glUploadRoutes.ts
import express, { Request, Response, NextFunction } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import { UploadBatchManager } from "../services/gl-processor/database/UploadBatchManager";
import { FinancialReportingService } from "../services/reporting/FinancialReportingService";
import { PrismaClient } from "@prisma/client";
import { glProcessingQueue } from "../services/queue"; // Import the job queue
import { TemplateService } from "../services/TemplateService"; // NEW: Import the template service
import { DateUtils } from "../services/gl-processor/utils/DateUtils";

// Extend Express Request type to include user (matches AuthUser from middleware/auth)
declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        email: string;
        role: string;
        companyId?: string;
      };
    }
  }
}

// Add these type definitions after your imports
type TransactionWithLines = {
  id: string;
  companyId: string;
  period: string;
  uploadBatchId: string | null;
  transactionType: string;
  transactionDate: string; // ISO format YYYY-MM-DD
  referenceNumber: string;
  description: string;
  totalAmountFunctional: any;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string | null;
  transactionLines: Array<{
    id: string;
    transactionId: string;
    accountId: string;
    lineNumber: number;
    debitAmountFunctional: any;
    creditAmountFunctional: any;
    description: string;
    account: {
      id: string;
      accountCode: string;
      accountName: string;
      accountType: string;
    };
  }>;
};

const router = express.Router();
const prisma = new PrismaClient();
const uploadBatchManager = new UploadBatchManager(prisma);
const financialReportingService = new FinancialReportingService();

// Configure Multer for file uploads
const upload = multer({
  dest: "uploads/temp/",
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowedTypes = [".csv", ".xls", ".xlsx"];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowedTypes.includes(ext)) {
      cb(null, true);
    } else {
      cb(
        new Error(
          `Unsupported file type: ${ext}. Only Excel (.xlsx, .xls) and CSV files are supported.`
        )
      );
    }
  },
});

// Placeholder for authentication middleware
// Remove or modify the hardcoded authentication middleware
const authenticateUser = (req: Request, res: Response, next: NextFunction) => {
  // For now, we'll use a simple approach that doesn't hardcode data
  // but still allows development to continue

  // Extract company ID from the URL parameters
  const companyId = req.params.companyId;

  // If there's no company ID in the URL, but we need one, we'll handle this per endpoint
  // For now, set a basic user context
  (req as any).user = {
    id: "temp_user", // This will be replaced with real user ID later
    // Only set companyId if it exists in the request
    ...(companyId && { companyId }),
  };

  next();
};

// For endpoints that specifically need a company ID from the URL
const requireCompanyFromUrl = (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const { companyId } = req.params;

  if (!companyId) {
    return res.status(400).json({
      success: false,
      message: "Company ID is required in the URL path",
    });
  }

  // Update the user context with the company ID
  if (req.user) {
    (req as any).user.companyId = companyId;
  }

  next();
};

/**
 * Helper function to update batch with detailed error information
 */
const updateBatchWithError = async (
  uploadBatchId: string,
  fileName: string,
  errorCode: string,
  message: string,
  suggestedAction: string = "Check file and try again."
) => {
  try {
    await uploadBatchManager.updateUploadBatchResults(uploadBatchId, {
      success: false,
      uploadBatchId: uploadBatchId,
      fileName: fileName,
      totalRows: 0,
      validRows: 0,
      invalidRows: 0,
      totalDebits: 0,
      totalCredits: 0,
      trialBalanceVariance: 0,
      isBalanced: false,
      newAccountsDetected: 0,
      newAccountsReport: [],
      errors: [
        {
          rowNumber: 0,
          field: "system",
          errorCode: errorCode,
          message: message,
          severity: "critical",
          suggestedAction: suggestedAction,
        },
      ],
      warnings: [],
      period: "N/A",
      processingTimeMs: 0,
    });
  } catch (dbError) {
    console.error(
      `Failed to update batch status after error for batch ${uploadBatchId}:`,
      dbError
    );
  }
};

/**
 * POST /api/gl-upload/upload
 * Initiates a GL file upload by adding a job to the queue.
 * Returns 202 Accepted immediately with extensive error handling.
 */
router.post(
  "/upload",
  authenticateUser,
  upload.single("glFile"),
  async (req: Request, res: Response) => {
    if (!req.file) {
      return res
        .status(400)
        .json({ success: false, message: "No file uploaded." });
    }

    const companyId = req.body.companyId;

    if (!companyId) {
      return res.status(400).json({
        success: false,
        message: "Company ID is required. Please select a company.",
      });
    }

    if (!req.user || !req.user.id) {
      return res.status(401).json({
        success: false,
        message: "User not authenticated.",
      });
    }

    let uploadBatchId: string | undefined;
    const { path: filePath, originalname: fileName } = req.file;
    const uploadedBy = req.user.id;

    try {
      const company = await prisma.company.findUnique({
        where: { id: companyId },
        select: { id: true, name: true },
      });

      if (!company) {
        return res.status(400).json({
          success: false,
          message: `Company with ID '${companyId}' not found.`,
        });
      }

      // Auto-cancel any in-progress batches for this company before creating a new one
      try {
        const activeStatuses = [
          "queued",
          "parsing",
          "processing",
          "waiting_for_approval",
        ];

        const openBatches = await prisma.uploadBatch.findMany({
          where: {
            companyId,
            processingStatus: { in: activeStatuses },
          },
          select: { id: true, filePath: true, fileName: true },
        });

        if (openBatches.length > 0) {
          const openIds = openBatches.map((b) => b.id);
          console.log(
            `Auto-canceling ${openIds.length} in-progress batch(es) for company ${companyId}: ${openIds.join(",")}`
          );

          // Delete old temporary files to prevent confusion
          for (const batch of openBatches) {
            if (batch.filePath && fs.existsSync(batch.filePath)) {
              try {
                fs.unlinkSync(batch.filePath);
                console.log(`🗑️  Deleted old temp file: ${batch.fileName} (${batch.filePath})`);
              } catch (fileErr) {
                console.warn(`Could not delete old temp file ${batch.filePath}:`, fileErr);
              }
            }
          }

          await prisma.uploadBatch.updateMany({
            where: { id: { in: openIds } },
            data: { processingStatus: "canceled" },
          });

          // Best-effort purge of queue jobs for those batches
          try {
            const states = [
              "waiting",
              "active",
              "delayed",
              "completed",
              "failed",
            ] as const;
            const jobs = await glProcessingQueue.getJobs(states as any);
            let removed = 0;
            for (const job of jobs) {
              const data: any = job.data || {};
              if (data.uploadBatchId && openIds.includes(data.uploadBatchId)) {
                try { await job.remove(); removed++; } catch {}
              }
            }
            if (removed > 0) {
              console.log(`🗑️  Removed ${removed} queued job(s) for canceled prior batch(es).`);
            }
          } catch (qe) {
            console.warn("Queue purge during auto-cancel failed (non-fatal):", qe);
          }
        }
      } catch (autoCancelErr) {
        console.warn("Auto-cancel of prior batches failed (non-fatal):", autoCancelErr);
      }

      console.log(
        `Received upload request for ${fileName} from company ${company.name} (${companyId}). Enqueuing for processing.`
      );

      const uploadBatch = await uploadBatchManager.createUploadBatch(
        companyId,
        fileName,
        filePath,
        uploadedBy,
        "queued"
      );
      uploadBatchId = uploadBatch.id;

      try {
        await glProcessingQueue.add("process-new-upload", {
          uploadBatchId: uploadBatch.id,
          filePath,
          fileName,
          companyId,
          uploadedBy,
        });

        console.log(
          `Successfully enqueued processing job for batch ${uploadBatchId}`
        );
      } catch (queueError: any) {
        console.error(
          `Failed to enqueue job for batch ${uploadBatchId}:`,
          queueError
        );

        await updateBatchWithError(
          uploadBatchId,
          fileName,
          "QUEUE_ENQUEUE_FAILED",
          `Failed to enqueue processing job: ${
            queueError.message || "Unknown queue error"
          }`,
          "Contact support or try uploading again."
        );

        fs.unlink(filePath, (err) => {
          if (err) {
            console.error(
              `Error deleting temporary file ${filePath} after queue error:`,
              err
            );
          }
        });

        return res.status(500).json({
          success: false,
          message: "Failed to queue file for processing. Please try again.",
        });
      }

      res.status(202).json({
        success: true,
        message:
          "File upload accepted. Processing has been queued in the background.",
        uploadBatchId: uploadBatch.id,
        status: "queued",
      });
    } catch (error: any) {
      console.error("Error initiating GL file upload:", error);

      fs.unlink(filePath, (err) => {
        if (err) {
          console.error(
            `Error deleting temporary file ${filePath} after initial error:`,
            err
          );
        }
      });

      if (uploadBatchId) {
        await updateBatchWithError(
          uploadBatchId,
          fileName,
          "UPLOAD_INITIATION_FAILED",
          `File upload initiation failed: ${error.message || "Unknown error"}`,
          "Check file and try again."
        );
      }

      return res.status(500).json({
        success: false,
        message:
          error.message ||
          "Internal server error during file upload initiation.",
      });
    }
  }
);

// --- Template Download Endpoint ---

/**
 * NEW: GET /api/gl-upload/templates/download
 * Generates and provides the standard GL Upload Excel template for download.
 */
router.get("/templates/download", (req: Request, res: Response) => {
  try {
    const templateBuffer = TemplateService.generateGLTemplateBuffer();
    const fileName = "FinanceOS_GL_Template.xlsx";

    // Set the response headers to trigger a file download in the browser
    res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );

    // Send the generated file buffer as the response
    res.send(templateBuffer);
  } catch (error) {
    console.error("Error generating GL template:", error);
    res
      .status(500)
      .json({ success: false, message: "Could not generate template." });
  }
});

// Add this as a new endpoint to create the template
router.post("/setup/create-template", async (req: Request, res: Response) => {
  try {
    // Check if template already exists
    const existingTemplate = await prisma.gLUploadTemplate.findFirst({
      where: { isActive: true, isCurrentVersion: true },
    });

    if (existingTemplate) {
      return res.json({
        success: true,
        message: "Template already exists",
        template: existingTemplate,
      });
    }

    // Create the default GL upload template
    const template = await prisma.gLUploadTemplate.create({
      data: {
        templateName: "Standard GL Upload Template",
        templateVersion: "1.0",
        isActive: true,
        isCurrentVersion: true,
        requiredColumns: [
          { name: "Date", dataType: "string", isRequired: true },
          { name: "Account Code", dataType: "string", isRequired: true },
          { name: "Account Name", dataType: "string", isRequired: true },
          { name: "Description", dataType: "string", isRequired: true },
          { name: "Debit Amount", dataType: "number", isRequired: false },
          { name: "Credit Amount", dataType: "number", isRequired: false },
          { name: "Reference", dataType: "string", isRequired: true },
        ],
        optionalColumns: [
          { name: "Department", dataType: "string", isRequired: false },
          { name: "Project Code", dataType: "string", isRequired: false },
          { name: "Notes", dataType: "string", isRequired: false },
          { name: "Expense Function", dataType: "string", isRequired: false },
          { name: "Revenue Type", dataType: "string", isRequired: false },
          { name: "Business Segment", dataType: "string", isRequired: false },
          { name: "Cost Center", dataType: "string", isRequired: false },
        ],
        validationRules: {
          date_validation: {
            max_future_years: 1,
            min_past_years: 3,
          },
          amount_validation: {
            no_negative_debits: false,
            no_negative_credits: false,
            max_amount: 999999999999.99,
            min_amount: -999999999999.99,
          },
          business_rules: {
            reference_uniqueness: {
              auto_generate_if_empty: true,
            },
          },
        },
        createdBy: "system",
      },
    });

    res.json({
      success: true,
      message: "GL upload template created successfully",
      template,
    });
  } catch (error: any) {
    console.error("Error creating GL template:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to create template",
    });
  }
});

/**
 * GET /api/upload/history
 * Get upload history (used by the viewer to show upload batches)
 */
router.get("/upload/history", async (req: Request, res: Response) => {
  try {
    const uploads = await prisma.uploadBatch.findMany({
      include: {
        company: {
          select: { id: true, name: true, functionalCurrency: true },
        },
      },
      orderBy: { uploadedAt: "desc" },
    });

    // Convert BigInt fields to numbers and ensure JSON fields are properly serialized
    const serializedUploads = uploads.map((upload) => ({
      ...upload,
      fileSize: Number(upload.fileSize),
      totalDebits: upload.totalDebits ? Number(upload.totalDebits) : null,
      totalCredits: upload.totalCredits ? Number(upload.totalCredits) : null,
      trialBalanceVariance: upload.trialBalanceVariance
        ? Number(upload.trialBalanceVariance)
        : null,
      validationErrors: upload.validationErrors || [],
      validationWarnings: upload.validationWarnings || [],
    }));

    res.json({ uploads: serializedUploads });
  } catch (error: any) {
    console.error("Error fetching upload history:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to fetch upload history",
    });
  }
});

// Add these endpoints to your glUploadRoutes.ts

/**
 * GET /api/companies/:companyId/transactions
 * Get financial transactions for a company with optional filtering
 */
router.get(
  "/companies/:companyId/transactions",
  authenticateUser,
  requireCompanyFromUrl,
  async (req: Request, res: Response) => {
    try {
      const { companyId } = req.params;
      const { period, search, accountId } = req.query;

      // First, check if the company exists
      const company = await prisma.company.findUnique({
        where: { id: companyId },
        select: { id: true, name: true },
      });

      if (!company) {
        return res.status(404).json({
          success: false,
          message: `Company with ID '${companyId}' not found. Please check the company ID or create the company first.`,
        });
      }

      // Build the where clause for filtering
      const where: any = { companyId };

      if (period && typeof period === "string") {
        where.period = period;
      }

      if (search && typeof search === "string") {
        where.OR = [
          { referenceNumber: { contains: search, mode: "insensitive" } },
          { description: { contains: search, mode: "insensitive" } },
        ];
      }

      // Fetch transactions with their lines
      // Using 'lines' because that's the relation name in your Prisma schema
      const transactions = await prisma.financialTransaction.findMany({
        where,
        include: {
          lines: {
            include: {
              account: {
                select: {
                  id: true,
                  accountCode: true,
                  accountName: true,
                  accountType: true,
                },
              },
            },
            orderBy: { lineNumber: "asc" },
          },
        },
        orderBy: { transactionDate: "desc" },
        take: 100, // Limit results for performance
      });

      // Filter by account if specified
      let filteredTransactions = transactions;
      if (accountId && typeof accountId === "string") {
        filteredTransactions = transactions.filter((transaction) =>
          transaction.lines?.some((line) => line.accountId === accountId)
        );
      }

      // Convert Decimal fields to numbers for JSON serialization
      const serializedTransactions = filteredTransactions.map(
        (transaction) => ({
          ...transaction,
          totalAmountFunctional: transaction.totalAmountFunctional
            ? Number(transaction.totalAmountFunctional)
            : 0,
          lines: transaction.lines.map((line) => ({
            ...line,
            debitAmountFunctional: line.debitAmountFunctional
              ? Number(line.debitAmountFunctional)
              : 0,
            creditAmountFunctional: line.creditAmountFunctional
              ? Number(line.creditAmountFunctional)
              : 0,
          })),
        })
      );

      res.json({
        success: true,
        transactions: serializedTransactions,
        count: serializedTransactions.length,
        companyName: company.name,
      });
    } catch (error: any) {
      console.error(
        `Error fetching transactions for company ${req.params.companyId}:`,
        error
      );
      res.status(500).json({
        success: false,
        message: error.message || "Failed to fetch transactions",
        // Include more details in development
        ...(process.env.NODE_ENV === "development" && {
          error: error.stack,
          hint: "Check if your database is running and the company exists",
        }),
      });
    }
  }
);

/**
 * GET /api/gl-upload/companies/:companyId
 * Get company details including currency
 */
router.get(
  "/companies/:companyId",
  authenticateUser,
  requireCompanyFromUrl,
  async (req: Request, res: Response) => {
    try {
      const { companyId } = req.params;

      const company = await prisma.company.findUnique({
        where: { id: companyId },
        select: {
          id: true,
          name: true,
          currency: true,
          presentationCurrency: true,
          functionalCurrency: true,
        },
      });

      if (!company) {
        return res.status(404).json({
          success: false,
          message: `Company with ID '${companyId}' not found.`,
        });
      }

      res.json({
        success: true,
        company,
      });
    } catch (error: any) {
      console.error("Error fetching company:", error);
      res.status(500).json({
        success: false,
        message: error.message || "Failed to fetch company",
      });
    }
  }
);

/**
 * GET /api/companies/:companyId/accounts
 * Get all accounts for a company
 */
router.get(
  "/companies/:companyId/accounts",
  authenticateUser,
  requireCompanyFromUrl,
  async (req: Request, res: Response) => {
    try {
      const { companyId } = req.params;

      // Verify company exists
      const company = await prisma.company.findUnique({
        where: { id: companyId },
        select: { id: true, name: true },
      });

      if (!company) {
        return res.status(404).json({
          success: false,
          message: `Company with ID '${companyId}' not found.`,
        });
      }

      const accounts = await prisma.account.findMany({
        where: { companyId },
        select: {
          id: true,
          accountCode: true,
          accountName: true,
          accountType: true,
          normalBalance: true,
          isActive: true,
          financialStatementCategory: true,
          defaultExpenseFunction: true,
          defaultRevenueType: true,
        },
        orderBy: { accountCode: "asc" },
      });

      res.json({
        success: true,
        accounts,
        count: accounts.length,
        companyName: company.name,
      });
    } catch (error: any) {
      console.error(
        `Error fetching accounts for company ${req.params.companyId}:`,
        error
      );
      res.status(500).json({
        success: false,
        message: error.message || "Failed to fetch accounts",
        ...(process.env.NODE_ENV === "development" && {
          error: error.stack,
        }),
      });
    }
  }
);

/**
 * GET /api/gl-upload/batches/:batchId/status
 * New endpoint for clients to poll the status of an upload batch.
 */
router.get(
  "/batches/:batchId/status",
  authenticateUser,
  async (req: Request, res: Response) => {
    const { batchId } = req.params;

    try {
      const summary = await uploadBatchManager.getUploadBatchSummary(batchId);
      if (!summary) {
        return res
          .status(404)
          .json({ success: false, message: "Upload batch not found." });
      }
      return res
        .status(200)
        .json({ success: true, status: summary.processingStatus, summary });
    } catch (error: any) {
      console.error(`Error fetching batch status for ${batchId}:`, error);
      return res.status(500).json({
        success: false,
        message: error.message || "Internal server error.",
      });
    }
  }
);

/**
 * GET /api/gl-upload/batches/:batchId/new-accounts
 * Retrieves the new accounts report for a specific upload batch.
 */
router.get(
  "/batches/:batchId/new-accounts",
  authenticateUser,
  async (req: Request, res: Response) => {
    const { batchId } = req.params;

    try {
      const batch = await uploadBatchManager.getUploadBatchDetails(batchId);

      if (!batch) {
        return res
          .status(404)
          .json({ success: false, message: "Upload batch not found." });
      }

      if (batch.processingStatus !== "waiting_for_approval") {
        return res.status(400).json({
          success: false,
          message: "This batch is not awaiting new account approval.",
        });
      }

      return res.status(200).json({
        success: true,
        uploadBatchId: batch.id,
        newAccountsReport: batch.newAccountsReport,
        status: batch.newAccountsStatus,
      });
    } catch (error: any) {
      console.error(
        `Error retrieving new accounts for batch ${batchId}:`,
        error
      );
      return res.status(500).json({
        success: false,
        message: error.message || "Internal server error.",
      });
    }
  }
);

/**
 * GET /api/gl-upload/queue/status
 * Returns BullMQ job counts and small samples of waiting/active/delayed jobs.
 */
router.get(
  "/queue/status",
  authenticateUser,
  async (req: Request, res: Response) => {
    try {
      // Counts across common states
      const counts = await (glProcessingQueue as any).getJobCounts(
        "waiting",
        "active",
        "delayed",
        "completed",
        "failed",
        "paused"
      );

      // Helper to shape job samples
      const shape = async (jobs: any[]) =>
        Promise.all(
          jobs.map(async (job: any) => ({
            id: job.id,
            name: job.name,
            batchId: (job.data || {}).uploadBatchId,
            fileName: (job.data || {}).fileName,
            timestamp: job.timestamp
              ? new Date(job.timestamp).toISOString()
              : undefined,
          }))
        );

      // Small samples (up to 10 each) for quick visibility
      const [waitingJobs, activeJobs, delayedJobs] = await Promise.all([
        (glProcessingQueue as any).getJobs(["waiting"], 0, 9),
        (glProcessingQueue as any).getJobs(["active"], 0, 9),
        (glProcessingQueue as any).getJobs(["delayed"], 0, 9),
      ]);

      const [waiting, active, delayed] = await Promise.all([
        shape(waitingJobs || []),
        shape(activeJobs || []),
        shape(delayedJobs || []),
      ]);

      return res.status(200).json({ success: true, counts, waiting, active, delayed });
    } catch (error: any) {
      console.error("Error fetching queue status:", error);
      return res.status(503).json({
        success: false,
        message:
          error?.message ||
          "Queue not reachable or not running. Ensure Redis and worker are running.",
      });
    }
  }
);

/**
 * POST /api/gl-upload/batches/:batchId/cancel
 * Idempotently mark an upload batch as canceled and remove any queued jobs.
 * Useful when a user stops during review and wants to prevent stale processing.
 */
router.post(
  "/batches/:batchId/cancel",
  authenticateUser,
  async (req: Request, res: Response) => {
    const { batchId } = req.params;

    try {
      const batch = await prisma.uploadBatch.findUnique({ where: { id: batchId } });
      if (!batch) {
        return res.status(404).json({ success: false, message: "Upload batch not found." });
      }

      // Mark as canceled (idempotent)
      try {
        await prisma.uploadBatch.update({
          where: { id: batchId },
          data: { processingStatus: "canceled" },
        });
      } catch (e) {
        // non-fatal
      }

      // Best-effort: remove any jobs for this batch across common states
      try {
        const states = ["waiting", "active", "delayed", "completed", "failed"] as const;
        const jobs = await glProcessingQueue.getJobs(states as any);
        let removedCount = 0;
        for (const job of jobs) {
          const data: any = job.data || {};
          if (data.uploadBatchId === batchId) {
            try {
              await job.remove();
              removedCount++;
            } catch (remErr) {
              // ignore per-job errors
            }
          }
        }
        if (removedCount > 0) {
          console.log(`🗑️  Canceled batch ${batchId}: removed ${removedCount} job(s) from queue.`);
        }
      } catch (queueError) {
        console.warn("Could not remove jobs from queue during cancel:", queueError);
      }

      // Return current summary to the client
      try {
        const summary = await uploadBatchManager.getUploadBatchSummary(batchId);
        return res.status(200).json({ success: true, message: "Batch canceled.", summary });
      } catch (sumErr: any) {
        return res.status(200).json({ success: true, message: "Batch canceled." });
      }
    } catch (error: any) {
      console.error(`Error canceling batch ${batchId}:`, error);
      return res.status(500).json({
        success: false,
        message: error.message || "Failed to cancel upload batch.",
      });
    }
  }
);

/**
 * POST /api/gl-upload/batches/:batchId/approve-accounts
 * Approves the detected new accounts and resumes GL file processing.
 * Now triggers background processing for resumption with detailed error handling.
 */
router.post(
  "/batches/:batchId/approve-accounts",
  authenticateUser,
  async (req: Request, res: Response) => {
    const { batchId } = req.params;
    const { approvalStatus } = req.body; // 'approved' or 'rejected'

    if (!approvalStatus || !["approved", "rejected"].includes(approvalStatus)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid approvalStatus. Must be "approved" or "rejected".',
      });
    }

    if (!req.user || !req.user.id) {
      return res.status(401).json({
        success: false,
        message: "User not authenticated or missing user ID.",
      });
    }

    try {
      // Get batch details for error handling
      const batch = await uploadBatchManager.getUploadBatchDetails(batchId);
      if (!batch) {
        return res
          .status(404)
          .json({ success: false, message: "Upload batch not found." });
      }

      // First, update the batch status based on approval decision
      await prisma.uploadBatch.update({
        where: { id: batchId },
        data: {
          newAccountsStatus: approvalStatus,
          processingStatus:
            approvalStatus === "rejected" ? "failed" : "processing", // Set to 'processing' if approved
          newAccountsApprovedBy: req.user.id,
          newAccountsApprovedAt: new Date(),
        },
      });

      if (approvalStatus === "rejected") {
        // Update batch with rejection details
        await updateBatchWithError(
          batchId,
          batch.fileName || "N/A",
          "NEW_ACCOUNTS_REJECTED",
          "New accounts were rejected by user. Processing aborted.",
          "Re-upload file with approved accounts or modify chart of accounts."
        );

        const updatedBatch = await uploadBatchManager.getUploadBatchSummary(
          batchId
        );
        return res.status(200).json({
          success: true,
          message: "New accounts rejected. GL file processing aborted.",
          uploadBatchId: batchId,
          summary: updatedBatch,
        });
      }

      // If approved, trigger the resume processing in the background
      try {
        await glProcessingQueue.add("resume-after-approval", {
          uploadBatchId: batchId,
        });

        console.log(
          `Successfully enqueued resume job for batch ${batchId} after account approval`
        );

        res.status(202).json({
          success: true,
          message:
            "New accounts approved. Resuming GL file processing in the background.",
          uploadBatchId: batchId,
          status: "processing",
        });
      } catch (queueError: any) {
        console.error(
          `Failed to enqueue resume job for batch ${batchId}:`,
          queueError
        );

        // Update batch with queue error and revert status
        await prisma.uploadBatch.update({
          where: { id: batchId },
          data: {
            processingStatus: "failed",
          },
        });

        await updateBatchWithError(
          batchId,
          batch.fileName || "N/A",
          "QUEUE_RESUME_FAILED",
          `Failed to enqueue resume processing job: ${
            queueError.message || "Unknown queue error"
          }`,
          "Contact support or try approving accounts again."
        );

        return res.status(500).json({
          success: false,
          message:
            "Failed to resume processing after approval. Please try again.",
        });
      }
    } catch (error: any) {
      console.error(
        `Error during new account approval for batch ${batchId}:`,
        error
      );

      // Try to get batch details for error reporting
      let fileName = "N/A";
      try {
        const batch = await uploadBatchManager.getUploadBatchDetails(batchId);
        fileName = batch?.fileName || "N/A";
      } catch {
        // Ignore error getting batch details
      }

      // Update batch with approval error
      await updateBatchWithError(
        batchId,
        fileName,
        "APPROVAL_PROCESS_FAILED",
        `Account approval process failed: ${error.message || "Unknown error"}`,
        "Contact support or try the approval process again."
      );

      return res.status(500).json({
        success: false,
        message: error.message || "Internal server error.",
      });
    }
  }
);

/**
 * GET /api/reports/trial-balance
 * Updated to use the new IFRS-compliant Financial Reporting Service
 */
router.get(
  "/reports/trial-balance",
  authenticateUser,
  async (req: Request, res: Response) => {
    try {
      const { companyId, period, includeZero } = req.query;

      // Validate required parameters
      if (!companyId || typeof companyId !== "string") {
        return res.status(400).json({
          success: false,
          message:
            'Missing required parameter "companyId" in query string. Example: ?companyId=abc123&period=2024-01',
        });
      }

      if (!period || typeof period !== "string") {
        return res.status(400).json({
          success: false,
          message:
            'Missing required parameter "period". Formats: "YYYY-MM" (month) or "YYYY-MM-DD:YYYY-MM-DD" (date range)',
        });
      }

      // Validate period format
      const isMonthlyFormat = /^\d{4}-\d{2}$/.test(period);
      const isDateRangeFormat = /^\d{4}-\d{2}-\d{2}:\d{4}-\d{2}-\d{2}$/.test(
        period
      );

      if (!isMonthlyFormat && !isDateRangeFormat) {
        return res.status(400).json({
          success: false,
          message:
            'Invalid period format. Use "YYYY-MM" for monthly or "YYYY-MM-DD:YYYY-MM-DD" for date range',
        });
      }

      // Check if company exists
      const company = await prisma.company.findUnique({
        where: { id: companyId },
        select: { id: true, name: true, functionalCurrency: true },
      });

      if (!company) {
        return res.status(404).json({
          success: false,
          message: `Company with ID '${companyId}' not found.`,
        });
      }

      console.log(
        `🏦 Generating Trial Balance for ${company.name}, period: ${period}`
      );

      // Generate the IFRS-compliant trial balance
      const trialBalanceReport = await financialReportingService.getTrialBalance(
        companyId,
        period,
        includeZero === 'true'
      );

      console.log(
        `✅ Trial Balance generated: ${trialBalanceReport.rows.length} accounts, balanced: ${trialBalanceReport.summary.isBalanced}`
      );

      return res.status(200).json({
        success: true,
        period: period,
        companyId: companyId,
        companyName: company.name,
        functionalCurrency: company.functionalCurrency,
        report: trialBalanceReport,
        // Legacy compatibility
        trialBalance: trialBalanceReport.rows,
        summary: trialBalanceReport.summary,
      });
    } catch (error: any) {
      console.error(`❌ Error generating Trial Balance report:`, error);
      return res.status(500).json({
        success: false,
        message: error.message || "Failed to generate trial balance report.",
        ...(process.env.NODE_ENV === "development" && {
          error: error.stack,
          hint: "Check if your database is running and the company has transaction data",
        }),
      });
    }
  }
);

/**
 * GET /api/reports/expense-by-function
 * Fixed: Gets companyId from query params instead of user context
 */
router.get(
  "/reports/expense-by-function",
  authenticateUser,
  async (req: Request, res: Response) => {
    try {
      const { companyId, period } = req.query;

      // Validate required parameters
      if (!companyId || typeof companyId !== "string") {
        return res.status(400).json({
          success: false,
          message: 'Missing required parameter "companyId" in query string.',
        });
      }

      if (!period || typeof period !== "string") {
        return res.status(400).json({
          success: false,
          message: 'Missing required parameter "period".',
        });
      }

      // Validate period format - support multiple formats
      const isMonthly = /^\d{4}-\d{2}$/.test(period); // YYYY-MM
      const isYearly = /^\d{4}$/.test(period); // YYYY
      const isQuarterly = /^\d{4}-Q[1-4]$/.test(period); // YYYY-Q1, YYYY-Q2, etc.

      if (!isMonthly && !isYearly && !isQuarterly) {
        return res.status(400).json({
          success: false,
          message:
            'Invalid "period" parameter. Supported formats: YYYY-MM (monthly), YYYY (yearly), YYYY-Q1/Q2/Q3/Q4 (quarterly)',
        });
      }

      // Check if company exists
      const company = await prisma.company.findUnique({
        where: { id: companyId },
        select: { id: true, name: true },
      });

      if (!company) {
        return res.status(404).json({
          success: false,
          message: `Company with ID '${companyId}' not found.`,
        });
      }

      const summary =
        await financialReportingService.getExpenseSummaryByFunction(
          companyId,
          period
        );

      // Transform the Prisma groupBy result to match frontend expectations
      const transformedReport = summary.map((item: any) => ({
        expenseFunction: item.expenseFunction,
        totalAmount: item._sum?.debitAmountFunctional
          ? Number(item._sum.debitAmountFunctional)
          : 0,
      }));

      return res.status(200).json({
        success: true,
        period,
        companyId,
        companyName: company.name,
        report: transformedReport,
      });
    } catch (error: any) {
      console.error(`Error generating expense by function report:`, error);
      return res.status(500).json({
        success: false,
        message: error.message || "Failed to generate expense report.",
        ...(process.env.NODE_ENV === "development" && {
          error: error.stack,
        }),
      });
    }
  }
);

/**
 * GET /api/gl-upload/batches/:batchId/download
 * Retrieves the original uploaded file for download.
 * Note: This requires the file to be present in the filesystem.
 */
router.get(
  "/batches/:batchId/download",
  authenticateUser,
  async (req: Request, res: Response) => {
    const { batchId } = req.params;

    try {
      const batch = await uploadBatchManager.getUploadBatchDetails(batchId);

      if (!batch || !batch.filePath || !batch.fileName) {
        return res.status(404).json({
          success: false,
          message: "File not found for this upload batch.",
        });
      }

      // Ensure the user has permission to download this file (by checking companyId)
      // This is a crucial security check
      const isAuthorized = batch.companyId === req.user?.companyId;

      if (!isAuthorized) {
        return res.status(403).json({
          success: false,
          message: "You do not have permission to access this file.",
        });
      }

      const filePath = batch.filePath;
      const fileName = batch.fileName;

      // Check if the file still exists in the temp directory
      if (!fs.existsSync(filePath)) {
        return res.status(404).json({
          success: false,
          message:
            "The uploaded file could not be found on the server. It may have been deleted after processing.",
        });
      }

      // Set headers for download
      res.setHeader(
        "Content-disposition",
        `attachment; filename="${fileName}"`
      );
      res.setHeader("Content-type", "application/octet-stream");

      // Stream the file to the client
      const fileStream = fs.createReadStream(filePath);
      fileStream.pipe(res);
    } catch (error: any) {
      console.error(`Error during file download for batch ${batchId}:`, error);
      return res.status(500).json({
        success: false,
        message: error.message || "Internal server error.",
      });
    }
  }
);

/**
 * GET /api/gl-upload/batches/:batchId/report
 * Download an Excel report for a specific upload batch
 */
router.get(
  "/batches/:batchId/report",
  async (req: Request, res: Response): Promise<any> => {
    try {
      const { batchId } = req.params;

      // Fetch the batch and related data
      const batch = await prisma.uploadBatch.findUnique({
        where: { id: batchId },
        include: {
          company: true,
        },
      });

      if (!batch) {
        return res.status(404).json({
          success: false,
          message: "Upload batch not found.",
        });
      }

      // Fetch transactions for this batch
      const transactions = await prisma.financialTransaction.findMany({
        where: { uploadBatchId: batchId },
        include: {
          lines: {
            include: {
              account: true,
            },
          },
        },
        orderBy: { transactionDate: "asc" },
      });

      // Fetch invalid records if any
      const invalidRecords = await prisma.invalidTransactionRecord.findMany({
        where: { uploadBatchId: batchId },
        orderBy: { createdAt: "asc" },
      });

      // Create Excel workbook
      const XLSX = require("xlsx");
      const workbook = XLSX.utils.book_new();

      // Summary sheet
      const summaryData = [
        ["Upload Batch Report"],
        [""],
        ["File Name:", batch.fileName],
        ["Company:", batch.company.name],
        ["Upload Date:", new Date(batch.uploadedAt).toLocaleString()],
        ["Processing Status:", batch.processingStatus],
        ["Total Records:", batch.totalRecords || 0],
        ["Processed Records:", batch.processedRecords || 0],
        ["Failed Records:", batch.failedRecords || 0],
        [""],
        ["Total Debits:", batch.totalDebits ? Number(batch.totalDebits) : 0],
        ["Total Credits:", batch.totalCredits ? Number(batch.totalCredits) : 0],
        [
          "Trial Balance Variance:",
          batch.trialBalanceVariance
            ? Number(batch.trialBalanceVariance)
            : 0,
        ],
      ];
      const summarySheet = XLSX.utils.aoa_to_sheet(summaryData);
      XLSX.utils.book_append_sheet(workbook, summarySheet, "Summary");

      // Transactions sheet
      if (transactions.length > 0) {
        const transactionsData = transactions.flatMap((txn) =>
          txn.lines.map((line) => ({
            "Transaction Date": txn.transactionDate, // Already ISO string YYYY-MM-DD
            "Period": txn.period,
            "Reference": txn.referenceNumber,
            "Description": txn.description,
            "Account Code": line.account.accountCode,
            "Account Name": line.account.accountName,
            "Debit Amount": line.debitAmountFunctional ? Number(line.debitAmountFunctional) : 0,
            "Credit Amount": line.creditAmountFunctional ? Number(line.creditAmountFunctional) : 0,
            "Department": line.department || "",
            "Project Code": line.projectCode || "",
            "Expense Function": line.expenseFunction || "",
            "Revenue Type": line.revenueType || "",
          }))
        );
        const transactionsSheet = XLSX.utils.json_to_sheet(transactionsData);
        XLSX.utils.book_append_sheet(workbook, transactionsSheet, "Transactions");
      }

      // Invalid records sheet
      if (invalidRecords.length > 0) {
        const invalidData = invalidRecords.map((record) => ({
          "Row Number": record.rowNumber,
          "Raw Data": JSON.stringify(record.rawData),
          "Errors": record.validationErrors
            ? (record.validationErrors as any[]).map((e: any) => e.message).join("; ")
            : "",
          "Created At": new Date(record.createdAt).toLocaleString(),
        }));
        const invalidSheet = XLSX.utils.json_to_sheet(invalidData);
        XLSX.utils.book_append_sheet(workbook, invalidSheet, "Invalid Records");
      }

      // Validation errors/warnings sheet
      if (batch.validationErrors || batch.validationWarnings) {
        const validationData = [
          ...(batch.validationErrors as any[] || []).map((err: any) => ({
            Type: "Error",
            "Row Number": err.rowNumber,
            Field: err.field,
            Code: err.errorCode,
            Message: err.message,
          })),
          ...(batch.validationWarnings as any[] || []).map((warn: any) => ({
            Type: "Warning",
            "Row Number": warn.rowNumber,
            Field: warn.field,
            Code: warn.errorCode,
            Message: warn.message,
          })),
        ];
        if (validationData.length > 0) {
          const validationSheet = XLSX.utils.json_to_sheet(validationData);
          XLSX.utils.book_append_sheet(workbook, validationSheet, "Validation Issues");
        }
      }

      // Generate buffer
      const buffer = XLSX.write(workbook, { bookType: "xlsx", type: "buffer" });

      // Set response headers
      const fileName = batch.fileName || "upload";
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${fileName.replace(/\.[^/.]+$/, "")}_report.xlsx"`
      );
      res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      );

      // Send the buffer
      res.send(buffer);
    } catch (error: any) {
      console.error("Error generating report:", error);
      return res.status(500).json({
        success: false,
        message: error.message || "Failed to generate report.",
      });
    }
  }
);

/**
 * DELETE /api/gl-upload/batches/:batchId
 * Delete an upload batch and all related data
 */
router.delete(
  "/batches/:batchId",
  async (req: Request, res: Response): Promise<any> => {
    try {
      const { batchId } = req.params;

      // Check if batch exists
      const batch = await prisma.uploadBatch.findUnique({
        where: { id: batchId },
      });

      if (!batch) {
        return res.status(404).json({
          success: false,
          message: "Upload batch not found.",
        });
      }

      // Mark as canceled to signal any in-flight workers to abort
      try {
        await prisma.uploadBatch.update({
          where: { id: batchId },
          data: { processingStatus: 'canceled' },
        });
      } catch (e) {
        // ignore
      }

      // Delete in transaction to ensure data consistency
      await prisma.$transaction(async (tx) => {
        // Delete transaction lines first (foreign key constraint)
        await tx.transactionLine.deleteMany({
          where: {
            transaction: {
              uploadBatchId: batchId,
            },
          },
        });

        // Delete financial transactions
        await tx.financialTransaction.deleteMany({
          where: { uploadBatchId: batchId },
        });

        // Delete invalid transaction records
        await tx.invalidTransactionRecord.deleteMany({
          where: { uploadBatchId: batchId },
        });

        // Finally, delete the upload batch itself
        await tx.uploadBatch.delete({
          where: { id: batchId },
        });
      });

      // Remove any jobs from the BullMQ queue (pending, active, completed, failed)
      try {
        const { glProcessingQueue } = await import("../services/queue");
        const jobs = await glProcessingQueue.getJobs([
          "waiting",
          "active",
          "delayed",
          "completed",
          "failed",
        ]);

        let removedCount = 0;
        for (const job of jobs) {
          if (job.data.uploadBatchId === batchId) {
            console.log(
              `🗑️ Removing queued job for batch ${batchId}, job ID: ${job.id}, state: ${await job.getState()}`
            );
            await job.remove();
            removedCount++;
          }
        }

        if (removedCount > 0) {
          console.log(
            `✅ Removed ${removedCount} job(s) from queue for batch ${batchId}`
          );
        }
      } catch (queueError) {
        console.warn(
          "Could not remove jobs from queue (queue might not be running):",
          queueError
        );
        // Don't fail the request if queue cleanup fails
      }

      // Try to delete the physical file if it exists
      if (batch.filePath && fs.existsSync(batch.filePath)) {
        try {
          fs.unlinkSync(batch.filePath);
          console.log(`🗑️ Deleted physical file: ${batch.filePath}`);
        } catch (fileError) {
          console.warn("Could not delete physical file:", fileError);
          // Don't fail the request if file deletion fails
        }
      }

      res.json({
        success: true,
        message: "Upload batch deleted successfully.",
      });
    } catch (error: any) {
      console.error("Error deleting upload batch:", error);
      return res.status(500).json({
        success: false,
        message: error.message || "Failed to delete upload batch.",
      });
    }
  }
);

/**
 * GET /api/gl-upload/admin/overview
 * Basic admin overview with in-progress batches grouped by company and queue counts.
 */
router.get(
  "/admin/overview",
  authenticateUser,
  async (req: Request, res: Response) => {
    try {
      const activeStatuses = [
        "queued",
        "parsing",
        "processing",
        "waiting_for_approval",
      ];

      const batches = await prisma.uploadBatch.findMany({
        where: { processingStatus: { in: activeStatuses } },
        select: {
          id: true,
          companyId: true,
          fileName: true,
          processingStatus: true,
          uploadedAt: true,
          company: { select: { id: true, name: true } },
        },
        orderBy: { uploadedAt: "desc" },
      });

      const counts = await (glProcessingQueue as any).getJobCounts(
        "waiting",
        "active",
        "delayed",
        "completed",
        "failed",
        "paused"
      );

      return res.status(200).json({ success: true, counts, inProgress: batches });
    } catch (error: any) {
      console.error("Error fetching admin overview:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }
);

/**
 * POST /api/gl-upload/admin/companies/:companyId/cancel-in-progress
 * Cancel all in-progress batches for a company and purge queue jobs.
 */
router.post(
  "/admin/companies/:companyId/cancel-in-progress",
  authenticateUser,
  async (req: Request, res: Response) => {
    const { companyId } = req.params;
    try {
      const activeStatuses = [
        "queued",
        "parsing",
        "processing",
        "waiting_for_approval",
      ];
      const open = await prisma.uploadBatch.findMany({
        where: { companyId, processingStatus: { in: activeStatuses } },
        select: { id: true, fileName: true },
      });
      const ids = open.map((b) => b.id);
      if (ids.length === 0) {
        return res.status(200).json({ success: true, message: "No in-progress batches.", canceled: [] });
      }

      await prisma.uploadBatch.updateMany({
        where: { id: { in: ids } },
        data: { processingStatus: "canceled" },
      });

      // Purge queue jobs for those batch IDs (best-effort)
      let removed = 0;
      try {
        const states = ["waiting", "active", "delayed", "completed", "failed"] as const;
        const jobs = await (glProcessingQueue as any).getJobs(states as any);
        for (const job of jobs) {
          const data: any = job.data || {};
          if (data.uploadBatchId && ids.includes(data.uploadBatchId)) {
            try { await job.remove(); removed++; } catch {}
          }
        }
      } catch (qe) {
        console.warn("Queue purge failed (non-fatal):", qe);
      }

      const overview = await prisma.uploadBatch.findMany({
        where: { companyId },
        orderBy: { uploadedAt: "desc" },
        select: { id: true, fileName: true, processingStatus: true, uploadedAt: true },
      });
      return res.status(200).json({ success: true, message: `Canceled ${ids.length} batch(es); removed ${removed} job(s).`, overview });
    } catch (error: any) {
      console.error("Error canceling in-progress for company:", error);
      return res.status(500).json({ success: false, message: error.message || "Failed to cancel in-progress." });
    }
  }
);

/**
 * GET /api/gl-upload/admin
 * Minimal admin UI page for queue status and cancel-in-progress action.
 */
router.get("/admin", async (_req: Request, res: Response) => {
  const html = `<!doctype html>
<html><head><meta charset="utf-8"/><title>GL Upload Admin</title>
<style>body{font-family:system-ui,Segoe UI,Arial;margin:24px} .row{margin:8px 0} table{border-collapse:collapse} th,td{border:1px solid #ddd;padding:6px 8px}</style>
</head><body>
<h2>GL Upload Admin</h2>
<div class="row">
  <button id="refresh">Refresh</button>
  <label>Company ID: <input id="companyId" /></label>
  <button id="cancelCompany">Cancel In-Progress for Company</button>
  <span id="msg"></span>
</div>
<h3>Queue Counts</h3>
<pre id="counts">Loading...</pre>
<h3>Waiting</h3>
<pre id="waiting"></pre>
<h3>Active</h3>
<pre id="active"></pre>
<h3>Delayed</h3>
<pre id="delayed"></pre>
<h3>In-Progress Batches</h3>
<div id="batches">Loading...</div>
<script>
async function load(){
  const qs = await fetch('/api/gl-upload/queue/status').then(r=>r.json()).catch(()=>({success:false}));
  if(qs.success){
    counts.textContent = JSON.stringify(qs.counts, null, 2);
    waiting.textContent = JSON.stringify(qs.waiting, null, 2);
    active.textContent = JSON.stringify(qs.active, null, 2);
    delayed.textContent = JSON.stringify(qs.delayed, null, 2);
  } else { counts.textContent = 'Queue unavailable'; }
  const ov = await fetch('/api/gl-upload/admin/overview').then(r=>r.json()).catch(()=>({success:false}));
  if(ov.success){
    const rows = ov.inProgress.map(b=>'<tr><td>'+(b.company?.name||b.companyId)+'</td><td>'+b.id+'</td><td>'+(b.fileName||'')+'</td><td>'+b.processingStatus+'</td><td>'+new Date(b.uploadedAt).toLocaleString()+'</td></tr>').join('');
    batches.innerHTML = '<table><thead><tr><th>Company</th><th>Batch</th><th>File</th><th>Status</th><th>Uploaded</th></tr></thead><tbody>'+(rows||'<tr><td colspan=5>None</td></tr>')+'</tbody></table>';
  } else { batches.textContent = 'Failed to load'; }
}
refresh.onclick = load;
cancelCompany.onclick = async ()=>{
  const id = companyId.value.trim();
  if(!id){ msg.textContent=' Enter a company ID'; return; }
  msg.textContent=' Canceling...';
  const r = await fetch('/api/gl-upload/admin/companies/'+encodeURIComponent(id)+'/cancel-in-progress', { method:'POST' });
  const j = await r.json().catch(()=>({}));
  msg.textContent = j.message || (r.ok ? 'Done' : 'Failed');
  load();
}
load();
</script>
</body></html>`;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.send(html);
});

/**
 * GET /api/gl-upload/accounts/:accountId/ledger
 * Get account ledger with opening balance, transactions, and closing balance
 * Query params: startDate, endDate, companyId, filter (debit/credit/all)
 */
router.get(
  "/accounts/:accountId/ledger",
  authenticateUser,
  async (req: Request, res: Response) => {
    try {
      const { accountId } = req.params;
      const { startDate, endDate, companyId, filter } = req.query;

      // Validate required parameters
      if (!companyId || typeof companyId !== "string") {
        return res.status(400).json({
          success: false,
          message: 'Missing required parameter "companyId"',
        });
      }

      if (!startDate || typeof startDate !== "string") {
        return res.status(400).json({
          success: false,
          message: 'Missing required parameter "startDate" (YYYY-MM-DD)',
        });
      }

      if (!endDate || typeof endDate !== "string") {
        return res.status(400).json({
          success: false,
          message: 'Missing required parameter "endDate" (YYYY-MM-DD)',
        });
      }

      // Verify account exists and belongs to company
      const account = await prisma.account.findUnique({
        where: { id: accountId },
        select: {
          id: true,
          companyId: true,
          accountCode: true,
          accountName: true,
          accountType: true,
          normalBalance: true,
        },
      });

      if (!account) {
        return res.status(404).json({
          success: false,
          message: "Account not found",
        });
      }

      if (account.companyId !== companyId) {
        return res.status(403).json({
          success: false,
          message: "Account does not belong to the specified company",
        });
      }

      // Calculate opening balance (all transactions before start date, excluding archived)
      // Revenue and Expense accounts should not have opening balance (they reset each period)
      let openingBalance = 0;

      if (
        account.accountType !== "Revenue" &&
        account.accountType !== "Expense"
      ) {
        const openingBalanceLines = await prisma.transactionLine.findMany({
          where: {
            accountId: accountId,
            transaction: {
              companyId: companyId,
              isArchived: false, // Exclude archived transactions
              status: "POSTED", // Only include posted transactions
              transactionDate: {
                lt: startDate, // startDate is already ISO string
              },
            },
          },
          select: {
            debitAmountFunctional: true,
            creditAmountFunctional: true,
          },
        });

        const openingDebits = openingBalanceLines.reduce(
          (sum, line) => sum + Number(line.debitAmountFunctional || 0),
          0
        );
        const openingCredits = openingBalanceLines.reduce(
          (sum, line) => sum + Number(line.creditAmountFunctional || 0),
          0
        );
        openingBalance = openingDebits - openingCredits;
      }

      // Fetch transactions in date range (excluding archived)
      const whereClause: any = {
        accountId: accountId,
        transaction: {
          companyId: companyId,
          isArchived: false, // Exclude archived transactions
          status: "POSTED", // Only include posted transactions
          transactionDate: {
            gte: startDate, // Already ISO string from query params
            lte: endDate,
          },
        },
      };

      // Apply debit/credit filter
      if (filter === "debit") {
        whereClause.debitAmountFunctional = { gt: 0 };
      } else if (filter === "credit") {
        whereClause.creditAmountFunctional = { gt: 0 };
      }

      const transactionLines = await prisma.transactionLine.findMany({
        where: whereClause,
        include: {
          transaction: {
            select: {
              id: true,
              transactionDate: true,
              referenceNumber: true,
              description: true,
              sourceSystem: true,
              period: true,
              uploadBatchId: true,
              lines: {
                include: {
                  account: {
                    select: {
                      id: true,
                      accountCode: true,
                      accountName: true,
                      accountType: true,
                    },
                  },
                },
                orderBy: { lineNumber: "asc" },
              },
            },
          },
        },
        orderBy: [
          { transaction: { transactionDate: "asc" } },
          { lineNumber: "asc" },
        ],
      });

      // Calculate running balance and format transactions
      let runningBalance = openingBalance;
      const formattedTransactions = transactionLines.map((line) => {
        const debit = Number(line.debitAmountFunctional || 0);
        const credit = Number(line.creditAmountFunctional || 0);
        runningBalance += debit - credit;

        return {
          lineId: line.id,
          transactionId: line.transaction.id,
          date: line.transaction.transactionDate,
          reference: line.transaction.referenceNumber,
          description: line.lineDescription || line.transaction.description,
          debit: debit,
          credit: credit,
          balance: runningBalance,
          period: line.transaction.period,
          sourceSystem: line.transaction.sourceSystem,
          uploadBatchId: line.transaction.uploadBatchId,
          // Full journal entry for drill-down
          journalEntry: {
            id: line.transaction.id,
            date: line.transaction.transactionDate,
            reference: line.transaction.referenceNumber,
            description: line.transaction.description,
            lines: line.transaction.lines.map((l) => ({
              id: l.id,
              accountId: l.account.id, // Include accountId for editing
              accountCode: l.account.accountCode,
              accountName: l.account.accountName,
              accountType: l.account.accountType,
              description: l.lineDescription,
              debit: Number(l.debitAmountFunctional || 0),
              credit: Number(l.creditAmountFunctional || 0),
              expenseFunction: l.expenseFunction,
              revenueType: l.revenueType,
              department: l.department,
              projectCode: l.projectCode,
            })),
          },
        };
      });

      const closingBalance = runningBalance;

      // Calculate summary statistics
      const totalDebits = transactionLines.reduce(
        (sum, line) => sum + Number(line.debitAmountFunctional || 0),
        0
      );
      const totalCredits = transactionLines.reduce(
        (sum, line) => sum + Number(line.creditAmountFunctional || 0),
        0
      );

      res.json({
        success: true,
        account: {
          id: account.id,
          accountCode: account.accountCode,
          accountName: account.accountName,
          accountType: account.accountType,
          normalBalance: account.normalBalance,
        },
        dateRange: {
          startDate,
          endDate,
        },
        openingBalance,
        closingBalance,
        transactions: formattedTransactions,
        summary: {
          transactionCount: formattedTransactions.length,
          totalDebits,
          totalCredits,
          netMovement: totalDebits - totalCredits,
        },
      });
    } catch (error: any) {
      console.error("Error fetching account ledger:", error);
      res.status(500).json({
        success: false,
        message: error.message || "Failed to fetch account ledger",
        ...(process.env.NODE_ENV === "development" && {
          error: error.stack,
        }),
      });
    }
  }
);

/**
 * PUT /api/gl-upload/transactions/:id
 * Edit a financial transaction
 * Updates transaction header and all lines atomically
 */
router.put(
  "/transactions/:id",
  authenticateUser,
  async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const {
        description,
        transactionDate,
        lines, // Array of lines to update
        editReason,
      } = req.body;

      const userId = (req as any).user?.id || "system";

      // Fetch existing transaction
      const existingTransaction = await prisma.financialTransaction.findUnique({
        where: { id },
        include: { lines: true },
      });

      if (!existingTransaction) {
        return res.status(404).json({
          success: false,
          message: "Transaction not found",
        });
      }

      // Check if archived
      if (existingTransaction.isArchived) {
        return res.status(400).json({
          success: false,
          message: "Cannot edit archived transaction",
        });
      }

      // Calculate new total from lines
      const totalDebits = lines.reduce(
        (sum: number, line: any) => sum + Number(line.debitAmountFunctional || 0),
        0
      );
      const totalCredits = lines.reduce(
        (sum: number, line: any) => sum + Number(line.creditAmountFunctional || 0),
        0
      );

      // Validate double-entry
      if (Math.abs(totalDebits - totalCredits) > 0.01) {
        return res.status(400).json({
          success: false,
          message: "Transaction not balanced",
          totalDebits,
          totalCredits,
          difference: totalDebits - totalCredits,
        });
      }

      // Update transaction atomically
      const updatedTransaction = await prisma.financialTransaction.update({
        where: { id },
        data: {
          description: description || existingTransaction.description,
          transactionDate: transactionDate
            ? DateUtils.parseTransactionDate(transactionDate)
            : existingTransaction.transactionDate,
          totalAmountFunctional: totalDebits, // Use debit total
          lastEditedAt: new Date(),
          lastEditedBy: userId,
          updatedAt: new Date(),
          // Delete existing lines and create new ones
          lines: {
            deleteMany: {},
            create: lines.map((line: any, index: number) => ({
              accountId: line.accountId,
              debitAmountFunctional: Number(line.debitAmountFunctional || 0),
              creditAmountFunctional: Number(line.creditAmountFunctional || 0),
              debitAmountPresentation: Number(
                line.debitAmountPresentation || line.debitAmountFunctional || 0
              ),
              creditAmountPresentation: Number(
                line.creditAmountPresentation || line.creditAmountFunctional || 0
              ),
              lineDescription: line.lineDescription || description,
              lineNumber: index + 1,
              expenseFunction: line.expenseFunction,
              revenueType: line.revenueType,
              businessSegment: line.businessSegment,
              department: line.department,
              projectCode: line.projectCode,
              costCenter: line.costCenter,
              notes: line.notes,
            })),
          },
        },
        include: {
          lines: {
            include: {
              account: true,
            },
          },
        },
      });

      res.json({
        success: true,
        message: "Transaction updated successfully",
        transaction: updatedTransaction,
        editInfo: {
          editedAt: updatedTransaction.lastEditedAt,
          editedBy: updatedTransaction.lastEditedBy,
          reason: editReason,
        },
      });
    } catch (error: any) {
      console.error("Error updating transaction:", error);
      res.status(500).json({
        success: false,
        message: error.message || "Failed to update transaction",
        ...(process.env.NODE_ENV === "development" && {
          error: error.stack,
        }),
      });
    }
  }
);

/**
 * POST /api/gl-upload/transactions/:id/archive
 * Archive a financial transaction (soft delete)
 * Removes from all queries but preserves in database
 */
router.post(
  "/transactions/:id/archive",
  authenticateUser,
  async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const { reason } = req.body;

      const userId = (req as any).user?.id || "system";

      // Check if transaction exists
      const transaction = await prisma.financialTransaction.findUnique({
        where: { id },
      });

      if (!transaction) {
        return res.status(404).json({
          success: false,
          message: "Transaction not found",
        });
      }

      if (transaction.isArchived) {
        return res.status(400).json({
          success: false,
          message: "Transaction already archived",
        });
      }

      // Archive the transaction
      const archivedTransaction = await prisma.financialTransaction.update({
        where: { id },
        data: {
          isArchived: true,
          archivedAt: new Date(),
          archivedBy: userId,
          archiveReason: reason || "No reason provided",
        },
      });

      res.json({
        success: true,
        message: "Transaction archived successfully",
        transaction: archivedTransaction,
      });
    } catch (error: any) {
      console.error("Error archiving transaction:", error);
      res.status(500).json({
        success: false,
        message: error.message || "Failed to archive transaction",
        ...(process.env.NODE_ENV === "development" && {
          error: error.stack,
        }),
      });
    }
  }
);

/**
 * POST /api/gl-upload/transactions/:id/unarchive
 * Restore an archived transaction
 */
router.post(
  "/transactions/:id/unarchive",
  authenticateUser,
  async (req: Request, res: Response) => {
    try {
      const { id } = req.params;

      const transaction = await prisma.financialTransaction.findUnique({
        where: { id },
      });

      if (!transaction) {
        return res.status(404).json({
          success: false,
          message: "Transaction not found",
        });
      }

      if (!transaction.isArchived) {
        return res.status(400).json({
          success: false,
          message: "Transaction is not archived",
        });
      }

      // Restore the transaction
      const restoredTransaction = await prisma.financialTransaction.update({
        where: { id },
        data: {
          isArchived: false,
          archivedAt: null,
          archivedBy: null,
          archiveReason: null,
        },
      });

      res.json({
        success: true,
        message: "Transaction restored successfully",
        transaction: restoredTransaction,
      });
    } catch (error: any) {
      console.error("Error restoring transaction:", error);
      res.status(500).json({
        success: false,
        message: error.message || "Failed to restore transaction",
        ...(process.env.NODE_ENV === "development" && {
          error: error.stack,
        }),
      });
    }
  }
);

/**
 * DELETE /api/gl-upload/transactions/:id
 * Hard delete a financial transaction (PERMANENT - use with caution)
 * This completely removes the transaction from the database
 * Should only be used for data errors, not corrections
 */
router.delete(
  "/transactions/:id",
  authenticateUser,
  async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const { confirmPermanentDelete } = req.body;

      // Require explicit confirmation
      if (confirmPermanentDelete !== true) {
        return res.status(400).json({
          success: false,
          message: "Must explicitly confirm permanent delete",
        });
      }

      // Check if transaction exists
      const transaction = await prisma.financialTransaction.findUnique({
        where: { id },
        include: { lines: true },
      });

      if (!transaction) {
        return res.status(404).json({
          success: false,
          message: "Transaction not found",
        });
      }

      // Delete transaction (cascade will delete lines)
      await prisma.financialTransaction.delete({
        where: { id },
      });

      res.json({
        success: true,
        message: "Transaction permanently deleted",
        deletedTransaction: {
          id: transaction.id,
          referenceNumber: transaction.referenceNumber,
          period: transaction.period,
          linesCount: transaction.lines.length,
        },
      });
    } catch (error: any) {
      console.error("Error deleting transaction:", error);
      res.status(500).json({
        success: false,
        message: error.message || "Failed to delete transaction",
        ...(process.env.NODE_ENV === "development" && {
          error: error.stack,
        }),
      });
    }
  }
);

/**
 * GET /api/gl-upload/companies/:companyId/archived-transactions
 * Get archived transactions for a company
 */
router.get(
  "/companies/:companyId/archived-transactions",
  authenticateUser,
  async (req: Request, res: Response) => {
    try {
      const { companyId } = req.params;
      const { startDate, endDate } = req.query;

      const whereClause: any = {
        companyId,
        isArchived: true, // Only archived transactions
      };

      if (startDate && endDate) {
        // transactionDate is stored as ISO string (YYYY-MM-DD), so compare as strings
        whereClause.transactionDate = {
          gte: startDate as string,
          lte: endDate as string,
        };
      }

      const archivedTransactions = await prisma.financialTransaction.findMany({
        where: whereClause,
        include: {
          lines: {
            include: {
              account: true,
            },
          },
        },
        orderBy: [{ archivedAt: "desc" }],
      });

      res.json({
        success: true,
        count: archivedTransactions.length,
        transactions: archivedTransactions,
      });
    } catch (error: any) {
      console.error("Error fetching archived transactions:", error);
      res.status(500).json({
        success: false,
        message: error.message || "Failed to fetch archived transactions",
        ...(process.env.NODE_ENV === "development" && {
          error: error.stack,
        }),
      });
    }
  }
);

export default router;
