/**
 * Journal Entry Routes
 *
 * Responsible for: Full lifecycle management of manual journal entries (create, update, submit, approve, reject, post, reverse) and file attachments
 * NOT responsible for: Automated GL postings from file uploads (delegated to glUploadRoutes and GLFileProcessor)
 *
 * Key functions:
 *   - GET /: List journal entries with filtering by company, status, date range, and search
 *   - POST /: Create a new journal entry with balanced debit/credit lines
 *   - POST /:id/approve: Approve a submitted journal entry
 *   - POST /:id/post: Post an approved journal entry to the general ledger
 *   - POST /:id/reverse: Create a reversal entry for a posted journal entry
 *
 * Dependencies: config/database, services/DocumentNumberingService, services/gl-processor/utils/DateUtils, middleware/errorHandler, middleware/validate, validation/journalEntrySchemas
 *
 * Notes: Supports file attachments via multer (10MB limit, PDF/Excel/Word/Images/CSV). Document numbers are auto-generated via DocumentNumberingService. Authentication middleware is a placeholder.
 */

import { Router, Request, Response } from "express";
import { JournalEntryStatus } from "@prisma/client";
import prisma from "../config/database";
import { asyncHandler } from "../middleware/errorHandler";
import { loggers } from "../utils/logger";
import { DocumentNumberingService } from "../services/DocumentNumberingService";
import { DateUtils } from "../services/gl-processor/utils/DateUtils";
import multer from "multer";
import path from "path";
import fs from "fs/promises";
import { existsSync } from "fs";
import { validateBody, validateParams } from "../middleware/validate";
import {
  createJournalEntrySchema,
  updateJournalEntrySchema,
  reverseJournalEntrySchema,
  rejectJournalEntrySchema,
  idParamSchema,
} from "../validation/journalEntrySchemas";

const log = loggers.route;
const router = Router();

// Configure file storage
const UPLOAD_DIR = path.join(__dirname, "../../uploads/journal-attachments");

// Ensure upload directory exists
const ensureUploadDir = async () => {
  if (!existsSync(UPLOAD_DIR)) {
    await fs.mkdir(UPLOAD_DIR, { recursive: true });
  }
};

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: async (req, file, cb) => {
    await ensureUploadDir();
    cb(null, UPLOAD_DIR);
  },
  filename: (req, file, cb) => {
    // Generate unique filename: timestamp-randomstring-originalname
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    const sanitizedName = file.originalname.replace(/[^a-zA-Z0-9.-]/g, "_");
    cb(null, `${uniqueSuffix}-${sanitizedName}`);
  },
});

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  },
  fileFilter: (req, file, cb) => {
    // Allowed file types
    const allowedTypes = [
      "application/pdf",
      "application/vnd.ms-excel",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "image/jpeg",
      "image/png",
      "image/gif",
      "text/csv",
    ];

    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Invalid file type. Allowed: PDF, Excel, Word, Images, CSV"));
    }
  },
});

// Simple user authentication placeholder (extend as needed)
const authenticateUser = (req: Request, res: Response, next: any) => {
  // For now, just pass through - add proper auth later
  next();
};

/**
 * GET /api/journal-entries
 * List all journal entries with filters
 * Query params: companyId, status, startDate, endDate, search, page, limit
 */
