import prisma from '../config/database';
import * as readline from 'readline';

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

async function traceConsolidationRates() {
  try {
    console.log('\n🔍 Trace Exchange Rates Used in Consolidation\n');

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

    console.log('Available Consolidation Groups:');
    groups.forEach((g, idx) => {
      console.log(`  ${idx + 1}. ${g.groupName} (${g.consolidationCurrency})`);
    });

    const groupChoice = await askQuestion(
      `\nSelect group (1-${groups.length}): `
    );
    const groupIndex = parseInt(groupChoice) - 1;

    if (groupIndex < 0 || groupIndex >= groups.length) {
      console.log('Invalid selection.');
      return;
    }

    const selectedGroup = groups[groupIndex];

    // Ask for period
    const period = await askQuestion('\nEnter period (e.g., 2025-01): ');

    console.log(
      `\n📊 Analyzing ${selectedGroup.groupName} for period ${period}...\n`
    );

    // Parse period to dates
    const [year, month] = period.split('-').map((n) => parseInt(n));
    const startDate = new Date(Date.UTC(year, month - 1, 1));
    const endDate = new Date(Date.UTC(year, month, 0, 23, 59, 59));

    console.log(`Date range: ${startDate.toISOString()} to ${endDate.toISOString()}\n`);

    // Get member companies
    const members = await prisma.consolidationGroupMember.findMany({
      where: {
        consolidationGroupId: selectedGroup.id,
        memberStatus: 'active',
      },
      include: {
        company: {
          select: {
            id: true,
            name: true,
            functionalCurrency: true,
          },
        },
      },
    });

    const group = await prisma.consolidationGroup.findUnique({
      where: { id: selectedGroup.id },
      include: {
        parentCompany: {
          select: {
            id: true,
            name: true,
            functionalCurrency: true,
          },
        },
      },
    });

    const allCompanies = [
      group?.parentCompany,
      ...members.map((m) => m.company),
    ].filter((c) => c !== null);

    console.log('Companies in consolidation:');
    allCompanies.forEach((c) => {
      console.log(`  - ${c?.name} (${c?.functionalCurrency})`);
    });

    // Get exchange rates for this period
    console.log(`\n📈 Exchange Rates Available for ${period}:\n`);

    const rates = await prisma.globalExchangeRate.findMany({
      where: {
        period: period,
        isActive: true,
      },
      orderBy: [{ rateType: 'asc' }, { fromCurrency: 'asc' }],
    });

    if (rates.length === 0) {
      console.log(`  ⚠️  No exchange rates found for period ${period}`);
    } else {
      rates.forEach((rate) => {
        console.log(
          `  ${rate.fromCurrency} → ${rate.toCurrency}: ${Number(rate.exchangeRate).toFixed(6)} (${rate.rateType})`
        );
      });
    }

    // For each company, show sample transactions and what rate would be applied
    console.log(`\n🔄 Rate Application Analysis:\n`);

    for (const company of allCompanies) {
      if (company?.functionalCurrency === selectedGroup.consolidationCurrency) {
        console.log(
          `\n${company.name}: Same currency as consolidation (${company.functionalCurrency})`
        );
        console.log(`  ✓ No conversion needed (rate = 1.0)`);
        continue;
      }

      console.log(`\n${company?.name} (${company?.functionalCurrency} → ${selectedGroup.consolidationCurrency}):`);

      // Check for closing rate
      const closingRate = rates.find(
        (r) =>
          r.rateType === 'closing' &&
          ((r.fromCurrency === company?.functionalCurrency &&
            r.toCurrency === selectedGroup.consolidationCurrency) ||
            (r.fromCurrency === selectedGroup.consolidationCurrency &&
              r.toCurrency === company?.functionalCurrency))
      );

      // Check for average rate
      const averageRate = rates.find(
        (r) =>
          r.rateType === 'average' &&
          ((r.fromCurrency === company?.functionalCurrency &&
            r.toCurrency === selectedGroup.consolidationCurrency) ||
            (r.fromCurrency === selectedGroup.consolidationCurrency &&
              r.toCurrency === company?.functionalCurrency))
      );

      if (closingRate) {
        const effectiveClosing =
          closingRate.fromCurrency === company?.functionalCurrency
            ? Number(closingRate.exchangeRate)
            : 1 / Number(closingRate.exchangeRate);
        console.log(
          `  ✓ Closing Rate (for BS accounts): ${effectiveClosing.toFixed(6)}`
        );
      } else {
        console.log(
          `  ⚠️  Closing Rate: MISSING - will default to 1.0`
        );
      }

      if (averageRate) {
        const effectiveAverage =
          averageRate.fromCurrency === company?.functionalCurrency
            ? Number(averageRate.exchangeRate)
            : 1 / Number(averageRate.exchangeRate);
        console.log(
          `  ✓ Average Rate (for P&L accounts): ${effectiveAverage.toFixed(6)}`
        );
      } else {
        console.log(
          `  ⚠️  Average Rate: MISSING - will default to 1.0`
        );
      }

      // Sample accounts
      const sampleAccounts = await prisma.account.findMany({
        where: {
          companyId: company?.id,
          isActive: true,
        },
        select: {
          accountCode: true,
          accountName: true,
          accountType: true,
        },
        take: 3,
      });

      if (sampleAccounts.length > 0) {
        console.log(`\n  Sample accounts and which rate would apply:`);
        sampleAccounts.forEach((acc) => {
          const accType = (acc.accountType || '').toLowerCase();
          const isBalanceSheet =
            accType.includes('asset') ||
            accType.includes('liabilit') ||
            accType.includes('equity');
          const rateName = isBalanceSheet ? 'closing' : 'average';
          const rateValue = isBalanceSheet
            ? closingRate
              ? (closingRate.fromCurrency === company?.functionalCurrency
                  ? Number(closingRate.exchangeRate)
                  : 1 / Number(closingRate.exchangeRate)
                ).toFixed(6)
              : '1.0 (MISSING)'
            : averageRate
            ? (averageRate.fromCurrency === company?.functionalCurrency
                ? Number(averageRate.exchangeRate)
                : 1 / Number(averageRate.exchangeRate)
              ).toFixed(6)
            : '1.0 (MISSING)';

          console.log(
            `    ${acc.accountCode} ${acc.accountName} [${acc.accountType}] → ${rateName} rate: ${rateValue}`
          );
        });
      }
    }

    console.log('\n');
  } catch (error: any) {
    console.error('❌ Error:', error.message);
    console.error(error);
  } finally {
    await prisma.$disconnect();
  }
}

traceConsolidationRates();
