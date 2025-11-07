/*
  Warnings:

  - You are about to drop the column `companyType` on the `companies` table. All the data in the column will be lost.
  - You are about to alter the column `ownershipPercentage` on the `company_relationships` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(5,2)`.
  - You are about to alter the column `votingPercentage` on the `company_relationships` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(5,2)`.
  - You are about to alter the column `investmentCost` on the `company_relationships` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(15,2)`.
  - You are about to alter the column `goodwillAmount` on the `company_relationships` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(15,2)`.
  - You are about to drop the column `adjustmentStatus` on the `consolidation_adjustments` table. All the data in the column will be lost.
  - You are about to alter the column `adjustmentAmount` on the `consolidation_adjustments` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(15,2)`.
  - You are about to alter the column `consolidationPercentage` on the `consolidation_group_members` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(5,2)`.
  - You are about to alter the column `totalEliminationAmount` on the `consolidation_periods` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(15,2)`.
  - You are about to alter the column `consolidationVariance` on the `consolidation_periods` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(15,2)`.
  - You are about to alter the column `totalAmountFunctional` on the `financial_transactions` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(15,2)`.
  - You are about to alter the column `totalAmountPresentation` on the `financial_transactions` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(15,2)`.
  - You are about to alter the column `exchangeRate` on the `financial_transactions` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(12,6)`.
  - You are about to alter the column `exchangeRate` on the `global_exchange_rates` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(12,6)`.
  - You are about to alter the column `matchingTolerance` on the `intercompany_elimination_rules` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(10,4)`.
  - You are about to alter the column `companyAAmount` on the `intercompany_transactions` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(15,2)`.
  - You are about to alter the column `companyBAmount` on the `intercompany_transactions` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(15,2)`.
  - You are about to alter the column `matchConfidence` on the `intercompany_transactions` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(5,4)`.
  - You are about to alter the column `eliminationAmount` on the `intercompany_transactions` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(15,2)`.
  - You are about to alter the column `debitAmountFunctional` on the `transaction_lines` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(15,2)`.
  - You are about to alter the column `creditAmountFunctional` on the `transaction_lines` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(15,2)`.
  - You are about to alter the column `debitAmountPresentation` on the `transaction_lines` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(15,2)`.
  - You are about to alter the column `creditAmountPresentation` on the `transaction_lines` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(15,2)`.
  - A unique constraint covering the columns `[companyId,period,referenceNumber]` on the table `financial_transactions` will be added. If there are existing duplicate values, this will fail.
  - Made the column `referenceNumber` on table `financial_transactions` required. This step will fail if there are existing NULL values in that column.
  - Made the column `lineNumber` on table `transaction_lines` required. This step will fail if there are existing NULL values in that column.
  - Made the column `totalRecords` on table `upload_batches` required. This step will fail if there are existing NULL values in that column.
  - Made the column `processedRecords` on table `upload_batches` required. This step will fail if there are existing NULL values in that column.
  - Made the column `failedRecords` on table `upload_batches` required. This step will fail if there are existing NULL values in that column.

*/
-- DropForeignKey
ALTER TABLE "accounts" DROP CONSTRAINT "accounts_companyId_fkey";

-- DropForeignKey
ALTER TABLE "financial_transactions" DROP CONSTRAINT "financial_transactions_companyId_fkey";

-- DropForeignKey
ALTER TABLE "transaction_lines" DROP CONSTRAINT "transaction_lines_transactionId_fkey";

-- DropForeignKey
ALTER TABLE "upload_batches" DROP CONSTRAINT "upload_batches_companyId_fkey";

-- AlterTable
ALTER TABLE "accounts" ADD COLUMN     "approvalStatus" TEXT NOT NULL DEFAULT 'approved',
ADD COLUMN     "approvedAt" TIMESTAMP(3),
ADD COLUMN     "approvedBy" TEXT,
ADD COLUMN     "consolidationAccountId" TEXT,
ADD COLUMN     "createdBy" TEXT,
ADD COLUMN     "createdFromUploadId" TEXT,
ADD COLUMN     "defaultDepartment" TEXT;

-- AlterTable
ALTER TABLE "companies" DROP COLUMN "companyType",
ADD COLUMN     "autoApproveNewAccounts" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "defaultTrialBalanceTolerance" DECIMAL(5,4) NOT NULL DEFAULT 0.01,
ADD COLUMN     "glUploadEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "requireReferenceUniqueness" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "company_relationships" ALTER COLUMN "ownershipPercentage" SET DATA TYPE DECIMAL(5,2),
ALTER COLUMN "votingPercentage" SET DATA TYPE DECIMAL(5,2),
ALTER COLUMN "acquisitionDate" SET DATA TYPE DATE,
ALTER COLUMN "disposalDate" SET DATA TYPE DATE,
ALTER COLUMN "investmentCost" SET DATA TYPE DECIMAL(15,2),
ALTER COLUMN "goodwillAmount" SET DATA TYPE DECIMAL(15,2);