router.get("/", authenticateUser, asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const {
    companyId,
    status,
    startDate,
    endDate,
    search,
    page = "1",
    limit = "50",
  } = req.query;

  // Validate required parameters
  if (!companyId || typeof companyId !== "string") {
    res.status(400).json({
      success: false,
      message: 'Missing required parameter "companyId"',
    });
    return;
  }

  const pageNum = parseInt(page as string);
  const limitNum = parseInt(limit as string);
  const skip = (pageNum - 1) * limitNum;

  // Build where clause
  const whereClause: any = {
    companyId,
    isArchived: false,
  };

  // Filter by status
  if (status && typeof status === "string") {
    whereClause.status = status as JournalEntryStatus;
  }

  // Filter by date range (transactionDate is stored as ISO string YYYY-MM-DD)
  if (startDate && typeof startDate === "string") {
    whereClause.transactionDate = {
      ...whereClause.transactionDate,
      gte: startDate,
    };
  }

  if (endDate && typeof endDate === "string") {
    whereClause.transactionDate = {
      ...whereClause.transactionDate,
      lte: endDate,
    };
  }

  // Search by reference number or description
  if (search && typeof search === "string") {
    whereClause.OR = [
      { referenceNumber: { contains: search, mode: "insensitive" } },
      { description: { contains: search, mode: "insensitive" } },
    ];
  }

  // Get total count
  const totalCount = await prisma.financialTransaction.count({
    where: whereClause,
  });

  // Fetch journal entries
  const entries = await prisma.financialTransaction.findMany({
    where: whereClause,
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
          entity: {
            select: {
              id: true,
              entityCode: true,
              entityName: true,
              entityType: true,
            },
          },
        },
        orderBy: { lineNumber: "asc" },
      },
      attachments: {
        select: {
          id: true,
          fileName: true,
          fileSize: true,
          fileType: true,
          uploadedAt: true,
          uploadedBy: true,
        },
      },
      reversedFrom: {
        select: {
          id: true,
          referenceNumber: true,
          transactionDate: true,
        },
      },
      reversalEntry: {
        select: {
          id: true,
          referenceNumber: true,
          transactionDate: true,
        },
      },
    },
    orderBy: [
      { transactionDate: "desc" },
      { createdAt: "desc" },
    ],
    skip,
    take: limitNum,
  });

  res.json({
    success: true,
    entries,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total: totalCount,
      totalPages: Math.ceil(totalCount / limitNum),
    },
  });
}));

/**
 * GET /api/journal-entries/:id
 * Get a single journal entry by ID
 */
router.get("/:id", authenticateUser, asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const { id } = req.params;

  const entry = await prisma.financialTransaction.findUnique({
    where: { id },
    include: {
      lines: {
        include: {
          account: {
            select: {
              id: true,
              accountCode: true,
              accountName: true,
              accountType: true,
              normalBalance: true,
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
        },
        orderBy: { lineNumber: "asc" },
      },
      attachments: true,
      reversedFrom: {
        select: {
          id: true,
          referenceNumber: true,
          description: true,
          transactionDate: true,
        },
      },
      reversalEntry: {
        select: {
          id: true,
          referenceNumber: true,
          transactionDate: true,
        },
      },
      company: {
        select: {
          id: true,
          name: true,
          currency: true,
        },
      },
    },
  });

  if (!entry) {
    res.status(404).json({
      success: false,
      message: "Journal entry not found",
    });
    return;
  }

  res.json({
    success: true,
    entry,
  });
}));

/**
 * GET /api/journal-entries/next-number
 * Get the next document number for a journal entry
 * Query params: companyId, date (optional)
 */
router.get("/next-number", authenticateUser, asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const { companyId, date } = req.query;

  if (!companyId || typeof companyId !== "string") {
    res.status(400).json({
      success: false,
      message: 'Missing required parameter "companyId"',
    });
    return;
  }

  // Convert date to ISO string, or use today's date
  const isoDate = date ? DateUtils.parseTransactionDate(date as string) : DateUtils.today();
  const dateObj = DateUtils.toDate(isoDate);

  const nextNumber = await DocumentNumberingService.previewNextNumber(
    companyId,
    "JOURNAL_ENTRY",
    dateObj
  );

  res.json({
    success: true,
    nextNumber,
    date: isoDate,
  });
}));

/**
 * POST /api/journal-entries
 * Create a new journal entry
 */
