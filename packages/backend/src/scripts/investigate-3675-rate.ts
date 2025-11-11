import prisma from '../config/database';

async function investigate3675Rate() {
  try {
    console.log('\n🔍 Investigating Rate 3675 Used in Consolidation\n');

    // First, let's check if this rate exists in the database
    console.log('1️⃣ Searching for rate 3675 in the system...\n');

    const rate3675 = await prisma.globalExchangeRate.findMany({
      where: {
        OR: [
          { exchangeRate: { equals: 3675 } },
          { exchangeRate: { gte: 3674, lte: 3676 } },
        ],
      },
    });

    if (rate3675.length > 0) {
      console.log('   Found matching rates:');
      rate3675.forEach((r) => {
        console.log(
          `   - ${r.fromCurrency} → ${r.toCurrency}: ${Number(r.exchangeRate)} (${r.rateType}, period: ${r.period}, active: ${r.isActive})`
        );
      });
    } else {
      console.log('   ⚠️  No rate of 3675 found in database');
    }

    // Check all USD-UGX rates for the year 2025
    console.log('\n2️⃣ All USD-UGX rates for 2025:\n');

    const allRates2025 = await prisma.globalExchangeRate.findMany({
      where: {
        period: { startsWith: '2025' },
        OR: [
          { fromCurrency: 'USD', toCurrency: 'UGX' },
          { fromCurrency: 'UGX', toCurrency: 'USD' },
        ],
      },
      orderBy: [{ period: 'asc' }, { rateType: 'asc' }],
    });

    if (allRates2025.length === 0) {
      console.log('   ⚠️  No USD-UGX rates found for 2025!');
    } else {
      allRates2025.forEach((r) => {
        const rate = Number(r.exchangeRate);
        console.log(
          `   ${r.period}: ${r.fromCurrency} → ${r.toCurrency} = ${rate.toFixed(2)} (${r.rateType}) [${r.isActive ? 'active' : 'inactive'}]`
        );
      });
    }

    // Check what "year as at 30-Sep-2025" means for period selection
    console.log('\n3️⃣ Understanding "Year as at 30-Sep-2025" consolidation:\n');

    console.log('   For a consolidation run "as at 30-Sep-2025":');
    console.log('   - Period would be: "2025" (yearly)');
    console.log('   - Date range: 2025-01-01 to 2025-09-30');
    console.log('   - The system looks for rates with period = "2025" OR starts with "2025"');

    // Check if there's a "2025" yearly rate
    const yearlyRate = await prisma.globalExchangeRate.findMany({
      where: {
        period: '2025',
        OR: [
          { fromCurrency: 'USD', toCurrency: 'UGX' },
          { fromCurrency: 'UGX', toCurrency: 'USD' },
        ],
      },
    });

    console.log('\n4️⃣ Checking for yearly rate (period = "2025"):\n');

    if (yearlyRate.length > 0) {
      console.log('   ✓ Found yearly rates:');
      yearlyRate.forEach((r) => {
        const rate = Number(r.exchangeRate);
        console.log(
          `   - ${r.fromCurrency} → ${r.toCurrency}: ${rate.toFixed(2)} (${r.rateType}) [${r.isActive ? 'active' : 'inactive'}]`
        );
        if (Math.abs(rate - 3675) < 1 || Math.abs(1 / rate - 3675) < 1) {
          console.log(`     ⚠️  THIS IS THE 3675 RATE!`);
        }
      });
    } else {
      console.log('   ⚠️  No yearly rates found for period "2025"');
    }

    // Check the consolidation service logic
    console.log('\n5️⃣ Understanding Rate Selection Logic:\n');

    console.log('   The ConsolidatedTrialBalanceService.translateBalance() method:');
    console.log('   - Takes the "period" parameter (e.g., "2025", "2025-01", "2025-Q1")');
    console.log('   - Looks for rates with EXACT period match OR startsWith pattern');
    console.log('   - Prioritizes: closing rate for BS accounts, average rate for P&L');
    console.log('   - If direction is reversed, inverts the rate (1/rate)');

    // Check the buildPeriodFilter logic
    console.log('\n6️⃣ Period Filter Behavior:\n');

    console.log('   When period = "2025" (yearly):');
    console.log('     → Filter: { period: { startsWith: "2025" } }');
    console.log('     → This would match: "2025", "2025-01", "2025-02", ... "2025-12"');
    console.log('');
    console.log('   When period = "2025-09" (monthly):');
    console.log('     → Filter: { period: "2025-09" }');
    console.log('     → This would match only: "2025-09"');

    // Get the actual rate that would be used
    console.log('\n7️⃣ Simulating Rate Selection for "2025":\n');

    // Simulate what getExchangeRates would return
    const simulatedRates = await prisma.globalExchangeRate.findMany({
      where: {
        period: { startsWith: '2025' },
        isActive: true,
        OR: [
          { fromCurrency: 'USD', toCurrency: 'UGX' },
          { fromCurrency: 'UGX', toCurrency: 'USD' },
        ],
      },
      orderBy: [{ period: 'asc' }, { rateType: 'asc' }],
    });

    console.log(`   Found ${simulatedRates.length} active rates for period "2025":`);

    // Group by rate type
    const closingRates = simulatedRates.filter((r) => r.rateType === 'closing');
    const averageRates = simulatedRates.filter((r) => r.rateType === 'average');

    console.log(`\n   Closing Rates (${closingRates.length}):`);
    closingRates.forEach((r) => {
      const rate = Number(r.exchangeRate);
      console.log(
        `     ${r.period}: ${r.fromCurrency} → ${r.toCurrency} = ${rate.toFixed(2)}`
      );
    });

    console.log(`\n   Average Rates (${averageRates.length}):`);
    averageRates.forEach((r) => {
      const rate = Number(r.exchangeRate);
      console.log(
        `     ${r.period}: ${r.fromCurrency} → ${r.toCurrency} = ${rate.toFixed(2)}`
      );
    });

    // The translateBalance function would use .find() which returns THE FIRST MATCH
    console.log('\n8️⃣ CRITICAL FINDING:\n');

    const firstClosing = closingRates[0];
    const firstAverage = averageRates[0];

    if (firstClosing) {
      const rate = Number(firstClosing.exchangeRate);
      const inverted = 1 / rate;
      console.log(
        `   First closing rate found: ${firstClosing.period} ${firstClosing.fromCurrency}→${firstClosing.toCurrency} = ${rate.toFixed(6)}`
      );
      console.log(`   If inverted: ${inverted.toFixed(6)}`);
      console.log(
        `   → This rate would be used for Balance Sheet accounts`
      );
    }

    if (firstAverage) {
      const rate = Number(firstAverage.exchangeRate);
      const inverted = 1 / rate;
      console.log(
        `\n   First average rate found: ${firstAverage.period} ${firstAverage.fromCurrency}→${firstAverage.toCurrency} = ${rate.toFixed(6)}`
      );
      console.log(`   If inverted: ${inverted.toFixed(6)}`);
      console.log(`   → This rate would be used for P&L accounts`);
    }

    // Check for the problematic rate
    console.log('\n9️⃣ Checking if 3675 appears anywhere:\n');

    const allRatesInSystem = await prisma.globalExchangeRate.findMany({
      where: {
        OR: [
          { fromCurrency: 'USD', toCurrency: 'UGX' },
          { fromCurrency: 'UGX', toCurrency: 'USD' },
        ],
      },
      orderBy: { period: 'asc' },
    });

    let found3675 = false;
    allRatesInSystem.forEach((r) => {
      const rate = Number(r.exchangeRate);
      const inverted = 1 / rate;
      if (
        Math.abs(rate - 3675) < 10 ||
        Math.abs(inverted - 3675) < 10 ||
        Math.abs(rate - 0.000272) < 0.00001
      ) {
        // 1/3675 = 0.000272
        found3675 = true;
        console.log(`   ⚠️  FOUND IT!`);
        console.log(
          `   Period: ${r.period}, ${r.fromCurrency}→${r.toCurrency} = ${rate.toFixed(6)} (${r.rateType})`
        );
        console.log(`   Inverted: ${inverted.toFixed(6)}`);
        console.log(`   Active: ${r.isActive}`);
      }
    });

    if (!found3675) {
      console.log('   ⚠️  Rate 3675 not found in any form');
      console.log(
        '   → The rate might be calculated or coming from a different source'
      );
    }

    console.log('\n');
  } catch (error: any) {
    console.error('❌ Error:', error.message);
    console.error(error);
  } finally {
    await prisma.$disconnect();
  }
}

investigate3675Rate();
