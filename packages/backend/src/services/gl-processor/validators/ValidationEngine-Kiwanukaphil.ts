// services/gl-processor/validators/ValidationEngine.ts
import { PrismaClient } from "@prisma/client";
import {
  GLTransactionRow,
  ValidationError,
  ValidationResult,
} from "../types/interfaces";
import { DateUtils } from "../utils/DateUtils";
import { AmountUtils } from "../utils/AmountUtils";
import { Company, ValidationErrorType } from "@prisma/client";

export class ValidationEngine {
  constructor(private prisma: PrismaClient) {}

  /**
   * Comprehensive validation according to our agreed rules
   */
  async validateTransactions(
    transactions: GLTransactionRow[],
    companyId: string
  ): Promise<ValidationResult> {
    console.log(`🔍 Validating ${transactions.length} transactions...`);

    const criticalErrors: ValidationError[] = [];
    const warnings: ValidationError[] = [];
    const validTransactions: GLTransactionRow[] = [];
    const invalidTransactions: GLTransactionRow[] = [];

    // Get validation rules from database
    const template = await this.prisma.gLUploadTemplate.findFirst({
      where: { isActive: true, isCurrentVersion: true },
    });

    if (!template) {
      throw new Error("No active GL upload template found");
    }

    const validationRules = template.validationRules as any;

    // Fetch all active validation error types for consistent messaging
    const errorTypes = await this.prisma.validationErrorType.findMany();
    const errorTypeMap = new Map<string, ValidationErrorType>(
      errorTypes.map((et) => [et.errorCode, et])
    );

    let detectedPeriod = "";

    // Helper to create a ValidationError from a known error code
    const createError = (
      rowNumber: number,
      field: string,
      errorCode: string,
      replacements?: Record<string, string | number>
    ): ValidationError => {
      const errorDef = errorTypeMap.get(errorCode);
      let message =
        errorDef?.errorMessageTemplate || `Unknown error: ${errorCode}`;
      let suggestedAction = errorDef?.suggestedAction;
      const severity = (errorDef?.errorCategory || "critical") as
        | "critical"
        | "warning"
        | "info";

      // Apply replacements to the message template
      if (replacements) {
        for (const key in replacements) {
          message = message.replace(`{${key}}`, String(replacements[key]));
        }
      }

      return {
        rowNumber,
        field,
        errorCode,
        message,
        severity,
        suggestedAction,
      };
    };

    // Fetch company details for fiscal year end
    const company = await this.prisma.company.findUnique({
      where: { id: companyId },
      select: { fiscalYearEndMonth: true, defaultTrialBalanceTolerance: true },
    });
    if (!company) {
      throw new Error(`Company with ID ${companyId} not found.`);
    }

    // Validate each transaction
    for (const transaction of transactions) {
      const transactionErrors: ValidationError[] = [];
      const transactionWarnings: ValidationError[] = [];

      // 1. Required field validation
      this.validateRequiredFields(transaction, transactionErrors, createError);

      // 2. Date format validation (strict DD/MM/YYYY or DD/MMM/YY)
      const dateValidation = this.validateDateFormat(transaction, createError);
      if (dateValidation.errors.length > 0) {
        transactionErrors.push(...dateValidation.errors);
      } else {
        // Set period if valid date
        if (!detectedPeriod && dateValidation.period) {
          detectedPeriod = dateValidation.period;
        }
        transaction.period = dateValidation.period;
        // NEW: Date range validation
        this.validateDateRange(
          transaction,
          transactionErrors,
          createError,
          company.fiscalYearEndMonth,
          validationRules
        );
      }

      // 3. Amount validation (must have debit OR credit, not both, and reasonableness)
      this.validateAmounts(
        transaction,
        transactionErrors,
        transactionWarnings,
        createError,
        validationRules
      );

      // 4. Reference validation (will be checked for uniqueness later)
      this.validateReference(
        transaction,
        transactionErrors,
        validationRules,
        createError
      );

      // 5. Business rules validation
      this.validateBusinessRules(
        transaction,
        transactionErrors,
        transactionWarnings,
        validationRules,
        createError
      );

      // Categorize transaction
      if (transactionErrors.length > 0) {
        criticalErrors.push(...transactionErrors);
        invalidTransactions.push(transaction);
      } else {
        validTransactions.push(transaction);
        if (transactionWarnings.length > 0) {
          warnings.push(...transactionWarnings);
        }
      }
    }

    // 6. Cross-transaction validation (optimized for a single DB query)
    await this.validateCrossTransaction(
      validTransactions,
      companyId,
      criticalErrors,
      detectedPeriod,
      createError
    );

    // 7. Trial balance validation (now uses company-specific tolerance)
    const tolerance = company.defaultTrialBalanceTolerance?.toNumber() ?? 0.01;
    this.validateTrialBalance(
      validTransactions,
      criticalErrors,
      tolerance,
      createError
    );

    console.log(
      `✅ Validation complete: ${validTransactions.length} valid, ${invalidTransactions.length} invalid`
    );

    return {
      validTransactions,
      invalidTransactions,
      criticalErrors,
      warnings,
      period: detectedPeriod || new Date().toISOString().substring(0, 7),
    };
  }