router.post("/", authenticateUser, validateBody(createJournalEntrySchema), asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const {
    companyId,
    transactionDate,
    referenceNumber,
    description,
    department,
    projectCode,
    lines,
    status = "DRAFT",
  } = req.body;

  // Normalize the transaction date to ISO format (YYYY-MM-DD)
  const isoTransactionDate = DateUtils.parseTransactionDate(transactionDate);
  const txDateObj = DateUtils.toDate(isoTransactionDate);

  // Auto-generate reference number if not provided
  let finalReferenceNumber = referenceNumber;
  if (!finalReferenceNumber) {
    finalReferenceNumber = await DocumentNumberingService.getNextNumber(
      companyId,
      "JOURNAL_ENTRY",
      txDateObj
    );
  }

  // Calculate totals (already validated by Zod schema)
  const totalDebits = lines.reduce(
    (sum: number, line: any) => sum + (Number(line.debit) || 0),
    0
  );
  const totalCredits = lines.reduce(
    (sum: number, line: any) => sum + (Number(line.credit) || 0),
    0
  );

  // Calculate period from transaction date
  const period = `${txDateObj.getUTCFullYear()}-${String(
    txDateObj.getUTCMonth() + 1
  ).padStart(2, "0")}`;

  // Fetch account types for all accounts in the lines to apply dimensions correctly
  const uniqueAccountIds = [...new Set(lines.map((line: any) => line.accountId))] as string[];
  const accounts = await prisma.account.findMany({
    where: { id: { in: uniqueAccountIds } },
    select: { id: true, accountType: true },
  });
  const accountTypeMap = new Map(accounts.map(acc => [acc.id, acc.accountType]));

  // Create the journal entry with lines in a transaction
  const entry = await prisma.financialTransaction.create({
    data: {
      companyId,
      transactionDate: isoTransactionDate, // Store as ISO string
      period,
      referenceNumber: finalReferenceNumber,
      description,
      department,
      projectCode,
      totalAmountFunctional: totalDebits,
      status: status as JournalEntryStatus,
      sourceSystem: "manual_entry",
      transactionType: "journal_entry",
      isPosted: status === "POSTED",
      postingDate: status === "POSTED" ? isoTransactionDate : null,
      createdBy: req.user?.id || "system",
      lines: {
        create: lines.map((line: any, index: number) => {
          const accountType = accountTypeMap.get(line.accountId);
          return {
            accountId: line.accountId,
            debitAmountFunctional: Number(line.debit) || 0,
            creditAmountFunctional: Number(line.credit) || 0,
            lineDescription: line.description || "",
            lineNumber: index + 1,
            // Only apply expenseFunction if account type is Expense
            expenseFunction: accountType === "Expense" ? line.expenseFunction : undefined,
            // Only apply revenueType if account type is Revenue
            revenueType: accountType === "Revenue" ? line.revenueType : undefined,
            department: line.department,
            projectCode: line.projectCode,
            entityId: line.entityId || null,
          };
        }),
      },
    },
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
          entity: {
            select: {
              id: true,
              entityCode: true,
              entityName: true,
              entityType: true,
            },
          },
        },
        orderBy: { lineNumber: "asc" },
      },
    },
  });

  res.status(201).json({
    success: true,
    message: "Journal entry created successfully",
    entry,
  });
}));

/**
 * PUT /api/journal-entries/:id
 * Update a journal entry (only DRAFT entries can be updated)
 */
