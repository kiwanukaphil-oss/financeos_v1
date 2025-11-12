// Lightweight test for salary advance inclusion logic assumptions
// Demonstrates expected behavior for auto-inclusion vs override precedence
// Run with: npx ts-node packages/backend/src/scripts/test-salary-advance-auto.ts

import assert from 'assert';

function pickAdvanceRepayment(override: number | undefined, auto: number): number {
  return override !== undefined ? override : auto;
}

function testOverridePrecedence() {
  const result = pickAdvanceRepayment(50000, 120000);
  assert.strictEqual(result, 50000);
}

function testAutoWhenUndefined() {
  const result = pickAdvanceRepayment(undefined, 120000);
  assert.strictEqual(result, 120000);
}

function run() {
  testOverridePrecedence();
  testAutoWhenUndefined();
  console.log('OK: salary advance auto-inclusion logic tests passed');
}

run();

