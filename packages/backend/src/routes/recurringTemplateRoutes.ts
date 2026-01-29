// FILE: packages/backend/src/routes/recurringTemplateRoutes.ts
// Routes for managing recurring journal entry templates

import express, { Request, Response } from "express";
import { PrismaClient } from "@prisma/client";
import { DateUtils } from "../services/gl-processor/utils/DateUtils";

const router = express.Router();
const prisma = new PrismaClient();

/**
 * GET /api/recurring-templates
 * List all recurring templates for a company
 */
router.get("/", async (req: Request, res: Response) => {
  try {
    const { companyId, status } = req.query;

    if (!companyId) {
      return res.status(400).json({
        success: false,
        message: "Company ID is required",
      });
    }

    const where: any = {
      companyId: companyId as string,
    };

    // Filter by active/inactive status
    if (status === "active") {
      where.isActive = true;
    } else if (status === "inactive") {
      where.isActive = false;
    }

    const templates = await prisma.recurringJournalTemplate.findMany({
      where,
      orderBy: [
        { isActive: "desc" },
        { nextRunDate: "asc" },
      ],
      include: {
        company: {
          select: {
            name: true,
            currency: true,
          },
        },
      },
    });

    res.json({
      success: true,
      templates,
    });
  } catch (error: any) {
    console.error("Error fetching recurring templates:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to fetch recurring templates",
    });
  }
});

/**
 * GET /api/recurring-templates/:id
 * Get a single recurring template by ID
 */
router.get("/:id", async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const template = await prisma.recurringJournalTemplate.findUnique({
      where: { id },
      include: {
        company: {
          select: {
            name: true,
            currency: true,
          },
        },
        generatedEntries: {
          select: {
            id: true,
            transactionDate: true,
            referenceNumber: true,
            description: true,
            status: true,
            totalAmountFunctional: true,
            createdAt: true,
          },
          orderBy: {
            transactionDate: "desc",
          },
          take: 50, // Last 50 generated entries
        },
      },
    });

    if (!template) {
      return res.status(404).json({
        success: false,
        message: "Recurring template not found",
      });
    }

    res.json({
      success: true,
      template,
    });
  } catch (error: any) {
    console.error("Error fetching recurring template:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to fetch recurring template",
    });
  }
});

/**
 * POST /api/recurring-templates
 * Create a new recurring template
 */
router.post("/", async (req: Request, res: Response) => {
  try {
    const {
      companyId,
      templateName,
      description,
      frequency,
      startDate,
      endDate,
      referencePrefix,
      templateDescription,
      department,
      projectCode,
      templateLines,
    } = req.body;

    // Validation
    if (!companyId || !templateName || !frequency || !startDate || !referencePrefix || !templateDescription) {
      return res.status(400).json({
        success: false,
        message: "Missing required fields",
      });
    }

    if (!Array.isArray(templateLines) || templateLines.length < 2) {
      return res.status(400).json({
        success: false,
        message: "At least 2 template lines are required",
      });
    }

    // Validate that lines balance
    const totalDebits = templateLines.reduce((sum: number, line: any) => sum + (parseFloat(line.debit) || 0), 0);
    const totalCredits = templateLines.reduce((sum: number, line: any) => sum + (parseFloat(line.credit) || 0), 0);

    if (Math.abs(totalDebits - totalCredits) > 0.01) {
      return res.status(400).json({
        success: false,
        message: "Template lines must balance (debits must equal credits)",
      });
    }

    // Calculate next run date based on frequency
    // Pass startDate as anchor to maintain day-of-month pattern
    const startDateObj = new Date(startDate);
    const nextRunDate = calculateNextRunDate(startDateObj, frequency, startDateObj);

    const template = await prisma.recurringJournalTemplate.create({
      data: {
        companyId,
        templateName,
        description,
        frequency,
        startDate: new Date(startDate),
        endDate: endDate ? new Date(endDate) : null,
        nextRunDate,
        referencePrefix,
        templateDescription,
        department,
        projectCode,
        templateLines,
        createdBy: req.user?.id || "system",
      },
      include: {
        company: {
          select: {
            name: true,
            currency: true,
          },
        },
      },
    });

    res.status(201).json({
      success: true,
      message: "Recurring template created successfully",
      template,
    });
  } catch (error: any) {
    console.error("Error creating recurring template:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to create recurring template",
    });
  }
});

