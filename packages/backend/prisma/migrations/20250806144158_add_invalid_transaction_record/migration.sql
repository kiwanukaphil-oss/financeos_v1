-- CreateTable
CREATE TABLE "public"."invalid_transaction_records" (
    "id" TEXT NOT NULL,
    "uploadBatchId" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "rowNumber" INTEGER NOT NULL,
    "rawData" JSONB NOT NULL,
    "validationErrors" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invalid_transaction_records_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "public"."invalid_transaction_records" ADD CONSTRAINT "invalid_transaction_records_uploadBatchId_fkey" FOREIGN KEY ("uploadBatchId") REFERENCES "public"."upload_batches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."invalid_transaction_records" ADD CONSTRAINT "invalid_transaction_records_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "public"."companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
