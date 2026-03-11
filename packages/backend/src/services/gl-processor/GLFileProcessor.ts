/**
 * GLFileProcessor
 *
 * Responsible for: Orchestrating the end-to-end GL file upload pipeline — parsing, validation, account detection, and database persistence.
 * NOT responsible for: Parsing file formats (delegates to FileParser), validating individual rows (delegates to ValidationEngine), or managing batch records (delegates to UploadBatchManager).
 *
 * Key functions:
 *   - processGLFile: Main entry point — parses, validates, detects new accounts, and finalizes a GL upload.
 *   - resumeGLFileProcessing: Resumes processing after new accounts have been approved by the user.
 *   - finalizeProcessing: Saves validated transactions to the database and updates the batch record with results.
 *
 * Dependencies: FileParser, ValidationEngine, AccountDetector, UploadBatchManager, DateUtils, config/database
 *
 * Notes: Processing pauses automatically when new accounts are detected, requiring user approval before resuming. Batched DB writes (500 journal entries per batch) prevent memory issues on large files.
 */
import prisma from '../../config/database';
import { FileParser } from "./parsers/FileParser";
import { ValidationEngine } from "./validators/ValidationEngine";
import { AccountDetector } from "./account-management/AccountDetector";
import { UploadBatchManager } from "./database/UploadBatchManager";
import {
  GLTransactionRow,
  ProcessingResult,
  NewAccountInfo,
  ValidationError,
} from "./types/interfaces";
import { InputJsonValue } from "@prisma/client/runtime/library"; // Needed for JSON casting
import { DateUtils } from "./utils/DateUtils";
import { loggers } from "../../utils/logger";

const glLogger = loggers.gl.child({ component: 'processor' });

export class GLFileProcessor {
  private uploadBatchManager: UploadBatchManager;
  private validationEngine: ValidationEngine;
  private accountDetector: AccountDetector;
  private fileParser: FileParser;

  constructor() {
    this.uploadBatchManager = new UploadBatchManager(prisma);
    this.validationEngine = new ValidationEngine(prisma);
    this.accountDetector = new AccountDetector(prisma);
    this.fileParser = new FileParser(prisma);
  }