-- AlterTable
ALTER TABLE "consolidation_adjustments" DROP COLUMN "adjustmentStatus",
ADD COLUMN     "approvalStatus" TEXT NOT NULL DEFAULT 'pending',
ADD COLUMN     "requiresApproval" BOOLEAN NOT NULL DEFAULT true,
ALTER COLUMN "adjustmentAmount" SET DATA TYPE DECIMAL(15,2);

-- AlterTable
ALTER TABLE "consolidation_group_members" ALTER COLUMN "inclusionDate" SET DATA TYPE DATE,
ALTER COLUMN "exclusionDate" SET DATA TYPE DATE,
ALTER COLUMN "consolidationPercentage" SET DATA TYPE DECIMAL(5,2);

-- AlterTable
ALTER TABLE "consolidation_periods" ALTER COLUMN "periodStartDate" SET DATA TYPE DATE,
ALTER COLUMN "periodEndDate" SET DATA TYPE DATE,
ALTER COLUMN "consolidationExchangeRateDate" SET DATA TYPE DATE,
ALTER COLUMN "totalEliminationAmount" SET DATA TYPE DECIMAL(15,2),
ALTER COLUMN "consolidationVariance" SET DATA TYPE DECIMAL(15,2);

-- AlterTable
ALTER TABLE "financial_transactions" ADD COLUMN     "businessSegment" TEXT,
ADD COLUMN     "costCenter" TEXT,
ADD COLUMN     "createdBy" TEXT,
ADD COLUMN     "department" TEXT,
ADD COLUMN     "postingDate" DATE,
ADD COLUMN     "projectCode" TEXT,
ALTER COLUMN "transactionType" SET DEFAULT 'journal_entry',
ALTER COLUMN "transactionDate" SET DATA TYPE DATE,
ALTER COLUMN "referenceNumber" SET NOT NULL,
ALTER COLUMN "totalAmountFunctional" SET DATA TYPE DECIMAL(15,2),
ALTER COLUMN "totalAmountPresentation" SET DATA TYPE DECIMAL(15,2),
ALTER COLUMN "exchangeRate" SET DATA TYPE DECIMAL(12,6);

-- AlterTable
ALTER TABLE "global_exchange_rates" ALTER COLUMN "rateDate" SET DATA TYPE DATE,
ALTER COLUMN "exchangeRate" SET DATA TYPE DECIMAL(12,6);

-- AlterTable
ALTER TABLE "intercompany_elimination_rules" ALTER COLUMN "matchingTolerance" SET DATA TYPE DECIMAL(10,4);

-- AlterTable
ALTER TABLE "intercompany_transactions" ALTER COLUMN "companyAAmount" SET DATA TYPE DECIMAL(15,2),
ALTER COLUMN "companyBAmount" SET DATA TYPE DECIMAL(15,2),
ALTER COLUMN "matchConfidence" SET DATA TYPE DECIMAL(5,4),
ALTER COLUMN "eliminationAmount" SET DATA TYPE DECIMAL(15,2);

-- AlterTable
ALTER TABLE "transaction_lines" ADD COLUMN     "notes" TEXT,
ALTER COLUMN "debitAmountFunctional" SET DATA TYPE DECIMAL(15,2),
ALTER COLUMN "creditAmountFunctional" SET DATA TYPE DECIMAL(15,2),
ALTER COLUMN "debitAmountPresentation" SET DATA TYPE DECIMAL(15,2),
ALTER COLUMN "creditAmountPresentation" SET DATA TYPE DECIMAL(15,2),
ALTER COLUMN "lineNumber" SET NOT NULL,
ALTER COLUMN "lineNumber" SET DEFAULT 1;