/**
 * PUT /api/recurring-templates/:id
 * Update a recurring template
 */
router.put("/:id", async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const {
      templateName,
      description,
      frequency,
      startDate,
      endDate,
      referencePrefix,
      templateDescription,
      department,
      projectCode,
      templateLines,
      isActive,
    } = req.body;

    const template = await prisma.recurringJournalTemplate.findUnique({
      where: { id },
    });

    if (!template) {
      return res.status(404).json({
        success: false,
        message: "Recurring template not found",
      });
    }

    // Validate lines if provided
    if (templateLines) {
      if (!Array.isArray(templateLines) || templateLines.length < 2) {
        return res.status(400).json({
          success: false,
          message: "At least 2 template lines are required",
        });
      }

      const totalDebits = templateLines.reduce((sum: number, line: any) => sum + (parseFloat(line.debit) || 0), 0);
      const totalCredits = templateLines.reduce((sum: number, line: any) => sum + (parseFloat(line.credit) || 0), 0);

      if (Math.abs(totalDebits - totalCredits) > 0.01) {
        return res.status(400).json({
          success: false,
          message: "Template lines must balance",
        });
      }
    }

    // Recalculate next run date if frequency or start date changed
    let nextRunDate = template.nextRunDate;
    if (frequency || startDate) {
      const newFrequency = frequency || template.frequency;
      const newStartDate = startDate ? new Date(startDate) : template.startDate;
      // Use newStartDate as anchor to maintain day-of-month pattern
      nextRunDate = calculateNextRunDate(newStartDate, newFrequency, newStartDate);
    }

    const updatedTemplate = await prisma.recurringJournalTemplate.update({
      where: { id },
      data: {
        ...(templateName && { templateName }),
        ...(description !== undefined && { description }),
        ...(frequency && { frequency }),
        ...(startDate && { startDate: new Date(startDate) }),
        ...(endDate !== undefined && { endDate: endDate ? new Date(endDate) : null }),
        ...(referencePrefix && { referencePrefix }),
        ...(templateDescription && { templateDescription }),
        ...(department !== undefined && { department }),
        ...(projectCode !== undefined && { projectCode }),
        ...(templateLines && { templateLines }),
        ...(isActive !== undefined && { isActive }),
        nextRunDate,
      },
      include: {
        company: {
          select: {
            name: true,
            currency: true,
          },
        },
      },
    });

    res.json({
      success: true,
      message: "Recurring template updated successfully",
      template: updatedTemplate,
    });
  } catch (error: any) {
    console.error("Error updating recurring template:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to update recurring template",
    });
  }
});

/**
 * DELETE /api/recurring-templates/:id
 * Delete a recurring template
 */
router.delete("/:id", async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const template = await prisma.recurringJournalTemplate.findUnique({
      where: { id },
      include: {
        generatedEntries: {
          select: { id: true },
        },
      },
    });

    if (!template) {
      return res.status(404).json({
        success: false,
        message: "Recurring template not found",
      });
    }

    // Prevent deletion if there are generated entries (for audit trail)
    if (template.generatedEntries.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Cannot delete template with generated entries. Deactivate it instead.",
      });
    }

    await prisma.recurringJournalTemplate.delete({
      where: { id },
    });

    res.json({
      success: true,
      message: "Recurring template deleted successfully",
    });
  } catch (error: any) {
    console.error("Error deleting recurring template:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to delete recurring template",
    });
  }
});

/**
 * POST /api/recurring-templates/:id/generate
 * Manually generate a journal entry from a template
 */
router.post("/:id/generate", async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { transactionDate } = req.body;

    const template = await prisma.recurringJournalTemplate.findUnique({
      where: { id },
    });

    if (!template) {
      return res.status(404).json({
        success: false,
        message: "Recurring template not found",
      });
    }

    if (!template.isActive) {
      return res.status(400).json({
        success: false,
        message: "Cannot generate from inactive template",
      });
    }

    // Use nextRunDate as default, or override with provided date
    // This ensures we generate entries in sequence (March, April, May...) not just "today"
    const defaultDate = template.nextRunDate || new Date();
    const entryDate = transactionDate ? new Date(transactionDate) : defaultDate;

    const generatedEntry = await generateEntryFromTemplate(
      template,
      entryDate,
      req.user?.id || "system"
    );

    res.status(201).json({
      success: true,
      message: "Journal entry generated successfully",
      entry: generatedEntry,
    });
  } catch (error: any) {
    console.error("Error generating entry from template:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to generate entry from template",
    });
  }
});

