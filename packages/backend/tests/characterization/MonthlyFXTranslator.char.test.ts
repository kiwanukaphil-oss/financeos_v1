// CHARACTERIZATION TEST — describes current behaviour, not intended behaviour
import { describe, it, expect } from 'vitest';
import { translateBalanceMonthly, getYTDPeriods, MonthlyBalance } from '../../src/services/reporting/MonthlyFXTranslator';

// Helper to create mock exchange rate objects matching the shape the function reads
function mockRate(opts: { rateType: string; period: string; fromCurrency: string; toCurrency: string; exchangeRate: number }) {
  return {
    id: 'mock-id',
    rateType: opts.rateType,
    period: opts.period,
    fromCurrency: opts.fromCurrency,
    toCurrency: opts.toCurrency,
    exchangeRate: opts.exchangeRate,
    effectiveDate: new Date(),
    source: 'test',
    createdAt: new Date(),
    updatedAt: new Date(),
  } as any;
}

describe('getYTDPeriods', () => {
  it('should expand yearly "2025" to all 12 months', () => {
    const result = getYTDPeriods('2025');
    expect(result).toHaveLength(12);
    expect(result[0]).toBe('2025-01');
    expect(result[11]).toBe('2025-12');
  });

  it('should expand quarterly "2025-Q1" to Jan-Mar (YTD)', () => {
    const result = getYTDPeriods('2025-Q1');
    expect(result).toEqual(['2025-01', '2025-02', '2025-03']);
  });

  it('should expand quarterly "2025-Q2" to Jan-Jun (YTD)', () => {
    const result = getYTDPeriods('2025-Q2');
    expect(result).toHaveLength(6);
    expect(result[5]).toBe('2025-06');
  });

  it('should expand quarterly "2025-Q4" to all 12 months (YTD)', () => {
    const result = getYTDPeriods('2025-Q4');
    expect(result).toHaveLength(12);
  });

  it('should expand monthly "2025-03" to Jan-Mar (YTD)', () => {
    const result = getYTDPeriods('2025-03');
    expect(result).toEqual(['2025-01', '2025-02', '2025-03']);
  });

  it('should expand monthly "2025-01" to just January', () => {
    const result = getYTDPeriods('2025-01');
    expect(result).toEqual(['2025-01']);
  });

  it('should expand range "2025-03:2025-06" to Mar-Jun', () => {
    const result = getYTDPeriods('2025-03:2025-06');
    expect(result).toEqual(['2025-03', '2025-04', '2025-05', '2025-06']);
  });

  it('should handle cross-year range "2024-11:2025-02"', () => {
    const result = getYTDPeriods('2024-11:2025-02');
    expect(result).toEqual(['2024-11', '2024-12', '2025-01', '2025-02']);
  });

  it('should return input as-is for unrecognized format', () => {
    expect(getYTDPeriods('unknown')).toEqual(['unknown']);
  });

  it('should expand "2025-12" to all 12 months (YTD)', () => {
    const result = getYTDPeriods('2025-12');
    expect(result).toHaveLength(12);
    expect(result[0]).toBe('2025-01');
    expect(result[11]).toBe('2025-12');
  });
});

