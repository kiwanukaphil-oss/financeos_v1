import prisma from "../config/database";

export interface ClassificationRule {
  id: string;
  accountCodePattern: string;
  accountNamePattern?: string;
  descriptionPattern?: string;
  expenseFunction?: "G&A" | "R&D" | "S&M" | "COGS";
  revenueType?:
    | "Product Sales"
    | "Service Revenue"
    | "License Revenue"
    | "Other";
  businessSegment?: string;
  department?: string;
  priority: number; // Higher number = higher priority
}

export interface ClassificationResult {
  success: boolean;
  processedLines: number;
  classifications: {
    rd: number;
    sm: number;
    ga: number;
    cogs: number;
    revenue: number;
    other: number;
  };
  summary: {
    totalAmount: number;
    rdAmount: number;
    smAmount: number;
    gaAmount: number;
    cogsAmount: number;
    revenueAmount: number;
  };
  errors: string[];
  warnings: string[];
}

export class ClassificationEngine {
  // Default classification rules based on common account patterns
  private static readonly DEFAULT_RULES: ClassificationRule[] = [
    // Revenue Classifications
    {
      id: "revenue-sales",
      accountCodePattern: "^4[0-2]",
      accountNamePattern: "sales|revenue|income",
      revenueType: "Product Sales",
      priority: 100,
    },
    {
      id: "revenue-service",
      accountCodePattern: "^4[3-4]",
      accountNamePattern: "service|consulting|fees",
      revenueType: "Service Revenue",
      priority: 100,
    },
    {
      id: "revenue-license",
      accountCodePattern: "^4[5-6]",
      accountNamePattern: "license|royalty|subscription",
      revenueType: "License Revenue",
      priority: 100,
    },

    // Expense Classifications - R&D
    {
      id: "expense-rd-salary",
      accountCodePattern: "^5[0-1]",
      accountNamePattern: "payroll|salary|wages",
      descriptionPattern: "r&d|research|development|engineering|technical",
      expenseFunction: "R&D",
      priority: 90,
    },
    {
      id: "expense-rd-general",
      accountCodePattern: "^6[0-2]",
      accountNamePattern: "research|development|engineering|technical|lab",
      expenseFunction: "R&D",
      priority: 85,
    },

    // Expense Classifications - Sales & Marketing
    {
      id: "expense-sm-salary",
      accountCodePattern: "^5[0-1]",
      accountNamePattern: "payroll|salary|wages",
      descriptionPattern: "sales|marketing|business development|customer",
      expenseFunction: "S&M",
      priority: 90,
    },
    {
      id: "expense-sm-general",
      accountCodePattern: "^6[3-5]",
      accountNamePattern: "sales|marketing|advertising|promotion|customer",
      expenseFunction: "S&M",
      priority: 85,
    },

    // Expense Classifications - General & Administrative
    {
      id: "expense-ga-salary",
      accountCodePattern: "^5[0-1]",
      accountNamePattern: "payroll|salary|wages",
      descriptionPattern: "admin|management|hr|finance|legal|accounting",
      expenseFunction: "G&A",
      priority: 90,
    },
    {
      id: "expense-ga-general",
      accountCodePattern: "^6[6-9]|^7",
      accountNamePattern:
        "admin|management|office|legal|accounting|insurance|rent",
      expenseFunction: "G&A",
      priority: 85,
    },

    // Cost of Goods Sold
    {
      id: "expense-cogs",
      accountCodePattern: "^5[5-9]",
      accountNamePattern: "cogs|cost of sales|direct cost|materials|inventory",
      expenseFunction: "COGS",
      priority: 95,
    },
  ];

  async processTransactionClassifications(
    companyId: string,
    uploadBatchId?: string
  ): Promise<ClassificationResult> {
    try {
      // Get all transaction lines for the company/batch
      const transactionLines = await this.getTransactionLines(
        companyId,
        uploadBatchId
      );

      let processedLines = 0;
      const classifications = {
        rd: 0,
        sm: 0,
        ga: 0,
        cogs: 0,
        revenue: 0,
        other: 0,
      };
      const summary = {
        totalAmount: 0,
        rdAmount: 0,
        smAmount: 0,
        gaAmount: 0,
        cogsAmount: 0,
        revenueAmount: 0,
      };
      const errors: string[] = [];
      const warnings: string[] = [];

      for (const line of transactionLines) {
        try {
          const account = await prisma.account.findUnique({
            where: { id: line.accountId },
          });

          if (!account) {
            errors.push(`Account not found for transaction line ${line.id}`);
            continue;
          }

          // Apply classification rules
          const classification = this.classifyTransactionLine(line, account);

          // Update the transaction line with classification
          await prisma.transactionLine.update({
            where: { id: line.id },
            data: {
              expenseFunction: classification.expenseFunction,
              revenueType: classification.revenueType,
              businessSegment: classification.businessSegment,
              department: classification.department,
            },
          });

          // Update counters
          const amount =
            Number(line.debitAmountFunctional) +
            Number(line.creditAmountFunctional);
          summary.totalAmount += amount;

          if (classification.expenseFunction) {
            switch (classification.expenseFunction) {
              case "R&D":
                classifications.rd++;
                summary.rdAmount += amount;
                break;
              case "S&M":
                classifications.sm++;
                summary.smAmount += amount;
                break;
              case "G&A":
                classifications.ga++;
                summary.gaAmount += amount;
                break;
              case "COGS":
                classifications.cogs++;
                summary.cogsAmount += amount;
                break;
            }
          } else if (classification.revenueType) {
            classifications.revenue++;
            summary.revenueAmount += amount;
          } else {
            classifications.other++;
          }

          processedLines++;
        } catch (error) {
          errors.push(
            `Error processing line ${line.id}: ${
              error instanceof Error ? error.message : "Unknown error"
            }`
          );
        }
      }

      return {
        success: errors.length === 0,
        processedLines,
        classifications,
        summary,
        errors,
        warnings,
      };
    } catch (error) {
      return {
        success: false,
        processedLines: 0,
        classifications: { rd: 0, sm: 0, ga: 0, cogs: 0, revenue: 0, other: 0 },
        summary: {
          totalAmount: 0,
          rdAmount: 0,
          smAmount: 0,
          gaAmount: 0,
          cogsAmount: 0,
          revenueAmount: 0,
        },
        errors: [
          error instanceof Error
            ? error.message
            : "Unknown classification error",
        ],
        warnings: [],
      };
    }
  }

