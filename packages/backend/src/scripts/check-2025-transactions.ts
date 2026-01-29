import prisma from '../config/database';

async function checkTransactions() {
  try {
    console.log('\n📋 Checking companies with 2025 transactions...\n');

    // Get all companies
    const companies = await prisma.company.findMany({
      select: {
        id: true,
        name: true,
        functionalCurrency: true,
      },
    });

    console.log('All Companies:');
    companies.forEach((c) => {
      console.log(`  - ${c.name} (ID: ${c.id}, Currency: ${c.functionalCurrency})`);
    });

    // Get transaction counts for 2025 (transactionDate is stored as ISO string)
    const txCount = await prisma.financialTransaction.groupBy({
      by: ['companyId'],
      where: {
        transactionDate: {
          gte: '2025-01-01',
          lt: '2026-01-01',
        },
      },
      _count: {
        id: true,
      },
    });

    console.log('\n📊 2025 Transactions by Company:');
    if (txCount.length === 0) {
      console.log('  No 2025 transactions found.');
    } else {
      for (const item of txCount) {
        const co = companies.find((c) => c.id === item.companyId);
        console.log(`  - ${co?.name}: ${item._count.id} transactions`);

        // Get upload batch details
        const batches = await prisma.uploadBatch.findMany({
          where: {
            companyId: item.companyId,
          },
          select: {
            id: true,
            fileName: true,
            processingStatus: true,
            uploadedAt: true,
          },
        });

        // Filter batches with 2025 transactions
        const batches2025 = [];
        for (const batch of batches) {
          const txCount = await prisma.financialTransaction.count({
            where: {
              uploadBatchId: batch.id,
              transactionDate: {
                gte: '2025-01-01',
                lt: '2026-01-01',
              },
            },
          });
          if (txCount > 0) {
            batches2025.push({ ...batch, txCount });
          }
        }

        if (batches2025.length > 0) {
          console.log(`    Upload batches with 2025 transactions:`);
          batches2025.forEach((b) => {
            console.log(
              `      - ${b.fileName} (${b.txCount} txns, ${b.processingStatus}) - ${b.id}`
            );
          });
        }
      }
    }

    console.log('\n');
  } catch (error) {
    console.error('❌ Error:', error);
  } finally {
    await prisma.$disconnect();
  }
}

checkTransactions();
