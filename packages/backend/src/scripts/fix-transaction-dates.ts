// Script to fix transaction dates that were shifted by 1 day due to timezone issues
// Run with: npx ts-node src/scripts/fix-transaction-dates.ts

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function fixTransactionDates() {
  console.log("Starting transaction date fix...\n");

  // Get count of transactions to be updated
  const count = await prisma.financialTransaction.count();
  console.log(`Found ${count} transactions to update\n`);

  if (count === 0) {
    console.log("No transactions to update. Exiting.");
    return;
  }

  // Show sample of current dates before update
  const sampleBefore = await prisma.financialTransaction.findMany({
    take: 5,
    orderBy: { transactionDate: "asc" },
    select: {
      id: true,
      referenceNumber: true,
      transactionDate: true,
    },
  });

  console.log("Sample dates BEFORE fix:");
  sampleBefore.forEach((t) => {
    console.log(`  ${t.referenceNumber}: ${t.transactionDate}`); // transactionDate is now stored as ISO string
  });
  console.log("");

  // Update all transaction dates by adding 1 day
  // Using raw SQL for efficiency with large datasets
  const result = await prisma.$executeRaw`
    UPDATE "financial_transactions"
    SET "transactionDate" = "transactionDate" + INTERVAL '1 day'
  `;

  console.log(`Updated ${result} transactions\n`);

  // Show sample of dates after update
  const sampleAfter = await prisma.financialTransaction.findMany({
    take: 5,
    orderBy: { transactionDate: "asc" },
    select: {
      id: true,
      referenceNumber: true,
      transactionDate: true,
    },
  });

  console.log("Sample dates AFTER fix:");
  sampleAfter.forEach((t) => {
    console.log(`  ${t.referenceNumber}: ${t.transactionDate}`); // transactionDate is now stored as ISO string
  });
  console.log("");

  console.log("✅ Transaction date fix completed successfully!");
}

// Run the fix
fixTransactionDates()
  .catch((error) => {
    console.error("Error fixing transaction dates:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
