/*
  Warnings:

  - You are about to drop the column `cashFlowMap` on the `accounts` table. All the data in the column will be lost.
  - You are about to drop the column `isIcAccount` on the `accounts` table. All the data in the column will be lost.
  - You are about to drop the column `movementMap` on the `accounts` table. All the data in the column will be lost.
  - You are about to drop the column `rateType` on the `accounts` table. All the data in the column will be lost.
  - You are about to drop the column `retainedEarningsMap` on the `accounts` table. All the data in the column will be lost.
  - You are about to drop the `journals` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "public"."journals" DROP CONSTRAINT "journals_accountId_fkey";

-- DropForeignKey
ALTER TABLE "public"."journals" DROP CONSTRAINT "journals_companyId_fkey";

-- DropForeignKey
ALTER TABLE "public"."journals" DROP CONSTRAINT "journals_uploadBatchId_fkey";

-- AlterTable
ALTER TABLE "public"."accounts" DROP COLUMN "cashFlowMap",
DROP COLUMN "isIcAccount",
DROP COLUMN "movementMap",
DROP COLUMN "rateType",
DROP COLUMN "retainedEarningsMap";

-- DropTable
DROP TABLE "public"."journals";

-- CreateTable
CREATE TABLE "public"."financial_transactions" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "uploadBatchId" TEXT,
    "transactionType" TEXT NOT NULL DEFAULT 'journal_entry',
    "transactionDate" DATE NOT NULL,
    "period" TEXT NOT NULL,
    "referenceNumber" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "totalAmountFunctional" DECIMAL(15,2) NOT NULL,
    "totalAmountPresentation" DECIMAL(15,2),
    "functionalCurrency" TEXT NOT NULL DEFAULT 'USD',
    "exchangeRate" DECIMAL(12,6) NOT NULL DEFAULT 1,
    "sourceSystem" TEXT NOT NULL DEFAULT 'gl_upload',
    "isPosted" BOOLEAN NOT NULL DEFAULT true,
    "postingDate" DATE,
    "businessSegment" TEXT,
    "department" TEXT,
    "projectCode" TEXT,
    "costCenter" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdBy" TEXT,

    CONSTRAINT "financial_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."transaction_lines" (
    "id" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "debitAmountFunctional" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "creditAmountFunctional" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "debitAmountPresentation" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "creditAmountPresentation" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "lineDescription" TEXT,
    "lineNumber" INTEGER NOT NULL DEFAULT 1,
    "expenseFunction" TEXT,
    "revenueType" TEXT,
    "businessSegment" TEXT,
    "department" TEXT,
    "projectCode" TEXT,
    "costCenter" TEXT,
    "ifrsClassification" TEXT,
    "gaapClassification" TEXT,
    "managementReporting" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "transaction_lines_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "financial_transactions_companyId_period_referenceNumber_key" ON "public"."financial_transactions"("companyId", "period", "referenceNumber");

-- AddForeignKey
ALTER TABLE "public"."financial_transactions" ADD CONSTRAINT "financial_transactions_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "public"."companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."financial_transactions" ADD CONSTRAINT "financial_transactions_uploadBatchId_fkey" FOREIGN KEY ("uploadBatchId") REFERENCES "public"."upload_batches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."transaction_lines" ADD CONSTRAINT "transaction_lines_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "public"."financial_transactions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."transaction_lines" ADD CONSTRAINT "transaction_lines_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "public"."accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
