import prisma from '../config/database';

async function diagnoseTBIssues() {
  try {
    console.log('\n🔍 Diagnosing Consolidated TB Issues\n');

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

    const group = groups[0];
    const period = '2025';

    console.log(`Testing with:`);
    console.log(`  Group: ${group.groupName}`);
    console.log(`  Period: ${period}\n`);

    // Check for intercompany accounts
    console.log('1️⃣ Checking for Intercompany Accounts:\n');

    const intercompanyAccounts = await prisma.account.findMany({
      where: {
        isIntercompany: true,
        isActive: true,
      },
      select: {
        accountCode: true,
        accountName: true,
        companyId: true,
        intercompanyType: true,
        intercompanyCounterparty: true,
        company: {
          select: {
            name: true,
          },
        },
      },
    });

    if (intercompanyAccounts.length > 0) {
      console.log(`   Found ${intercompanyAccounts.length} intercompany accounts:`);
      intercompanyAccounts.forEach((acc) => {
        console.log(
          `   - ${acc.accountCode} ${acc.accountName} (${acc.company.name}) [${acc.intercompanyType}]`
        );
      });
    } else {
      console.log('   ⚠️  NO INTERCOMPANY ACCOUNTS FOUND');
      console.log(
        '   → This explains why eliminations count is 0!'
      );
      console.log(
        '   → Users need to mark accounts as intercompany in Chart of Accounts'
      );
    }

    // Fetch consolidated TB from API
    console.log('\n2️⃣ Fetching Consolidated TB from API:\n');

    const response = await fetch(
      `http://localhost:3001/api/companies/consolidation-groups/${group.id}/trial-balance?period=${period}`
    );

    if (!response.ok) {
      throw new Error(`Failed to fetch: ${response.statusText}`);
    }

    const data: any = await response.json();
    const tb = data.trialBalance;

    console.log('   Summary from API:');
    console.log(`     Total Debits: ${tb.summary.totalDebits.toFixed(2)}`);
    console.log(`     Total Credits: ${tb.summary.totalCredits.toFixed(2)}`);
    console.log(`     Total Accounts: ${tb.summary.totalAccounts}`);
    console.log(`     Eliminated Accounts: ${tb.summary.eliminatedAccounts}`);
    console.log(`     Zero Balance Accounts: ${tb.summary.zeroBalanceAccounts}`);

    // Calculate actual totals from trialBalance array
    console.log('\n3️⃣ Calculating Totals from Trial Balance Entries:\n');

    const calculatedDebits = tb.trialBalance.reduce(
      (sum: number, entry: any) => sum + entry.debitBalance,
      0
    );
    const calculatedCredits = tb.trialBalance.reduce(
      (sum: number, entry: any) => sum + entry.creditBalance,
      0
    );

    console.log(`   Calculated from entries:`);
    console.log(`     Total Debits: ${calculatedDebits.toFixed(2)}`);
    console.log(`     Total Credits: ${calculatedCredits.toFixed(2)}`);

    // Compare
    console.log('\n4️⃣ Comparison:\n');

    const debitMatch = Math.abs(tb.summary.totalDebits - calculatedDebits) < 0.01;
    const creditMatch = Math.abs(tb.summary.totalCredits - calculatedCredits) < 0.01;

    if (debitMatch && creditMatch) {
      console.log('   ✅ Summary totals MATCH calculated totals!');
      console.log('   → The backend is calculating correctly');
      console.log('   → Issue must be in frontend filtering vs display');
    } else {
      console.log('   ❌ Summary totals DO NOT MATCH calculated totals!');
      console.log(`   → Debit variance: ${(tb.summary.totalDebits - calculatedDebits).toFixed(2)}`);
      console.log(`   → Credit variance: ${(tb.summary.totalCredits - calculatedCredits).toFixed(2)}`);
    }

    // Check eliminated accounts
    console.log('\n5️⃣ Checking Eliminated Accounts in TB:\n');

    const eliminatedEntries = tb.trialBalance.filter(
      (entry: any) => entry.isEliminated
    );

    console.log(`   Eliminated entries in TB: ${eliminatedEntries.length}`);
    console.log(`   Summary says eliminated: ${tb.summary.eliminatedAccounts}`);

    if (eliminatedEntries.length === tb.summary.eliminatedAccounts) {
      console.log('   ✅ Elimination count matches!');
    } else {
      console.log('   ❌ Elimination count mismatch!');
    }

    if (eliminatedEntries.length > 0) {
      console.log('\n   Eliminated accounts:');
      eliminatedEntries.forEach((entry: any) => {
        console.log(
          `   - ${entry.accountCode} ${entry.accountName} (${entry.eliminationReason})`
        );
      });
    } else {
      console.log('   ⚠️  No eliminated entries in TB');
    }

    // Filter simulation
    console.log('\n6️⃣ Frontend Filter Simulation:\n');

    // Simulate hideZeroBalance filter (default: true)
    const nonZeroAccounts = tb.trialBalance.filter(
      (entry: any) =>
        entry.isEliminated ||
        Math.abs(entry.debitBalance) > 0.01 ||
        Math.abs(entry.creditBalance) > 0.01 ||
        Math.abs(entry.netBalance) > 0.01
    );

    console.log(`   Total accounts in TB: ${tb.trialBalance.length}`);
    console.log(`   After hiding zero balance: ${nonZeroAccounts.length}`);

    const filteredDebits = nonZeroAccounts.reduce(
      (sum: number, entry: any) => sum + entry.debitBalance,
      0
    );
    const filteredCredits = nonZeroAccounts.reduce(
      (sum: number, entry: any) => sum + entry.creditBalance,
      0
    );

    console.log(`\n   Filtered totals (visible in UI):`);
    console.log(`     Debits: ${filteredDebits.toFixed(2)}`);
    console.log(`     Credits: ${filteredCredits.toFixed(2)}`);

    console.log(`\n   Summary totals (shown in overview):`);
    console.log(`     Debits: ${tb.summary.totalDebits.toFixed(2)}`);
    console.log(`     Credits: ${tb.summary.totalCredits.toFixed(2)}`);

    const debitDiff = Math.abs(filteredDebits - tb.summary.totalDebits);
    const creditDiff = Math.abs(filteredCredits - tb.summary.totalCredits);

    if (debitDiff > 0.01 || creditDiff > 0.01) {
      console.log('\n   ⚠️  MISMATCH DETECTED!');
      console.log(`     Debit difference: ${debitDiff.toFixed(2)}`);
      console.log(`     Credit difference: ${creditDiff.toFixed(2)}`);
      console.log('   → This is the "overview numbers mismatch" issue!');
      console.log('   → Frontend shows filtered accounts but grand total shows all accounts');
    } else {
      console.log('\n   ✅ Totals match (no zero balance accounts to hide)');
    }

    console.log('\n✅ Diagnosis Complete\n');
    console.log('📋 Summary of Findings:\n');
    console.log(`1. Intercompany accounts marked: ${intercompanyAccounts.length}`);
    console.log(`2. Eliminated accounts in TB: ${eliminatedEntries.length}`);
    console.log(`3. Backend calculation: ${debitMatch && creditMatch ? 'CORRECT' : 'INCORRECT'}`);
    console.log(`4. Frontend filter mismatch: ${debitDiff > 0.01 || creditDiff > 0.01 ? 'YES' : 'NO'}`);

    console.log('\n');
  } catch (error: any) {
    console.error('❌ Error:', error.message);
    console.error(error);
  } finally {
    await prisma.$disconnect();
  }
}

diagnoseTBIssues();
