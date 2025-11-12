// prisma/seeds/taxConfiguration.seed.ts
/**
 * Tax Configuration Seed Data
 *
 * Seeds default tax, social security, and withholding tax configurations
 * for Uganda (can be extended for other jurisdictions)
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export async function seedTaxConfigurations() {
  console.log('🌱 Seeding tax configurations...');

  // ============================================================================
  // UGANDA - INCOME TAX (PAYE) CONFIGURATION
  // ============================================================================
  const ugandaPAYE = await prisma.taxConfiguration.upsert({
    where: {
      jurisdiction_taxType_effectiveFrom: {
        jurisdiction: 'UG',
        taxType: 'income_tax',
        effectiveFrom: new Date('2024-01-01'),
      },
    },
    update: {},
    create: {
      jurisdiction: 'UG',
      taxType: 'income_tax',
      configName: 'Uganda PAYE (2024)',
      description: 'Uganda Pay As You Earn income tax - progressive tax brackets',
      effectiveFrom: new Date('2024-01-01'),
      effectiveTo: null, // Currently active
      isActive: true,
      isDefault: true,
      calculationMethod: 'progressive',
      currency: 'UGX',
      regulatoryReference: 'Uganda Revenue Authority (URA) - Income Tax Act',
      taxBrackets: [
        {
          min: 0,
          max: 235000,
          baseAmount: 0,
          rate: 0,
          threshold: 0,
        },
        {
          min: 235001,
          max: 335000,
          baseAmount: 0,
          rate: 0.1, // 10%
          threshold: 235000,
        },
        {
          min: 335001,
          max: 410000,
          baseAmount: 10000,
          rate: 0.2, // 20%
          threshold: 335000,
        },
        {
          min: 410001,
          max: 10000000,
          baseAmount: 25000,
          rate: 0.3, // 30%
          threshold: 410000,
        },
        {
          min: 10000001,
          max: null, // Infinity
          baseAmount: 2902000,
          rate: 0.4, // 40%
          threshold: 10000000,
        },
      ],
    },
  });

  console.log('✅ Created/Updated: Uganda PAYE Configuration');

  // ============================================================================
  // UGANDA - SOCIAL SECURITY (NSSF) CONFIGURATION
  // ============================================================================
  const ugandaNSSF = await prisma.socialSecurityConfiguration.upsert({
    where: {
      jurisdiction_schemeName_effectiveFrom: {
        jurisdiction: 'UG',
        schemeName: 'NSSF',
        effectiveFrom: new Date('2024-01-01'),
      },
    },
    update: {},
    create: {
      jurisdiction: 'UG',
      schemeName: 'NSSF',
      schemeType: 'mandatory',
      description: 'Uganda National Social Security Fund - Employee and Employer contributions',
      effectiveFrom: new Date('2024-01-01'),
      effectiveTo: null,
      isActive: true,
      isDefault: true,
      employeeRate: 0.05, // 5% employee contribution
      employerRate: 0.1, // 10% employer contribution
      calculationBase: 'gross_salary',
      hasMinimumContribution: false,
      minimumContribution: null,
      hasMaximumContribution: false,
      maximumContribution: null,
      hasSalaryCap: false,
      salaryCap: null,
      regulatoryReference: 'NSSF Act (Uganda)',
      authorityName: 'National Social Security Fund Uganda',
      authorityWebsite: 'https://www.nssfug.org',
    },
  });

  console.log('✅ Created/Updated: Uganda NSSF Configuration');

  // ============================================================================
  // UGANDA - WITHHOLDING TAX (WHT) FOR CONTRACTORS
  // ============================================================================
  const ugandaWHT = await prisma.withholdingTaxConfiguration.upsert({
    where: {
      jurisdiction_whtType_effectiveFrom: {
        jurisdiction: 'UG',
        whtType: 'professional_services',
        effectiveFrom: new Date('2024-01-01'),
      },
    },
    update: {},
    create: {
      jurisdiction: 'UG',
      whtType: 'professional_services',
      description: 'Uganda Withholding Tax on professional services and contractor payments',
      effectiveFrom: new Date('2024-01-01'),
      effectiveTo: null,
      isActive: true,
      isDefault: true,
      whtRate: 0.06, // 6% withholding tax
      calculationBase: 'gross_payment',
      hasExemptionThreshold: false,
      exemptionThreshold: null,
      regulatoryReference: 'Uganda Income Tax Act - Withholding Tax Provisions',
    },
  });

  console.log('✅ Created/Updated: Uganda WHT Configuration');

  // ============================================================================
  // KENYA - EXAMPLE CONFIGURATIONS (Optional - for demonstration)
  // ============================================================================
  console.log('\n🌍 Adding Kenya configurations (example for multi-jurisdiction support)...');

  const kenyaPAYE = await prisma.taxConfiguration.upsert({
    where: {
      jurisdiction_taxType_effectiveFrom: {
        jurisdiction: 'KE',
        taxType: 'income_tax',
        effectiveFrom: new Date('2024-01-01'),
      },
    },
    update: {},
    create: {
      jurisdiction: 'KE',
      taxType: 'income_tax',
      configName: 'Kenya PAYE (2024)',
      description: 'Kenya Pay As You Earn income tax - progressive tax brackets',
      effectiveFrom: new Date('2024-01-01'),
      effectiveTo: null,
      isActive: true,
      isDefault: true,
      calculationMethod: 'progressive',
      currency: 'KES',
      regulatoryReference: 'Kenya Revenue Authority (KRA) - Income Tax Act',
      taxBrackets: [
        {
          min: 0,
          max: 24000,
          baseAmount: 0,
          rate: 0.1, // 10%
          threshold: 0,
        },
        {
          min: 24001,
          max: 32333,
          baseAmount: 2400,
          rate: 0.25, // 25%
          threshold: 24000,
        },
        {
          min: 32334,
          max: 500000,
          baseAmount: 4483,
          rate: 0.3, // 30%
          threshold: 32333,
        },
        {
          min: 500001,
          max: 800000,
          baseAmount: 144783,
          rate: 0.325, // 32.5%
          threshold: 500000,
        },
        {
          min: 800001,
          max: null,
          baseAmount: 242283,
          rate: 0.35, // 35%
          threshold: 800000,
        },
      ],
    },
  });

  const kenyaNSSF = await prisma.socialSecurityConfiguration.upsert({
    where: {
      jurisdiction_schemeName_effectiveFrom: {
        jurisdiction: 'KE',
        schemeName: 'NSSF',
        effectiveFrom: new Date('2024-01-01'),
      },
    },
    update: {},
    create: {
      jurisdiction: 'KE',
      schemeName: 'NSSF',
      schemeType: 'mandatory',
      description: 'Kenya National Social Security Fund',
      effectiveFrom: new Date('2024-01-01'),
      effectiveTo: null,
      isActive: true,
      isDefault: true,
      employeeRate: 0.06, // 6%
      employerRate: 0.06, // 6%
      calculationBase: 'capped_gross',
      hasMinimumContribution: false,
      minimumContribution: null,
      hasMaximumContribution: true,
      maximumContribution: 2160, // KES 2,160 max per month (2024)
      hasSalaryCap: true,
      salaryCap: 36000, // KES 36,000 max pensionable salary (2024)
      regulatoryReference: 'NSSF Act (Kenya)',
      authorityName: 'National Social Security Fund Kenya',
      authorityWebsite: 'https://www.nssfkenya.co.ke',
    },
  });

  const kenyaNHIF = await prisma.socialSecurityConfiguration.upsert({
    where: {
      jurisdiction_schemeName_effectiveFrom: {
        jurisdiction: 'KE',
        schemeName: 'NHIF',
        effectiveFrom: new Date('2024-01-01'),
      },
    },
    update: {},
    create: {
      jurisdiction: 'KE',
      schemeName: 'NHIF',
      schemeType: 'mandatory',
      description: 'Kenya National Hospital Insurance Fund',
      effectiveFrom: new Date('2024-01-01'),
      effectiveTo: null,
      isActive: true,
      isDefault: false,
      employeeRate: 0, // NHIF uses tiered fixed amounts, not percentage
      employerRate: 0,
      calculationBase: 'gross_salary',
      hasMinimumContribution: true,
      minimumContribution: 150, // KES 150 minimum
      hasMaximumContribution: true,
      maximumContribution: 1700, // KES 1,700 maximum (for salaries > 100,000)
      hasSalaryCap: false,
      salaryCap: null,
      regulatoryReference: 'NHIF Act (Kenya)',
      authorityName: 'National Hospital Insurance Fund Kenya',
      authorityWebsite: 'https://www.nhif.or.ke',
    },
  });

  console.log('✅ Created/Updated: Kenya PAYE Configuration');
  console.log('✅ Created/Updated: Kenya NSSF Configuration');
  console.log('✅ Created/Updated: Kenya NHIF Configuration');

  console.log('\n✅ Tax configuration seeding completed!\n');

  return {
    ugandaPAYE,
    ugandaNSSF,
    ugandaWHT,
    kenyaPAYE,
    kenyaNSSF,
    kenyaNHIF,
  };
}

// Run seed if executed directly
if (require.main === module) {
  seedTaxConfigurations()
    .catch((e) => {
      console.error('❌ Error seeding tax configurations:', e);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