/**
 * POST /api/recurring-templates/:id/generate-overdue
 * Generate all overdue entries for a template (catch-up mode)
 */
router.post("/:id/generate-overdue", async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { maxEntries = 12 } = req.body; // Limit to prevent generating too many at once

    const template = await prisma.recurringJournalTemplate.findUnique({
      where: { id },
    });

    if (!template) {
      return res.status(404).json({
        success: false,
        message: "Recurring template not found",
      });
    }

    if (!template.isActive) {
      return res.status(400).json({
        success: false,
        message: "Cannot generate from inactive template",
      });
    }

    const generatedEntries = [];
    let currentDate = template.nextRunDate || new Date();
    const today = new Date();
    let count = 0;

    // Generate entries for all past due dates
    while (currentDate <= today && count < maxEntries) {
      // Check if endDate is set and we've passed it
      if (template.endDate && currentDate > template.endDate) {
        break;
      }

      const entry = await generateEntryFromTemplate(
        template,
        currentDate,
        req.user?.id || "system"
      );

      generatedEntries.push(entry);
      count++;

      // Calculate next date for next iteration
      // Pass template.startDate as anchor to maintain day-of-month pattern
      currentDate = calculateNextRunDate(currentDate, template.frequency, template.startDate);
    }

    res.status(201).json({
      success: true,
      message: `Generated ${generatedEntries.length} overdue entries`,
      entries: generatedEntries,
      count: generatedEntries.length,
    });
  } catch (error: any) {
    console.error("Error generating overdue entries:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to generate overdue entries",
    });
  }
});

/**
 * POST /api/recurring-templates/:id/pause
 * Pause a recurring template
 */
router.post("/:id/pause", async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const template = await prisma.recurringJournalTemplate.update({
      where: { id },
      data: { isActive: false },
    });

    res.json({
      success: true,
      message: "Template paused successfully",
      template,
    });
  } catch (error: any) {
    console.error("Error pausing template:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to pause template",
    });
  }
});

/**
 * POST /api/recurring-templates/:id/resume
 * Resume a paused recurring template
 */
router.post("/:id/resume", async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const template = await prisma.recurringJournalTemplate.update({
      where: { id },
      data: { isActive: true },
    });

    res.json({
      success: true,
      message: "Template resumed successfully",
      template,
    });
  } catch (error: any) {
    console.error("Error resuming template:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to resume template",
    });
  }
});

/**
 * Helper function to calculate next run date based on frequency
 * Intelligently handles month-end dates (e.g., Jan 31 → Feb 28 → Mar 31)
 *
 * @param currentDate - The current nextRunDate (where we are now)
 * @param frequency - How often to recur
 * @param anchorDate - OPTIONAL: The original startDate (to maintain day-of-month pattern)
 *
 * Key insight: We need the ANCHOR date to know the intended day-of-month.
 * Example: If anchor is Jan 31, we want end-of-month for ALL months.
 * Without anchor, Feb 28 → Mar 28 (wrong!). With anchor Jan 31, Feb 28 → Mar 31 (correct!)
 */
