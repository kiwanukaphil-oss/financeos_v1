import prisma from '../src/config/database';

async function main() {
  // Get all accounts to check what account types exist
  const allAccts = await prisma.consolidatedChartOfAccounts.findMany({
    orderBy: { accountCode: 'asc' }
  });

  // Get unique account types
  const types = [...new Set(allAccts.map(a => a.accountType))];
  console.log('Account types in Group COA:', types);
  console.log('Total accounts:', allAccts.length);

  // Find share capital / equity related accounts
  const equityAccts = allAccts.filter(a =>
    a.accountType.toLowerCase() === 'equity' ||
    a.accountCode.startsWith('30') ||
    a.accountName.toLowerCase().includes('share') ||
    a.accountName.toLowerCase().includes('capital') ||
    a.accountName.toLowerCase().includes('retained')
  );

  console.log('\nEquity / Share Capital accounts:');
  console.log('-'.repeat(90));
  equityAccts.forEach(a => {
    console.log(`${a.accountCode.padEnd(8)} ${a.accountName.substring(0, 35).padEnd(35)} elim: ${String(a.eliminateIntercompany).padEnd(5)} parentOnly: ${a.parentOnlyAccount}`);
  });

  // Check accounts marked for elimination
  const eliminated = allAccts.filter(a => a.eliminateIntercompany);
  console.log(`\nTotal accounts with eliminateIntercompany=true: ${eliminated.length}`);

  // Check parent-only accounts
  const parentOnly = allAccts.filter(a => a.parentOnlyAccount);
  console.log(`Total accounts with parentOnlyAccount=true: ${parentOnly.length}`);
}

main().finally(() => prisma.$disconnect());