  private async getTransactionLines(companyId: string, uploadBatchId?: string) {
    const whereClause: any = {
      transaction: {
        companyId: companyId,
      },
    };

    if (uploadBatchId) {
      whereClause.transaction.uploadBatchId = uploadBatchId;
    }

    return await prisma.transactionLine.findMany({
      where: whereClause,
      include: {
        transaction: true,
      },
    });
  }

  private classifyTransactionLine(line: any, account: any) {
    const classification: any = {};

    // Prepare text for pattern matching
    const accountCode = account.accountCode.toLowerCase();
    const accountName = account.accountName.toLowerCase();
    const description = (line.lineDescription || "").toLowerCase();

    // Find the best matching rule
    let bestRule: ClassificationRule | null = null;
    let bestScore = 0;

    for (const rule of ClassificationEngine.DEFAULT_RULES) {
      let score = 0;

      // Check account code pattern
      if (new RegExp(rule.accountCodePattern.toLowerCase()).test(accountCode)) {
        score += 50;
      }

      // Check account name pattern
      if (
        rule.accountNamePattern &&
        new RegExp(rule.accountNamePattern.toLowerCase()).test(accountName)
      ) {
        score += 30;
      }

      // Check description pattern
      if (
        rule.descriptionPattern &&
        new RegExp(rule.descriptionPattern.toLowerCase()).test(description)
      ) {
        score += 20;
      }

      // Apply priority weighting
      score = score * (rule.priority / 100);

      if (score > bestScore) {
        bestScore = score;
        bestRule = rule;
      }
    }

    // Apply the best rule
    if (bestRule && bestScore > 30) {
      // Minimum threshold
      if (bestRule.expenseFunction) {
        classification.expenseFunction = bestRule.expenseFunction;
      }
      if (bestRule.revenueType) {
        classification.revenueType = bestRule.revenueType;
      }
      if (bestRule.businessSegment) {
        classification.businessSegment = bestRule.businessSegment;
      }
      if (bestRule.department) {
        classification.department = bestRule.department;
      }
    }

    return classification;
  }

  // Generate function-based financial summary
  async generateFunctionBasedSummary(companyId: string, period: string) {
    const transactions = await prisma.transactionLine.findMany({
      where: {
        transaction: {
          companyId: companyId,
          period: period,
        },
      },
      include: {
        account: true,
        transaction: true,
      },
    });

    const summary = {
      period,
      totalRevenue: 0,
      totalExpenses: 0,

      // Function breakdown
      rdExpenses: 0,
      smExpenses: 0,
      gaExpenses: 0,
      cogsExpenses: 0,

      // Revenue breakdown
      productSales: 0,
      serviceRevenue: 0,
      licenseRevenue: 0,
      otherRevenue: 0,

      // Counts
      rdTransactions: 0,
      smTransactions: 0,
      gaTransactions: 0,
      cogsTransactions: 0,
    };

    for (const line of transactions) {
      const amount =
        Number(line.debitAmountFunctional) ||
        Number(line.creditAmountFunctional) ||
        0;

      // Classify by expense function
      switch (line.expenseFunction) {
        case "R&D":
          summary.rdExpenses += amount;
          summary.rdTransactions++;
          break;
        case "S&M":
          summary.smExpenses += amount;
          summary.smTransactions++;
          break;
        case "G&A":
          summary.gaExpenses += amount;
          summary.gaTransactions++;
          break;
        case "COGS":
          summary.cogsExpenses += amount;
          summary.cogsTransactions++;
          break;
      }

      // Classify by revenue type
      switch (line.revenueType) {
        case "Product Sales":
          summary.productSales += amount;
          break;
        case "Service Revenue":
          summary.serviceRevenue += amount;
          break;
        case "License Revenue":
          summary.licenseRevenue += amount;
          break;
        case "Other":
          summary.otherRevenue += amount;
          break;
      }

      // Total calculations
      if (line.account.accountType.toLowerCase().includes("revenue")) {
        summary.totalRevenue += amount;
      } else if (line.account.accountType.toLowerCase().includes("expense")) {
        summary.totalExpenses += amount;
      }
    }

    return summary;
  }
}
