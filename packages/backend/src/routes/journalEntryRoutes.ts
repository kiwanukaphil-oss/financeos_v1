// FILE: packages/backend/src/routes/journalEntryRoutes.ts
// Journal Entry Management API Routes

import { Router, Request, Response } from "express";
import { PrismaClient, JournalEntryStatus } from "@prisma/client";
import { DocumentNumberingService } from "../services/DocumentNumberingService";
import multer from "multer";
import path from "path";
import fs from "fs/promises";
import { existsSync } from "fs";

const router = Router();
const prisma = new PrismaClient();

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
router.get("/", authenticateUser, async (req: Request, res: Response) => {
  try {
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
      return res.status(400).json({
        success: false,
        message: 'Missing required parameter "companyId"',
      });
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

    // Filter by date range
    if (startDate && typeof startDate === "string") {
      whereClause.transactionDate = {
        ...whereClause.transactionDate,
        gte: new Date(startDate),
      };
    }

    if (endDate && typeof endDate === "string") {
      whereClause.transactionDate = {
        ...whereClause.transactionDate,
        lte: new Date(endDate),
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
  } catch (error: any) {
    console.error("Error fetching journal entries:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to fetch journal entries",
    });
  }
});

/**
 * GET /api/journal-entries/:id
 * Get a single journal entry by ID
 */
router.get("/:id", authenticateUser, async (req: Request, res: Response) => {
  try {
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
      return res.status(404).json({
        success: false,
        message: "Journal entry not found",
      });
    }

    res.json({
      success: true,
      entry,
    });
  } catch (error: any) {
    console.error("Error fetching journal entry:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to fetch journal entry",
    });
  }
});

/**
 * GET /api/journal-entries/next-number
 * Get the next document number for a journal entry
 * Query params: companyId, date (optional)
 */
router.get("/next-number", authenticateUser, async (req: Request, res: Response) => {
  try {
    const { companyId, date } = req.query;

    if (!companyId || typeof companyId !== "string") {
      return res.status(400).json({
        success: false,
        message: 'Missing required parameter "companyId"',
      });
    }

    const transactionDate = date ? new Date(date as string) : new Date();

    const nextNumber = await DocumentNumberingService.previewNextNumber(
      companyId,
      "JOURNAL_ENTRY",
      transactionDate
    );

    res.json({
      success: true,
      nextNumber,
      date: transactionDate.toISOString().split("T")[0],
    });
  } catch (error: any) {
    console.error("Error getting next number:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to get next number",
    });
  }
});

/**
 * POST /api/journal-entries
 * Create a new journal entry
 */