router.put("/:id", authenticateUser, validateBody(updateJournalEntrySchema), asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const { id } = req.params;
  const {
    transactionDate,
    referenceNumber,
    description,
    department,
    projectCode,
    lines,
  } = req.body;

  // Check if entry exists and is in DRAFT status
  const existingEntry = await prisma.financialTransaction.findUnique({
    where: { id },
    include: { lines: true },
  });

  if (!existingEntry) {
    res.status(404).json({
      success: false,
      message: "Journal entry not found",
    });
    return;
  }

  if (existingEntry.status !== "DRAFT") {
    res.status(400).json({
      success: false,
      message: `Cannot edit journal entry with status ${existingEntry.status}. Only DRAFT entries can be edited.`,
    });
    return;
  }

  // Calculate totals (already validated by Zod schema)
  const totalDebits = lines.reduce(
    (sum: number, line: any) => sum + (Number(line.debit) || 0),
    0
  );
  const totalCredits = lines.reduce(
    (sum: number, line: any) => sum + (Number(line.credit) || 0),
    0
  );

  // Calculate period if date changed - transactionDate is now stored as ISO string
  const isoTxDate = transactionDate
    ? DateUtils.parseTransactionDate(transactionDate)
    : existingEntry.transactionDate;
  const txDateObj = DateUtils.toDate(isoTxDate);
  const period = `${txDateObj.getUTCFullYear()}-${String(
    txDateObj.getUTCMonth() + 1
  ).padStart(2, "0")}`;

  // Update entry in a transaction
  const updatedEntry = await prisma.$transaction(async (tx) => {
    // Delete existing lines
    await tx.transactionLine.deleteMany({
      where: { transactionId: id },
    });

    // Update the entry with new lines
    return await tx.financialTransaction.update({
      where: { id },
      data: {
        transactionDate: isoTxDate, // Store as ISO string
        period,
        referenceNumber: referenceNumber ?? existingEntry.referenceNumber,
        description, // Required field - always use the provided value
        department,
        projectCode,
        totalAmountFunctional: totalDebits,
        lastEditedAt: new Date(),
        lastEditedBy: req.user?.id || "system",
        lines: {
          create: lines.map((line: any, index: number) => ({
            accountId: line.accountId,
            debitAmountFunctional: Number(line.debit) || 0,
            creditAmountFunctional: Number(line.credit) || 0,
            lineDescription: line.description || "",
            lineNumber: index + 1,
            expenseFunction: line.expenseFunction,
            revenueType: line.revenueType,
            department: line.department,
            projectCode: line.projectCode,
            entityId: line.entityId || null,
          })),
        },
      },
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
            entity: {
              select: {
                id: true,
                entityCode: true,
                entityName: true,
                entityType: true,
              },
            },
          },
          orderBy: { lineNumber: "asc" },
        },
      },
    });
  });

  res.json({
    success: true,
    message: "Journal entry updated successfully",
    entry: updatedEntry,
  });
}));

/**
 * DELETE /api/journal-entries/:id
 * Delete a journal entry (only DRAFT entries can be deleted)
 */
router.delete("/:id", authenticateUser, asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const { id } = req.params;

  // Check if entry exists and is in DRAFT status
  const existingEntry = await prisma.financialTransaction.findUnique({
    where: { id },
  });

  if (!existingEntry) {
    res.status(404).json({
      success: false,
      message: "Journal entry not found",
    });
    return;
  }

  if (existingEntry.status !== "DRAFT") {
    res.status(400).json({
      success: false,
      message: `Cannot delete journal entry with status ${existingEntry.status}. Only DRAFT entries can be deleted.`,
    });
    return;
  }

  // Delete the entry (cascades to lines and attachments)
  await prisma.financialTransaction.delete({
    where: { id },
  });

  res.json({
    success: true,
    message: "Journal entry deleted successfully",
  });
}));

/**
 * POST /api/journal-entries/:id/submit
 * Submit journal entry for approval
 */
router.post("/:id/submit", authenticateUser, asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const { id } = req.params;

  const entry = await prisma.financialTransaction.findUnique({
    where: { id },
  });

  if (!entry) {
    res.status(404).json({
      success: false,
      message: "Journal entry not found",
    });
    return;
  }

  if (entry.status !== "DRAFT") {
    res.status(400).json({
      success: false,
      message: `Cannot submit journal entry with status ${entry.status}`,
    });
    return;
  }

  const updatedEntry = await prisma.financialTransaction.update({
    where: { id },
    data: {
      status: "PENDING_APPROVAL",
    },
  });

  res.json({
    success: true,
    message: "Journal entry submitted for approval",
    entry: updatedEntry,
  });
}));

