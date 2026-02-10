// Migration script to standardize account types across the system
// Standardizes to: Assets, Liabilities, Equity, Revenue, Expense, Retained Earnings

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

// Mapping of old values to new standardized values
const accountTypeMapping: Record<string, string> = {
  // Singular to Plural for balance sheet items
  "Asset": "Assets",
  "Liability": "Liabilities",

  // Already correct forms (no change needed)
  "Assets": "Assets",
  "Liabilities": "Liabilities",
  "Equity": "Equity",
  "Revenue": "Revenue",
  "Expense": "Expense",
  "Retained Earnings": "Retained Earnings",

  // Legacy/incorrect values
  "Income": "Revenue",
  "Other": "Expense", // Assuming "Other" accounts are expense accounts
};

async function migrateAccountTypes() {
  console.log("🔄 Starting Account Type Migration...\n");

  try {
    // First, get current state
    const currentTypes = await prisma.account.groupBy({
      by: ["accountType"],
      _count: { accountType: true },
    });

    console.log("📊 Current Account Types in Database:");
    console.log("=====================================");
    currentTypes.forEach((type) => {
      const newType = accountTypeMapping[type.accountType] || type.accountType;
      const changeIndicator = newType !== type.accountType ? " → " + newType : " ✓";
      console.log(`  ${type.accountType.padEnd(20)} (${type._count.accountType} accounts)${changeIndicator}`);
    });

    console.log("\n⚠️  WARNING: This will update account types in the database.");
    console.log("📝 The following changes will be made:\n");

    // Show what will be changed
    for (const [oldType, newType] of Object.entries(accountTypeMapping)) {
      if (oldType !== newType) {
        const count = currentTypes.find((t) => t.accountType === oldType)?._count.accountType || 0;
        if (count > 0) {
          console.log(`  • "${oldType}" → "${newType}" (${count} accounts)`);
        }
      }
    }

    console.log("\n🚀 Starting migration in 2 seconds...\n");
    await new Promise((resolve) => setTimeout(resolve, 2000));

    // Perform updates
    let totalUpdated = 0;
    for (const [oldType, newType] of Object.entries(accountTypeMapping)) {
      if (oldType !== newType) {
        const result = await prisma.account.updateMany({
          where: { accountType: oldType },
          data: { accountType: newType },
        });

        if (result.count > 0) {
          console.log(`✅ Updated ${result.count} accounts from "${oldType}" to "${newType}"`);
          totalUpdated += result.count;
        }
      }
    }

    console.log(`\n✨ Migration complete! Updated ${totalUpdated} accounts.\n`);

    // Verify final state
    const finalTypes = await prisma.account.groupBy({
      by: ["accountType"],
      _count: { accountType: true },
    });

    console.log("📊 Final Account Types in Database:");
    console.log("===================================");
    finalTypes.forEach((type) => {
      console.log(`  ${type.accountType.padEnd(20)} (${type._count.accountType} accounts)`);
    });

    // Check for any unmapped types
    const standardTypes = ["Assets", "Liabilities", "Equity", "Revenue", "Expense", "COGS", "Retained Earnings"];
    const unmappedTypes = finalTypes.filter((t) => !standardTypes.includes(t.accountType));

    if (unmappedTypes.length > 0) {
      console.log("\n⚠️  WARNING: Found non-standard account types:");
      unmappedTypes.forEach((type) => {
        console.log(`  • ${type.accountType} (${type._count.accountType} accounts)`);
      });
      console.log("\nPlease review these manually and update the migration script if needed.\n");
    } else {
      console.log("\n✅ All account types are now standardized!\n");
    }

  } catch (error) {
    console.error("❌ Migration failed:", error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

// Run the migration
migrateAccountTypes()
  .then(() => {
    console.log("✅ Migration script completed successfully");
    process.exit(0);
  })
  .catch((error) => {
    console.error("❌ Migration script failed:", error);
    process.exit(1);
  });
