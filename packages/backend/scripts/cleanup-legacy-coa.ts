/**
 * Script to identify and clean up legacy accounts from Group COA
 *
 * Run with: npx ts-node scripts/cleanup-legacy-coa.ts
 *
 * Actions:
 *   --dry-run (default): Show what would be deleted
 *   --delete: Actually delete the legacy accounts
 */

import prisma from '../src/config/database';

async function main() {
  const args = process.argv.slice(2);
  const shouldDelete = args.includes('--delete');

  console.log('='.repeat(60));
  console.log('Group COA Cleanup Script');
  console.log('='.repeat(60));

  // Get all Group COA accounts
  const accounts = await prisma.consolidatedChartOfAccounts.findMany({
    orderBy: { accountCode: 'asc' }
  });

  console.log(`\nTotal accounts in Group COA: ${accounts.length}`);

  // Identify legacy (4-digit) vs current (5-digit) accounts
  const legacy = accounts.filter(a => a.accountCode.length <= 4);
  const current = accounts.filter(a => a.accountCode.length >= 5);

  console.log(`Legacy accounts (4-digit or less): ${legacy.length}`);
  console.log(`Current accounts (5-digit): ${current.length}`);

  if (legacy.length === 0) {
    console.log('\n✅ No legacy accounts found. Nothing to clean up.');
    return;
  }

  console.log('\n📋 Legacy accounts to remove:');
  console.log('-'.repeat(60));

  // Group by account type
  const byType = legacy.reduce((acc, a) => {
    const type = a.accountType || 'Unknown';
    if (!acc[type]) acc[type] = [];
    acc[type].push(a);
    return acc;
  }, {} as Record<string, typeof legacy>);

  for (const [type, accts] of Object.entries(byType)) {
    console.log(`\n${type}:`);
    accts.forEach(a => {
      console.log(`  ${a.accountCode.padEnd(6)} ${a.accountName}`);
    });
  }

  if (shouldDelete) {
    console.log('\n⚠️  DELETING legacy accounts...');

    // First check if any are mapped to line items
    const mappedAccounts = await prisma.fSAccountMapping.findMany({
      where: {
        consolidatedAccountId: {
          in: legacy.map(a => a.id)
        }
      },
      include: {
        lineItem: true
      }
    });

    if (mappedAccounts.length > 0) {
      console.log(`\n⚠️  Warning: ${mappedAccounts.length} legacy accounts are mapped to line items:`);
      mappedAccounts.forEach(m => {
        const acct = legacy.find(a => a.id === m.consolidatedAccountId);
        console.log(`  ${acct?.accountCode} -> ${m.lineItem?.label}`);
      });

      console.log('\n🗑️  Deleting these mappings first...');
      await prisma.fSAccountMapping.deleteMany({
        where: {
          consolidatedAccountId: {
            in: legacy.map(a => a.id)
          }
        }
      });
      console.log('  Mappings deleted.');
    }

    // Delete the legacy accounts
    const deleteResult = await prisma.consolidatedChartOfAccounts.deleteMany({
      where: {
        id: {
          in: legacy.map(a => a.id)
        }
      }
    });

    console.log(`\n✅ Deleted ${deleteResult.count} legacy accounts.`);
  } else {
    console.log('\n📝 This is a DRY RUN. No accounts were deleted.');
    console.log('   Run with --delete to actually remove these accounts.');
  }

  console.log('\n' + '='.repeat(60));
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
