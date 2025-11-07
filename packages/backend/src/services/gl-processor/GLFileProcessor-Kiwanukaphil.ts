// services/gl-processor/GLFileProcessor.ts
import { PrismaClient, Account } from "@prisma/client"; // Import Account type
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

const prisma = new PrismaClient();

export class GLFileProcessor {
  private uploadBatchManager: UploadBatchManager;
  private validationEngine: ValidationEngine;
  private accountDetector: AccountDetector;
  private fileParser: FileParser;
  private prisma: PrismaClient; // FIX: Added prisma as a class property

  constructor() {
    // FIX: Assign the prisma instance to the class property
    this.prisma = prisma;
    this.uploadBatchManager = new UploadBatchManager(this.prisma);
    this.validationEngine = new ValidationEngine(this.prisma);
    this.accountDetector = new AccountDetector(this.prisma);
    this.fileParser = new FileParser(this.prisma);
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

    console.log(`🚀 Processing GL file: ${fileName} for company: ${companyId}`);

    try {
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
        console.log(`🚨 New accounts detected. Pausing for user approval.`);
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
      console.error("❌ GL file processing failed:", error);
      // Update the batch to failed status
      await this.uploadBatchManager.updateUploadBatchStatus(
        uploadBatchId,
        "failed"
      );
      throw new Error(
        `GL file processing failed: ${
          error instanceof Error ? error.message : "Unknown error"
        }`
      );
    }
  }

  /**
   * Resumes the processing after new accounts have been approved.
   */
  async resumeGLFileProcessing(
    uploadBatchId: string
  ): Promise<ProcessingResult> {
    const startTime = Date.now();
    console.log(`▶️ Resuming processing for upload batch: ${uploadBatchId}`);

    // Fetch batch details
    const batch = await this.uploadBatchManager.getUploadBatchDetails(
      uploadBatchId
    );
    if (!batch) {
      throw new Error("Upload batch not found");
    }

    if (batch.newAccountsStatus !== "approved") {
      throw new Error("New accounts are not yet approved for this batch.");
    }

    // Step 1: Create new accounts from the report
    const newAccountsInfo =
      batch.newAccountsReport as unknown as NewAccountInfo[];
    await this.accountDetector.createApprovedAccounts(
      newAccountsInfo,
      batch.companyId,
      uploadBatchId
    );

    // Step 2: Re-parse and validate the file to get the latest data
    const transactions = await this.fileParser.parseFile(
      batch.filePath!,
      batch.fileName!
    );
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

    // Step 2: Save validated transactions to the database using the new Journal model
    await this.saveTransactionsToDatabase(
      validTransactions,
      uploadBatchId,
      companyId
    );

    // Step 3: Save invalid transactions for auditing
    if (invalidTransactions.length > 0) {
      await this.saveInvalidTransactions(
        uploadBatchId,
        companyId,
        invalidTransactions,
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

    console.log(
      `✅ GL file processing complete: ${
        processingResult.success ? "SUCCESS" : "FAILED"
      }`
    );
    return processingResult;
  }

  /**
   * Saves invalid transactions and their errors to the InvalidTransactionRecord table.
   */
  private async saveInvalidTransactions(
    uploadBatchId: string,
    companyId: string,
    invalidTransactions: GLTransactionRow[],
    errors: ValidationError[] // These are the errors that caused the transactions to be invalid
  ): Promise<void> {
    console.log(
      `⚠️ Saving ${invalidTransactions.length} invalid transactions for auditing...`
    );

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
      rawData: transaction as unknown as InputJsonValue,
      validationErrors: (errorsByRow.get(transaction.rowNumber) ||
        []) as unknown as InputJsonValue,
    }));

    await this.prisma.invalidTransactionRecord.createMany({
      data: recordsToCreate,
      skipDuplicates: true,
    });

    console.log(`✅ Invalid transactions saved for auditing.`);
  }

  /**
   * Saves the validated transactions to the new Journal table.
   * This method is fully rewritten to align with the new schema.
   */
  private async saveTransactionsToDatabase(
    transactions: GLTransactionRow[],
    uploadBatchId: string,
    companyId: string
  ): Promise<void> {
    console.log(
      `💾 Saving ${transactions.length} validated transaction rows as journal entries...`
    );

    const company = await this.prisma.company.findUnique({
      where: { id: companyId },
      select: { functionalCurrency: true },
    });
    if (!company) {
      throw new Error(`Company with ID ${companyId} not found.`);
    }

    const accounts = await this.prisma.account.findMany({
      where: { companyId },
    });
    // FIX: Correctly type the parameter `a` to avoid implicit any
    const accountMap = new Map(
      accounts.map((a: Account) => [a.accountCode, a.id])
    );

    const journalEntriesToCreate = transactions.map((row) => {
      const accountId = accountMap.get(row.accountCode);
      if (!accountId) {
        throw new Error(
          `Account code ${row.accountCode} not found in database for company ${companyId}.`
        );
      }

      const debit = row.debitAmount || 0;
      const credit = row.creditAmount || 0;
      const signedAmount = debit - credit;

      // FIX: Correct and clean object literal syntax
      return {
        period: row.period!,
        companyId: companyId,
        accountId: accountId,
        layer: "COMPANY", // All entries from a GL upload are 'COMPANY' layer
        journalDate: new Date(row.date!),
        description: row.description,
        amount: signedAmount, // Use a single signed amount
        currency: company.functionalCurrency,
        icPartnerId: undefined, // To be populated later for IC accounts
        movement: undefined, // To be populated by movement mapping rules later
        source: "gl_upload",
        reference: row.reference,
        uploadBatchId: uploadBatchId,
      };
    });

    await this.prisma.journal.createMany({
      data: journalEntriesToCreate,
    });

    console.log(`✅ Journal entries created successfully.`);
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
