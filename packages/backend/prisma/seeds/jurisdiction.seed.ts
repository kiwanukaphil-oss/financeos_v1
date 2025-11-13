// FILE: packages/backend/prisma/seeds/jurisdiction.seed.ts
// Seed default jurisdictions for tax configuration

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export async function seedJurisdictions() {
  console.log('🌍 Seeding jurisdictions...');

  const jurisdictions = [
    {
      code: 'UG',
      name: 'Uganda',
      description: 'Republic of Uganda - East African jurisdiction',
      region: 'East Africa',
      defaultCurrency: 'UGX',
      currencySymbol: 'UGX',
      currencyName: 'Uganda Shilling',
      currencyDecimalPlaces: 0,
      taxAuthorityName: 'Uganda Revenue Authority (URA)',
      taxAuthorityWebsite: 'https://www.ura.go.ug',
      taxAuthorityContact: '+256 417 123000',
      flagEmoji: '🇺🇬',
      displayOrder: 1,
      isActive: true,
      isDefault: true,
    },
    {
      code: 'KE',
      name: 'Kenya',
      description: 'Republic of Kenya - East African jurisdiction',
      region: 'East Africa',
      defaultCurrency: 'KES',
      currencySymbol: 'KES',
      currencyName: 'Kenyan Shilling',
      currencyDecimalPlaces: 2,
      taxAuthorityName: 'Kenya Revenue Authority (KRA)',
      taxAuthorityWebsite: 'https://www.kra.go.ke',
      taxAuthorityContact: '+254 20 310 9000',
      flagEmoji: '🇰🇪',
      displayOrder: 2,
      isActive: true,
      isDefault: false,
    },
    {
      code: 'RW',
      name: 'Rwanda',
      description: 'Republic of Rwanda - East African jurisdiction',
      region: 'East Africa',
      defaultCurrency: 'RWF',
      currencySymbol: 'RWF',
      currencyName: 'Rwandan Franc',
      currencyDecimalPlaces: 0,
      taxAuthorityName: 'Rwanda Revenue Authority (RRA)',
      taxAuthorityWebsite: 'https://www.rra.gov.rw',
      taxAuthorityContact: '+250 788 185 555',
      flagEmoji: '🇷🇼',
      displayOrder: 3,
      isActive: true,
      isDefault: false,
    },
    {
      code: 'TZ',
      name: 'Tanzania',
      description: 'United Republic of Tanzania - East African jurisdiction',
      region: 'East Africa',
      defaultCurrency: 'TZS',
      currencySymbol: 'TZS',
      currencyName: 'Tanzanian Shilling',
      currencyDecimalPlaces: 0,
      taxAuthorityName: 'Tanzania Revenue Authority (TRA)',
      taxAuthorityWebsite: 'https://www.tra.go.tz',
      taxAuthorityContact: '+255 22 212 6037',
      flagEmoji: '🇹🇿',
      displayOrder: 4,
      isActive: true,
      isDefault: false,
    },
    {
      code: 'NG',
      name: 'Nigeria',
      description: 'Federal Republic of Nigeria - West African jurisdiction',
      region: 'West Africa',
      defaultCurrency: 'NGN',
      currencySymbol: '₦',
      currencyName: 'Nigerian Naira',
      currencyDecimalPlaces: 2,
      taxAuthorityName: 'Federal Inland Revenue Service (FIRS)',
      taxAuthorityWebsite: 'https://www.firs.gov.ng',
      taxAuthorityContact: '+234 700 CALL FIRS',
      flagEmoji: '🇳🇬',
      displayOrder: 5,
      isActive: true,
      isDefault: false,
    },
    {
      code: 'GH',
      name: 'Ghana',
      description: 'Republic of Ghana - West African jurisdiction',
      region: 'West Africa',
      defaultCurrency: 'GHS',
      currencySymbol: 'GH₵',
      currencyName: 'Ghanaian Cedi',
      currencyDecimalPlaces: 2,
      taxAuthorityName: 'Ghana Revenue Authority (GRA)',
      taxAuthorityWebsite: 'https://www.gra.gov.gh',
      taxAuthorityContact: '+233 302 904 545',
      flagEmoji: '🇬🇭',
      displayOrder: 6,
      isActive: true,
      isDefault: false,
    },
    {
      code: 'ZA',
      name: 'South Africa',
      description: 'Republic of South Africa - Southern African jurisdiction',
      region: 'Southern Africa',
      defaultCurrency: 'ZAR',
      currencySymbol: 'R',
      currencyName: 'South African Rand',
      currencyDecimalPlaces: 2,
      taxAuthorityName: 'South African Revenue Service (SARS)',
      taxAuthorityWebsite: 'https://www.sars.gov.za',
      taxAuthorityContact: '+27 800 00 7277',
      flagEmoji: '🇿🇦',
      displayOrder: 7,
      isActive: true,
      isDefault: false,
    },
    {
      code: 'ZM',
      name: 'Zambia',
      description: 'Republic of Zambia - Southern African jurisdiction',
      region: 'Southern Africa',
      defaultCurrency: 'ZMW',
      currencySymbol: 'ZK',
      currencyName: 'Zambian Kwacha',
      currencyDecimalPlaces: 2,
      taxAuthorityName: 'Zambia Revenue Authority (ZRA)',
      taxAuthorityWebsite: 'https://www.zra.org.zm',
      taxAuthorityContact: '+260 211 378 000',
      flagEmoji: '🇿🇲',
      displayOrder: 8,
      isActive: true,
      isDefault: false,
    },
  ];

  let created = 0;
  let updated = 0;
  let skipped = 0;

  for (const jurisdictionData of jurisdictions) {
    try {
      const existing = await prisma.jurisdiction.findUnique({
        where: { code: jurisdictionData.code },
      });

      if (existing) {
        // Update existing jurisdiction
        await prisma.jurisdiction.update({
          where: { code: jurisdictionData.code },
          data: jurisdictionData,
        });
        updated++;
        console.log(`  ✓ Updated jurisdiction: ${jurisdictionData.name} (${jurisdictionData.code})`);
      } else {
        // Create new jurisdiction
        await prisma.jurisdiction.create({
          data: jurisdictionData,
        });
        created++;
        console.log(`  ✓ Created jurisdiction: ${jurisdictionData.name} (${jurisdictionData.code})`);
      }
    } catch (error) {
      skipped++;
      console.error(`  ✗ Failed to seed jurisdiction ${jurisdictionData.code}:`, error);
    }
  }

  console.log(`\n📊 Jurisdiction seeding summary:`);
  console.log(`   Created: ${created}`);
  console.log(`   Updated: ${updated}`);
  console.log(`   Skipped: ${skipped}`);
  console.log(`   Total:   ${created + updated + skipped}`);
}

// Run if called directly
if (require.main === module) {
  seedJurisdictions()
    .then(() => {
      console.log('\n✅ Jurisdiction seeding completed');
      process.exit(0);
    })
    .catch((error) => {
      console.error('\n❌ Jurisdiction seeding failed:', error);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
