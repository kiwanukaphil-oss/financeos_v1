# Test Coverage

Phase 6 deliverable. Lists which modules have characterization tests and which do not.

## Test Framework

- **Runner:** Vitest v3.x
- **Config:** `packages/backend/vitest.config.ts`
- **Scripts:** `npm run test` (single run), `npm run test:watch` (watch mode)

## Modules With Characterization Tests

| Module | Test File | Tests | Coverage Notes |
|--------|-----------|-------|----------------|
| payrollMath | `tests/characterization/payrollMath.char.test.ts` | 12 | Full — all branches of `recomputeNetPayForUpdate` (employee, contractor, overrides, edge cases) |
| PAYECalculator | `tests/characterization/PAYECalculator.char.test.ts` | 33 | Full — all public static methods, bracket boundaries, batch, annual, effective rate, custom configs |
| AmountUtils | `tests/characterization/AmountUtils.char.test.ts` | 27 | Full — `parseAmount` (null/empty, symbols, commas, parentheses, decimals) + `validateAmount` (range checks) |
| DateUtils | `tests/characterization/DateUtils.char.test.ts` | 25 | Full — all 5 date formats, two-digit year pivot, `toDate` noon UTC, `today` format, `validateDateFormat` |
| StringUtils | `tests/characterization/StringUtils.char.test.ts` | 10 | Full — `cleanString` with null, undefined, whitespace, numbers, booleans |
| MonthlyFXTranslator | `tests/characterization/MonthlyFXTranslator.char.test.ts` | 18 | Full — `getYTDPeriods` (all formats) + `translateBalanceMonthly` (same currency, direct/inverse rates, missing rates, weighted avg) |
| validation utils | `tests/characterization/validation.char.test.ts` | 17 | Full — `isValidPeriod` (YYYY-MM format) + `isNonNegNumber` (type guards) |
| Private helpers | `tests/characterization/private-helpers.char.test.ts` | 28 | Partial — `DocumentNumberingService` (getCurrentPeriod, formatDocumentNumber, getDefaultConfig) + `ConsolidationEngine` (parsePeriodDates, buildPeriodFilter) |

**Total: 8 test files, 170 test cases, all passing**

## Modules Without Tests

### Database-dependent services (require PrismaClient)

| Module | File |
|--------|------|
| PayrollService | `services/payroll/PayrollService.ts` |
| EmployeeService | `services/payroll/EmployeeService.ts` |
| DeductionService | `services/payroll/DeductionService.ts` |
| SalaryAdvanceService | `services/payroll/SalaryAdvanceService.ts` |
| PersonalSavingsService | `services/payroll/PersonalSavingsService.ts` |
| PayrollReconciliationService | `services/payroll/PayrollReconciliationService.ts` |
| PayrollStatusService | `services/payroll/PayrollStatusService.ts` |
| TaxConfigurationService | `services/payroll/TaxConfigurationService.ts` |
| BankFileService | `services/payroll/BankFileService.ts` |
| BankConfigurationService | `services/payroll/BankConfigurationService.ts` |
| BankFileValidationService | `services/payroll/BankFileValidationService.ts` |
| BankFileGenerationService | `services/payroll/BankFileGenerationService.ts` |
| GroupCOAService | `services/GroupCOAService.ts` |
| GroupRELedgerService | `services/GroupRELedgerService.ts` |
| GroupCTALedgerService | `services/GroupCTALedgerService.ts` |
| ConsolidatedTrialBalanceService | `services/ConsolidatedTrialBalanceService.ts` |
| CashFlowAdjustmentService | `services/CashFlowAdjustmentService.ts` |
| PeriodCloseService | `services/PeriodCloseService.ts` |
| TemplateService | `services/TemplateService.ts` |
| DocumentNumberingService (public API) | `services/DocumentNumberingService.ts` |
| dimensionService | `services/dimensionService.ts` |
| CleanupService | `services/CleanupService.ts` |
| JurisdictionService | `services/admin/JurisdictionService.ts` |

### Database-dependent reporting services

| Module | File |
|--------|------|
| FinancialReportingService | `services/reporting/FinancialReportingService.ts` |
| CashFlowStatementService | `services/reporting/CashFlowStatementService.ts` |
| DimensionalBSService | `services/reporting/DimensionalBSService.ts` |
| DimensionalPLService | `services/reporting/DimensionalPLService.ts` |
| NotesToFinancialsService | `services/reporting/NotesToFinancialsService.ts` |
| NotesToPLService | `services/reporting/NotesToPLService.ts` |
| SOCEService | `services/reporting/SOCEService.ts` |
| LiabilitiesAnalysisService | `services/reporting/LiabilitiesAnalysisService.ts` |

### Infrastructure and orchestration (require running services or I/O)

| Module | Reason |
|--------|--------|
| ConsolidationEngine (public API) | Requires database for group/company/FX data |
| ValidationEngine | Requires PrismaClient in constructor |
| GLFileProcessor | Orchestrates multi-step pipeline with DB |
| CSVParser / ExcelParser / FileParser | Require file I/O mocking |
| UploadBatchManager | Database-dependent batch operations |
| queue / gl-worker | Require Redis/BullMQ connection |
| All route files (13) | Require Express integration test setup |

## Known Issues Found During Testing

- **PAYECalculator batch test:** The old test file (`PAYECalculator.config.test.ts`) asserted tax of 3,000 for a 300,000 salary, but actual behavior is 6,500. The characterization test captures the correct current behavior.
- **AmountUtils parentheses:** `parseAmount("(500)")` returns `500` (positive), not `-500`. Accounting convention treats parentheses as negative, but the parser only strips them. This is current behavior, not necessarily correct.
- **DateUtils fallback:** `parseTransactionDate("invalid")` silently returns today's date instead of null or throwing. `validateDateFormat` should be called first.

## Future Test Priorities

1. **Integration tests** for route handlers (requires test database + seed data)
2. **Parser tests** for CSVParser/ExcelParser (requires file fixture setup)
3. **Reporting service tests** (requires test database with known transaction data)
4. **Replace characterization tests** with intent-based tests as understanding improves
