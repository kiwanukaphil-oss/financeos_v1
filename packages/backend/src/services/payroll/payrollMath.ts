/**
 * payrollMath
 *
 * Responsible for: Pure arithmetic functions for recomputing net pay during payroll record updates
 * NOT responsible for: Database access, tax configuration loading, or payroll record persistence (delegated to PayrollService)
 *
 * Key functions:
 *   - recomputeNetPayForUpdate: Recalculates net pay from gross salary, statutory deductions, and overrides
 *
 * Dependencies: None (pure utility module with no external imports)
 *
 * Notes: This module is intentionally stateless and side-effect-free.
 *        WHT is auto-recalculated for contractors when not explicitly overridden.
 *        The paye override allows manual PAYE values to take precedence over calculated ones.
 */

export interface UpdateInputs {
  calculation: { grossSalary: number; nssf: number; paye: number };
  employmentType: string;
  existing: {
    wht: number;
    savings: number;
    advanceRepayment: number;
    otherDeductions: number;
  };
  overrides?: {
    wht?: number;
    savings?: number;
    advanceRepayment?: number;
    otherDeductions?: number;
    paye?: number; // allows override of PAYE
  };
  whtRate?: number;
}

export function recomputeNetPayForUpdate({
  calculation,
  employmentType,
  existing,
  overrides = {},
  whtRate = 0.06,
}: UpdateInputs): { netPay: number; wht: number; nssf: number; paye: number } {
  let wht = overrides.wht !== undefined ? overrides.wht : existing.wht;
  if (employmentType === 'contractor' && overrides.wht === undefined) {
    wht = Math.round(calculation.grossSalary * whtRate);
  }

  const savings = overrides.savings !== undefined ? overrides.savings : existing.savings;
  const advanceRepayment =
    overrides.advanceRepayment !== undefined
      ? overrides.advanceRepayment
      : existing.advanceRepayment;
  const otherDeductions =
    overrides.otherDeductions !== undefined
      ? overrides.otherDeductions
      : existing.otherDeductions;

  const payeToUse = overrides.paye !== undefined ? overrides.paye : calculation.paye;

  const totalDeductions =
    calculation.nssf + payeToUse + wht + savings + advanceRepayment + otherDeductions;
  const netPay = calculation.grossSalary - totalDeductions;

  return { netPay, wht, nssf: calculation.nssf, paye: payeToUse };
}