  /**
   * Main processing method - handles initial file upload, parsing, and validation.
   * Pauses if new accounts are detected for user approval.
   */
  async processGLFile(
    filePath: string,
    fileName: string,
    companyId: string,
    uploadedBy: string | undefined,
    uploadBatchId: string
  ): Promise<ProcessingResult> {
    const startTime = Date.now();

    glLogger.info({ fileName, companyId, uploadBatchId, filePath }, "Processing GL file");

    try {
      // Early cancellation check to prevent processing of rolled-back batches
      const canceledEarly = await (async () => {
        try {
          const b = await prisma.uploadBatch.findUnique({ where: { id: uploadBatchId } });
          if (!b) return true;
          const st = (b.processingStatus || '').toLowerCase();
          return st === 'canceled' || st === 'cancelled';
        } catch {
          return true;
        }
      })();
      if (canceledEarly) {
        glLogger.warn({ uploadBatchId }, "Batch is canceled or missing. Aborting processing");
        return {
          success: false,
          uploadBatchId,
          fileName,
          totalRows: 0,
          validRows: 0,
          invalidRows: 0,
          totalDebits: 0,
          totalCredits: 0,
          trialBalanceVariance: 0,
          isBalanced: false,
          newAccountsDetected: 0,
          newAccountsReport: [],
          errors: [],
          warnings: [],
          period: "N/A",
          processingTimeMs: Date.now() - startTime,
        };
      }
      // Step 1: Parse file and extract data
      const transactions = await this.fileParser.parseFile(filePath, fileName);

      // Step 2: Validate data according to our template rules
      const validationResult = await this.validationEngine.validateTransactions(
        transactions,
        companyId
      );

      // Early exit if critical errors are found.
      if (validationResult.criticalErrors.length > 0) {
        await this.saveInvalidTransactions(
          uploadBatchId,
          companyId,
          validationResult.invalidTransactions,
          validationResult.criticalErrors
        );

        const result: ProcessingResult = {
          success: false,
          uploadBatchId: uploadBatchId,
          fileName,
          totalRows: transactions.length,
          validRows: validationResult.validTransactions.length,
          invalidRows: validationResult.invalidTransactions.length,
          totalDebits: 0,
          totalCredits: 0,
          trialBalanceVariance: 0,
          isBalanced: false,
          newAccountsDetected: 0,
          newAccountsReport: [],
          errors: validationResult.criticalErrors,
          warnings: validationResult.warnings,
          period: validationResult.period || "N/A",
          processingTimeMs: Date.now() - startTime,
        };
        await this.uploadBatchManager.updateUploadBatchResults(
          uploadBatchId,
          result
        );
        return result;
      }

      // Step 3: Detect new accounts from valid transactions
      const newAccountsInfo = await this.accountDetector.detectNewAccounts(
        validationResult.validTransactions,
        companyId
      );

      // Step 4: Check for new accounts and pause for approval
      if (newAccountsInfo.length > 0) {
        glLogger.info({ newAccountsCount: newAccountsInfo.length }, "New accounts detected. Pausing for user approval");
        await this.uploadBatchManager.updateBatchForNewAccountApproval(
          uploadBatchId,
          newAccountsInfo,
          validationResult.period || "N/A",
          transactions.length,
          validationResult.validTransactions.length,
          validationResult.invalidTransactions.length
        );

        return {
          success: true,
          uploadBatchId: uploadBatchId,
          fileName,
          totalRows: transactions.length,
          validRows: validationResult.validTransactions.length,
          invalidRows: validationResult.invalidTransactions.length,
          totalDebits: 0,
          totalCredits: 0,
          trialBalanceVariance: 0,
          isBalanced: false,
          newAccountsDetected: newAccountsInfo.length,
          newAccountsReport: newAccountsInfo,
          errors: [],
          warnings: validationResult.warnings,
          period: validationResult.period || "N/A",
          processingTimeMs: Date.now() - startTime,
        };
      }

      // Step 5: If no new accounts, proceed to final processing
      const canceledBeforeFinalize = await (async () => {
        try {
          const b = await prisma.uploadBatch.findUnique({ where: { id: uploadBatchId } });
          if (!b) return true;
          const st = (b.processingStatus || '').toLowerCase();
          return st === 'canceled' || st === 'cancelled';
        } catch { return true; }
      })();
      if (canceledBeforeFinalize) {
        glLogger.warn({ uploadBatchId }, "Batch canceled before finalize. Aborting");
        return {
          success: false,
          uploadBatchId,
          fileName,
          totalRows: transactions.length,
          validRows: validationResult.validTransactions.length,
          invalidRows: validationResult.invalidTransactions.length,
          totalDebits: 0,
          totalCredits: 0,
          trialBalanceVariance: 0,
          isBalanced: false,
          newAccountsDetected: 0,
          newAccountsReport: [],
          errors: [],
          warnings: validationResult.warnings,
          period: validationResult.period || "N/A",
          processingTimeMs: Date.now() - startTime,
        };
      }
      return await this.finalizeProcessing(
        uploadBatchId,
        companyId,
        fileName,
        validationResult.validTransactions,
        validationResult.invalidTransactions,
        validationResult.warnings,
        validationResult.period || "N/A",
        transactions.length,
        startTime
      );
    } catch (error) {
      let errorMessage = error instanceof Error ? error.message : "Unknown error";
      glLogger.error({ error, uploadBatchId }, "GL file processing failed");

      // Make error messages more user-friendly
      if (errorMessage.includes("No active GL upload template found")) {
        errorMessage = "System configuration error: GL upload template is missing. Please contact your administrator.";
      } else if (errorMessage.includes("File not found")) {
        errorMessage = "The uploaded file could not be found on the server. Please try uploading again.";
      } else if (errorMessage.includes("Unsupported file type")) {
        errorMessage = "Invalid file format. Please upload an Excel (.xlsx, .xls) or CSV file.";
      } else if (errorMessage.includes("Invalid `tx.transactionLine.create()`")) {
        errorMessage = "Data validation error: Some transaction data fields have invalid values. Please check your file format and data types.";
      } else if (errorMessage.includes("Account code") && errorMessage.includes("not found")) {
        errorMessage = errorMessage; // Keep account-specific errors as they are informative
      } else if (errorMessage.length > 200) {
        // Truncate very long technical errors
        errorMessage = "File processing error: " + errorMessage.substring(0, 200) + "... Please check the file format and try again.";
      }

      // Update the batch to failed status with error details
      await this.uploadBatchManager.updateUploadBatchStatus(
        uploadBatchId,
        "failed",
        errorMessage
      );
      throw new Error(`GL file processing failed: ${errorMessage}`);
    }
  }

