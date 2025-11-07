/*
  Warnings:

  - Added the required column `normalBalance` to the `accounts` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "accounts" ADD COLUMN     "accountLevel" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "defaultBusinessSegment" TEXT,
ADD COLUMN     "defaultExpenseFunction" TEXT,
ADD COLUMN     "defaultRevenueType" TEXT,
ADD COLUMN     "financialStatementCategory" TEXT,
ADD COLUMN     "gaapClassification" TEXT,
ADD COLUMN     "ifrsClassification" TEXT,
ADD COLUMN     "isControlAccount" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "normalBalance" TEXT NOT NULL,
ADD COLUMN     "parentAccountId" TEXT;

-- AlterTable
ALTER TABLE "companies" ADD COLUMN     "fiscalYearEnd" TIMESTAMP(3),
ADD COLUMN     "reportingStandard" TEXT NOT NULL DEFAULT 'IFRS';

-- CreateTable
CREATE TABLE "financial_transactions" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "uploadBatchId" TEXT,
    "transactionType" TEXT NOT NULL,
    "transactionDate" TIMESTAMP(3) NOT NULL,
    "period" TEXT NOT NULL,
    "referenceNumber" TEXT,
    "description" TEXT NOT NULL,
    "totalAmountFunctional" DECIMAL(65,30) NOT NULL,
    "totalAmountPresentation" DECIMAL(65,30),
    "functionalCurrency" TEXT NOT NULL DEFAULT 'USD',
    "exchangeRate" DECIMAL(65,30) NOT NULL DEFAULT 1,
    "sourceSystem" TEXT NOT NULL DEFAULT 'gl_upload',
    "isPosted" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "financial_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transaction_lines" (
    "id" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "debitAmountFunctional" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "creditAmountFunctional" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "debitAmountPresentation" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "creditAmountPresentation" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "lineDescription" TEXT,
    "lineNumber" INTEGER,
    "expenseFunction" TEXT,
    "revenueType" TEXT,
    "businessSegment" TEXT,
    "department" TEXT,
    "projectCode" TEXT,
    "costCenter" TEXT,
    "ifrsClassification" TEXT,
    "gaapClassification" TEXT,
    "managementReporting" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "transaction_lines_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_parentAccountId_fkey" FOREIGN KEY ("parentAccountId") REFERENCES "accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "financial_transactions" ADD CONSTRAINT "financial_transactions_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "financial_transactions" ADD CONSTRAINT "financial_transactions_uploadBatchId_fkey" FOREIGN KEY ("uploadBatchId") REFERENCES "upload_batches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transaction_lines" ADD CONSTRAINT "transaction_lines_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "financial_transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transaction_lines" ADD CONSTRAINT "transaction_lines_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
