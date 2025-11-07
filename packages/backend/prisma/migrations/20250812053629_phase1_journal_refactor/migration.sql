/*
  Warnings:

  - You are about to drop the `financial_transactions` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `transaction_lines` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "public"."financial_transactions" DROP CONSTRAINT "financial_transactions_companyId_fkey";

-- DropForeignKey
ALTER TABLE "public"."financial_transactions" DROP CONSTRAINT "financial_transactions_uploadBatchId_fkey";

-- DropForeignKey
ALTER TABLE "public"."transaction_lines" DROP CONSTRAINT "transaction_lines_accountId_fkey";

-- DropForeignKey
ALTER TABLE "public"."transaction_lines" DROP CONSTRAINT "transaction_lines_transactionId_fkey";

-- AlterTable
ALTER TABLE "public"."accounts" ADD COLUMN     "cashFlowMap" TEXT,
ADD COLUMN     "isIcAccount" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "movementMap" TEXT,
ADD COLUMN     "rateType" TEXT NOT NULL DEFAULT 'AVERAGE',
ADD COLUMN     "retainedEarningsMap" TEXT;

-- DropTable
DROP TABLE "public"."financial_transactions";

-- DropTable
DROP TABLE "public"."transaction_lines";

-- CreateTable
CREATE TABLE "public"."journals" (
    "id" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "layer" TEXT NOT NULL DEFAULT 'COMPANY',
    "journalDate" DATE NOT NULL,
    "description" TEXT NOT NULL,
    "amount" DECIMAL(20,4) NOT NULL,
    "currency" TEXT NOT NULL,
    "icPartnerId" TEXT,
    "movement" TEXT,
    "source" TEXT NOT NULL,
    "reference" TEXT,
    "reversesJournalId" TEXT,
    "uploadBatchId" TEXT,

    CONSTRAINT "journals_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "journals_companyId_period_layer_idx" ON "public"."journals"("companyId", "period", "layer");

-- AddForeignKey
ALTER TABLE "public"."journals" ADD CONSTRAINT "journals_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "public"."companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."journals" ADD CONSTRAINT "journals_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "public"."accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."journals" ADD CONSTRAINT "journals_uploadBatchId_fkey" FOREIGN KEY ("uploadBatchId") REFERENCES "public"."upload_batches"("id") ON DELETE SET NULL ON UPDATE CASCADE;