describe('translateBalanceMonthly', () => {
  const balances: MonthlyBalance[] = [
    { month: '2025-01', debit: 1000, credit: 500 },
    { month: '2025-02', debit: 2000, credit: 800 },
  ];

  it('should return untranslated totals when fromCurrency equals toCurrency', () => {
    const result = translateBalanceMonthly(balances, 'USD', 'USD', [], 'TestCo');
    expect(result.debit).toBe(3000);
    expect(result.credit).toBe(1300);
    expect(result.exchangeRate).toBe(1.0);
    expect(result.rateType).toBe('none');
    expect(result.monthlyDetails).toHaveLength(2);
  });

  it('should skip months with zero activity', () => {
    const withZero: MonthlyBalance[] = [
      { month: '2025-01', debit: 1000, credit: 500 },
      { month: '2025-02', debit: 0, credit: 0 },
    ];
    const rates = [
      mockRate({ rateType: 'average', period: '2025-01', fromCurrency: 'UGX', toCurrency: 'USD', exchangeRate: 3700 }),
    ];
    const result = translateBalanceMonthly(withZero, 'UGX', 'USD', rates, 'TestCo');
    expect(result.monthlyDetails).toHaveLength(1);
    expect(result.monthlyDetails[0].month).toBe('2025-01');
  });

  it('should translate using direct exchange rate', () => {
    const rates = [
      mockRate({ rateType: 'average', period: '2025-01', fromCurrency: 'UGX', toCurrency: 'USD', exchangeRate: 3700 }),
      mockRate({ rateType: 'average', period: '2025-02', fromCurrency: 'UGX', toCurrency: 'USD', exchangeRate: 3800 }),
    ];
    const result = translateBalanceMonthly(balances, 'UGX', 'USD', rates, 'TestCo');
    // Direct: rate.fromCurrency === fromCurrency, so use rate.exchangeRate directly
    expect(result.monthlyDetails[0].rate).toBe(3700);
    expect(result.monthlyDetails[0].debit).toBe(1000 * 3700);
    expect(result.rateType).toBe('monthly-average');
  });

  it('should translate using inverse exchange rate', () => {
    // Rate is stored as USD->UGX but we want UGX->USD
    const rates = [
      mockRate({ rateType: 'average', period: '2025-01', fromCurrency: 'USD', toCurrency: 'UGX', exchangeRate: 3700 }),
      mockRate({ rateType: 'average', period: '2025-02', fromCurrency: 'USD', toCurrency: 'UGX', exchangeRate: 3800 }),
    ];
    const result = translateBalanceMonthly(balances, 'UGX', 'USD', rates, 'TestCo');
    // Inverse: rate.fromCurrency !== fromCurrency, so use 1/rate.exchangeRate
    expect(result.monthlyDetails[0].rate).toBeCloseTo(1 / 3700, 10);
  });

  it('should fallback to rate 1.0 for missing month rates', () => {
    // No rates provided for any month
    const result = translateBalanceMonthly(balances, 'UGX', 'USD', [], 'TestCo');
    expect(result.monthlyDetails[0].rate).toBe(1.0);
    expect(result.monthlyDetails[1].rate).toBe(1.0);
    expect(result.debit).toBe(3000); // Unchanged (1.0 rate)
  });

  it('should calculate effective weighted average rate across months', () => {
    const rates = [
      mockRate({ rateType: 'average', period: '2025-01', fromCurrency: 'UGX', toCurrency: 'USD', exchangeRate: 2.0 }),
      mockRate({ rateType: 'average', period: '2025-02', fromCurrency: 'UGX', toCurrency: 'USD', exchangeRate: 3.0 }),
    ];
    const result = translateBalanceMonthly(balances, 'UGX', 'USD', rates, 'TestCo');
    // Month 1: amount = 1000+500 = 1500, rate 2.0
    // Month 2: amount = 2000+800 = 2800, rate 3.0
    // Weighted avg = (1500*2.0 + 2800*3.0) / (1500 + 2800) = (3000 + 8400) / 4300 = 11400/4300
    expect(result.exchangeRate).toBeCloseTo(11400 / 4300, 5);
  });

  it('should handle empty monthlyBalances array', () => {
    const result = translateBalanceMonthly([], 'UGX', 'USD', [], 'TestCo');
    expect(result.debit).toBe(0);
    expect(result.credit).toBe(0);
    expect(result.exchangeRate).toBe(1.0); // No original amount, defaults to 1.0
    expect(result.monthlyDetails).toHaveLength(0);
  });

  it('should only match average rate type', () => {
    // Provide a "closing" rate — should be ignored
    const rates = [
      mockRate({ rateType: 'closing', period: '2025-01', fromCurrency: 'UGX', toCurrency: 'USD', exchangeRate: 5000 }),
    ];
    const singleBalance: MonthlyBalance[] = [{ month: '2025-01', debit: 100, credit: 0 }];
    const result = translateBalanceMonthly(singleBalance, 'UGX', 'USD', rates, 'TestCo');
    // Closing rate should be ignored, fallback to 1.0
    expect(result.monthlyDetails[0].rate).toBe(1.0);
  });
});
