import prisma from '../config/database';
import * as readline from 'readline';

// ANSI color codes
const colors = {
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  reset: '\x1b[0m',
};

function askQuestion(query: string): Promise<string> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve) =>
    rl.question(query, (ans) => {
      rl.close();
      resolve(ans);
    })
  );
}

async function delete2025Transactions() {
  try {
    console.log(`\n${colors.yellow}⚠️  DELETE 2025 TRANSACTIONS${colors.reset}\n`);

    // Step 1: Get all companies
    const companies = await prisma.company.findMany({
      select: {
        id: true,
        name: true,
        functionalCurrency: true,
      },
      orderBy: {
        name: 'asc',
      },
    });

    console.log('Available Companies:');
    companies.forEach((c, idx) => {
      console.log(`  ${idx + 1}. ${c.name} (Currency: ${c.functionalCurrency})`);
    });

    // Step 2: Get company selection
    const companyChoice = await askQuestion(
      `\n${colors.blue}Enter company number (1-${companies.length}):${colors.reset} `
    );
    const companyIndex = parseInt(companyChoice) - 1;

    if (companyIndex < 0 || companyIndex >= companies.length) {
      console.log(`${colors.red}Invalid selection. Exiting.${colors.reset}`);
      return;
    }

    const selectedCompany = companies[companyIndex];
    console.log(
      `\n${colors.green}Selected:${colors.reset} ${selectedCompany.name}`
    );

    // Step 3: Count transactions
    const transactionCount = await prisma.financialTransaction.count({
      where: {
        companyId: selectedCompany.id,
        transactionDate: {
          gte: new Date('2025-01-01'),
          lt: new Date('2026-01-01'),
        },
      },
    });

    if (transactionCount === 0) {
      console.log(
        `\n${colors.yellow}No 2025 transactions found for this company.${colors.reset}`
      );
      return;
    }

    console.log(
      `\n${colors.yellow}Found ${transactionCount} transactions in 2025${colors.reset}`
    );

    // Step 4: Get transaction line count
    const lineCount = await prisma.transactionLine.count({
      where: {
        transaction: {
          companyId: selectedCompany.id,
          transactionDate: {
            gte: new Date('2025-01-01'),
            lt: new Date('2026-01-01'),
          },
        },
      },
    });

    console.log(`${colors.yellow}This includes ${lineCount} transaction lines${colors.reset}`);

    // Step 5: Get upload batches involved
    const batches = await prisma.uploadBatch.findMany({
      where: {
        companyId: selectedCompany.id,
        transactions: {
          some: {
            transactionDate: {
              gte: new Date('2025-01-01'),
              lt: new Date('2026-01-01'),
            },
          },
        },
      },
      select: {
        id: true,
        fileName: true,
        processingStatus: true,
      },
    });

    if (batches.length > 0) {
      console.log(`\n${colors.blue}Upload batches involved:${colors.reset}`);
      batches.forEach((b) => {
        console.log(`  - ${b.fileName} (${b.processingStatus}) - ID: ${b.id}`);
      });
    }

    // Step 6: Confirm deletion
    console.log(
      `\n${colors.red}⚠️  WARNING: This action cannot be undone!${colors.reset}`
    );
    console.log(`${colors.red}This will delete:${colors.reset}`);
    console.log(
      `  - ${transactionCount} financial transactions for ${selectedCompany.name}`
    );
    console.log(`  - ${lineCount} transaction lines`);
    console.log(
      `  - All data will be permanently removed from the database`
    );
    console.log(`\n${colors.yellow}Note: Chart of Accounts (COA) will NOT be affected${colors.reset}`);

    const confirm1 = await askQuestion(
      `\n${colors.red}Type the company name to confirm: ${colors.reset}`
    );

    if (confirm1 !== selectedCompany.name) {
      console.log(`\n${colors.yellow}Company name doesn't match. Cancelled.${colors.reset}`);
      return;
    }

    const confirm2 = await askQuestion(
      `\n${colors.red}Type 'DELETE 2025' to proceed: ${colors.reset}`
    );

    if (confirm2 !== 'DELETE 2025') {
      console.log(`\n${colors.yellow}Confirmation failed. Cancelled.${colors.reset}`);
      return;
    }

    // Step 7: Execute deletion
    console.log(
      `\n${colors.blue}🗑️  Starting deletion process...${colors.reset}`
    );

    await prisma.$transaction(async (tx) => {
      // Delete transaction lines first (foreign key constraint)
      console.log(`  Deleting transaction lines...`);
      const deletedLines = await tx.transactionLine.deleteMany({
        where: {
          transaction: {
            companyId: selectedCompany.id,
            transactionDate: {
              gte: new Date('2025-01-01'),
              lt: new Date('2026-01-01'),
            },
          },
        },
      });
      console.log(
        `  ${colors.green}✓ Deleted ${deletedLines.count} transaction lines${colors.reset}`
      );

      // Delete financial transactions
      console.log(`  Deleting financial transactions...`);
      const deletedTxs = await tx.financialTransaction.deleteMany({
        where: {
          companyId: selectedCompany.id,
          transactionDate: {
            gte: new Date('2025-01-01'),
            lt: new Date('2026-01-01'),
          },
        },
      });
      console.log(
        `  ${colors.green}✓ Deleted ${deletedTxs.count} financial transactions${colors.reset}`
      );
    });

    console.log(
      `\n${colors.green}✅ Successfully deleted all 2025 transactions for ${selectedCompany.name}${colors.reset}`
    );

    // Step 8: Verify deletion
    const remainingCount = await prisma.financialTransaction.count({
      where: {
        companyId: selectedCompany.id,
        transactionDate: {
          gte: new Date('2025-01-01'),
          lt: new Date('2026-01-01'),
        },
      },
    });

    console.log(
      `\n${colors.blue}Verification:${colors.reset} ${remainingCount} 2025 transactions remaining (should be 0)`
    );

    if (remainingCount === 0) {
      console.log(`${colors.green}✓ Deletion verified successfully${colors.reset}`);
    } else {
      console.log(
        `${colors.red}⚠️  Warning: Some transactions may not have been deleted${colors.reset}`
      );
    }
  } catch (error: any) {
    console.error(`\n${colors.red}❌ Error:${colors.reset}`, error.message);
    console.error(error);
  } finally {
    await prisma.$disconnect();
  }
}

delete2025Transactions();