function calculateNextRunDate(
  currentDate: Date,
  frequency: string,
  anchorDate?: Date
): Date {
  // Use anchorDate to determine the intended day-of-month pattern
  // If no anchor provided, fall back to current date's day (backward compatibility)
  const targetDay = anchorDate ? anchorDate.getUTCDate() : currentDate.getUTCDate();

  // Check if anchor is end-of-month (important for maintaining the pattern)
  const anchorMonthLastDay = anchorDate
    ? new Date(Date.UTC(anchorDate.getUTCFullYear(), anchorDate.getUTCMonth() + 1, 0)).getUTCDate()
    : new Date(Date.UTC(currentDate.getUTCFullYear(), currentDate.getUTCMonth() + 1, 0)).getUTCDate();
  const isEndOfMonthPattern = targetDay === anchorMonthLastDay;

  // Work with UTC year/month/day components to avoid timezone issues
  const year = currentDate.getUTCFullYear();
  const month = currentDate.getUTCMonth();

  let nextYear: number;
  let nextMonth: number;
  let nextDay: number;

  switch (frequency) {
    case "DAILY":
      // Simple: just add 1 day using UTC
      return new Date(Date.UTC(year, month, currentDate.getUTCDate() + 1));

    case "WEEKLY":
      // Simple: just add 7 days using UTC
      return new Date(Date.UTC(year, month, currentDate.getUTCDate() + 7));

    case "MONTHLY":
      nextYear = month === 11 ? year + 1 : year;
      nextMonth = month === 11 ? 0 : month + 1;

      if (isEndOfMonthPattern) {
        // Always go to end of next month
        nextDay = new Date(Date.UTC(nextYear, nextMonth + 1, 0)).getUTCDate();
      } else {
        // Go to same day, or last day if month is shorter
        const lastDayOfNextMonth = new Date(Date.UTC(nextYear, nextMonth + 1, 0)).getUTCDate();
        nextDay = Math.min(targetDay, lastDayOfNextMonth);
      }
      return new Date(Date.UTC(nextYear, nextMonth, nextDay));

    case "QUARTERLY":
      // Add 3 months
      const newMonth = month + 3;
      nextYear = Math.floor(newMonth / 12) + year;
      nextMonth = newMonth % 12;

      if (isEndOfMonthPattern) {
        nextDay = new Date(Date.UTC(nextYear, nextMonth + 1, 0)).getUTCDate();
      } else {
        const lastDayOfNextMonth = new Date(Date.UTC(nextYear, nextMonth + 1, 0)).getUTCDate();
        nextDay = Math.min(targetDay, lastDayOfNextMonth);
      }
      return new Date(Date.UTC(nextYear, nextMonth, nextDay));

    case "YEARLY":
      nextYear = year + 1;
      nextMonth = month;

      if (isEndOfMonthPattern) {
        nextDay = new Date(Date.UTC(nextYear, nextMonth + 1, 0)).getUTCDate();
      } else {
        const lastDayOfNextMonth = new Date(Date.UTC(nextYear, nextMonth + 1, 0)).getUTCDate();
        nextDay = Math.min(targetDay, lastDayOfNextMonth);
      }
      return new Date(Date.UTC(nextYear, nextMonth, nextDay));

    default:
      throw new Error(`Unknown frequency: ${frequency}`);
  }
}

/**
 * Helper function to generate a journal entry from a template
 */
async function generateEntryFromTemplate(
  template: any,
  transactionDate: Date,
  createdBy: string
) {
  // Convert Date to ISO string for storage (YYYY-MM-DD)
  const isoTransactionDate = `${transactionDate.getFullYear()}-${String(transactionDate.getMonth() + 1).padStart(2, "0")}-${String(transactionDate.getDate()).padStart(2, "0")}`;
  const period = isoTransactionDate.slice(0, 7); // YYYY-MM
  const referenceNumber = `${template.referencePrefix}-${period}`;

  // Parse template lines
  const templateLines = template.templateLines as any[];

  // Calculate total amount
  const totalAmount = templateLines.reduce(
    (sum, line) => sum + (parseFloat(line.debit) || 0),
    0
  );

  // Create the financial transaction
  const entry = await prisma.financialTransaction.create({
    data: {
      companyId: template.companyId,
      transactionDate: isoTransactionDate, // Store as ISO string
      period,
      referenceNumber,
      description: template.templateDescription,
      transactionType: "JOURNAL_ENTRY",
      department: template.department,
      projectCode: template.projectCode,
      totalAmountFunctional: totalAmount,
      status: "DRAFT", // Generated as draft by default
      isRecurring: true,
      recurringTemplateId: template.id,
      createdBy,
      lines: {
        create: templateLines.map((line) => ({
          accountId: line.accountId,
          lineDescription: line.description,
          debitAmountFunctional: parseFloat(line.debit) || 0,
          creditAmountFunctional: parseFloat(line.credit) || 0,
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

  // Update template's lastGeneratedAt and nextRunDate
  await prisma.recurringJournalTemplate.update({
    where: { id: template.id },
    data: {
      lastGeneratedAt: new Date(),
      // Pass template.startDate as anchor to maintain day-of-month pattern
      nextRunDate: calculateNextRunDate(transactionDate, template.frequency, template.startDate),
    },
  });

  return entry;
}

export default router;