/**
 * POST /api/journal-entries/:id/approve
 * Approve journal entry and automatically post to GL
 */
router.post("/:id/approve", authenticateUser, asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const { id } = req.params;

  const entry = await prisma.financialTransaction.findUnique({
    where: { id },
  });

  if (!entry) {
    res.status(404).json({
      success: false,
      message: "Journal entry not found",
    });
    return;
  }

  if (entry.status !== "PENDING_APPROVAL") {
    res.status(400).json({
      success: false,
      message: `Cannot approve journal entry with status ${entry.status}`,
    });
    return;
  }

  // Approve AND post to GL in one action
  const updatedEntry = await prisma.financialTransaction.update({
    where: { id },
    data: {
      status: "POSTED",
      isPosted: true,
      postingDate: DateUtils.today(), // ISO string YYYY-MM-DD
      approvedBy: req.user?.id || "system",
      approvedAt: new Date(),
    },
  });

  res.json({
    success: true,
    message: "Journal entry approved and posted to GL",
    entry: updatedEntry,
  });
}));

/**
 * POST /api/journal-entries/:id/reject
 * Reject journal entry
 */
router.post("/:id/reject", authenticateUser, validateBody(rejectJournalEntrySchema), asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const { id } = req.params;
  const { reason } = req.body;

  const entry = await prisma.financialTransaction.findUnique({
    where: { id },
  });

  if (!entry) {
    res.status(404).json({
      success: false,
      message: "Journal entry not found",
    });
    return;
  }

  if (entry.status !== "PENDING_APPROVAL") {
    res.status(400).json({
      success: false,
      message: `Cannot reject journal entry with status ${entry.status}`,
    });
    return;
  }

  const updatedEntry = await prisma.financialTransaction.update({
    where: { id },
    data: {
      status: "REJECTED",
      rejectedBy: req.user?.id || "system",
      rejectedAt: new Date(),
      rejectionReason: reason,
    },
  });

  res.json({
    success: true,
    message: "Journal entry rejected",
    entry: updatedEntry,
  });
}));

/**
 * POST /api/journal-entries/:id/post
 * Post journal entry to GL
 */
router.post("/:id/post", authenticateUser, asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const { id } = req.params;

  const entry = await prisma.financialTransaction.findUnique({
    where: { id },
  });

  if (!entry) {
    res.status(404).json({
      success: false,
      message: "Journal entry not found",
    });
    return;
  }

  if (entry.status !== "DRAFT") {
    res.status(400).json({
      success: false,
      message: `Cannot post journal entry with status ${entry.status}. Only DRAFT entries can be posted directly.`,
    });
    return;
  }

  const updatedEntry = await prisma.financialTransaction.update({
    where: { id },
    data: {
      status: "POSTED",
      isPosted: true,
      postingDate: DateUtils.today(), // ISO string YYYY-MM-DD
    },
  });

  res.json({
    success: true,
    message: "Journal entry posted successfully",
    entry: updatedEntry,
  });
}));

/**
 * POST /api/journal-entries/:id/reverse
 * Create reversal of a journal entry
 */