router.post("/", authenticateUser, async (req: Request, res: Response) => {
  try {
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

    // Validate required fields
    if (!companyId) {
      return res.status(400).json({
        success: false,
        message: "Company ID is required",
      });
    }

    if (!transactionDate) {
      return res.status(400).json({
        success: false,
        message: "Transaction date is required",
      });
    }

    // Auto-generate reference number if not provided
    let finalReferenceNumber = referenceNumber;
    if (!finalReferenceNumber) {
      finalReferenceNumber = await DocumentNumberingService.getNextNumber(
        companyId,
        "JOURNAL_ENTRY",
        new Date(transactionDate)
      );
    }

    if (!description) {
      return res.status(400).json({
        success: false,
        message: "Description is required",
      });
    }

    if (!lines || !Array.isArray(lines) || lines.length < 2) {
      return res.status(400).json({
        success: false,
        message: "At least 2 line items are required",
      });
    }

    // Validate debits equal credits
    const totalDebits = lines.reduce(
      (sum, line) => sum + (Number(line.debit) || 0),
      0
    );
    const totalCredits = lines.reduce(
      (sum, line) => sum + (Number(line.credit) || 0),
      0
    );

    if (Math.abs(totalDebits - totalCredits) > 0.01) {
      return res.status(400).json({
        success: false,
        message: `Journal entry is out of balance. Debits: ${totalDebits.toFixed(
          2
        )}, Credits: ${totalCredits.toFixed(2)}`,
      });
    }

    // Calculate period from transaction date
    const txDate = new Date(transactionDate);
    const period = `${txDate.getFullYear()}-${String(
      txDate.getMonth() + 1
    ).padStart(2, "0")}`;

    // Create the journal entry with lines in a transaction
    const entry = await prisma.financialTransaction.create({
      data: {
        companyId,
        transactionDate: txDate,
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
        postingDate: status === "POSTED" ? txDate : null,
        createdBy: req.user?.id || "system",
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

    res.status(201).json({
      success: true,
      message: "Journal entry created successfully",
      entry,
    });
  } catch (error: any) {
    console.error("Error creating journal entry:", error);

    // Handle unique constraint violation
    if (error.code === "P2002") {
      return res.status(400).json({
        success: false,
        message: "A journal entry with this reference number already exists for this period",
      });
    }

    res.status(500).json({
      success: false,
      message: error.message || "Failed to create journal entry",
    });
  }
});

/**
 * PUT /api/journal-entries/:id
 * Update a journal entry (only DRAFT entries can be updated)
 */
router.put("/:id", authenticateUser, async (req: Request, res: Response) => {
  try {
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
      return res.status(404).json({
        success: false,
        message: "Journal entry not found",
      });
    }

    if (existingEntry.status !== "DRAFT") {
      return res.status(400).json({
        success: false,
        message: `Cannot edit journal entry with status ${existingEntry.status}. Only DRAFT entries can be edited.`,
      });
    }

    // Validate debits equal credits
    const totalDebits = lines.reduce(
      (sum: number, line: any) => sum + (Number(line.debit) || 0),
      0
    );
    const totalCredits = lines.reduce(
      (sum: number, line: any) => sum + (Number(line.credit) || 0),
      0
    );

    if (Math.abs(totalDebits - totalCredits) > 0.01) {
      return res.status(400).json({
        success: false,
        message: `Journal entry is out of balance. Debits: ${totalDebits.toFixed(
          2
        )}, Credits: ${totalCredits.toFixed(2)}`,
      });
    }

    // Calculate period if date changed
    const txDate = transactionDate ? new Date(transactionDate) : existingEntry.transactionDate;
    const period = `${txDate.getFullYear()}-${String(
      txDate.getMonth() + 1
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
          transactionDate: txDate,
          period,
          referenceNumber: referenceNumber || existingEntry.referenceNumber,
          description: description || existingEntry.description,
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
  } catch (error: any) {
    console.error("Error updating journal entry:", error);

    // Handle unique constraint violation
    if (error.code === "P2002") {
      return res.status(400).json({
        success: false,
        message: "A journal entry with this reference number already exists for this period",
      });
    }

    res.status(500).json({
      success: false,
      message: error.message || "Failed to update journal entry",
    });
  }
});

/**
 * DELETE /api/journal-entries/:id
 * Delete a journal entry (only DRAFT entries can be deleted)
 */
router.delete("/:id", authenticateUser, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    // Check if entry exists and is in DRAFT status
    const existingEntry = await prisma.financialTransaction.findUnique({
      where: { id },
    });

    if (!existingEntry) {
      return res.status(404).json({
        success: false,
        message: "Journal entry not found",
      });
    }

    if (existingEntry.status !== "DRAFT") {
      return res.status(400).json({
        success: false,
        message: `Cannot delete journal entry with status ${existingEntry.status}. Only DRAFT entries can be deleted.`,
      });
    }

    // Delete the entry (cascades to lines and attachments)
    await prisma.financialTransaction.delete({
      where: { id },
    });

    res.json({
      success: true,
      message: "Journal entry deleted successfully",
    });
  } catch (error: any) {
    console.error("Error deleting journal entry:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to delete journal entry",
    });
  }
});

/**
 * POST /api/journal-entries/:id/submit
 * Submit journal entry for approval
 */
router.post("/:id/submit", authenticateUser, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const entry = await prisma.financialTransaction.findUnique({
      where: { id },
    });

    if (!entry) {
      return res.status(404).json({
        success: false,
        message: "Journal entry not found",
      });
    }

    if (entry.status !== "DRAFT") {
      return res.status(400).json({
        success: false,
        message: `Cannot submit journal entry with status ${entry.status}`,
      });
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
  } catch (error: any) {
    console.error("Error submitting journal entry:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to submit journal entry",
    });
  }
});

/**
 * POST /api/journal-entries/:id/approve
 * Approve journal entry and automatically post to GL
 */
router.post("/:id/approve", authenticateUser, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const entry = await prisma.financialTransaction.findUnique({
      where: { id },
    });

    if (!entry) {
      return res.status(404).json({
        success: false,
        message: "Journal entry not found",
      });
    }

    if (entry.status !== "PENDING_APPROVAL") {
      return res.status(400).json({
        success: false,
        message: `Cannot approve journal entry with status ${entry.status}`,
      });
    }

    // Approve AND post to GL in one action
    const updatedEntry = await prisma.financialTransaction.update({
      where: { id },
      data: {
        status: "POSTED",
        isPosted: true,
        postingDate: new Date(),
        approvedBy: req.user?.id || "system",
        approvedAt: new Date(),
      },
    });

    res.json({
      success: true,
      message: "Journal entry approved and posted to GL",
      entry: updatedEntry,
    });
  } catch (error: any) {
    console.error("Error approving journal entry:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to approve journal entry",
    });
  }
});

/**
 * POST /api/journal-entries/:id/reject
 * Reject journal entry
 */
router.post("/:id/reject", authenticateUser, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;

    if (!reason) {
      return res.status(400).json({
        success: false,
        message: "Rejection reason is required",
      });
    }

    const entry = await prisma.financialTransaction.findUnique({
      where: { id },
    });

    if (!entry) {
      return res.status(404).json({
        success: false,
        message: "Journal entry not found",
      });
    }

    if (entry.status !== "PENDING_APPROVAL") {
      return res.status(400).json({
        success: false,
        message: `Cannot reject journal entry with status ${entry.status}`,
      });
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
  } catch (error: any) {
    console.error("Error rejecting journal entry:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to reject journal entry",
    });
  }
});

/**
 * POST /api/journal-entries/:id/post
 * Post journal entry to GL
 */
router.post("/:id/post", authenticateUser, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const entry = await prisma.financialTransaction.findUnique({
      where: { id },
    });

    if (!entry) {
      return res.status(404).json({
        success: false,
        message: "Journal entry not found",
      });
    }

    if (entry.status !== "DRAFT") {
      return res.status(400).json({
        success: false,
        message: `Cannot post journal entry with status ${entry.status}. Only DRAFT entries can be posted directly.`,
      });
    }

    const updatedEntry = await prisma.financialTransaction.update({
      where: { id },
      data: {
        status: "POSTED",
        isPosted: true,
        postingDate: new Date(),
      },
    });

    res.json({
      success: true,
      message: "Journal entry posted successfully",
      entry: updatedEntry,
    });
  } catch (error: any) {
    console.error("Error posting journal entry:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to post journal entry",
    });
  }
});

/**
 * POST /api/journal-entries/:id/reverse
 * Create reversal of a journal entry
 */
router.post("/:id/reverse", authenticateUser, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { reversalDate, description } = req.body;

    if (!reversalDate) {
      return res.status(400).json({
        success: false,
        message: "Reversal date is required",
      });
    }

    // Fetch original entry
    const originalEntry = await prisma.financialTransaction.findUnique({
      where: { id },
      include: {
        lines: true,
      },
    });

    if (!originalEntry) {
      return res.status(404).json({
        success: false,
        message: "Journal entry not found",
      });
    }

    if (originalEntry.status !== "POSTED") {
      return res.status(400).json({
        success: false,
        message: "Only POSTED entries can be reversed",
      });
    }

    // Check if already reversed
    const existingReversal = await prisma.financialTransaction.findFirst({
      where: { reversedFromId: originalEntry.id },
    });

    if (existingReversal) {
      return res.status(400).json({
        success: false,
        message: "This entry has already been reversed",
      });
    }

    // Create reversal entry in a transaction
    const revDate = new Date(reversalDate);
    const period = `${revDate.getFullYear()}-${String(
      revDate.getMonth() + 1
    ).padStart(2, "0")}`;

    const result = await prisma.$transaction(async (tx) => {
      // Create reversal entry with flipped debits/credits
      const reversalEntry = await tx.financialTransaction.create({
        data: {
          companyId: originalEntry.companyId,
          transactionDate: revDate,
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
          postingDate: revDate,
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
  } catch (error: any) {
    console.error("Error reversing journal entry:", error);

    // Handle unique constraint violation
    if (error.code === "P2002") {
      return res.status(400).json({
        success: false,
        message: "A reversal entry with this reference number already exists",
      });
    }

    res.status(500).json({
      success: false,
      message: error.message || "Failed to reverse journal entry",
    });
  }
});

/**
 * POST /api/journal-entries/:id/attachments
 * Upload attachment to journal entry
 */
router.post(
  "/:id/attachments",
  authenticateUser,
  upload.single("file"),
  async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const file = req.file;
      const { description } = req.body;

      if (!file) {
        return res.status(400).json({
          success: false,
          message: "No file uploaded",
        });
      }

      // Verify journal entry exists
      const entry = await prisma.financialTransaction.findUnique({
        where: { id },
      });

      if (!entry) {
        // Delete uploaded file if entry doesn't exist
        await fs.unlink(file.path);
        return res.status(404).json({
          success: false,
          message: "Journal entry not found",
        });
      }

      // Only allow attachments on DRAFT and POSTED entries
      if (!["DRAFT", "POSTED"].includes(entry.status)) {
        await fs.unlink(file.path);
        return res.status(400).json({
          success: false,
          message: `Cannot add attachments to ${entry.status} entries`,
        });
      }

      // Create attachment record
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
    } catch (error: any) {
      console.error("Error uploading attachment:", error);

      // Clean up file if database operation failed
      if (req.file) {
        try {
          await fs.unlink(req.file.path);
        } catch (unlinkError) {
          console.error("Error deleting file after failed upload:", unlinkError);
        }
      }

      res.status(500).json({
        success: false,
        message: error.message || "Failed to upload attachment",
      });
    }
  }
);

/**
 * GET /api/journal-entries/attachments/:attachmentId
 * Download attachment
 */
router.get(
  "/attachments/:attachmentId",
  authenticateUser,
  async (req: Request, res: Response) => {
    try {
      const { attachmentId } = req.params;

      const attachment = await prisma.journalAttachment.findUnique({
        where: { id: attachmentId },
      });

      if (!attachment) {
        return res.status(404).json({
          success: false,
          message: "Attachment not found",
        });
      }

      const filePath = path.join(UPLOAD_DIR, attachment.fileUrl);

      // Check if file exists
      if (!existsSync(filePath)) {
        return res.status(404).json({
          success: false,
          message: "File not found on disk",
        });
      }

      // Set headers for download
      res.setHeader("Content-Type", attachment.fileType);
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${attachment.fileName}"`
      );

      // Stream file to client
      res.sendFile(filePath);
    } catch (error: any) {
      console.error("Error downloading attachment:", error);
      res.status(500).json({
        success: false,
        message: error.message || "Failed to download attachment",
      });
    }
  }
);

/**
 * DELETE /api/journal-entries/attachments/:attachmentId
 * Delete attachment
 */
router.delete(
  "/attachments/:attachmentId",
  authenticateUser,
  async (req: Request, res: Response) => {
    try {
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
        return res.status(404).json({
          success: false,
          message: "Attachment not found",
        });
      }

      // Only allow deletion from DRAFT entries
      if (attachment.transaction.status !== "DRAFT") {
        return res.status(400).json({
          success: false,
          message: `Cannot delete attachments from ${attachment.transaction.status} entries`,
        });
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
    } catch (error: any) {
      console.error("Error deleting attachment:", error);
      res.status(500).json({
        success: false,
        message: error.message || "Failed to delete attachment",
      });
    }
  }
);

export default router;