  /**
   * Resumes the processing after new accounts have been approved.
   */
  async resumeGLFileProcessing(
    uploadBatchId: string
  ): Promise<ProcessingResult> {
    const startTime = Date.now();
    glLogger.info({ uploadBatchId }, "Resuming processing for upload batch");

    try {
      // Fetch batch details
      const batch = await this.uploadBatchManager.getUploadBatchDetails(
        uploadBatchId
      );
      if (!batch) {
        throw new Error("Upload batch not found");
      }
      // Cancellation check prior to any work
      const st = ((batch as any).processingStatus || '').toLowerCase();
      if (st === 'canceled' || st === 'cancelled') {
        glLogger.warn({ uploadBatchId }, "Batch is canceled. Skipping resume");
        return {
          success: false,
          uploadBatchId,
          fileName: (batch as any).fileName || "",
          totalRows: 0,
          validRows: 0,
          invalidRows: 0,
          totalDebits: 0,
          totalCredits: 0,
          trialBalanceVariance: 0,
          isBalanced: false,
          newAccountsDetected: 0,
          newAccountsReport: [],
          errors: [],
          warnings: [],
          period: ((batch as any).metadata as any)?.period || "N/A",
          processingTimeMs: Date.now() - startTime,
        };
      }

      if (batch.newAccountsStatus !== "approved") {
        throw new Error("New accounts are not yet approved for this batch.");
      }

      glLogger.info({ uploadBatchId, fileName: batch.fileName, filePath: batch.filePath }, "Resuming batch");

      // Step 1: Create new accounts from the report
      const newAccountsInfo =
        batch.newAccountsReport as unknown as NewAccountInfo[];
      await this.accountDetector.createApprovedAccounts(
        newAccountsInfo,
        batch.companyId,
        uploadBatchId
      );

      // Step 2: Re-parse and validate the file to get the latest data
      glLogger.debug({ filePath: batch.filePath }, "Re-parsing file");
      const transactions = await this.fileParser.parseFile(
        batch.filePath!,
        batch.fileName!
      );
      glLogger.info({ transactionCount: transactions.length }, "Parsed transactions from file");
      const validationResult = await this.validationEngine.validateTransactions(
        transactions,
        batch.companyId
      );

      // Step 3: Finalize processing
      const metadata = batch.metadata as unknown as {
        period: string;
        fileName: string;
      };
      return await this.finalizeProcessing(
        uploadBatchId,
        batch.companyId,
        metadata.fileName,
        validationResult.validTransactions,
        validationResult.invalidTransactions, // Pass invalid transactions
        validationResult.warnings,
        metadata.period,
        transactions.length,
        startTime
      );
    } catch (error) {
      let errorMessage = error instanceof Error ? error.message : "Unknown error";
      glLogger.error({ error, uploadBatchId }, "GL file resume processing failed");

      // Make error messages more user-friendly
      if (errorMessage.includes("No active GL upload template found")) {
        errorMessage = "System configuration error: GL upload template is missing. Please contact your administrator.";
      } else if (errorMessage.includes("File not found")) {
        errorMessage = "The uploaded file could not be found on the server. Please try uploading again.";
      } else if (errorMessage.includes("Invalid `tx.transactionLine.create()`")) {
        errorMessage = "Data validation error: Some transaction data fields have invalid values. Please check your file format and data types.";
      } else if (errorMessage.includes("Account code") && errorMessage.includes("not found")) {
        errorMessage = errorMessage; // Keep account-specific errors as they are informative
      } else if (errorMessage.length > 200) {
        errorMessage = "File processing error: " + errorMessage.substring(0, 200) + "... Please check the file format and try again.";
      }

      // Update the batch to failed status with error details
      await this.uploadBatchManager.updateUploadBatchStatus(
        uploadBatchId,
        "failed",
        errorMessage
      );
      throw new Error(`GL file resume processing failed: ${errorMessage}`);
    }
  }