router.post("/:id/reverse", authenticateUser, validateBody(reverseJournalEntrySchema), asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const { id } = req.params;
  const { reversalDate, description } = req.body;

  // Fetch original entry
  const originalEntry = await prisma.financialTransaction.findUnique({
    where: { id },
    include: {
      lines: true,
    },
  });

  if (!originalEntry) {
    res.status(404).json({
      success: false,
      message: "Journal entry not found",
    });
    return;
  }

  if (originalEntry.status !== "POSTED") {
    res.status(400).json({
      success: false,
      message: "Only POSTED entries can be reversed",
    });
    return;
  }

  // Check if already reversed
  const existingReversal = await prisma.financialTransaction.findFirst({
    where: { reversedFromId: originalEntry.id },
  });

  if (existingReversal) {
    res.status(400).json({
      success: false,
      message: "This entry has already been reversed",
    });
    return;
  }

  // Create reversal entry in a transaction - use ISO string for dates
  const isoRevDate = DateUtils.parseTransactionDate(reversalDate);
  const revDateObj = DateUtils.toDate(isoRevDate);
  const period = `${revDateObj.getUTCFullYear()}-${String(
    revDateObj.getUTCMonth() + 1
  ).padStart(2, "0")}`;

  const result = await prisma.$transaction(async (tx) => {
    // Create reversal entry with flipped debits/credits
    const reversalEntry = await tx.financialTransaction.create({
      data: {
        companyId: originalEntry.companyId,
        transactionDate: isoRevDate, // Store as ISO string
        period,
        referenceNumber: `REV-${originalEntry.referenceNumber}`,
        description: description || `Reversal of ${originalEntry.description}`,
        department: originalEntry.department,
        projectCode: originalEntry.projectCode,
        totalAmountFunctional: originalEntry.totalAmountFunctional,
        status: "POSTED",
        sourceSystem: "manual_entry",
        transactionType: "journal_entry",
        isPosted: true,
        postingDate: isoRevDate, // Store as ISO string
        createdBy: req.user?.id || "system",
        reversedFromId: originalEntry.id,
        lines: {
          create: originalEntry.lines.map((line, index) => ({
            accountId: line.accountId,
            // Flip debits and credits
            debitAmountFunctional: line.creditAmountFunctional,
            creditAmountFunctional: line.debitAmountFunctional,
            lineDescription: line.lineDescription,
            lineNumber: index + 1,
            expenseFunction: line.expenseFunction,
            revenueType: line.revenueType,
            department: line.department,
            projectCode: line.projectCode,
          })),
        },
      },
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
    });

    // The reversal entry is already linked to the original via reversedFromId
    // We do NOT update the original entry's status - it remains POSTED
    // Both the original and reversal entries will appear in the ledger
    // The reversedFromId link provides the audit trail that this entry has been reversed

    return reversalEntry;
  });

  res.json({
    success: true,
    message: "Journal entry reversed successfully",
    reversalEntry: result,
  });
}));

/**
 * POST /api/journal-entries/:id/attachments
 * Upload attachment to journal entry
 */
router.post(
  "/:id/attachments",
  authenticateUser,
  upload.single("file"),
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { id } = req.params;
    const file = req.file;
    const { description } = req.body;

    if (!file) {
      res.status(400).json({
        success: false,
        message: "No file uploaded",
      });
      return;
    }

    // Verify journal entry exists
    const entry = await prisma.financialTransaction.findUnique({
      where: { id },
    });

    if (!entry) {
      // Delete uploaded file if entry doesn't exist
      await fs.unlink(file.path);
      res.status(404).json({
        success: false,
        message: "Journal entry not found",
      });
      return;
    }

    // Only allow attachments on DRAFT and POSTED entries
    if (!["DRAFT", "POSTED"].includes(entry.status)) {
      await fs.unlink(file.path);
      res.status(400).json({
        success: false,
        message: `Cannot add attachments to ${entry.status} entries`,
      });
      return;
    }

    // Create attachment record - wrap in try/catch for file cleanup on DB failure
    try {
      const attachment = await prisma.journalAttachment.create({
        data: {
          transactionId: id,
          fileName: file.originalname,
          fileSize: file.size,
          fileType: file.mimetype,
          fileUrl: file.filename, // Store just the filename, not full path
          uploadedBy: req.user?.id || "system",
          description: description || null,
        },
      });

      res.status(201).json({
        success: true,
        message: "File uploaded successfully",
        attachment: {
          id: attachment.id,
          fileName: attachment.fileName,
          fileSize: attachment.fileSize,
          fileType: attachment.fileType,
          uploadedAt: attachment.uploadedAt,
          uploadedBy: attachment.uploadedBy,
          description: attachment.description,
        },
      });
    } catch (dbError) {
      // Clean up file if database operation failed
      if (req.file) {
        try {
          await fs.unlink(req.file.path);
        } catch (unlinkError) {
          log.error({ error: unlinkError }, "Failed to delete file after failed upload");
        }
      }
      throw dbError; // Re-throw so asyncHandler forwards to global error handler
    }
  })
);

