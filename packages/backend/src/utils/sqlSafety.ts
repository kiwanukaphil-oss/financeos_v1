/**
 * SQL Safety Utilities
 *
 * Responsible for: Providing allowlist validators for dynamic SQL identifiers
 *   (column names, account types) that cannot be parameterised in Prisma queries.
 * NOT responsible for: Parameterising data values — that is handled by Prisma's
 *   $queryRaw tagged template literals or positional parameters.
 *
 * Key functions:
 *   - assertAllowedDimensionColumn: validates column names for dimensional queries
 *   - assertAllowedAccountTypes: validates account type arrays for IN clauses
 *   - assertAllowedBalanceSheetCategory: validates BS category strings
 *   - buildAccountTypeInClause: builds a safe IN clause from validated types
 *
 * Dependencies: AppError from middleware/errorHandler
 *
 * Notes:
 *   Per ADR-011, dynamic SQL identifiers MUST pass through an allowlist before
 *   being interpolated. Data values MUST use parameterisation ($queryRaw tagged
 *   template or positional params). This file enforces the identifier half.
 */

import { AppError, ErrorCodes } from '../middleware/errorHandler';

// ==============================================================================
// DIMENSION COLUMN ALLOWLIST
// ==============================================================================

/**
 * Columns that may be used as dynamic dimension fields in reporting queries.
 * Maps the logical dimension type to the actual SQL column expression.
 *
 * Why: DimensionalPL and NotesToPL services select different columns based on
 * the requested dimension type. Since column names cannot be SQL-parameterised,
 * we validate against this allowlist to prevent injection via column selection.
 */
const ALLOWED_DIMENSION_COLUMNS: Record<string, string> = {
  expenseFunction: 'tl."expenseFunction"',
  revenueType: 'tl."revenueType"',
};

export function assertAllowedDimensionColumn(dimensionType: string): string {
  const column = ALLOWED_DIMENSION_COLUMNS[dimensionType];
  if (!column) {
    throw new AppError(
      `Invalid dimension type: ${dimensionType}. Allowed: ${Object.keys(ALLOWED_DIMENSION_COLUMNS).join(', ')}`,
      400,
      ErrorCodes.VALIDATION_ERROR
    );
  }
  return column;
}

// ==============================================================================
// ACCOUNT TYPE ALLOWLIST
// ==============================================================================

/**
 * All valid accountType values that may appear in IN clauses.
 * Sourced from the Prisma schema and seed data.
 *
 * Why: Some queries build `IN ('Assets', 'Asset')` dynamically from a type
 * variants map. The variants themselves are hardcoded in the service, but we
 * validate here as a defence-in-depth measure against future changes.
 */
const ALLOWED_ACCOUNT_TYPES = new Set([
  'Assets',
  'Asset',
  'Liabilities',
  'Liability',
  'Equity',
  'Revenue',
  'Income',
  'Expense',
  'Cost of Revenue',
  'Retained Earnings',
]);

export function assertAllowedAccountType(accountType: string): string {
  if (!ALLOWED_ACCOUNT_TYPES.has(accountType)) {
    throw new AppError(
      `Invalid account type: ${accountType}`,
      400,
      ErrorCodes.VALIDATION_ERROR
    );
  }
  return accountType;
}

/**
 * Validates an array of account types and builds a safe SQL IN clause literal.
 * Returns the clause content WITHOUT the surrounding parentheses or IN keyword.
 * Example output: `'Assets', 'Asset'`
 *
 * Why: The IN clause cannot use a single parameterised array in all contexts.
 * When using $queryRawUnsafe with positional params, we pass the array via
 * ANY($N::text[]). But when we must use an IN clause for readability or
 * compatibility, this function ensures every element is on the allowlist.
 */
export function buildSafeAccountTypeInClause(accountTypes: string[]): string {
  return accountTypes.map(t => {
    assertAllowedAccountType(t);
    return `'${t}'`;
  }).join(', ');
}

// ==============================================================================
// BALANCE SHEET CATEGORY ALLOWLIST
// ==============================================================================

/**
 * Valid balanceSheetCategory values for filtering.
 * These come from the chart of accounts and are used in queries that filter
 * by BS classification (e.g., PPE schedule, equity notes).
 */
const ALLOWED_BS_CATEGORIES = new Set([
  'Cash and Cash Equivalents',
  'Accounts Receivable',
  'Inventory',
  'Prepaid Expenses',
  'Other Current Assets',
  'Property, Plant and Equipment',
  'Property Plant and Equipment',
  'Intangible Assets',
  'Goodwill',
  'Investments',
  'Other Non-Current Assets',
  'Accounts Payable',
  'Short-Term Borrowings',
  'Current Portion of Long-Term Debt',
  'Accrued Liabilities',
  'Other Current Liabilities',
  'Long-Term Debt',
  'Deferred Tax Liabilities',
  'Other Non-Current Liabilities',
  'Share Capital',
  'Share Premium',
  'Retained Earnings',
  'Other Reserves',
  'Translation Reserve',
  'Non-Controlling Interest',
]);

export function assertAllowedBSCategory(category: string): string {
  if (!ALLOWED_BS_CATEGORIES.has(category)) {
    throw new AppError(
      `Invalid balance sheet category: ${category}`,
      400,
      ErrorCodes.VALIDATION_ERROR
    );
  }
  return category;
}

// ==============================================================================
// EXPENSE FUNCTION ALLOWLIST
// ==============================================================================

/**
 * Valid expenseFunction enum values.
 * Must stay in sync with the ExpenseFunction enum in the Prisma schema.
 */
const ALLOWED_EXPENSE_FUNCTIONS = new Set([
  'COGS',
  'RD',
  'SM',
  'GA',
  'INT',
  'DEPR',
  'SBC',
  'IMPAIR',
  'DISPOSAL',
  'TAX',
  'OTHER',
]);

export function assertAllowedExpenseFunction(fn: string): string {
  if (!ALLOWED_EXPENSE_FUNCTIONS.has(fn)) {
    throw new AppError(
      `Invalid expense function: ${fn}`,
      400,
      ErrorCodes.VALIDATION_ERROR
    );
  }
  return fn;
}

// ==============================================================================
// ACCOUNT TYPE FILTER BUILDER
// ==============================================================================

/**
 * Builds a safe SQL condition for filtering by account category.
 * Used in DimensionalPL where the filter varies by dimension type
 * (e.g., revenue accounts vs expense accounts).
 *
 * Returns a SQL fragment like: `a."accountType" = 'Revenue'`
 * or: `a."accountType" IN ('Expense', 'Cost of Revenue')`
 *
 * The returned fragment is safe to interpolate because all values
 * are validated against the account type allowlist.
 */
export function buildSafeAccountTypeFilter(accountTypes: string[]): string {
  if (accountTypes.length === 0) {
    throw new AppError('Account type filter cannot be empty', 400, ErrorCodes.VALIDATION_ERROR);
  }

  // Validate every type
  accountTypes.forEach(t => assertAllowedAccountType(t));

  if (accountTypes.length === 1) {
    return `a."accountType" = '${accountTypes[0]}'`;
  }
  return `a."accountType" IN (${accountTypes.map(t => `'${t}'`).join(', ')})`;
}
