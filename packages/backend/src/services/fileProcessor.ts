import * as XLSX from "xlsx";
import Papa from "papaparse";
import fs from "fs";
import path from "path";
import prisma from "../config/database";
import { loggers } from "../utils/logger";

export interface GLTransaction {
  account_code: string;
  account_name: string;
  transaction_date: string;
  description: string;
  reference: string;
  debit_amount: number | null;
  credit_amount: number | null;
  running_balance: number;
  // Enhanced classification columns (optional)
  expense_function?: string;
  revenue_type?: string;
  business_segment?: string;
  department?: string;
  project_code?: string;
  cost_center?: string;
}

export interface ProcessingResult {
  success: boolean;
  transactions: GLTransaction[];
  summary: {
    totalRecords: number;
    totalDebits: number;
    totalCredits: number;
    isBalanced: boolean;
    variance: number;
  };
  errors: string[];
  warnings: string[];
}

export class FileProcessor {
  async processGLFile(
    filePath: string,
    fileName: string
  ): Promise<ProcessingResult> {
    loggers.gl.info({ fileName, filePath }, "Processing file");

    try {
      const fileExtension = path.extname(fileName).toLowerCase();
      let transactions: GLTransaction[] = [];

      if (fileExtension === ".csv") {
        transactions = await this.parseCSVFile(filePath);
      } else if (fileExtension === ".xlsx" || fileExtension === ".xls") {
        transactions = await this.parseExcelFile(filePath);
      } else {
        throw new Error(`Unsupported file type: ${fileExtension}`);
      }

      // Validate and calculate summary
      const summary = this.calculateSummary(transactions);
      const { errors, warnings } = this.validateData(transactions, summary);

      return {
        success: errors.length === 0,
        transactions,
        summary,
        errors,
        warnings,
      };
    } catch (error) {
      loggers.gl.error({ error }, "File processing error");
      return {
        success: false,
        transactions: [],
        summary: {
          totalRecords: 0,
          totalDebits: 0,
          totalCredits: 0,
          isBalanced: false,
          variance: 0,
        },
        errors: [
          error instanceof Error ? error.message : "Unknown processing error",
        ],
        warnings: [],
      };
    }
  }

  private async parseCSVFile(filePath: string): Promise<GLTransaction[]> {
    const fileContent = fs.readFileSync(filePath, "utf8");

    return new Promise((resolve, reject) => {
      Papa.parse(fileContent, {
        header: true,
        skipEmptyLines: true,
        transformHeader: (header: string) => header.trim(),
        complete: (results: Papa.ParseResult<any>) => {
          try {
            const transactions = results.data.map((row: any, index: number) => {
              return {
                account_code: String(row.account_code || "").trim(),
                account_name: String(row.account_name || "").trim(),
                transaction_date: String(row.transaction_date || "").trim(),
                description: String(row.description || "").trim(),
                reference: String(row.reference || "").trim(),
                debit_amount: this.parseAmount(row.debit_amount),
                credit_amount: this.parseAmount(row.credit_amount),
                running_balance: this.parseAmount(row.running_balance) || 0,
                // Optional classification columns
                expense_function: row.expense_function?.trim() || undefined,
                revenue_type: row.revenue_type?.trim() || undefined,
                business_segment: row.business_segment?.trim() || undefined,
                department: row.department?.trim() || undefined,
                project_code: row.project_code?.trim() || undefined,
                cost_center: row.cost_center?.trim() || undefined,
              };
            });
            resolve(transactions);
          } catch (error) {
            reject(error);
          }
        },
        error: (error: any) => {
          reject(new Error(`CSV parsing error: ${error.message}`));
        },
      });
    });
  }