  /**
   * Validate required fields according to our template
   */
  private validateRequiredFields(
    transaction: GLTransactionRow,
    errors: ValidationError[],
    createError: (
      rowNumber: number,
      field: string,
      errorCode: string,
      replacements?: Record<string, string | number>
    ) => ValidationError
  ): void {
    const requiredFields = [
      {
        field: "date",
        value: transaction.date,
        errorCode: "REQUIRED_FIELD_MISSING",
      },
      {
        field: "accountCode",
        value: transaction.accountCode,
        errorCode: "REQUIRED_FIELD_MISSING",
      },
      {
        field: "accountName",
        value: transaction.accountName,
        errorCode: "REQUIRED_FIELD_MISSING",
      },
      {
        field: "description",
        value: transaction.description,
        errorCode: "REQUIRED_FIELD_MISSING",
      },
      {
        field: "reference",
        value: transaction.reference,
        errorCode: "REQUIRED_FIELD_MISSING",
      },
    ];

    requiredFields.forEach(({ field, value, errorCode }) => {
      if (!value || value.toString().trim() === "") {
        errors.push(
          createError(transaction.rowNumber, field, errorCode, {
            fieldName: field,
          })
        );
      }
    });
  }

  /**
   * Validate date format (strict DD/MM/YYYY or DD/MMM/YY)
   */
  private validateDateFormat(
    transaction: GLTransactionRow,
    createError: (
      rowNumber: number,
      field: string,
      errorCode: string,
      replacements?: Record<string, string | number>
    ) => ValidationError
  ): {
    errors: ValidationError[];
    period?: string;
  } {
    const errors: ValidationError[] = [];

    if (!transaction.date) {
      return { errors };
    }

    const dateValidation = DateUtils.validateDateFormat(transaction.date);

    if (!dateValidation.isValid) {
      errors.push(
        createError(transaction.rowNumber, "date", "INVALID_DATE_FORMAT", {
          dateString: transaction.date,
        })
      );
    }

    return {
      errors,
      period: dateValidation.period,
    };
  }

  /**
   * NEW: Validate date range (e.g., within fiscal year)
   */
  private validateDateRange(
    transaction: GLTransactionRow,
    errors: ValidationError[],
    createError: (
      rowNumber: number,
      field: string,
      errorCode: string,
      replacements?: Record<string, string | number>
    ) => ValidationError,
    fiscalYearEndMonth: number,
    validationRules: any
  ): void {
    const transactionDate = DateUtils.parseTransactionDate(transaction.date);
    const currentYear = transactionDate.getFullYear();
    const currentMonth = transactionDate.getMonth(); // 0-indexed

    // Example: Check if date is within a reasonable range (e.g., not too far in past/future)
    const maxFutureYears =
      validationRules.date_validation?.max_future_years || 1;
    const minPastYears = validationRules.date_validation?.min_past_years || 2;

    const minDate = new Date(currentYear - minPastYears, 0, 1); // Start of X years ago
    const maxDate = new Date(currentYear + maxFutureYears, 11, 31); // End of X years in future

    if (transactionDate < minDate || transactionDate > maxDate) {
      errors.push(
        createError(transaction.rowNumber, "date", "DATE_OUT_OF_RANGE", {
          date: transaction.date,
          minDate: `${minDate.getFullYear()}-01-01`,
          maxDate: `${maxDate.getFullYear()}-12-31`,
        })
      );
    }

    // You could add more specific fiscal period checks here if needed,
    // e.g., ensuring the period is "open" in a separate PeriodManagement system.
  }