/**
 * GET /api/journal-entries/attachments/:attachmentId
 * Download attachment
 */
router.get(
  "/attachments/:attachmentId",
  authenticateUser,
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { attachmentId } = req.params;

    const attachment = await prisma.journalAttachment.findUnique({
      where: { id: attachmentId },
    });

    if (!attachment) {
      res.status(404).json({
        success: false,
        message: "Attachment not found",
      });
      return;
    }

    const filePath = path.join(UPLOAD_DIR, attachment.fileUrl);

    // Check if file exists
    if (!existsSync(filePath)) {
      res.status(404).json({
        success: false,
        message: "File not found on disk",
      });
      return;
    }

    // Set headers for download
    res.setHeader("Content-Type", attachment.fileType);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${attachment.fileName}"`
    );

    // Stream file to client
    res.sendFile(filePath);
  })
);

/**
 * DELETE /api/journal-entries/attachments/:attachmentId
 * Delete attachment
 */
router.delete(
  "/attachments/:attachmentId",
  authenticateUser,
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { attachmentId } = req.params;

    const attachment = await prisma.journalAttachment.findUnique({
      where: { id: attachmentId },
      include: {
        transaction: {
          select: {
            status: true,
          },
        },
      },
    });

    if (!attachment) {
      res.status(404).json({
        success: false,
        message: "Attachment not found",
      });
      return;
    }

    // Only allow deletion from DRAFT entries
    if (attachment.transaction.status !== "DRAFT") {
      res.status(400).json({
        success: false,
        message: `Cannot delete attachments from ${attachment.transaction.status} entries`,
      });
      return;
    }

    // Delete file from disk
    const filePath = path.join(UPLOAD_DIR, attachment.fileUrl);
    if (existsSync(filePath)) {
      await fs.unlink(filePath);
    }

    // Delete database record
    await prisma.journalAttachment.delete({
      where: { id: attachmentId },
    });

    res.json({
      success: true,
      message: "Attachment deleted successfully",
    });
  })
);

/**
 * POST /bulk
 * Create multiple journal entries at once
 */