  /**
   * Finalizes processing by saving transactions, calculating totals, and updating the batch record.
   */
  private async finalizeProcessing(
    uploadBatchId: string,
    companyId: string,
    fileName: string,
    validTransactions: GLTransactionRow[],
    invalidTransactions: GLTransactionRow[], // NEW: Added invalidTransactions parameter
    warnings: ValidationError[],
    period: string,
    totalRows: number,
    startTime: number
  ): Promise<ProcessingResult> {
    // Step 1: Calculate financial totals and trial balance
    const financialSummary = this.calculateFinancialSummary(validTransactions);

    // Step 2: Save validated transactions to the database
    await this.saveTransactionsToDatabase(
      validTransactions,
      uploadBatchId,
      companyId
    );

    // Step 3: Save invalid transactions for auditing
    if (invalidTransactions.length > 0) {
      // For simplicity, we'll associate all critical errors with all invalid transactions here.
      // A more granular approach might map specific errors to specific invalid rows.
      await this.saveInvalidTransactions(
        uploadBatchId,
        companyId,
        invalidTransactions,
        // Pass only critical errors relevant to these invalid transactions if possible,
        // otherwise, pass all critical errors.
        warnings // Assuming warnings might also be relevant for invalid records
      );
    }

    // Step 4: Create final processing result
    const processingResult: ProcessingResult = {
      success: true,
      uploadBatchId: uploadBatchId,
      fileName,
      totalRows: totalRows,
      validRows: validTransactions.length,
      invalidRows: invalidTransactions.length, // Use the passed invalidTransactions count
      totalDebits: financialSummary.totalDebits,
      totalCredits: financialSummary.totalCredits,
      trialBalanceVariance: financialSummary.variance,
      isBalanced: financialSummary.isBalanced,
      newAccountsDetected: 0,
      newAccountsReport: [],
      errors: [], // Errors are now stored in InvalidTransactionRecord
      warnings: warnings,
      period: period,
      processingTimeMs: Date.now() - startTime,
    };

    // Step 5: Update upload batch record with final results
    await this.uploadBatchManager.updateUploadBatchResults(
      uploadBatchId,
      processingResult
    );

    glLogger.info({ uploadBatchId, success: processingResult.success }, "GL file processing complete");
    return processingResult;
  }