  /**
   * Validate amounts (must have debit OR credit, not both, and reasonableness)
   */
  private validateAmounts(
    transaction: GLTransactionRow,
    errors: ValidationError[],
    warnings: ValidationError[],
    createError: (
      rowNumber: number,
      field: string,
      errorCode: string,
      replacements?: Record<string, string | number>
    ) => ValidationError,
    validationRules: any // To get amount reasonableness rules
  ): void {
    const hasDebit =
      transaction.debitAmount !== null && transaction.debitAmount !== 0;
    const hasCredit =
      transaction.creditAmount !== null && transaction.creditAmount !== 0;

    if (hasDebit && hasCredit) {
      warnings.push(
        createError(transaction.rowNumber, "amounts", "BOTH_DEBIT_AND_CREDIT")
      );
    } else if (!hasDebit && !hasCredit) {
      warnings.push(
        createError(transaction.rowNumber, "amounts", "NO_AMOUNT_SPECIFIED")
      );
    }

    // Validate amount ranges
    if (transaction.debitAmount !== null) {
      const debitValidation = AmountUtils.validateAmount(
        transaction.debitAmount
      );
      if (!debitValidation.isValid) {
        errors.push(
          createError(
            transaction.rowNumber,
            "debitAmount",
            "AMOUNT_OUT_OF_RANGE",
            { amount: transaction.debitAmount }
          )
        );
      }
      // NEW: Check for negative debit amounts if not allowed
      if (
        transaction.debitAmount < 0 &&
        validationRules.amount_validation?.no_negative_debits
      ) {
        errors.push(
          createError(
            transaction.rowNumber,
            "debitAmount",
            "NEGATIVE_DEBIT_AMOUNT",
            { amount: transaction.debitAmount }
          )
        );
      }
    }

    if (transaction.creditAmount !== null) {
      const creditValidation = AmountUtils.validateAmount(
        transaction.creditAmount
      );
      if (!creditValidation.isValid) {
        errors.push(
          createError(
            transaction.rowNumber,
            "creditAmount",
            "AMOUNT_OUT_OF_RANGE",
            { amount: transaction.creditAmount }
          )
        );
      }
      // NEW: Check for negative credit amounts if not allowed
      if (
        transaction.creditAmount < 0 &&
        validationRules.amount_validation?.no_negative_credits
      ) {
        errors.push(
          createError(
            transaction.rowNumber,
            "creditAmount",
            "NEGATIVE_CREDIT_AMOUNT",
            { amount: transaction.creditAmount }
          )
        );
      }
    }
  }

  /**
   * Validate reference field
   */
  private validateReference(
    transaction: GLTransactionRow,
    errors: ValidationError[],
    validationRules: any,
    createError: (
      rowNumber: number,
      field: string,
      errorCode: string,
      replacements?: Record<string, string | number>
    ) => ValidationError
  ): void {
    if (!transaction.reference || transaction.reference.trim() === "") {
      if (
        validationRules.business_rules?.reference_uniqueness
          ?.auto_generate_if_empty
      ) {
        transaction.reference = "AUTO_GENERATE";
      } else {
        errors.push(
          createError(
            transaction.rowNumber,
            "reference",
            "REQUIRED_FIELD_MISSING",
            { fieldName: "reference" }
          )
        );
      }
    } else if (transaction.reference.length > 100) {
      errors.push(
        createError(transaction.rowNumber, "reference", "REFERENCE_TOO_LONG", {
          reference: transaction.reference,
          maxLength: 100,
        })
      );
    }
  }

