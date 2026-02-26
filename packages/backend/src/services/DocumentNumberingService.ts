/**
 * DocumentNumberingService
 *
 * Responsible for: Generating sequential, gap-free document numbers per company and document type,
 *                  with configurable prefixes, period-based resets, and format templates.
 * NOT responsible for: Storing or managing the documents themselves (handled by route/service layers
 *                      that call this service for number generation).
 *
 * Key functions:
 *   - getNextNumber: Atomically reserves and returns the next formatted document number for a sequence.
 *   - reserveBulkNumbers: Reserves a batch of sequential numbers grouped by period for bulk operations.
 *   - updateSequenceConfig: Updates the prefix, format, or period type for a company's document sequence.
 *   - previewNextNumber: Returns what the next number would look like without consuming it.
 *   - getCompanySequences: Lists all configured document sequences for a company.
 *
 * Dependencies: config/database (Prisma)
 *
 * Notes: Uses database transactions to guarantee uniqueness under concurrent requests.
 *        Sequences auto-reset when the period changes (yearly or monthly), unless set to CONTINUOUS.
 *        Default configs exist for JOURNAL_ENTRY, INVOICE, PAYMENT, RECEIPT, CREDIT_NOTE, DEBIT_NOTE,
 *        and PAYROLL_BATCH document types.
 */
import prisma from '../config/database';

export interface DocumentNumberConfig {
  prefix: string;
  periodType: "YEARLY" | "MONTHLY" | "CONTINUOUS";
  numberLength: number;
  format: string;
}