router.post("/bulk", authenticateUser, asyncHandler(async (req: Request, res: Response): Promise<void> => {
  log.info("Received bulk journal entry request");
  const { companyId, entries, template } = req.body;
  log.info({ companyId, entryCount: entries?.length, template }, "Bulk request details");

  if (!companyId || !entries || !Array.isArray(entries) || entries.length === 0) {
    log.warn("Bulk validation failed: missing companyId or entries");
    res.status(400).json({
      success: false,
      message: "Invalid request: companyId and entries array required",
    });
    return;
  }

  if (!template || !template.debitAccountId || !template.creditAccountId) {
    res.status(400).json({
      success: false,
      message: "Invalid request: template with debitAccountId and creditAccountId required",
    });
    return;
  }

  // Validate all entries upfront
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    if (!entry.transactionDate) {
      res.status(400).json({
        success: false,
        message: `Entry ${i + 1}: transactionDate is required`,
      });
      return;
    }
    if (!entry.description) {
      res.status(400).json({
        success: false,
        message: `Entry ${i + 1}: description is required`,
      });
      return;
    }
    if (!entry.amount || entry.amount <= 0) {
      res.status(400).json({
        success: false,
        message: `Entry ${i + 1}: amount must be greater than 0`,
      });
      return;
    }
  }

  // Fetch account information to determine account types
  const [debitAccount, creditAccount] = await Promise.all([
    prisma.account.findUnique({
      where: { id: template.debitAccountId },
      select: { id: true, accountType: true, accountCode: true, accountName: true },
    }),
    prisma.account.findUnique({
      where: { id: template.creditAccountId },
      select: { id: true, accountType: true, accountCode: true, accountName: true },
    }),
  ]);

  if (!debitAccount || !creditAccount) {
    res.status(400).json({
      success: false,
      message: "Invalid debit or credit account in template",
    });
    return;
  }

  log.debug({ debitAccount: debitAccount.accountCode, debitType: debitAccount.accountType }, "Debit account info");
  log.debug({ creditAccount: creditAccount.accountCode, creditType: creditAccount.accountType }, "Credit account info");

  // Reserve reference numbers for all entries
  const dates = entries.map((entry) => entry.transactionDate);
  log.debug({ dateCount: dates.length }, "Reserving reference numbers");
  const referenceNumbers = await DocumentNumberingService.reserveBulkNumbers(
    companyId,
    dates,
    "JOURNAL_ENTRY"
  );
  log.debug({ referenceNumbers }, "Reserved reference numbers");

  // Create all entries in a single transaction
  log.info("Starting transaction to create bulk entries");
  const results = await prisma.$transaction(async (tx) => {
    const createdEntries = [];

    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      const referenceNumber = referenceNumbers[i];

      // Parse transaction date
      const isoTransactionDate = DateUtils.parseTransactionDate(entry.transactionDate);
      const txDateObj = DateUtils.toDate(isoTransactionDate);

      // Calculate period
      const period = `${txDateObj.getUTCFullYear()}-${String(
        txDateObj.getUTCMonth() + 1
      ).padStart(2, "0")}`;

      // Create the journal entry with two lines
      const created = await tx.financialTransaction.create({
        data: {
          companyId,
          transactionDate: isoTransactionDate,
          period,
          referenceNumber,
          description: entry.description,
          department: entry.department,
          projectCode: entry.projectCode,
          totalAmountFunctional: entry.amount,
          status: "DRAFT" as JournalEntryStatus,
          sourceSystem: "bulk_entry",
          transactionType: "journal_entry",
          isPosted: false,
          createdBy: req.user?.id || "system",
          lines: {
            create: [
              {
                accountId: template.debitAccountId,
                debitAmountFunctional: entry.amount,
                creditAmountFunctional: 0,
                lineDescription: entry.description,
                lineNumber: 1,
                department: entry.department,
                projectCode: entry.projectCode,
                // Only apply expenseFunction if debit account is Expense type
                expenseFunction: debitAccount.accountType === "Expense" ? entry.expenseFunction : undefined,
                // Only apply revenueType if debit account is Revenue type
                revenueType: debitAccount.accountType === "Revenue" ? entry.revenueType : undefined,
                entityId: entry.entityId || null,
              },
              {
                accountId: template.creditAccountId,
                debitAmountFunctional: 0,
                creditAmountFunctional: entry.amount,
                lineDescription: entry.description,
                lineNumber: 2,
                department: entry.department,
                projectCode: entry.projectCode,
                // Only apply expenseFunction if credit account is Expense type
                expenseFunction: creditAccount.accountType === "Expense" ? entry.expenseFunction : undefined,
                // Only apply revenueType if credit account is Revenue type
                revenueType: creditAccount.accountType === "Revenue" ? entry.revenueType : undefined,
                entityId: entry.entityId || null,
              },
            ],
          },
        },
      });

      createdEntries.push({
        index: i,
        success: true,
        entryId: created.id,
        referenceNumber,
      });
    }

    return createdEntries;
  });

  log.info({ createdCount: results.length }, "Bulk transaction completed successfully");

  res.json({
    success: true,
    created: results.length,
    failed: 0,
    results,
  });
}));

export default router;
