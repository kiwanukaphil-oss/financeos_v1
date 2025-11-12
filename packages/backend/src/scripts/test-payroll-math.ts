// Lightweight test harness for payroll math without external test libs
// Run with: npx ts-node packages/backend/src/scripts/test-payroll-math.ts

import assert from 'assert';
import { recomputeNetPayForUpdate } from '../services/payroll/payrollMath';

function testRecomputeNetPay() {
  const calculation = { grossSalary: 1_000_000, nssf: 50_000, paye: 180_000 };
  const existing = {
    wht: 0,
    savings: 20_000,
    advanceRepayment: 100_000,
    otherDeductions: 30_000,
  };
  const { netPay } = recomputeNetPayForUpdate({
    calculation,
    employmentType: 'full_time',
    existing,
  });
  const expectedTotalDeductions = 50_000 + 180_000 + 0 + 20_000 + 100_000 + 30_000; // 380,000
  const expectedNet = 1_000_000 - expectedTotalDeductions; // 620,000
  assert.strictEqual(netPay, expectedNet);
}

function testContractorWHTAuto() {
  const calculation = { grossSalary: 2_000_000, nssf: 0, paye: 0 };
  const existing = { wht: 0, savings: 0, advanceRepayment: 0, otherDeductions: 0 };
  const { netPay } = recomputeNetPayForUpdate({
    calculation,
    employmentType: 'contractor',
    existing,
  });
  const wht = Math.round(2_000_000 * 0.06); // 120,000
  const expectedNet = 2_000_000 - wht;
  assert.strictEqual(netPay, expectedNet);
}

function run() {
  testRecomputeNetPay();
  testContractorWHTAuto();
  console.log('OK: payroll math tests passed');
}

run();