  private async parseExcelFile(filePath: string): Promise<GLTransaction[]> {
    const workbook = XLSX.readFile(filePath);
    const sheetName = workbook.SheetNames[0]; // Use first sheet
    const worksheet = workbook.Sheets[sheetName];

    // Convert to JSON with header row
    const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });

    if (jsonData.length < 2) {
      throw new Error(
        "Excel file must have at least a header row and one data row"
      );
    }

    const headers = jsonData[0] as string[];
    const dataRows = jsonData.slice(1) as any[][];

    return dataRows.map((row, index) => {
      const rowData: any = {};
      headers.forEach((header, colIndex) => {
        rowData[header.toLowerCase().replace(/\s+/g, "_")] = row[colIndex];
      });

      return {
        account_code: String(rowData.account_code || "").trim(),
        account_name: String(rowData.account_name || "").trim(),
        transaction_date: String(rowData.transaction_date || "").trim(),
        description: String(rowData.description || "").trim(),
        reference: String(rowData.reference || "").trim(),
        debit_amount: this.parseAmount(rowData.debit_amount),
        credit_amount: this.parseAmount(rowData.credit_amount),
        running_balance: this.parseAmount(rowData.running_balance) || 0,
        // Optional classification columns
        expense_function: rowData.expense_function?.trim() || undefined,
        revenue_type: rowData.revenue_type?.trim() || undefined,
        business_segment: rowData.business_segment?.trim() || undefined,
        department: rowData.department?.trim() || undefined,
        project_code: rowData.project_code?.trim() || undefined,
        cost_center: rowData.cost_center?.trim() || undefined,
      };
    });
  }

  private parseAmount(value: any): number | null {
    if (value === null || value === undefined || value === "") {
      return null;
    }

    // Convert to string and clean up
    const cleanValue = String(value)
      .replace(/,/g, "") // Remove commas
      .replace(/[()]/g, "-") // Convert parentheses to negative
      .trim();

    const parsed = parseFloat(cleanValue);
    return isNaN(parsed) ? null : parsed;
  }

  private calculateSummary(transactions: GLTransaction[]) {
    const totalDebits = transactions.reduce(
      (sum, t) => sum + (t.debit_amount || 0),
      0
    );
    const totalCredits = transactions.reduce(
      (sum, t) => sum + (t.credit_amount || 0),
      0
    );
    const variance = Math.abs(totalDebits - totalCredits);

    return {
      totalRecords: transactions.length,
      totalDebits,
      totalCredits,
      isBalanced: variance < 0.01, // Allow for small rounding differences
      variance,
    };
  }

  private validateData(transactions: GLTransaction[], summary: any) {
    const errors: string[] = [];
    const warnings: string[] = [];

    // Check if trial balance balances
    if (!summary.isBalanced) {
      errors.push(
        `Trial balance does not balance. Variance: ${summary.variance.toFixed(
          2
        )}`
      );
    }

    // Validate each transaction
    transactions.forEach((transaction, index) => {
      const rowNum = index + 2; // Account for header row

      // Required fields validation
      if (!transaction.account_code) {
        errors.push(`Row ${rowNum}: Account code is required`);
      }
      if (!transaction.account_name) {
        errors.push(`Row ${rowNum}: Account name is required`);
      }
      if (!transaction.transaction_date) {
        errors.push(`Row ${rowNum}: Transaction date is required`);
      }

      // Amount validation - must have either debit or credit, not both
      const hasDebit =
        transaction.debit_amount !== null && transaction.debit_amount !== 0;
      const hasCredit =
        transaction.credit_amount !== null && transaction.credit_amount !== 0;

      if (hasDebit && hasCredit) {
        warnings.push(
          `Row ${rowNum}: Transaction has both debit and credit amounts`
        );
      }
      if (!hasDebit && !hasCredit) {
        warnings.push(
          `Row ${rowNum}: Transaction has no debit or credit amount`
        );
      }

      // Date format validation
      if (
        transaction.transaction_date &&
        !this.isValidDate(transaction.transaction_date)
      ) {
        errors.push(
          `Row ${rowNum}: Invalid date format: ${transaction.transaction_date}`
        );
      }
    });

    return { errors, warnings };
  }

  private isValidDate(dateString: string): boolean {
    const date = new Date(dateString);
    return !isNaN(date.getTime());
  }

  async saveTransactionsToDatabase(
    transactions: GLTransaction[],
    companyId: string,
    uploadBatchId: string
  ): Promise<void> {
    // Extract period from transactions (use first transaction date)
    const period =
      transactions.length > 0
        ? transactions[0].transaction_date.substring(0, 7) // YYYY-MM
        : new Date().toISOString().substring(0, 7);

    // Create or update accounts first
    const accountMap = new Map<string, string>(); // accountCode -> accountId

    for (const transaction of transactions) {
      if (!accountMap.has(transaction.account_code)) {
        // Determine account type based on account code
        const accountType = this.determineAccountType(transaction.account_code);
        const normalBalance = this.determineNormalBalance(accountType);

        const account = await prisma.account.upsert({
          where: {
            companyId_accountCode: {
              companyId: companyId,
              accountCode: transaction.account_code,
            },
          },
          update: {
            accountName: transaction.account_name,
            updatedAt: new Date(),
          },
          create: {
            companyId: companyId,
            accountCode: transaction.account_code,
            accountName: transaction.account_name,
            accountType: accountType,
            normalBalance: normalBalance,
            financialStatementCategory:
              this.getFinancialStatementCategory(accountType),
            defaultExpenseFunction: transaction.expense_function,
            defaultRevenueType: transaction.revenue_type,
          },
        });

        accountMap.set(transaction.account_code, account.id);
      }
    }

    // Group transactions by reference/date to create financial transactions
    const transactionGroups = this.groupTransactionsByEntry(transactions);

    for (const group of transactionGroups) {
      // Create financial transaction
      const financialTransaction = await prisma.financialTransaction.create({
        data: {
          companyId: companyId,
          uploadBatchId: uploadBatchId,
          transactionType: "journal_entry",
          transactionDate: new Date(group.date),
          period: period,
          referenceNumber: group.reference,
          description: group.description,
          totalAmountFunctional: group.totalAmount,
          totalAmountPresentation: group.totalAmount,
          functionalCurrency: "USD", // Default for now
          sourceSystem: "gl_upload",
        },
      });

      // Create transaction lines
      for (const transaction of group.transactions) {
        const accountId = accountMap.get(transaction.account_code);
        if (!accountId) continue;

        await prisma.transactionLine.create({
          data: {
            transactionId: financialTransaction.id,
            accountId: accountId,
            debitAmountFunctional: transaction.debit_amount || 0,
            creditAmountFunctional: transaction.credit_amount || 0,
            debitAmountPresentation: transaction.debit_amount || 0,
            creditAmountPresentation: transaction.credit_amount || 0,
            lineDescription: transaction.description,
            expenseFunction: transaction.expense_function,
            revenueType: transaction.revenue_type,
            businessSegment: transaction.business_segment,
            department: transaction.department,
            projectCode: transaction.project_code,
            costCenter: transaction.cost_center,
          },
        });
      }
    }
  }

  private determineAccountType(accountCode: string): string {
    const code = accountCode.charAt(0);
    switch (code) {
      case "1":
        return "Asset";
      case "2":
        return "Liability";
      case "3":
        return "Equity";
      case "4":
        return "Revenue";
      case "5":
      case "6":
      case "7":
        return "Expense";
      default:
        return "Other";
    }
  }

  private determineNormalBalance(accountType: string): string {
    switch (accountType) {
      case "Asset":
      case "Expense":
        return "debit";
      case "Liability":
      case "Equity":
      case "Revenue":
        return "credit";
      default:
        return "debit";
    }
  }

  private getFinancialStatementCategory(accountType: string): string {
    return accountType.toLowerCase();
  }

  private groupTransactionsByEntry(transactions: GLTransaction[]) {
    const groups: any[] = [];

    // Simple grouping by reference number
    const groupMap = new Map<string, any>();

    for (const transaction of transactions) {
      const key =
        transaction.reference ||
        `${transaction.transaction_date}-${transaction.description}`;

      if (!groupMap.has(key)) {
        groupMap.set(key, {
          reference: transaction.reference,
          date: transaction.transaction_date,
          description: transaction.description,
          transactions: [],
          totalAmount: 0,
        });
      }

      const group = groupMap.get(key);
      group.transactions.push(transaction);
      group.totalAmount += Math.abs(
        transaction.debit_amount || transaction.credit_amount || 0
      );
    }

    return Array.from(groupMap.values());
  }
}
