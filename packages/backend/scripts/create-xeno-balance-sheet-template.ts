/**
 * Create XENO Corporation Balance Sheet Template
 *
 * Based on the Consolidated Balance Sheet from XENO Corporation
 * Financial Statements for Year Ended December 31, 2024
 *
 * Run with: npx ts-node scripts/create-xeno-balance-sheet-template.ts
 */

import prisma from '../src/config/database';
import { FSTemplateType, FSLineItemType, FSTemplateScope } from '@prisma/client';

const CONSOLIDATION_GROUP_ID = 'cmholvgfm000608xwi1h3y8jf';

async function createTemplate() {
  console.log('Creating XENO Balance Sheet Template...\n');

  // Create the template
  const template = await prisma.fSTemplate.create({
    data: {
      name: 'XENO Consolidated Balance Sheet',
      description: 'Consolidated Balance Sheet template based on XENO Corporation 2024 Financial Statements (U.S. GAAP)',
      templateType: FSTemplateType.SOFP,
      scope: FSTemplateScope.GROUP,
      consolidationGroupId: CONSOLIDATION_GROUP_ID,
      reportingStandard: 'US_GAAP',
      isDefault: true,
      defaultFontFamily: 'Arial',
      defaultFontSize: 10,
      numberFormat: '#,##0',
      negativeFormat: '(#,##0)',
      showCentsInTotals: false,
      indentPixels: 20,
    },
  });

  console.log(`Created template: ${template.name} (${template.id})\n`);

  // ============================================================================
  // SECTION 1: ASSETS
  // ============================================================================
  const assetsSection = await prisma.fSTemplateSection.create({
    data: {
      templateId: template.id,
      name: 'ASSETS',
      code: 'ASSETS',
      sortOrder: 1,
      level: 0,
      showSectionHeader: true,
      headerBold: true,
    },
  });
  console.log(`Created section: ${assetsSection.name}`);

  // Line items for ASSETS section
  const assetLineItems = [
    // Current Assets Header
    { code: 'CURRENT_ASSETS_HDR', label: 'Current Assets:', type: FSLineItemType.HEADER, sortOrder: 1, indent: 0, bold: true },

    // Current Asset Details
    { code: 'CASH_EQUIV', label: 'Cash and cash equivalents', type: FSLineItemType.DETAIL, sortOrder: 2, indent: 1 },
    { code: 'TRADE_REC', label: 'Trade receivables, net', type: FSLineItemType.DETAIL, sortOrder: 3, indent: 1 },
    { code: 'OTHER_REC_PREPAID', label: 'Other receivables and prepaid expenses', type: FSLineItemType.DETAIL, sortOrder: 4, indent: 1 },

    // Total Current Assets
    { code: 'TOTAL_CURRENT_ASSETS', label: 'Total Current Assets', type: FSLineItemType.SUBTOTAL, sortOrder: 5, indent: 0, bold: true },

    // Blank line
    { code: 'BLANK_1', label: '', type: FSLineItemType.BLANK, sortOrder: 6, indent: 0 },

    // Non-Current Assets Header
    { code: 'NON_CURRENT_ASSETS_HDR', label: 'Non-Current Assets:', type: FSLineItemType.HEADER, sortOrder: 7, indent: 0, bold: true },

    // Non-Current Asset Details
    { code: 'PPE_NET', label: 'Property, plant and equipment, net', type: FSLineItemType.DETAIL, sortOrder: 8, indent: 1 },
    { code: 'INTANGIBLE_NET', label: 'Intangible assets, net', type: FSLineItemType.DETAIL, sortOrder: 9, indent: 1 },
    { code: 'INVEST_ASSOCIATE', label: 'Investment in Associate', type: FSLineItemType.DETAIL, sortOrder: 10, indent: 1 },
    { code: 'DEFERRED_TAX_ASSET', label: 'Deferred tax assets', type: FSLineItemType.DETAIL, sortOrder: 11, indent: 1 },

    // Total Non-Current Assets
    { code: 'TOTAL_NON_CURRENT_ASSETS', label: 'Total Non-Current Assets', type: FSLineItemType.SUBTOTAL, sortOrder: 12, indent: 0, bold: true },

    // TOTAL ASSETS
    { code: 'TOTAL_ASSETS', label: 'TOTAL ASSETS', type: FSLineItemType.TOTAL, sortOrder: 13, indent: 0, bold: true, topBorder: 'thin', bottomBorder: 'double' },
  ];

  for (const item of assetLineItems) {
    await prisma.fSLineItem.create({
      data: {
        sectionId: assetsSection.id,
        lineItemType: item.type,
        code: item.code,
        label: item.label,
        sortOrder: item.sortOrder,
        indentLevel: item.indent,
        isBold: item.bold || false,
        topBorder: item.topBorder || null,
        bottomBorder: item.bottomBorder || null,
      },
    });
  }
  console.log(`  Added ${assetLineItems.length} line items to ASSETS section`);

  // ============================================================================
  // SECTION 2: LIABILITIES
  // ============================================================================
  const liabilitiesSection = await prisma.fSTemplateSection.create({
    data: {
      templateId: template.id,
      name: 'LIABILITIES AND STOCKHOLDERS\' EQUITY',
      code: 'LIAB_EQUITY',
      sortOrder: 2,
      level: 0,
      showSectionHeader: true,
      headerBold: true,
    },
  });
  console.log(`Created section: ${liabilitiesSection.name}`);

  const liabilityLineItems = [
    // Current Liabilities Header
    { code: 'CURRENT_LIAB_HDR', label: 'Current Liabilities:', type: FSLineItemType.HEADER, sortOrder: 1, indent: 0, bold: true },

    // Current Liability Details
    { code: 'SHORT_TERM_DEBT', label: 'Short-term debt', type: FSLineItemType.DETAIL, sortOrder: 2, indent: 1 },
    { code: 'AP_ACCRUED_LIAB', label: 'Accounts payable and accrued liabilities', type: FSLineItemType.DETAIL, sortOrder: 3, indent: 1 },

    // Total Current Liabilities
    { code: 'TOTAL_CURRENT_LIAB', label: 'Total Current Liabilities', type: FSLineItemType.SUBTOTAL, sortOrder: 4, indent: 0, bold: true },

    // Total Liabilities
    { code: 'TOTAL_LIABILITIES', label: 'Total Liabilities', type: FSLineItemType.SUBTOTAL, sortOrder: 5, indent: 0, bold: true, topBorder: 'thin' },

    // Blank line
    { code: 'BLANK_2', label: '', type: FSLineItemType.BLANK, sortOrder: 6, indent: 0 },

    // Stockholders' Equity Header
    { code: 'EQUITY_HDR', label: 'Stockholders\' Equity:', type: FSLineItemType.HEADER, sortOrder: 7, indent: 0, bold: true },

    // Equity Details
    { code: 'COMMON_STOCK', label: 'Common stock, at par value ($0.000001 per share)', type: FSLineItemType.DETAIL, sortOrder: 8, indent: 1 },
    { code: 'SHARE_PREMIUM', label: 'Share premium (Additional paid-in capital)', type: FSLineItemType.DETAIL, sortOrder: 9, indent: 1 },
    { code: 'SAFES_SUBORDINATED', label: 'Post-money SAFEs (subordinated)', type: FSLineItemType.DETAIL, sortOrder: 10, indent: 1 },
    { code: 'ACCUMULATED_DEFICIT', label: 'Accumulated deficit', type: FSLineItemType.DETAIL, sortOrder: 11, indent: 1 },
    { code: 'AOCI', label: 'Accumulated other comprehensive loss', type: FSLineItemType.DETAIL, sortOrder: 12, indent: 1 },

    // Total Stockholders' Equity
    { code: 'TOTAL_EQUITY', label: 'Total Stockholders\' Equity', type: FSLineItemType.SUBTOTAL, sortOrder: 13, indent: 0, bold: true, topBorder: 'thin' },

    // TOTAL LIABILITIES AND STOCKHOLDERS' EQUITY
    { code: 'TOTAL_LIAB_EQUITY', label: 'TOTAL LIABILITIES AND STOCKHOLDERS\' EQUITY', type: FSLineItemType.TOTAL, sortOrder: 14, indent: 0, bold: true, topBorder: 'thin', bottomBorder: 'double' },
  ];

  for (const item of liabilityLineItems) {
    await prisma.fSLineItem.create({
      data: {
        sectionId: liabilitiesSection.id,
        lineItemType: item.type,
        code: item.code,
        label: item.label,
        sortOrder: item.sortOrder,
        indentLevel: item.indent,
        isBold: item.bold || false,
        topBorder: item.topBorder || null,
        bottomBorder: item.bottomBorder || null,
      },
    });
  }
  console.log(`  Added ${liabilityLineItems.length} line items to LIABILITIES section`);

  // ============================================================================
  // Summary
  // ============================================================================
  console.log('\n' + '='.repeat(60));
  console.log('TEMPLATE CREATED SUCCESSFULLY');
  console.log('='.repeat(60));
  console.log(`Template ID: ${template.id}`);
  console.log(`Template Name: ${template.name}`);
  console.log(`Sections: 2`);
  console.log(`Total Line Items: ${assetLineItems.length + liabilityLineItems.length}`);
  console.log('\nNext steps:');
  console.log('1. Open the FS Designer in the frontend');
  console.log('2. Select the "XENO Consolidated Balance Sheet" template');
  console.log('3. Map accounts to each DETAIL line item');
  console.log('='.repeat(60));

  return template;
}

async function main() {
  try {
    // Check if template already exists
    const existing = await prisma.fSTemplate.findFirst({
      where: {
        name: 'XENO Consolidated Balance Sheet',
        consolidationGroupId: CONSOLIDATION_GROUP_ID,
      },
    });

    if (existing) {
      console.log('Template already exists. Deleting and recreating...');
      // Delete all related data
      const sections = await prisma.fSTemplateSection.findMany({
        where: { templateId: existing.id },
        include: { lineItems: { include: { accountMappings: true } } },
      });

      for (const section of sections) {
        for (const lineItem of section.lineItems) {
          await prisma.fSAccountMapping.deleteMany({
            where: { lineItemId: lineItem.id },
          });
        }
        await prisma.fSLineItem.deleteMany({
          where: { sectionId: section.id },
        });
      }
      await prisma.fSTemplateSection.deleteMany({
        where: { templateId: existing.id },
      });
      await prisma.fSTemplate.delete({
        where: { id: existing.id },
      });
      console.log('Existing template deleted.\n');
    }

    await createTemplate();
  } catch (error) {
    console.error('Error creating template:', error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

main();