  /**
   * Saves invalid transactions and their errors to the InvalidTransactionRecord table.
   * Uses batching for large numbers of invalid records.
   */
  private async saveInvalidTransactions(
    uploadBatchId: string,
    companyId: string,
    invalidTransactions: GLTransactionRow[],
    errors: ValidationError[] // These are the errors that caused the transactions to be invalid
  ): Promise<void> {
    const BATCH_SIZE = 1000; // Process 1000 invalid records per batch
    glLogger.info({ count: invalidTransactions.length }, "Saving invalid transactions for auditing");

    // Group errors by row number for easier association
    const errorsByRow = new Map<number, ValidationError[]>();
    errors.forEach((error) => {
      if (!errorsByRow.has(error.rowNumber)) {
        errorsByRow.set(error.rowNumber, []);
      }
      errorsByRow.get(error.rowNumber)?.push(error);
    });

    const recordsToCreate = invalidTransactions.map((transaction) => ({
      uploadBatchId,
      companyId,
      rowNumber: transaction.rowNumber,
      rawData: transaction as unknown as InputJsonValue, // Store the raw parsed transaction data
      validationErrors: (errorsByRow.get(transaction.rowNumber) ||
        []) as unknown as InputJsonValue, // Store specific errors for this row
    }));

    // Process in batches
    for (let i = 0; i < recordsToCreate.length; i += BATCH_SIZE) {
      const batch = recordsToCreate.slice(i, i + BATCH_SIZE);
      const batchNumber = Math.floor(i / BATCH_SIZE) + 1;
      const totalBatches = Math.ceil(recordsToCreate.length / BATCH_SIZE);

      glLogger.debug({ batchNumber, totalBatches, recordCount: batch.length }, "Saving invalid records batch");

      await prisma.invalidTransactionRecord.createMany({
        data: batch,
        skipDuplicates: true, // In case of retries, avoid duplicate records
      });
    }

    glLogger.info("Invalid transactions saved for auditing");
  }

