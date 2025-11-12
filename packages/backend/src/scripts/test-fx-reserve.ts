import prisma from '../config/database';

async function testFXReserve() {
  try {
    console.log('\n🧪 Testing FX Translation Reserve Implementation\n');

    // Get consolidation groups
    const groups = await prisma.consolidationGroup.findMany({
      select: {
        id: true,
        groupName: true,
        consolidationCurrency: true,
      },
    });

    if (groups.length === 0) {
      console.log('No consolidation groups found.');
      return;
    }

    const group = groups[0]; // Use first group
    const period = '2025'; // Test with yearly period

    console.log(`Testing with:`);
    console.log(`  Group: ${group.groupName}`);
    console.log(`  Period: ${period}`);
    console.log(`  Currency: ${group.consolidationCurrency}\n`);

    // Fetch consolidated TB
    console.log('Fetching consolidated TB...\n');

    const response = await fetch(
      `http://localhost:3001/api/companies/consolidation-groups/${group.id}/trial-balance?period=${period}`
    );

    if (!response.ok) {
      throw new Error(`Failed to fetch: ${response.statusText}`);
    }

    const data = await response.json() as any;
    const tb = data.trialBalance;

    console.log('📊 Analysis:\n');

    // Find FX Reserve account
    const fxReserve = tb.trialBalance.find(
      (entry: any) =>
        entry.accountCode === 'FXTR' ||
        entry.accountName.includes('Foreign Exchange Translation Reserve')
    );

    if (fxReserve) {
      console.log('✅ FX Translation Reserve Account Found:');
      console.log(`   Account Code: ${fxReserve.accountCode}`);
      console.log(`   Account Name: ${fxReserve.accountName}`);
      console.log(`   Account Type: ${fxReserve.accountType}`);
      console.log(`   Debit Balance: ${fxReserve.debitBalance.toFixed(2)}`);
      console.log(`   Credit Balance: ${fxReserve.creditBalance.toFixed(2)}`);
      console.log(`   Net Balance: ${fxReserve.netBalance.toFixed(2)}`);
      console.log(`   Is Eliminated: ${fxReserve.isEliminated}`);
    } else {
      console.log('⚠️  FX Translation Reserve Account NOT Found');
      console.log('   (This is OK if variance was < 0.01)');
    }

    console.log('\n📈 Summary:');
    console.log(`   Total Debits: ${tb.summary.totalDebits.toFixed(2)}`);
    console.log(`   Total Credits: ${tb.summary.totalCredits.toFixed(2)}`);
    console.log(`   Out of Balance: ${tb.summary.outOfBalance.toFixed(2)}`);
    console.log(`   Is Balanced: ${tb.summary.isBalanced ? '✅ YES' : '❌ NO'}`);

    console.log('\n✅ Validation:');
    console.log(`   Is Balanced: ${tb.validation.isBalanced ? '✅ YES' : '❌ NO'}`);
    console.log(`   Variance: ${tb.validation.variance.toFixed(2)}`);

    if (tb.validation.errors.length > 0) {
      console.log('\n⚠️  Errors:');
      tb.validation.errors.forEach((error: string) => {
        console.log(`   - ${error}`);
      });
    }

    if (tb.validation.warnings.length > 0) {
      console.log('\n⚠️  Warnings:');
      tb.validation.warnings.forEach((warning: string) => {
        console.log(`   - ${warning}`);
      });
    }

    // Check if FX Reserve balanced the TB
    console.log('\n🎯 Test Results:');

    if (tb.summary.isBalanced && tb.validation.isBalanced) {
      console.log('   ✅ SUCCESS: Trial Balance is balanced!');
      if (fxReserve && Math.abs(fxReserve.netBalance) > 0.01) {
        console.log(
          `   ✅ FX Reserve (${fxReserve.netBalance.toFixed(2)}) successfully balanced the TB`
        );
      }
    } else {
      console.log('   ❌ FAIL: Trial Balance is still out of balance');
      console.log(`      Variance: ${tb.validation.variance.toFixed(2)}`);
    }

    // List all Equity accounts
    console.log('\n📋 Equity Section Accounts:');
    const equityAccounts = tb.trialBalance.filter(
      (entry: any) => entry.accountType === 'Equity'
    );

    equityAccounts.forEach((acc: any) => {
      const balance =
        acc.netBalance >= 0
          ? `${acc.netBalance.toFixed(2)} (Dr)`
          : `${Math.abs(acc.netBalance).toFixed(2)} (Cr)`;
      const marker = acc.accountCode === 'FXTR' ? ' ← FX RESERVE' : '';
      console.log(`   ${acc.accountCode} - ${acc.accountName}: ${balance}${marker}`);
    });

    console.log('\n');
  } catch (error: any) {
    console.error('❌ Error:', error.message);
    console.error(error);
  } finally {
    await prisma.$disconnect();
  }
}

testFXReserve();