-- AlterTable
ALTER TABLE "upload_batches" ADD COLUMN     "createdBy" TEXT,
ADD COLUMN     "filePath" TEXT,
ADD COLUMN     "isBalanced" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "newAccountsApprovedAt" TIMESTAMP(3),
ADD COLUMN     "newAccountsApprovedBy" TEXT,
ADD COLUMN     "newAccountsDetected" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "newAccountsReport" JSONB,
ADD COLUMN     "newAccountsStatus" TEXT NOT NULL DEFAULT 'none',
ADD COLUMN     "processingCompletedAt" TIMESTAMP(3),
ADD COLUMN     "processingStartedAt" TIMESTAMP(3),
ADD COLUMN     "totalCredits" DECIMAL(15,2) NOT NULL DEFAULT 0,
ADD COLUMN     "totalDebits" DECIMAL(15,2) NOT NULL DEFAULT 0,
ADD COLUMN     "trialBalanceVariance" DECIMAL(15,2) NOT NULL DEFAULT 0,
ALTER COLUMN "uploadType" SET DEFAULT 'gl_upload',
ALTER COLUMN "fileSize" SET DATA TYPE BIGINT,
ALTER COLUMN "totalRecords" SET NOT NULL,
ALTER COLUMN "totalRecords" SET DEFAULT 0,
ALTER COLUMN "processedRecords" SET NOT NULL,
ALTER COLUMN "processedRecords" SET DEFAULT 0,
ALTER COLUMN "failedRecords" SET NOT NULL,
ALTER COLUMN "failedRecords" SET DEFAULT 0;

-- CreateTable
CREATE TABLE "employees" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "hireDate" DATE NOT NULL,
    "jobTitle" TEXT,
    "department" TEXT,
    "employmentType" TEXT NOT NULL,
    "expenseClassification" TEXT NOT NULL,
    "salaryType" TEXT,
    "baseSalary" DECIMAL(12,2),
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "contractStartDate" DATE,
    "contractEndDate" DATE,
    "contractWarningDays" INTEGER NOT NULL DEFAULT 30,
    "status" TEXT NOT NULL DEFAULT 'active',
    "terminationDate" DATE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "employees_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payroll_records" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "payDate" DATE NOT NULL,
    "grossSalary" DECIMAL(12,2) NOT NULL,
    "netPay" DECIMAL(12,2) NOT NULL,
    "nssf" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "paye" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "wht" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "savings" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "advanceRepayment" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "otherDeductions" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "expenseFunction" TEXT NOT NULL,
    "glPeriod" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payroll_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gl_upload_templates" (
    "id" TEXT NOT NULL,
    "templateName" TEXT NOT NULL DEFAULT 'FinanceOS_GL_Template',
    "templateVersion" TEXT NOT NULL DEFAULT '1.0',
    "requiredColumns" JSONB NOT NULL,
    "optionalColumns" JSONB,
    "validationRules" JSONB NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isCurrentVersion" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdBy" TEXT,

    CONSTRAINT "gl_upload_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "validation_error_types" (
    "id" TEXT NOT NULL,
    "errorCode" TEXT NOT NULL,
    "errorCategory" TEXT NOT NULL,
    "errorMessageTemplate" TEXT NOT NULL,
    "suggestedAction" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "validation_error_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "account_classification_rules" (
    "id" TEXT NOT NULL,
    "accountCodePattern" TEXT,
    "accountNamePattern" TEXT,
    "descriptionPattern" TEXT,
    "accountType" TEXT,
    "normalBalance" TEXT,
    "financialStatementCategory" TEXT,
    "defaultExpenseFunction" TEXT,
    "defaultRevenueType" TEXT,
    "priority" INTEGER NOT NULL DEFAULT 50,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdBy" TEXT,

    CONSTRAINT "account_classification_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payroll_gl_classification" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "totalPayrollExpense" DECIMAL(15,2) NOT NULL,
    "payrollAccountCode" TEXT NOT NULL,
    "rdAllocation" DECIMAL(15,2) NOT NULL,
    "smAllocation" DECIMAL(15,2) NOT NULL,
    "gaAllocation" DECIMAL(15,2) NOT NULL,
    "totalClassified" DECIMAL(15,2) NOT NULL,
    "variance" DECIMAL(15,2) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'active',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdBy" TEXT,

    CONSTRAINT "payroll_gl_classification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "employees_employeeId_key" ON "employees"("employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "payroll_records_employeeId_period_key" ON "payroll_records"("employeeId", "period");

-- CreateIndex
CREATE UNIQUE INDEX "validation_error_types_errorCode_key" ON "validation_error_types"("errorCode");

-- CreateIndex
CREATE UNIQUE INDEX "payroll_gl_classification_companyId_period_key" ON "payroll_gl_classification"("companyId", "period");

-- CreateIndex
CREATE UNIQUE INDEX "financial_transactions_companyId_period_referenceNumber_key" ON "financial_transactions"("companyId", "period", "referenceNumber");

-- AddForeignKey
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "upload_batches" ADD CONSTRAINT "upload_batches_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "financial_transactions" ADD CONSTRAINT "financial_transactions_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transaction_lines" ADD CONSTRAINT "transaction_lines_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "financial_transactions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_records" ADD CONSTRAINT "payroll_records_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;
