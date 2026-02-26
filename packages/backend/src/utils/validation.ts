/**
 * Validation Utilities
 *
 * Responsible for: Lightweight runtime type-guards for common domain values.
 * NOT responsible for: Schema validation — use Zod via middleware/validate.ts instead.
 *
 * Key functions:
 *   - isValidPeriod: Checks that a value matches YYYY-MM format.
 *   - isNonNegNumber: Checks that a value is a finite number ≥ 0.
 *
 * Dependencies: (none)
 *
 * Notes: Used in services and routes for quick guard checks before Prisma queries.
 */
export const PERIOD_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
export const isValidPeriod = (v: any): v is string => typeof v === 'string' && PERIOD_RE.test(v);
export const isNonNegNumber = (v: any): v is number => typeof v === 'number' && isFinite(v) && v >= 0;

