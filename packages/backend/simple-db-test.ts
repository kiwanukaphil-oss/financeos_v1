// simple-db-test.ts - Test current database state
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function testCurrentDatabase() {
  console.log("🧪 Testing GL Upload Engine Database...\n");

  try {
    // Test all models are accessible
    console.log("📊 Model Accessibility Test:");

    const results = await Promise.all([
      prisma.company.count(),
      prisma.account.count(),
      prisma.uploadBatch.count(),
      prisma.financialTransaction.count(),
      prisma.transactionLine.count(),
      prisma.globalExchangeRate.count(),
      prisma.employee.count(),
      prisma.payrollRecord.count(),
      prisma.gLUploadTemplate.count(),
      prisma.validationErrorType.count(),
      prisma.accountClassificationRule.count(),
      prisma.payrollGLClassification.count(),
    ]);

    console.log("   ✅ Core Models:");
    console.log(`      Companies: ${results[0]}`);
    console.log(`      Accounts: ${results[1]}`);
    console.log(`      Upload Batches: ${results[2]}`);
    console.log(`      Financial Transactions: ${results[3]}`);
    console.log(`      Transaction Lines: ${results[4]}`);
    console.log(`      Exchange Rates: ${results[5]}`);

    console.log("\n   🆕 GL Upload Models:");
    console.log(`      Employees: ${results[6]}`);
    console.log(`      Payroll Records: ${results[7]}`);
    console.log(`      GL Templates: ${results[8]}`);
    console.log(`      Validation Error Types: ${results[9]}`);
    console.log(`      Classification Rules: ${results[10]}`);
    console.log(`      Payroll GL Classifications: ${results[11]}`);

    // Test relationships
    console.log("\n🔗 Testing Enhanced Relationships:");

    const sampleCompany = await prisma.company.findFirst({
      include: {
        accounts: true,
        uploadBatches: true,
        employees: true,
        transactions: true,
      },
    });

    if (sampleCompany) {
      console.log(`   ✅ Company found: ${sampleCompany.name || "Unnamed"}`);
      console.log(`      - Accounts: ${sampleCompany.accounts.length}`);
      console.log(
        `      - Upload Batches: ${sampleCompany.uploadBatches.length}`
      );
      console.log(`      - Employees: ${sampleCompany.employees.length}`);
      console.log(`      - Transactions: ${sampleCompany.transactions.length}`);
    } else {
      console.log("   ℹ️  No companies found (empty database)");
    }

    // Test enhanced account fields
    console.log("\n🏦 Testing Enhanced Account Model:");
    const sampleAccount = await prisma.account.findFirst();

    if (sampleAccount) {
      console.log("   ✅ Account model has enhanced fields:");
      console.log(`      - Approval Status: ${sampleAccount.approvalStatus}`);
      console.log(
        `      - Default Expense Function: ${
          sampleAccount.defaultExpenseFunction || "None"
        }`
      );
      console.log(`      - Created By: ${sampleAccount.createdBy || "System"}`);
    } else {
      console.log(
        "   ℹ️  No accounts found (will test when accounts are created)"
      );
    }

    // Check setup data status
    console.log("\n⚙️  Setup Data Status:");
    const hasTemplates = results[8] > 0;
    const hasErrorTypes = results[9] > 0;
    const hasClassificationRules = results[10] > 0;

    if (hasTemplates && hasErrorTypes && hasClassificationRules) {
      console.log("   ✅ Setup data complete - GL Upload Engine ready!");
    } else {
      console.log("   ⚠️  Setup data needed:");
      if (!hasTemplates) console.log("      - Missing GL Templates");
      if (!hasErrorTypes) console.log("      - Missing Validation Error Types");
      if (!hasClassificationRules)
        console.log("      - Missing Classification Rules");
      console.log("\n   Run: npx ts-node scripts/setup-gl-upload-data.ts");
    }

    console.log("\n🎉 All GL Upload Engine models are accessible and working!");

    return {
      success: true,
      needsSetup: !(hasTemplates && hasErrorTypes && hasClassificationRules),
      modelCounts: {
        companies: results[0],
        accounts: results[1],
        templates: results[8],
        errorTypes: results[9],
        classificationRules: results[10],
      },
    };
  } catch (error) {
    console.error("❌ Database test failed:", error);
    return { success: false, error: error.message };
  } finally {
    await prisma.$disconnect();
  }
}

// Run the test
testCurrentDatabase()
  .then((result) => {
    if (result.success) {
      console.log("\n✅ Database verification successful!");
      if (result.needsSetup) {
        console.log("Next step: Run setup data script");
      } else {
        console.log("Next step: Build file processing engine! 🚀");
      }
    } else {
      console.error("❌ Database verification failed:", result.error);
      process.exit(1);
    }
  })
  .catch((e) => {
    console.error("Test execution failed:", e);
    process.exit(1);
  });