export class DocumentNumberingService {
  /**
   * Get the next document number for a sequence type
   * Uses database transaction to ensure uniqueness even under concurrent requests
   */
  static async getNextNumber(
    companyId: string,
    sequenceType: string,
    transactionDate?: Date
  ): Promise<string> {
    const date = transactionDate || new Date();

    // Get or create sequence configuration
    let sequence = await prisma.documentSequence.findFirst({
      where: {
        companyId,
        sequenceType,
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    // If no sequence exists, create default one
    if (!sequence) {
      sequence = await this.createDefaultSequence(companyId, sequenceType);
    }

    // Determine current period based on period type
    const currentPeriod = this.getCurrentPeriod(sequence.periodType, date);

    // Check if we need to reset the sequence for a new period
    if (
      sequence.periodType !== "CONTINUOUS" &&
      sequence.currentPeriod !== currentPeriod
    ) {
      // New period - create new sequence or reset
      const existingPeriodSequence = await prisma.documentSequence.findUnique({
        where: {
          companyId_sequenceType_currentPeriod: {
            companyId,
            sequenceType,
            currentPeriod: currentPeriod || "",
          },
        },
      });

      if (existingPeriodSequence) {
        sequence = existingPeriodSequence;
      } else {
        // Create new sequence for this period
        sequence = await prisma.documentSequence.create({
          data: {
            companyId,
            sequenceType,
            prefix: sequence.prefix,
            nextNumber: 1,
            periodType: sequence.periodType,
            currentPeriod,
            numberLength: sequence.numberLength,
            format: sequence.format,
          },
        });
      }
    }

    // Atomically increment and get the next number using a transaction
    const result = await prisma.$transaction(async (tx) => {
      // Lock the sequence row and get current number
      const current = await tx.documentSequence.findUnique({
        where: {
          companyId_sequenceType_currentPeriod: {
            companyId,
            sequenceType,
            currentPeriod: sequence!.currentPeriod || "",
          },
        },
      });

      if (!current) {
        throw new Error("Sequence not found during transaction");
      }

      const numberToUse = current.nextNumber;

      // Increment for next use
      await tx.documentSequence.update({
        where: {
          id: current.id,
        },
        data: {
          nextNumber: current.nextNumber + 1,
        },
      });

      return numberToUse;
    });

    // Format the document number
    return this.formatDocumentNumber(
      sequence.format,
      sequence.prefix,
      result,
      sequence.numberLength,
      date,
      currentPeriod
    );
  }

  /**
   * Create a default sequence configuration for a sequence type
   */
  private static async createDefaultSequence(
    companyId: string,
    sequenceType: string
  ) {
    const config = this.getDefaultConfig(sequenceType);
    const currentPeriod = this.getCurrentPeriod(config.periodType, new Date());

    return await prisma.documentSequence.create({
      data: {
        companyId,
        sequenceType,
        prefix: config.prefix,
        periodType: config.periodType,
        currentPeriod:
          config.periodType === "CONTINUOUS" ? null : currentPeriod,
        numberLength: config.numberLength,
        format: config.format,
        nextNumber: 1,
      },
    });
  }

  /**
   * Get default configuration for different document types
   */
  private static getDefaultConfig(
    sequenceType: string
  ): DocumentNumberConfig {
    const configs: Record<string, DocumentNumberConfig> = {
      JOURNAL_ENTRY: {
        prefix: "JE",
        periodType: "YEARLY",
        numberLength: 5,
        format: "{PREFIX}-{YEAR}-{NUMBER}",
      },
      INVOICE: {
        prefix: "INV",
        periodType: "YEARLY",
        numberLength: 5,
        format: "{PREFIX}-{YEAR}-{NUMBER}",
      },
      PAYMENT: {
        prefix: "PMT",
        periodType: "MONTHLY",
        numberLength: 4,
        format: "{PREFIX}-{YEAR}{MONTH}-{NUMBER}",
      },
      RECEIPT: {
        prefix: "RCT",
        periodType: "MONTHLY",
        numberLength: 4,
        format: "{PREFIX}-{YEAR}{MONTH}-{NUMBER}",
      },
      CREDIT_NOTE: {
        prefix: "CN",
        periodType: "YEARLY",
        numberLength: 4,
        format: "{PREFIX}-{YEAR}-{NUMBER}",
      },
      DEBIT_NOTE: {
        prefix: "DN",
        periodType: "YEARLY",
        numberLength: 4,
        format: "{PREFIX}-{YEAR}-{NUMBER}",
      },
      PAYROLL_BATCH: {
        prefix: "PR",
        periodType: "MONTHLY",
        numberLength: 3,
        format: "{PREFIX}-{YEAR}{MONTH}-{NUMBER}",
      },
    };

    return (
      configs[sequenceType] || {
        prefix: "DOC",
        periodType: "YEARLY",
        numberLength: 5,
        format: "{PREFIX}-{YEAR}-{NUMBER}",
      }
    );
  }

  /**
   * Determine the current period based on period type
   */
  private static getCurrentPeriod(
    periodType: string,
    date: Date
  ): string | null {
    if (periodType === "CONTINUOUS") {
      return null;
    }

    const year = date.getFullYear().toString();
    const month = (date.getMonth() + 1).toString().padStart(2, "0");

    if (periodType === "YEARLY") {
      return year;
    } else if (periodType === "MONTHLY") {
      return `${year}-${month}`;
    }

    return null;
  }

  /**
   * Format the document number using the template
   * Supported placeholders:
   * {PREFIX} - Document prefix (e.g., "JE", "INV")
   * {YEAR} - Full year (e.g., "2025")
   * {YY} - Short year (e.g., "25")
   * {MONTH} - Month with leading zero (e.g., "01", "12")
   * {NUMBER} - Sequential number padded to numberLength
   */
  private static formatDocumentNumber(
    format: string,
    prefix: string,
    number: number,
    numberLength: number,
    date: Date,
    currentPeriod: string | null
  ): string {
    const year = date.getFullYear().toString();
    const shortYear = year.slice(-2);
    const month = (date.getMonth() + 1).toString().padStart(2, "0");
    const paddedNumber = number.toString().padStart(numberLength, "0");

    return format
      .replace("{PREFIX}", prefix)
      .replace("{YEAR}", year)
      .replace("{YY}", shortYear)
      .replace("{MONTH}", month)
      .replace("{NUMBER}", paddedNumber);
  }

  /**
   * Update sequence configuration for a company
   */
  static async updateSequenceConfig(
    companyId: string,
    sequenceType: string,
    config: Partial<DocumentNumberConfig>
  ): Promise<void> {
    const currentPeriod = this.getCurrentPeriod(
      config.periodType || "YEARLY",
      new Date()
    );

    // Find existing sequence
    const existing = await prisma.documentSequence.findFirst({
      where: {
        companyId,
        sequenceType,
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    if (existing) {
      await prisma.documentSequence.update({
        where: { id: existing.id },
        data: {
          prefix: config.prefix,
          periodType: config.periodType,
          numberLength: config.numberLength,
          format: config.format,
        },
      });
    } else {
      await prisma.documentSequence.create({
        data: {
          companyId,
          sequenceType,
          prefix: config.prefix || "DOC",
          periodType: config.periodType || "YEARLY",
          currentPeriod,
          numberLength: config.numberLength || 4,
          format: config.format || "{PREFIX}-{YEAR}-{NUMBER}",
          nextNumber: 1,
        },
      });
    }
  }

  /**
   * Get all sequence configurations for a company
   */
  static async getCompanySequences(companyId: string) {
    return await prisma.documentSequence.findMany({
      where: { companyId },
      orderBy: [{ sequenceType: "asc" }, { currentPeriod: "desc" }],
    });
  }

  /**
   * Preview what the next document number will look like
   */
  static async previewNextNumber(
    companyId: string,
    sequenceType: string,
    transactionDate?: Date
  ): Promise<string> {
    const date = transactionDate || new Date();

    let sequence = await prisma.documentSequence.findFirst({
      where: {
        companyId,
        sequenceType,
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    if (!sequence) {
      const config = this.getDefaultConfig(sequenceType);
      const currentPeriod = this.getCurrentPeriod(config.periodType, date);

      return this.formatDocumentNumber(
        config.format,
        config.prefix,
        1,
        config.numberLength,
        date,
        currentPeriod
      );
    }

    const currentPeriod = this.getCurrentPeriod(sequence.periodType, date);
    let nextNumber = sequence.nextNumber;

    // Check if period changed
    if (
      sequence.periodType !== "CONTINUOUS" &&
      sequence.currentPeriod !== currentPeriod
    ) {
      const periodSequence = await prisma.documentSequence.findUnique({
        where: {
          companyId_sequenceType_currentPeriod: {
            companyId,
            sequenceType,
            currentPeriod: currentPeriod || "",
          },
        },
      });

      nextNumber = periodSequence ? periodSequence.nextNumber : 1;
    }

    return this.formatDocumentNumber(
      sequence.format,
      sequence.prefix,
      nextNumber,
      sequence.numberLength,
      date,
      currentPeriod
    );
  }

  /**
   * Reserve bulk document numbers for multiple dates
   * Returns an array of formatted document numbers in the same order as the input dates
   */
  static async reserveBulkNumbers(
    companyId: string,
    dates: string[],
    sequenceType: string
  ): Promise<string[]> {
    if (!dates || dates.length === 0) {
      return [];
    }

    // Parse dates and group by period
    const dateObjects = dates.map((dateStr) => new Date(dateStr));
    const datesByPeriod = new Map<string, Array<{ date: Date; originalIndex: number }>>();

    // Get or create sequence configuration
    let sequenceConfig = await prisma.documentSequence.findFirst({
      where: {
        companyId,
        sequenceType,
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    if (!sequenceConfig) {
      sequenceConfig = await this.createDefaultSequence(companyId, sequenceType);
    }

    // Group dates by period
    dateObjects.forEach((date, index) => {
      const period = this.getCurrentPeriod(sequenceConfig!.periodType, date) || "CONTINUOUS";
      if (!datesByPeriod.has(period)) {
        datesByPeriod.set(period, []);
      }
      datesByPeriod.get(period)!.push({ date, originalIndex: index });
    });

    // Reserve numbers for each period and track results
    const referenceNumbers: string[] = new Array(dates.length);

    for (const [period, periodDates] of datesByPeriod.entries()) {
      const count = periodDates.length;

      // Ensure sequence exists for this period
      const currentPeriod = period === "CONTINUOUS" ? null : period;
      let periodSequence = await prisma.documentSequence.findUnique({
        where: {
          companyId_sequenceType_currentPeriod: {
            companyId,
            sequenceType,
            currentPeriod: currentPeriod || "",
          },
        },
      });

      if (!periodSequence) {
        // Create sequence for this period
        periodSequence = await prisma.documentSequence.create({
          data: {
            companyId,
            sequenceType,
            prefix: sequenceConfig.prefix,
            nextNumber: 1,
            periodType: sequenceConfig.periodType,
            currentPeriod,
            numberLength: sequenceConfig.numberLength,
            format: sequenceConfig.format,
          },
        });
      }

      // Reserve a range of numbers atomically
      const reservedNumbers = await prisma.$transaction(async (tx) => {
        const current = await tx.documentSequence.findUnique({
          where: {
            companyId_sequenceType_currentPeriod: {
              companyId,
              sequenceType,
              currentPeriod: currentPeriod || "",
            },
          },
        });

        if (!current) {
          throw new Error("Sequence not found during bulk reservation");
        }

        const startNumber = current.nextNumber;
        const endNumber = startNumber + count;

        // Update sequence to reserve the range
        await tx.documentSequence.update({
          where: { id: current.id },
          data: { nextNumber: endNumber },
        });

        // Generate all reference numbers for this period
        return Array.from({ length: count }, (_, i) => ({
          number: startNumber + i,
          format: current.format,
          prefix: current.prefix,
          numberLength: current.numberLength,
        }));
      });

      // Format and assign reference numbers to correct positions
      periodDates.forEach((dateInfo, index) => {
        const numberInfo = reservedNumbers[index];
        const formattedNumber = this.formatDocumentNumber(
          numberInfo.format,
          numberInfo.prefix,
          numberInfo.number,
          numberInfo.numberLength,
          dateInfo.date,
          currentPeriod
        );
        referenceNumbers[dateInfo.originalIndex] = formattedNumber;
      });
    }

    return referenceNumbers;
  }
}
