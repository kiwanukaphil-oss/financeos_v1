/**
 * UploadBatchManager
 *
 * Responsible for: Managing UploadBatch database records — creating batches, updating status/results, pausing for new-account approval, and retrieving batch details.
 * NOT responsible for: Processing or validating file data (delegates to GLFileProcessor and ValidationEngine).
 *
 * Key functions:
 *   - createUploadBatch: Creates a new UploadBatch record to track a GL file upload.
 *   - updateUploadBatchResults: Writes final processing results (totals, errors, warnings) to the batch record.
 *   - updateBatchForNewAccountApproval: Pauses the batch with "waiting_for_approval" status when new accounts are detected.
 *   - getUploadBatchDetails: Retrieves batch data needed for resuming processing after approval.
 *
 * Dependencies: types/interfaces
 *
 * Notes: BigInt fields (fileSize, totalDebits, totalCredits, trialBalanceVariance) are converted to Number in getUploadBatchSummary for JSON serialization compatibility.
 */
import { PrismaClient, Prisma } from "@prisma/client";
import fs from "fs";
import { ProcessingResult, NewAccountInfo } from "../types/interfaces";
import { InputJsonValue } from "@prisma/client/runtime/library";

export class UploadBatchManager {
  constructor(private prisma: PrismaClient) {}

  /**
   * Create upload batch record to track processing
   */
  async createUploadBatch(
    companyId: string,
    fileName: string,
    filePath: string,
    uploadedBy?: string,
    status: string = "parsing" // NEW: Added optional status parameter
  ) {
    const fileStats = fs.statSync(filePath);

    return await this.prisma.uploadBatch.create({
      data: {
        companyId,
        uploadType: "gl_upload",
        fileName,
        fileSize: BigInt(fileStats.size),
        filePath,
        processingStatus: status, // Use the passed-in status
        validationStatus: "pending",
        createdBy: uploadedBy,
      },
    });
  }

  /**
   * NEW: Updates only the processing status of a batch, typically for failures.
   * This is the new method that resolves the error.
   */
  async updateUploadBatchStatus(
    uploadBatchId: string,
    status: string,
    errorMessage?: string
  ) {
    const data: Prisma.UploadBatchUpdateInput = {
      processingStatus: status,
      processingCompletedAt: new Date(),
    };

    if (errorMessage) {
      // Store as array to match the format from updateUploadBatchResults
      data.validationErrors = [
        {
          rowNumber: 0,
          field: "system",
          errorCode: "PROCESSING_FAILED",
          message: errorMessage,
          severity: "critical",
        },
      ] as unknown as Prisma.InputJsonValue;
    }

    await this.prisma.uploadBatch.update({
      where: { id: uploadBatchId },
      data,
    });
  }

  /**
   * Update upload batch with processing results
   */
  async updateUploadBatchResults(
    uploadBatchId: string,
    result: ProcessingResult
  ): Promise<void> {
    await this.prisma.uploadBatch.update({
      where: { id: uploadBatchId },
      data: {
        processingStatus: result.success ? "completed" : "failed",
        validationStatus: result.errors.length === 0 ? "passed" : "failed",
        totalRecords: result.totalRows,
        processedRecords: result.validRows,
        failedRecords: result.invalidRows,
        newAccountsDetected: result.newAccountsDetected,
        totalDebits: result.totalDebits,
        totalCredits: result.totalCredits,
        trialBalanceVariance: result.trialBalanceVariance,

        // --- FINAL FIX ---
        // Using a double assertion via 'unknown' to satisfy TypeScript's strictest
        // type checking for conversions between dissimilar types.
        validationErrors:
          result.errors.length > 0
            ? (result.errors as unknown as Prisma.InputJsonValue)
            : Prisma.JsonNull,
        validationWarnings:
          result.warnings.length > 0
            ? (result.warnings as unknown as Prisma.InputJsonValue)
            : Prisma.JsonNull,
        newAccountsReport:
          result.newAccountsReport.length > 0
            ? (result.newAccountsReport as unknown as Prisma.InputJsonValue)
            : Prisma.JsonNull,
        // --- END FINAL FIX ---

        newAccountsStatus: result.newAccountsDetected > 0 ? "detected" : "none",
        processingStartedAt: new Date(Date.now() - result.processingTimeMs),
        processingCompletedAt: new Date(),
        metadata: {
          period: result.period,
          fileName: result.fileName,
          processingTimeMs: result.processingTimeMs,
        },
      },
    });
  }

