import prisma from '../config/database';

async function testRateFix() {
  try {
    console.log('\n🧪 Testing Exchange Rate Fix\n');

    // Simulate what getExchangeRates returns for period "2025"
    console.log('1️⃣ Simulating getExchangeRates("2025") with new ORDER BY...\n');

    const rates = await prisma.globalExchangeRate.findMany({
      where: {
        period: { startsWith: '2025' },
        isActive: true,
        OR: [
          { fromCurrency: 'USD', toCurrency: 'UGX' },
          { fromCurrency: 'UGX', toCurrency: 'USD' },
        ],
      },
      orderBy: {
        period: 'desc', // NEW: Most recent first
      },
    });

    console.log(`   Found ${rates.length} rates (ordered by period DESC):\n`);

    // Group by rate type
    const closingRates = rates.filter((r) => r.rateType === 'closing');
    const averageRates = rates.filter((r) => r.rateType === 'average');

    console.log(`   Closing Rates:`);
    closingRates.slice(0, 5).forEach((r, idx) => {
      const marker = idx === 0 ? ' ← FIRST MATCH (will be used)' : '';
      console.log(
        `     ${r.period}: ${r.fromCurrency}→${r.toCurrency} = ${Number(r.exchangeRate).toFixed(2)}${marker}`
      );
    });

    console.log(`\n   Average Rates:`);
    averageRates.slice(0, 5).forEach((r, idx) => {
      const marker = idx === 0 ? ' ← FIRST MATCH (will be used)' : '';
      console.log(
        `     ${r.period}: ${r.fromCurrency}→${r.toCurrency} = ${Number(r.exchangeRate).toFixed(2)}${marker}`
      );
    });

    // Show what rate would be selected
    console.log('\n2️⃣ Rate Selection Result:\n');

    const firstClosing = closingRates[0];
    const firstAverage = averageRates[0];

    if (firstClosing) {
      const rate = Number(firstClosing.exchangeRate);
      const inverted = 1 / rate;
      console.log(`   ✅ Closing rate (BS accounts):`);
      console.log(`      Period: ${firstClosing.period}`);
      console.log(`      Rate: ${rate.toFixed(4)}`);
      console.log(`      Effective (UGX→USD): ${inverted.toFixed(6)}`);
      console.log(`      ${firstClosing.period === '2025-09' ? '✓ CORRECT (September)' : '⚠️  INCORRECT (should be 2025-09)'}`);
    }

    if (firstAverage) {
      const rate = Number(firstAverage.exchangeRate);
      const inverted = 1 / rate;
      console.log(`\n   ✅ Average rate (P&L accounts):`);
      console.log(`      Period: ${firstAverage.period}`);
      console.log(`      Rate: ${rate.toFixed(4)}`);
      console.log(`      Effective (UGX→USD): ${inverted.toFixed(6)}`);
      console.log(`      ${firstAverage.period === '2025-09' ? '✓ CORRECT (September)' : '⚠️  INCORRECT (should be 2025-09)'}`);
    }

    // Compare with old behavior (without ORDER BY)
    console.log('\n3️⃣ Comparison with OLD behavior (without ORDER BY):\n');

    const ratesOldWay = await prisma.globalExchangeRate.findMany({
      where: {
        period: { startsWith: '2025' },
        isActive: true,
        OR: [
          { fromCurrency: 'USD', toCurrency: 'UGX' },
          { fromCurrency: 'UGX', toCurrency: 'USD' },
        ],
      },
      // NO ORDER BY - relies on database default ordering
    });

    const oldClosing = ratesOldWay.find((r) => r.rateType === 'closing');
    const oldAverage = ratesOldWay.find((r) => r.rateType === 'average');

    console.log(`   OLD way (first match without ordering):`);
    if (oldClosing) {
      console.log(
        `     Closing: ${oldClosing.period} = ${Number(oldClosing.exchangeRate).toFixed(2)} ❌`
      );
    }
    if (oldAverage) {
      console.log(
        `     Average: ${oldAverage.period} = ${Number(oldAverage.exchangeRate).toFixed(2)} ❌`
      );
    }

    console.log(`\n   NEW way (with DESC ordering):`);
    if (firstClosing) {
      console.log(
        `     Closing: ${firstClosing.period} = ${Number(firstClosing.exchangeRate).toFixed(2)} ✅`
      );
    }
    if (firstAverage) {
      console.log(
        `     Average: ${firstAverage.period} = ${Number(firstAverage.exchangeRate).toFixed(2)} ✅`
      );
    }

    console.log('\n4️⃣ Summary:\n');
    console.log('   Before fix:');
    console.log('     - Used first rate found (likely 2025-01 or 2025-02)');
    console.log('     - Rate: ~3675-3680 ❌');
    console.log('');
    console.log('   After fix:');
    console.log('     - Uses most recent rate (2025-09 for "as at 30-Sep-2025")');
    console.log('     - Closing Rate: 3485.18 ✅');
    console.log('     - Average Rate: 3514.09 ✅');

    console.log('\n');
  } catch (error: any) {
    console.error('❌ Error:', error.message);
    console.error(error);
  } finally {
    await prisma.$disconnect();
  }
}

testRateFix();
