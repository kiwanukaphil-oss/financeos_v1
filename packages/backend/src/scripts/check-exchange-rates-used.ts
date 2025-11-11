import prisma from '../config/database';

async function checkExchangeRatesUsed() {
  try {
    console.log('\n🔍 Checking Exchange Rates Used in Consolidation\n');

    // Get all consolidation groups
    const groups = await prisma.consolidationGroup.findMany({
      select: {
        id: true,
        groupName: true,
        consolidationCurrency: true,
        parentCompanyId: true,
      },
    });

    if (groups.length === 0) {
      console.log('No consolidation groups found.');
      return;
    }

    for (const group of groups) {
      console.log(`\n📊 Group: ${group.groupName}`);
      console.log(`   Consolidation Currency: ${group.consolidationCurrency}`);

      // Get member companies
      const members = await prisma.consolidationGroupMember.findMany({
        where: {
          consolidationGroupId: group.id,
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

      // Get parent company
      const parentCompany = await prisma.company.findUnique({
        where: { id: group.parentCompanyId },
        select: {
          id: true,
          name: true,
          functionalCurrency: true,
        },
      });

      // All companies in group
      const allCompanies = [
        parentCompany,
        ...members.map((m) => m.company),
      ].filter((c) => c !== null);

      console.log(`\n   Companies in group:`);
      allCompanies.forEach((c) => {
        const isParent = c?.id === group.parentCompanyId;
        console.log(
          `     - ${c?.name} (${c?.functionalCurrency})${isParent ? ' [PARENT]' : ''}`
        );
      });

      // Get available exchange rates
      console.log(`\n   📈 Available Exchange Rates:\n`);

      const rates = await prisma.globalExchangeRate.findMany({
        where: {
          isActive: true,
        },
        orderBy: [
          { period: 'desc' },
          { rateType: 'asc' },
          { fromCurrency: 'asc' },
        ],
      });

      if (rates.length === 0) {
        console.log('     ⚠️  No exchange rates found in the system!');
        continue;
      }

      // Group rates by period
      const ratesByPeriod: Record<string, any[]> = {};
      rates.forEach((rate) => {
        if (!ratesByPeriod[rate.period]) {
          ratesByPeriod[rate.period] = [];
        }
        ratesByPeriod[rate.period].push(rate);
      });

      // Show rates for each period
      const periods = Object.keys(ratesByPeriod).sort().reverse().slice(0, 3); // Show last 3 periods

      for (const period of periods) {
        console.log(`\n   Period: ${period}`);
        const periodRates = ratesByPeriod[period];

        // Filter rates relevant to this group
        const relevantRates = periodRates.filter(
          (r) =>
            r.toCurrency === group.consolidationCurrency ||
            r.fromCurrency === group.consolidationCurrency
        );

        if (relevantRates.length === 0) {
          console.log(
            `     ⚠️  No rates found involving ${group.consolidationCurrency}`
          );
        } else {
          relevantRates.forEach((rate) => {
            const direction =
              rate.toCurrency === group.consolidationCurrency
                ? `${rate.fromCurrency} → ${rate.toCurrency}`
                : `${rate.fromCurrency} → ${rate.toCurrency}`;
            console.log(
              `     ${direction}: ${Number(rate.exchangeRate).toFixed(6)} (${rate.rateType})`
            );
          });
        }
      }

      // Check which rates would be used for consolidation
      console.log(`\n   🔄 Rates that would be used for consolidation:\n`);

      for (const company of allCompanies) {
        if (company?.functionalCurrency === group.consolidationCurrency) {
          console.log(
            `     ${company.name}: No conversion needed (same currency)`
          );
          continue;
        }

        const latestPeriod = periods[0]; // Most recent period
        const closingRate = rates.find(
          (r) =>
            r.period === latestPeriod &&
            r.rateType === 'closing' &&
            ((r.fromCurrency === company?.functionalCurrency &&
              r.toCurrency === group.consolidationCurrency) ||
              (r.fromCurrency === group.consolidationCurrency &&
                r.toCurrency === company?.functionalCurrency))
        );

        const averageRate = rates.find(
          (r) =>
            r.period === latestPeriod &&
            r.rateType === 'average' &&
            ((r.fromCurrency === company?.functionalCurrency &&
              r.toCurrency === group.consolidationCurrency) ||
              (r.fromCurrency === group.consolidationCurrency &&
                r.toCurrency === company?.functionalCurrency))
        );

        console.log(`     ${company?.name} (${company?.functionalCurrency} → ${group.consolidationCurrency}):`);

        if (closingRate) {
          const effectiveRate =
            closingRate.fromCurrency === company?.functionalCurrency
              ? Number(closingRate.exchangeRate)
              : 1 / Number(closingRate.exchangeRate);
          console.log(
            `       - Closing (BS accounts): ${effectiveRate.toFixed(6)}`
          );
        } else {
          console.log(`       - Closing (BS accounts): ⚠️  MISSING - will use 1.0`);
        }

        if (averageRate) {
          const effectiveRate =
            averageRate.fromCurrency === company?.functionalCurrency
              ? Number(averageRate.exchangeRate)
              : 1 / Number(averageRate.exchangeRate);
          console.log(
            `       - Average (P&L accounts): ${effectiveRate.toFixed(6)}`
          );
        } else {
          console.log(`       - Average (P&L accounts): ⚠️  MISSING - will use 1.0`);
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

checkExchangeRatesUsed();