  /**
   * Get processing summary for upload batch
   */
  async getUploadBatchSummary(uploadBatchId: string) {
    const uploadBatch = await this.prisma.uploadBatch.findUnique({
      where: { id: uploadBatchId },
      include: {
        company: {
          select: { id: true, name: true },
        },
      },
    });

    if (!uploadBatch) {
      throw new Error("Upload batch not found");
    }

    return {
      id: uploadBatch.id,
      company: uploadBatch.company,
      fileName: uploadBatch.fileName,
      fileSize: Number(uploadBatch.fileSize), // ✅ Convert BigInt to number
      uploadType: uploadBatch.uploadType,
      processingStatus: uploadBatch.processingStatus,
      validationStatus: uploadBatch.validationStatus,
      totalRecords: uploadBatch.totalRecords,
      processedRecords: uploadBatch.processedRecords,
      failedRecords: uploadBatch.failedRecords,
      newAccountsDetected: uploadBatch.newAccountsDetected,
      newAccountsStatus: uploadBatch.newAccountsStatus,
      totalDebits: uploadBatch.totalDebits
        ? Number(uploadBatch.totalDebits)
        : null, // ✅ Convert BigInt
      totalCredits: uploadBatch.totalCredits
        ? Number(uploadBatch.totalCredits)
        : null, // ✅ Convert BigInt
      trialBalanceVariance: uploadBatch.trialBalanceVariance
        ? Number(uploadBatch.trialBalanceVariance)
        : null, // ✅ Convert BigInt
      validationErrors: uploadBatch.validationErrors,
      validationWarnings: uploadBatch.validationWarnings,
      newAccountsReport: uploadBatch.newAccountsReport,
      uploadedAt: uploadBatch.uploadedAt,
      processingStartedAt: uploadBatch.processingStartedAt,
      processingCompletedAt: uploadBatch.processingCompletedAt,
      metadata: uploadBatch.metadata,
    };
  }

  /**
   * Update batch for new account approval pause
   */
  async updateBatchForNewAccountApproval(
    uploadBatchId: string,
    newAccountsReport: NewAccountInfo[],
    period: string,
    totalRows: number,
    validRows: number,
    invalidRows: number
  ) {
    await this.prisma.uploadBatch.update({
      where: { id: uploadBatchId },
      data: {
        processingStatus: "waiting_for_approval",
        newAccountsStatus: "detected",
        newAccountsReport: newAccountsReport as unknown as InputJsonValue, // <-- The two-step fix
        validationStatus: newAccountsReport.length > 0 ? "warning" : "passed",
        metadata: {
          period,
        },
        totalRecords: totalRows,
        processedRecords: validRows,
        failedRecords: invalidRows,
      },
    });
  }

  /**
   * Get specific batch details needed for resuming processing
   */
  async getUploadBatchDetails(uploadBatchId: string) {
    const batch = await this.prisma.uploadBatch.findUnique({
      where: { id: uploadBatchId },
      select: {
        id: true,
        companyId: true,
        fileName: true,
        filePath: true,
        newAccountsReport: true,
        newAccountsStatus: true,
        metadata: true,
        processingStatus: true, // <-- ADDED THIS LINE
      },
    });

    if (!batch) {
      throw new Error("Upload batch not found");
    }

    return batch;
  }
}
