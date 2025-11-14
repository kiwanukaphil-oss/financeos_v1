// FILE: packages/backend/prisma/seeds/bank.seed.ts
// Seed common Ugandan banks with sort codes

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export async function seedBanks() {
  console.log('🏦 Seeding banks...');

  const banks = [
    {
      bankName: 'Stanbic Bank Uganda',
      sortCode: '040147',
      bankCode: 'SBICUGKXXXX',
      country: 'Uganda',
      isActive: true,
    },
    {
      bankName: 'Centenary Bank',
      sortCode: '040148',
      bankCode: 'CNTBUGKAXXX',
      country: 'Uganda',
      isActive: true,
    },
    {
      bankName: 'Standard Chartered Bank Uganda',
      sortCode: '040149',
      bankCode: 'SCBLUGKAXXX',
      country: 'Uganda',
      isActive: true,
    },
    {
      bankName: 'DFCU Bank',
      sortCode: '040150',
      bankCode: 'DFCUUGKAXXX',
      country: 'Uganda',
      isActive: true,
    },
    {
      bankName: 'Equity Bank Uganda',
      sortCode: '040151',
      bankCode: 'EQBLUGKAXXX',
      country: 'Uganda',
      isActive: true,
    },
    {
      bankName: 'Housing Finance Bank',
      sortCode: '040152',
      bankCode: 'HOUAUGKAXXX',
      country: 'Uganda',
      isActive: true,
    },
    {
      bankName: 'Bank of Africa Uganda',
      sortCode: '040153',
      bankCode: 'AFRIUGKAXXX',
      country: 'Uganda',
      isActive: true,
    },
    {
      bankName: 'Absa Bank Uganda',
      sortCode: '040154',
      bankCode: 'BARCUGKAXXX',
      country: 'Uganda',
      isActive: true,
    },
    {
      bankName: 'Citibank Uganda',
      sortCode: '040155',
      bankCode: 'CITIUGKXXXX',
      country: 'Uganda',
      isActive: true,
    },
    {
      bankName: 'KCB Bank Uganda',
      sortCode: '040156',
      bankCode: 'KCBLUGKAXXX',
      country: 'Uganda',
      isActive: true,
    },
    {
      bankName: 'United Bank for Africa Uganda',
      sortCode: '040157',
      bankCode: 'UNAFUGKAXXX',
      country: 'Uganda',
      isActive: true,
    },
    {
      bankName: 'Bank of Baroda Uganda',
      sortCode: '040158',
      bankCode: 'BARBUGKAXXX',
      country: 'Uganda',
      isActive: true,
    },
    {
      bankName: 'Exim Bank Uganda',
      sortCode: '040159',
      bankCode: 'EXIMUGKAXXX',
      country: 'Uganda',
      isActive: true,
    },
    {
      bankName: 'Finance Trust Bank',
      sortCode: '040160',
      bankCode: 'FINTUGKAXXX',
      country: 'Uganda',
      isActive: true,
    },
    {
      bankName: 'GT Bank Uganda',
      sortCode: '040161',
      bankCode: 'GTBIUGKAXXX',
      country: 'Uganda',
      isActive: true,
    },
    {
      bankName: 'Tropical Bank',
      sortCode: '040162',
      bankCode: 'TROPUGKAXXX',
      country: 'Uganda',
      isActive: true,
    },
    {
      bankName: 'I&M Bank Uganda',
      sortCode: '040163',
      bankCode: 'IMBLUGKAXXX',
      country: 'Uganda',
      isActive: true,
    },
    {
      bankName: 'PostBank Uganda',
      sortCode: '040164',
      bankCode: 'POSTUGKAXXX',
      country: 'Uganda',
      isActive: true,
    },
    {
      bankName: 'Pride Microfinance',
      sortCode: '040165',
      bankCode: 'PRIDUGKAXXX',
      country: 'Uganda',
      isActive: true,
    },
    {
      bankName: 'NC Bank Uganda',
      sortCode: '040166',
      bankCode: 'NCBAUGKAXXX',
      country: 'Uganda',
      isActive: true,
    },
  ];

  let created = 0;
  let updated = 0;
  let skipped = 0;

  for (const bankData of banks) {
    try {
      const existing = await prisma.bank.findUnique({
        where: { sortCode: bankData.sortCode },
      });

      if (existing) {
        // Update existing bank
        await prisma.bank.update({
          where: { sortCode: bankData.sortCode },
          data: bankData,
        });
        updated++;
        console.log(`  ✓ Updated bank: ${bankData.bankName} (Sort Code: ${bankData.sortCode})`);
      } else {
        // Create new bank
        await prisma.bank.create({
          data: bankData,
        });
        created++;
        console.log(`  ✓ Created bank: ${bankData.bankName} (Sort Code: ${bankData.sortCode})`);
      }
    } catch (error) {
      skipped++;
      console.error(`  ✗ Failed to seed bank ${bankData.sortCode}:`, error);
    }
  }

  console.log(`\n📊 Bank seeding summary:`);
  console.log(`   Created: ${created}`);
  console.log(`   Updated: ${updated}`);
  console.log(`   Skipped: ${skipped}`);
  console.log(`   Total:   ${created + updated + skipped}`);
}

// Run if called directly
if (require.main === module) {
  seedBanks()
    .then(() => {
      console.log('\n✅ Bank seeding completed');
      process.exit(0);
    })
    .catch((error) => {
      console.error('\n❌ Bank seeding failed:', error);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