  /**
   * Saves the validated transactions to the FinancialTransaction and TransactionLine tables.
   * Includes logic for classification overrides.
   * Uses batching to handle large files efficiently.
   */
  private async saveTransactionsToDatabase(
    transactions: GLTransactionRow[],
    uploadBatchId: string,
    companyId: string
  ): Promise<void> {
    const BATCH_SIZE = 500; // Process 500 journal entries per batch
    glLogger.info({ transactionCount: transactions.length, batchSize: BATCH_SIZE }, "Saving validated transactions to database");

    // Step 1: Fetch company's functional currency from the database
    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: { functionalCurrency: true },
    });

    if (!company) {
      throw new Error(`Company with ID ${companyId} not found.`);
    }

    const companyFunctionalCurrency = company.functionalCurrency;

    // Fetch all accounts for the company to map codes to IDs and get default classifications
    const accounts = await prisma.account.findMany({
      where: { companyId },
      select: {
        id: true,
        accountCode: true,
        defaultExpenseFunction: true,
        defaultRevenueType: true,
        defaultBusinessSegment: true,
        defaultDepartment: true,
      },
    });
    const accountMap = new Map(accounts.map((a) => [a.accountCode, a]));

    // Group transactions by reference to create parent-child structure
    const groupedByReference = transactions.reduce((acc, current) => {
      (acc[current.reference] = acc[current.reference] || []).push(current);
      return acc;
    }, {} as Record<string, GLTransactionRow[]>);

    // Convert grouped references to an array for batching
    const journalEntries = Object.entries(groupedByReference);
    const totalJournalEntries = journalEntries.length;

    glLogger.info({ totalJournalEntries }, "Processing journal entries in batches");

    // Process in batches
    for (let i = 0; i < journalEntries.length; i += BATCH_SIZE) {
      const batch = journalEntries.slice(i, i + BATCH_SIZE);
      const batchNumber = Math.floor(i / BATCH_SIZE) + 1;
      const totalBatches = Math.ceil(journalEntries.length / BATCH_SIZE);

      glLogger.debug({ batchNumber, totalBatches, entryCount: batch.length }, "Processing journal entry batch");

      // Use a transaction per batch to ensure atomicity within the batch
      await prisma.$transaction(async (tx) => {
        for (const [reference, transactionLines] of batch) {
          const firstLine = transactionLines[0];

          // Create the parent FinancialTransaction record
          const totalDebitAmount = transactionLines.reduce(
            (sum, line) => sum + (line.debitAmount || 0),
            0
          );

          const financialTransaction = await tx.financialTransaction.create({
            data: {
              companyId,
              uploadBatchId,
              transactionDate: DateUtils.parseTransactionDate(firstLine.date!),
              period: firstLine.period!,
              referenceNumber: reference,
              description: firstLine.description,
              totalAmountFunctional: totalDebitAmount,
              functionalCurrency: companyFunctionalCurrency,
              sourceSystem: "gl_upload",
              department: firstLine.department,
              projectCode: firstLine.projectCode,
              businessSegment: firstLine.businessSegment,
            },
          });

          // Create the TransactionLine records for each line in the group
          const transactionLineCreations = transactionLines.map((line, index) => {
            const account = accountMap.get(line.accountCode);
            if (!account) {
              throw new Error(
                `Account code ${line.accountCode} not found for company ${companyId}`
              );
            }

            // Build data object conditionally - only include optional fields if they have values
            const lineData: any = {
              transactionId: financialTransaction.id,
              accountId: account.id,
              debitAmountFunctional: line.debitAmount || 0,
              creditAmountFunctional: line.creditAmount || 0,
              lineDescription: line.description,
              lineNumber: index + 1,
            };

            // Apply override logic: use transaction line value if present, otherwise use account default
            // Map string values to enum values for expenseFunction
            const expenseFunctionRaw = line.expenseFunction || account.defaultExpenseFunction;
            if (expenseFunctionRaw) {
              // Map common string formats to enum values
              const expenseFunctionMap: Record<string, string> = {
                'G&A': 'GA',
                'GA': 'GA',
                'R&D': 'RD',
                'RD': 'RD',
                'S&M': 'SM',
                'SM': 'SM',
                'COGS': 'COGS',
                'INT': 'INT',
                'DEPR': 'DEPR',
                'SBC': 'SBC',
                'IMPAIRMENT': 'IMPAIR',
                'IMPAIR': 'IMPAIR',
                'DISPOSAL': 'DISPOSAL',
                'TAX': 'TAX',
                'OTHER': 'OTHER',
              };
              const mappedValue = expenseFunctionMap[expenseFunctionRaw.toUpperCase().trim()];
              if (mappedValue) {
                lineData.expenseFunction = mappedValue;
              }
            }

            const revenueType = line.revenueType || account.defaultRevenueType;
            if (revenueType) {
              lineData.revenueType = revenueType;
            }

            const businessSegment = line.businessSegment || account.defaultBusinessSegment;
            if (businessSegment) {
              lineData.businessSegment = businessSegment;
            }

            const department = line.department || account.defaultDepartment;
            if (department) {
              lineData.department = department;
            }

            if (line.projectCode) {
              lineData.projectCode = line.projectCode;
            }

            if (line.costCenter) {
              lineData.costCenter = line.costCenter;
            }

            if (line.notes) {
              lineData.notes = line.notes;
            }

            return tx.transactionLine.create({ data: lineData });
          });

          await Promise.all(transactionLineCreations);
        }
      });

      glLogger.debug({ batchNumber, totalBatches }, "Batch completed");
    }

    glLogger.info({ totalJournalEntries }, "Database persistence complete");
  }

  /**
   * Calculate financial summary for trial balance
   */
  private calculateFinancialSummary(transactions: any[]) {
    const totalDebits = transactions.reduce(
      (sum, t) => sum + (t.debitAmount || 0),
      0
    );
    const totalCredits = transactions.reduce(
      (sum, t) => sum + (t.creditAmount || 0),
      0
    );
    const variance = Math.abs(totalDebits - totalCredits);

    return {
      totalDebits,
      totalCredits,
      variance,
      isBalanced: variance < 0.01,
    };
  }
}
