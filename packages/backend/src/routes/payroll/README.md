# Payroll Routes Refactoring Guide

## Current State
The `payrollRoutes.ts` file contains 3,761 lines and should be split into smaller, focused modules for better maintainability.

## Recommended Module Structure

```
routes/payroll/
├── index.ts                  # Main router that mounts all sub-routers
├── employeeRoutes.ts         # ~900 lines - Employee CRUD, bulk upload, export
├── payrollRecordRoutes.ts    # ~400 lines - Payroll record CRUD, bulk import
├── reconciliationRoutes.ts   # ~200 lines - GL reconciliation
├── taxCalculationRoutes.ts   # ~150 lines - PAYE/tax calculations
├── salaryAdvanceRoutes.ts    # ~400 lines - Salary advance management
├── bankFileRoutes.ts         # ~400 lines - Bank file generation
├── personalSavingsRoutes.ts  # ~400 lines - Personal savings management
└── payrollReportRoutes.ts    # ~400 lines - Reporting endpoints
```

## Route Categories

### Employee Routes (employeeRoutes.ts)
- POST /employees - Create employee
- GET /employees - List employees
- GET /employees/export - Export to Excel
- GET /employees/:id - Get by ID
- PUT /employees/:id - Update
- DELETE /employees/:id - Delete
- POST /employees/:id/terminate - Terminate
- GET /employees/stats/:companyId - Statistics
- GET /employees/template/:companyId - Download template
- POST /employees/bulk-upload - Bulk upload
- GET /contracts/expiring - Expiring contracts

### Payroll Record Routes (payrollRecordRoutes.ts)
- POST /records - Create record
- POST /bulk-import - Bulk import
- GET /export/:period - Export period
- GET /records/:period - Get by period
- GET /records/:employeeId/:period - Get by employee/period
- PUT /records/:employeeId/:period - Update
- DELETE /records/:employeeId/:period - Delete
- GET /summary/:period - Period summary
- GET /employee-history/:employeeId - Employee history
- POST /records/:id/process - Process record
- POST /records/:id/approve - Approve record
- POST /records/:id/reverse - Reverse record
- POST /bulk/process - Bulk process
- POST /bulk/approve - Bulk approve

### Reconciliation Routes (reconciliationRoutes.ts)
- POST /reconcile - Run reconciliation
- GET /reconciliation/status - Status
- GET /reconciliation/history - History
- GET /reconciliation/unreconciled - Unreconciled items
- POST /reconciliation/approve - Approve reconciliation

### Tax Calculation Routes (taxCalculationRoutes.ts)
- POST /calculate-paye - Calculate PAYE
- POST /batch-calculate - Batch calculate
- GET /tax-brackets - Get tax brackets

### Salary Advance Routes (salaryAdvanceRoutes.ts)
- POST /advances - Create advance
- GET /advances/:employeeId - Get by employee
- GET /advances/company/:companyId - Get by company
- GET /advances/detail/:advanceId - Get details
- GET /advances/:advanceId/schedule - Repayment schedule
- POST /advances/:advanceId/repayment - Record repayment
- PUT /advances/:advanceId - Update
- DELETE /advances/:advanceId - Delete
- POST /advances/:advanceId/write-off - Write off
- GET /advances/stats/:companyId - Statistics

### Bank File Routes (bankFileRoutes.ts)
- POST /bank-file/generate - Generate bank file
- GET /bank-file/:fileId - Get file
- GET /bank-files/:companyId - List files
- GET /bank-file/:fileId/download - Download file
- POST /bank-file/:fileId/mark-uploaded - Mark uploaded
- POST /bank-file/:fileId/update-status - Update status
- GET /banks - List banks
- POST /banks - Create bank
- PUT /banks/:bankId - Update bank
- DELETE /banks/:bankId - Delete bank
- GET /company-payment-config/:companyId - Get config
- POST /company-payment-config - Save config
- POST /validate-bank-file-generation - Validate
- POST /generate-bank-files - Generate files (v2)
- GET /bank-files-v2/:companyId - List files (v2)
- GET /download-bank-file/:fileId - Download (v2)
- POST /mark-bank-file-uploaded/:fileId - Mark uploaded (v2)

### Personal Savings Routes (personalSavingsRoutes.ts)
- GET /personal-savings/:companyId/:period - Get savings
- GET /personal-savings/summary/:companyId/:period - Summary
- POST /personal-savings/bulk-upload - Bulk upload
- GET /personal-savings/template/:companyId/:period - Template
- POST /personal-savings/set - Set savings
- DELETE /personal-savings/:employeeId/:period - Delete
- DELETE /personal-savings/clear/:companyId/:period - Clear all
- GET /personal-savings/employee/:employeeId - Get by employee

### Report Routes (payrollReportRoutes.ts)
- GET /period-summary/:companyId/:period - Period summary
- GET /period-report-summary/:companyId/:period - Report summary
- GET /periods/processed/:companyId - Processed periods
- GET /status-summary/:companyId - Status summary
- GET /pending/:companyId - Pending payrolls
- GET /audit/reversals/:companyId - Reversals audit
- GET /period-status-summary/:companyId - Period status
- GET /employee-warnings/:companyId - Warnings
- GET /configuration-summary/:companyId - Config summary
- GET /transactions-report/:period - Transactions report

## Migration Steps

1. Create each module file with its routes
2. Move shared dependencies to a common file
3. Update index.ts to mount all sub-routers
4. Update app.ts to use new entry point
5. Test each endpoint
6. Remove old payrollRoutes.ts

## Shared Dependencies
The following are shared across modules:
- prisma (database)
- xlsx (Excel handling)
- multer (file upload)
- Service classes (employeeService, payrollService, etc.)
- Validation utilities