  /**
   * Validate business rules
   */
  private validateBusinessRules(
    transaction: GLTransactionRow,
    errors: ValidationError[],
    warnings: ValidationError[],
    validationRules: any,
    createError: (
      rowNumber: number,
      field: string,
      errorCode: string,
      replacements?: Record<string, string | number>
    ) => ValidationError
  ): void {
    // Account code format validation
    if (transaction.accountCode && transaction.accountCode.length > 20) {
      errors.push(
        createError(
          transaction.rowNumber,
          "accountCode",
          "ACCOUNT_CODE_TOO_LONG",
          { accountCode: transaction.accountCode, maxLength: 20 }
        )
      );
    }

    // Description validation
    if (transaction.description && transaction.description.length > 500) {
      warnings.push(
        createError(
          transaction.rowNumber,
          "description",
          "DESCRIPTION_TOO_LONG",
          { description: transaction.description, maxLength: 500 }
        )
      );
    }
  }

  /**
   * Cross-transaction validation (reference uniqueness, etc.)
   */
  private async validateCrossTransaction(
    transactions: GLTransactionRow[],
    companyId: string,
    errors: ValidationError[],
    period: string,
    createError: (
      rowNumber: number,
      field: string,
      errorCode: string,
      replacements?: Record<string, string | number>
    ) => ValidationError
  ): Promise<void> {
    const currentReferences = new Map<string, number>();
    transactions.forEach((transaction) => {
      if (transaction.reference && transaction.reference !== "AUTO_GENERATE") {
        const existingRow = currentReferences.get(transaction.reference);
        if (existingRow) {
          errors.push(
            createError(
              transaction.rowNumber,
              "reference",
              "DUPLICATE_REFERENCE_IN_FILE",
              { reference: transaction.reference, duplicatedRow: existingRow }
            )
          );
        } else {
          currentReferences.set(transaction.reference, transaction.rowNumber);
        }
      }
    });

    if (!period) {
      return;
    }

    const referencesToCheck = Array.from(currentReferences.keys());
    if (referencesToCheck.length === 0) {
      return;
    }

    // REFACTORED: Query the new 'Journal' model and its 'reference' field
    const existingReferences = await this.prisma.journal.findMany({
      where: {
        companyId,
        period,
        reference: { in: referencesToCheck },
      },
      select: { reference: true },
      distinct: ["reference"],
    });

    // FIX: Explicitly type the 'existing' parameter
    existingReferences.forEach((existing: { reference: string | null }) => {
      if (existing.reference) {
        const duplicateRowNumber = currentReferences.get(existing.reference);
        if (duplicateRowNumber) {
          errors.push(
            createError(
              duplicateRowNumber,
              "reference",
              "DUPLICATE_REFERENCE_IN_DB",
              { reference: existing.reference }
            )
          );
        }
      }
    });
  }

  /**
   * Validate trial balance (debits must equal credits)
   */
  private validateTrialBalance(
    transactions: GLTransactionRow[],
    errors: ValidationError[],
    tolerance: number,
    createError: (
      rowNumber: number,
      field: string,
      errorCode: string,
      replacements?: Record<string, string | number>
    ) => ValidationError
  ): void {
    const totalDebits = transactions.reduce(
      (sum, t) => sum + (t.debitAmount || 0),
      0
    );
    const totalCredits = transactions.reduce(
      (sum, t) => sum + (t.creditAmount || 0),
      0
    );
    const variance = Math.abs(totalDebits - totalCredits);

    if (variance > tolerance) {
      errors.push(
        createError(0, "trial_balance", "TRIAL_BALANCE_MISMATCH", {
          totalDebits: totalDebits.toFixed(2),
          totalCredits: totalCredits.toFixed(2),
          variance: variance.toFixed(2),
        })
      );
    }
  }
}
