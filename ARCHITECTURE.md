# FinanceOS Architecture

## Overview

FinanceOS is a multi-company financial management and consolidation platform built for East African businesses. It allows users to manage general ledger uploads, chart of accounts, journal entries, payroll processing (with Uganda-specific PAYE tax), entity (counterparty) tracking, and multi-company consolidation reporting — including consolidated trial balances, retained earnings ledgers, CTA ledgers, and full IFRS-aligned financial statement generation. The system is a monorepo with a Node.js/Express backend, a React/Vite frontend, and a PostgreSQL database accessed via Prisma ORM.

## Entry Points

| Entry Point | File Path | Purpose |
|-------------|-----------|---------|
| Backend server | `packages/backend/src/index.ts` | Starts Express HTTP server on port 3001, tests DB connection, initializes cleanup service |
| Express app config | `packages/backend/src/app.ts` | Configures middleware, mounts all API routes, registers error handlers |
| GL background worker | `packages/backend/src/services/gl-worker.ts` | BullMQ worker process for async GL file processing |
| Frontend app | `packages/frontend/src/main.tsx` | React root render with provider hierarchy (QueryClient, Auth, Toast, Router) |
| Frontend router | `packages/frontend/src/router.tsx` | Defines all 49 client-side routes under the AppLayout |
| Root orchestrator | `package.json` (root) | npm workspaces monorepo; `npm run dev` starts backend + frontend concurrently |

## Data Flow

### Primary Flow: GL Upload to Financial Reporting

1. **User uploads GL file** (CSV/XLSX) via the frontend GL Upload page, which POSTs to `/api/gl-upload`.
2. **Backend receives file** via Multer (memory storage), hands it to `GLFileProcessor`.
3. **File is parsed** by `CSVParser` or `ExcelParser` depending on file type.
4. **Validation runs** through `ValidationEngine` — checks required fields, debit/credit balancing, date formats, amount parsing.
5. **Account detection** via `AccountDetector` — identifies any accounts not yet in the company's Chart of Accounts. If new accounts are found, processing pauses for user approval.
6. **Transactions are created** as `FinancialTransaction` + `TransactionLine` records in PostgreSQL via Prisma. The `UploadBatch` record tracks the batch status.
7. **User navigates to Financial Statements** page. Frontend requests report data from various `/api/fs-templates` and `/api/companies` endpoints.
8. **Backend reporting services** (`FinancialReportingService`, `DimensionalPLService`, `DimensionalBSService`, `CashFlowStatementService`, etc.) query transaction lines, aggregate by account/period/dimension, and return structured report data.
9. **Frontend renders reports** in tabs (Trial Balance, P&L, Balance Sheet, Cash Flow, SOCE, Liabilities, Notes) and can generate PDF exports via `@react-pdf/renderer`.

### Consolidation Flow

1. **User creates a Consolidation Group** and assigns subsidiary companies with ownership percentages.
2. **Group COA sync** (`GroupCOAService`) harmonizes charts of accounts across subsidiaries.
3. **User triggers consolidation** which runs `consolidationEngine` — a multi-step pipeline:
   a. Generate individual company trial balances
   b. Apply exchange rate translation (spot rates for BS, average rates for P&L via `MonthlyFXTranslator`)
   c. Generate Consolidated Trial Balance (`ConsolidatedTrialBalanceService`)
   d. Calculate CTA ledger entries (`GroupCTALedgerService`)
   e. Track retained earnings (`GroupRELedgerService`)
4. **Results displayed** in the Groups management page with viewers for consolidated TB, structured P&L, structured BS, RE ledger, CTA ledger, and notes to financials.

### Payroll Flow

1. **Employees are created** (individually or via bulk CSV upload) under a company.
2. **User processes payroll** for a period — `PayrollService` calculates gross-to-net:
   a. PAYE tax via `TaxCalculatorFactory` → `UgandaPAYECalculator` (or other jurisdiction calculators)
   b. NSSF deductions, WHT, personal savings, salary advance repayments via respective services
   c. Net pay calculation via `payrollMath`
3. **Payroll records** go through approval workflow: Draft → Submitted → Approved → Paid.
4. **Bank files generated** via `BankFileGenerationService` for payment processing.
5. **Reports generated** including payslips and monthly payroll reports (PDF via `@react-pdf/renderer`).

### Authentication Flow

1. **User registers/logs in** via `/api/auth/register` or `/api/auth/login`.
2. **Backend validates credentials** (bcrypt password comparison), returns JWT token.
3. **Frontend stores token** in localStorage, includes in subsequent API requests as `Authorization: Bearer <token>`.
4. **Development mode bypass**: Frontend sends `X-Dev-Bypass-Auth: true` header; backend creates mock admin user.

## Modules

### Backend Modules

| Module | File Path | Responsibility | Dependencies |
|--------|-----------|----------------|--------------|
| Server Startup | `packages/backend/src/index.ts` | HTTP server creation, DB connection test, graceful shutdown | app.ts, database.ts, CleanupService.ts |
| App Configuration | `packages/backend/src/app.ts` | Express middleware chain, route mounting, error handling | All route files, auth middleware, logger |
| Auth Middleware | `packages/backend/src/middleware/auth.ts` | JWT token validation, role-based authorization, dev bypass | jsonwebtoken |
| Error Handler | `packages/backend/src/middleware/errorHandler.ts` | Global error catching, structured error responses, 404 handling | logger |
| Validation Middleware | `packages/backend/src/middleware/validate.ts` | Zod schema validation for request bodies | zod |
| Auth Routes | `packages/backend/src/routes/authRoutes.ts` | User registration, login, password change, profile retrieval | auth middleware, Prisma, bcryptjs |
| Company Routes | `packages/backend/src/routes/companyRoutes.ts` | Company CRUD, consolidation groups, subsidiaries, exchange rates, accounts, report generation | ConsolidatedTrialBalanceService, GroupCOAService, consolidationEngine, reporting services |
| GL Upload Routes | `packages/backend/src/routes/glUploadRoutes.ts` | File upload processing, validation, new account approval, batch management | GLFileProcessor, multer |
| Journal Entry Routes | `packages/backend/src/routes/journalEntryRoutes.ts` | Manual journal entries, approval workflows, reversals, attachments | DocumentNumberingService, Prisma |
| Payroll Routes | `packages/backend/src/routes/payrollRoutes.ts` | Employee management, payroll processing, bank files, advances, savings | PayrollService, EmployeeService, BankFileGenerationService, all payroll services |
| Deduction Routes | `packages/backend/src/routes/deductionRoutes.ts` | Payroll deduction type management | Prisma |
| Entity Routes | `packages/backend/src/routes/entityRoutes.ts` | Vendor/customer/counterparty management, entity mapping, intercompany config | Prisma |
| Bulk Editor Routes | `packages/backend/src/routes/bulkEditorRoutes.ts` | Bulk data editing operations across accounts | Prisma |
| FS Template Routes | `packages/backend/src/routes/fsTemplateRoutes.ts` | Financial statement templates, report data generation, exports | FinancialReportingService, DimensionalPLService, DimensionalBSService, CashFlowStatementService, SOCEService, LiabilitiesAnalysisService, NotesToFinancialsService, NotesToPLService |
| Dimension Routes | `packages/backend/src/routes/dimensionRoutes.ts` | Dimension value CRUD (departments, business segments, projects, cost centers) | dimensionService, Prisma |
| Group Ledger Routes | `packages/backend/src/routes/groupLedgerRoutes.ts` | RE ledger and CTA ledger reports for consolidation groups | GroupRELedgerService, GroupCTALedgerService |
| Jurisdiction Routes | `packages/backend/src/routes/admin/jurisdictionRoutes.ts` | Tax jurisdiction management | JurisdictionService |
| Tax Config Routes | `packages/backend/src/routes/admin/taxConfigRoutes.ts` | Tax configuration management (brackets, rates) | Prisma |
| Consolidated TB Service | `packages/backend/src/services/ConsolidatedTrialBalanceService.ts` | Generate consolidated trial balance for multi-company groups with FX translation | Prisma, MonthlyFXTranslator |
| Consolidation Engine | `packages/backend/src/services/consolidationEngine.ts` | Orchestrate full consolidation pipeline: TB → CTA → RE | ConsolidatedTrialBalanceService, GroupCTALedgerService, GroupRELedgerService |
| Group COA Service | `packages/backend/src/services/GroupCOAService.ts` | Synchronize chart of accounts across subsidiary companies | Prisma |
| Group CTA Ledger Service | `packages/backend/src/services/GroupCTALedgerService.ts` | Generate cumulative translation adjustment ledger entries | Prisma |
| Group RE Ledger Service | `packages/backend/src/services/GroupRELedgerService.ts` | Track retained earnings across consolidation periods | Prisma |
| Document Numbering Service | `packages/backend/src/services/DocumentNumberingService.ts` | Auto-generate sequential document numbers per company and type | Prisma |
| Dimension Service | `packages/backend/src/services/dimensionService.ts` | Manage dimension hierarchies and usage tracking | Prisma |
| Cash Flow Adjustment Service | `packages/backend/src/services/CashFlowAdjustmentService.ts` | Calculate cash flow statement adjustments from working capital movements | Prisma |
| Period Close Service | `packages/backend/src/services/PeriodCloseService.ts` | Close accounting periods with validation checks | Prisma |
| Template Service | `packages/backend/src/services/TemplateService.ts` | Financial statement template management utilities | Prisma |
| Cleanup Service | `packages/backend/src/services/CleanupService.ts` | Background cleanup of orphaned records and temp files | node-cron, Prisma |
| GL Worker | `packages/backend/src/services/gl-worker.ts` | BullMQ worker for async GL file processing | bullmq, GLFileProcessor |
| Queue | `packages/backend/src/services/queue.ts` | BullMQ queue configuration and connection | bullmq, ioredis |
| GL File Processor | `packages/backend/src/services/gl-processor/GLFileProcessor.ts` | Orchestrate GL import: parse → validate → detect accounts → post | Parsers, ValidationEngine, AccountDetector, UploadBatchManager |
| CSV Parser | `packages/backend/src/services/gl-processor/parsers/CSVParser.ts` | Parse CSV GL files into transaction rows | papaparse |
| Excel Parser | `packages/backend/src/services/gl-processor/parsers/ExcelParser.ts` | Parse XLS/XLSX GL files into transaction rows | xlsx |
| File Parser | `packages/backend/src/services/gl-processor/parsers/FileParser.ts` | Determine file type and delegate to appropriate parser | CSVParser, ExcelParser |
| Validation Engine | `packages/backend/src/services/gl-processor/validators/ValidationEngine.ts` | Multi-rule validation of GL transaction data | — |
| Account Detector | `packages/backend/src/services/gl-processor/account-management/AccountDetector.ts` | Identify new/unknown accounts during GL upload | Prisma |
| Upload Batch Manager | `packages/backend/src/services/gl-processor/database/UploadBatchManager.ts` | Track upload batch lifecycle and status transitions | Prisma |
| Amount Utils | `packages/backend/src/services/gl-processor/utils/AmountUtils.ts` | Decimal arithmetic avoiding floating-point errors | — |
| Date Utils | `packages/backend/src/services/gl-processor/utils/DateUtils.ts` | Parse various date formats (DD/MM/YYYY, ISO, etc.) | — |
| String Utils | `packages/backend/src/services/gl-processor/utils/StringUtils.ts` | Text normalization and cleaning | — |
| Payroll Service | `packages/backend/src/services/payroll/PayrollService.ts` | Main payroll engine: calculate, record, manage payroll records | PAYECalculator, DeductionService, payrollMath, Prisma |
| PAYE Calculator | `packages/backend/src/services/payroll/PAYECalculator.ts` | Uganda PAYE tax calculation | TaxConfigurationService |
| Tax Configuration Service | `packages/backend/src/services/payroll/TaxConfigurationService.ts` | Manage tax brackets and rates by jurisdiction and date | Prisma |
| Deduction Service | `packages/backend/src/services/payroll/DeductionService.ts` | Employee deduction types (NSSF, healthcare, pension, etc.) | Prisma |
| Employee Service | `packages/backend/src/services/payroll/EmployeeService.ts` | Employee master data management | Prisma |
| Salary Advance Service | `packages/backend/src/services/payroll/SalaryAdvanceService.ts` | Track salary advances and auto-repayment | Prisma |
| Personal Savings Service | `packages/backend/src/services/payroll/PersonalSavingsService.ts` | Employee personal savings/unit trust deductions | Prisma |
| Payroll Status Service | `packages/backend/src/services/payroll/PayrollStatusService.ts` | Track payroll record lifecycle (draft → approved → paid) | Prisma |
| Payroll Reconciliation Service | `packages/backend/src/services/payroll/PayrollReconciliationService.ts` | Reconcile payroll between GL and bank files | Prisma |
| Bank Configuration Service | `packages/backend/src/services/payroll/BankConfigurationService.ts` | Bank details configuration per company | Prisma |
| Bank File Service | `packages/backend/src/services/payroll/BankFileService.ts` | Bank file CRUD operations | Prisma |
| Bank File Generation Service | `packages/backend/src/services/payroll/BankFileGenerationService.ts` | Generate bank payment files (custom formats per bank) | Prisma |
| Bank File Validation Service | `packages/backend/src/services/payroll/BankFileValidationService.ts` | Validate bank file format before submission | — |
| Payroll Math | `packages/backend/src/services/payroll/payrollMath.ts` | Low-level payroll calculations (net pay, deduction ordering) | — |
| Tax Calculator Factory | `packages/backend/src/services/payroll/tax-calculators/TaxCalculatorFactory.ts` | Factory for jurisdiction-specific tax calculators | UgandaPAYECalculator |
| Uganda PAYE Calculator | `packages/backend/src/services/payroll/tax-calculators/UgandaPAYECalculator.ts` | Uganda-specific PAYE tax calculation strategy | TaxCalculator base |
| Financial Reporting Service | `packages/backend/src/services/reporting/FinancialReportingService.ts` | Generate trial balance with IFRS-compliant retained earnings treatment | Prisma |
| Dimensional P&L Service | `packages/backend/src/services/reporting/DimensionalPLService.ts` | Profit & loss statement by business segment/dimension | Prisma |
| Dimensional BS Service | `packages/backend/src/services/reporting/DimensionalBSService.ts` | Balance sheet by business segment/dimension | Prisma |
| Cash Flow Statement Service | `packages/backend/src/services/reporting/CashFlowStatementService.ts` | Cash flow statement (operating, investing, financing) | CashFlowAdjustmentService, Prisma |
| Liabilities Analysis Service | `packages/backend/src/services/reporting/LiabilitiesAnalysisService.ts` | Liabilities schedule with movement analysis | Prisma |
| SOCE Service | `packages/backend/src/services/reporting/SOCEService.ts` | Statement of changes in equity | Prisma |
| Notes to Financials Service | `packages/backend/src/services/reporting/NotesToFinancialsService.ts` | Notes to financial statements (accounting policies, disclosures) | Prisma |
| Notes to P&L Service | `packages/backend/src/services/reporting/NotesToPLService.ts` | P&L notes and variance analysis | Prisma |
| Monthly FX Translator | `packages/backend/src/services/reporting/MonthlyFXTranslator.ts` | FX translation utilities (spot vs. average rates) | Prisma |
| Jurisdiction Service | `packages/backend/src/services/admin/JurisdictionService.ts` | Tax jurisdiction CRUD | Prisma |
| Logger | `packages/backend/src/utils/logger.ts` | Structured logging with Pino, module-scoped loggers, request logging | pino, pino-pretty |
| Validation Utilities | `packages/backend/src/utils/validation.ts` | General validation helpers | — |
| Zod Schemas | `packages/backend/src/validation/*.ts` | Runtime request body validation schemas for all route modules | zod |
| Database Config | `packages/backend/src/config/database.ts` | Prisma client setup, query logging, connection test | @prisma/client |
| Prisma Instance | `packages/backend/src/config/prisma.ts` | Singleton Prisma client (prevents connection exhaustion in dev) | @prisma/client |
| Prisma Schema | `packages/backend/prisma/schema.prisma` | Database schema: 30+ models, enums, relations, indexes | PostgreSQL |

### Frontend Modules

| Module | File Path | Responsibility | Dependencies |
|--------|-----------|----------------|--------------|
| Main Entry | `packages/frontend/src/main.tsx` | React app bootstrap with provider hierarchy | router, queryClient, AuthContext, ToastProvider |
| Router | `packages/frontend/src/router.tsx` | All 49 client-side route definitions under AppLayout | All page/component modules |
| App Layout | `packages/frontend/src/layouts/AppLayout.tsx` | Sidebar navigation, page layout wrapper | react-router-dom |
| Auth Context | `packages/frontend/src/contexts/AuthContext.tsx` | User authentication state, login/register/logout, token management | localStorage, fetch API |
| API Service | `packages/frontend/src/services/api.ts` | Centralized API fetch wrapper with auth headers, payroll-specific API functions | AuthContext (indirectly) |
| Query Client | `packages/frontend/src/lib/queryClient.ts` | React Query configuration, query key factory, cache invalidation helpers | @tanstack/react-query |
| Dashboard | `packages/frontend/src/components/Dashboard.tsx` | Main dashboard with consolidation overview | — |
| Company Management | `packages/frontend/src/components/companies/CompanyManagement.tsx` | Company CRUD, company table, modals, filtering | useCompanies, useCompanyFilters, useCompanySelection hooks |
| Group Management | `packages/frontend/src/components/groups/GroupManagement.tsx` | Consolidation group management, consolidated viewers | useGroups, useGroupFilters hooks, 11 viewer components, 9 modals |
| GL Upload | `packages/frontend/src/components/GLUpload.tsx` | GL file upload interface with drag-and-drop | api.ts |
| GL Management | `packages/frontend/src/components/gl/GLManagement.tsx` | General ledger management with tabs (Journal Entries, Account Ledger, Reconciliation, Recurring Templates, Trial Balance) | Journal entry components, modals, tabs |
| Chart of Accounts | `packages/frontend/src/components/ChartOfAccounts.tsx` | COA management page | api.ts |
| Entity Management | `packages/frontend/src/components/entities/EntityManagementPage.tsx` | Vendor/customer/counterparty management | useEntities hook |
| Financial Statements | `packages/frontend/src/components/financial-statements/FinancialStatementsPage.tsx` | Financial statement design, viewing, and PDF generation | useFSTemplates hook, 6 tabs, PDF components, modals |
| Payroll Management | `packages/frontend/src/components/payroll/PayrollManagement.tsx` | Payroll processing, employee management, advances, savings, reports, bank files | usePayroll, useEmployees, useDeductions, useSalaryAdvances hooks, 14 modals |
| Reports Dashboard | `packages/frontend/src/components/ReportsDashboard.tsx` | Reports overview and navigation | — |
| Currency Management | `packages/frontend/src/components/CurrencyManagement.tsx` | Currency configuration | api.ts |
| Bulk Data Editor | `packages/frontend/src/components/admin/bulk-editor/BulkDataEditor.tsx` | Bulk account editing with filter builder | api.ts |
| Dimension Management | `packages/frontend/src/pages/admin/DimensionManagement.tsx` | Dimension value CRUD (departments, segments, projects) | useDimensions hook |
| Tax Management | `packages/frontend/src/pages/admin/TaxManagementDashboard.tsx` | Tax configuration dashboard, PAYE/NSSF/WHT configuration forms | api.ts |
| Jurisdiction Management | `packages/frontend/src/components/admin/JurisdictionManagement.tsx` | Tax jurisdiction management | api.ts |
| Bank Configuration | `packages/frontend/src/components/admin/BankConfigurationManager.tsx` | Bank details configuration | api.ts |
| UI Component Library | `packages/frontend/src/components/ui/*.tsx` | Radix UI wrapper components (Button, Dialog, Card, Input, Select, Badge, Toast, etc.) | @radix-ui/*, class-variance-authority, clsx, tailwind-merge |
| Common Components | `packages/frontend/src/components/common/*.tsx` | Shared components: DimensionSelector, PeriodSelector, Portal | — |
| PDF Generation | `packages/frontend/src/components/financial-statements/print/pdf/*.tsx` | React-PDF document components for BS, P&L, CFS, SOCE, cover page, notes | @react-pdf/renderer |
| Custom Hooks | `packages/frontend/src/hooks/*.ts` | React Query-based hooks: useEmployees, usePayroll, useDeductions, useSalaryAdvances, useDimensions | @tanstack/react-query, api.ts |
| Currency Utils | `packages/frontend/src/utils/currencyUtils.ts` | Currency formatting, symbol lookup for 50+ currencies, zero-decimal currency handling | — |
| Date Utils | `packages/frontend/src/utils/dateUtils.ts` | Timezone-safe date formatting and parsing | — |
| Performance Utils | `packages/frontend/src/utils/performanceOptimizations.ts` | Debounce, throttle, memoization helpers, performance budget constants | — |

### Other Packages

| Module | File Path | Responsibility | Dependencies |
|--------|-----------|----------------|--------------|
| Database Package | `packages/database/` | Intended for shared database utilities | Currently empty |
| Shared Package | `packages/shared/` | Intended for shared types and validators | Currently empty |

## External Dependencies

### Backend Dependencies

| Package | Purpose | Status |
|---------|---------|--------|
| `@prisma/client` | PostgreSQL ORM — all database queries | Active |
| `express` | Web framework — HTTP server and routing | Active |
| `cors` | Cross-origin resource sharing middleware | Active |
| `helmet` | HTTP security headers middleware | Active |
| `dotenv` | Environment variable loading from .env files | Active |
| `bcryptjs` | Password hashing for user authentication | Active |
| `jsonwebtoken` | JWT token generation and verification | Active |
| `multer` | Multipart file upload handling (memory storage) | Active |
| `bullmq` | Redis-based job queue for async GL processing | Active (requires Redis) |
| `ioredis` | Redis client for BullMQ connection | Active (requires Redis) |
| `xlsx` | Excel file parsing (XLS/XLSX) for GL uploads | Active |
| `papaparse` | CSV file parsing for GL uploads | Active |
| `pino` | Structured JSON logging | Active |
| `pino-pretty` | Pretty-print logs in development | Active (dev only) |
| `zod` | Runtime schema validation for API request bodies | Active |
| `node-cron` | Scheduled background task execution | Active |
| `prisma` (dev) | Prisma CLI for migrations and client generation | Active (dev tool) |
| `typescript` (dev) | TypeScript compiler | Active (dev tool) |
| `ts-node` (dev) | TypeScript execution for development | Active (dev tool) |
| `nodemon` (dev) | File watcher for hot reload during development | Active (dev tool) |
| `vitest` (dev) | Test runner for characterization tests | Active (dev tool) |

### Frontend Dependencies

| Package | Purpose | Status |
|---------|---------|--------|
| `react` / `react-dom` | UI framework (v18.2) | Active |
| `react-router-dom` | Client-side routing (v7.9) | Active |
| `@tanstack/react-query` | Server state management and caching (v5.90) | Active |
| `@tanstack/react-query-devtools` | React Query debugging panel | Active (dev only) |
| `axios` | HTTP client | Unknown — `api.ts` uses native `fetch`, not axios; may be used elsewhere or unused |
| `@react-pdf/renderer` | PDF generation from React components | Active |
| `html2pdf.js` | HTML-to-PDF conversion | Legacy — being replaced by @react-pdf/renderer |
| `@radix-ui/react-dialog` | Accessible dialog/modal primitives | Active |
| `@radix-ui/react-progress` | Progress bar component | Active |
| `@radix-ui/react-scroll-area` | Custom scrollable area component | Active |
| `@dnd-kit/core` | Drag and drop foundation | Active (FS template editor) |
| `@dnd-kit/sortable` | Sortable drag and drop behavior | Active (FS template editor) |
| `@dnd-kit/utilities` | DnD utility functions | Active (FS template editor) |
| `@hookform/resolvers` | Form validation resolvers for react-hook-form | Unknown — no react-hook-form in dependencies; may be partially integrated |
| `class-variance-authority` | CSS variant generator for component styles | Active (UI library) |
| `clsx` | Conditional className utility | Active |
| `tailwind-merge` | Merge Tailwind CSS classes intelligently | Active |
| `lucide-react` | Icon library | Active |
| `recharts` | React charting library | Active (Dashboard, reports) |
| `react-window` | Virtual scrolling for large lists | Active (payroll tables) |
| `xlsx` | Excel file reading/writing (frontend) | Active (bulk import/export) |
| `zod` | Schema validation (frontend, v4) | Active (payroll validation) |
| `tailwindcss` (dev) | Utility-first CSS framework | Active |
| `vite` (dev) | Build tool and dev server | Active |
| `typescript` (dev) | TypeScript compiler | Active |
| `@vitejs/plugin-react` (dev) | Vite React plugin with Fast Refresh | Active |
| `postcss` / `autoprefixer` (dev) | CSS post-processing | Active |

### Root Dependencies

| Package | Purpose | Status |
|---------|---------|--------|
| `concurrently` (dev) | Run backend + frontend dev servers simultaneously | Active |

### Infrastructure Dependencies

| Service | Purpose | Status |
|---------|---------|--------|
| PostgreSQL 15 | Primary database (via Docker on port 5433) | Active — required |
| Redis 7 | Job queue backend for BullMQ (via Docker on port 6379) | Active — required for GL worker |
| Docker Compose | Container orchestration for PostgreSQL and Redis | Active |

## Environment Variables

| Variable | Purpose | Required | Default |
|----------|---------|----------|---------|
| `DATABASE_URL` | PostgreSQL connection string (used by Prisma) | Yes | — |
| `POSTGRES_HOST` | PostgreSQL host (used by Docker) | No | `localhost` |
| `POSTGRES_PORT` | PostgreSQL port (used by Docker) | No | `5432` (Docker maps to 5433) |
| `POSTGRES_USER` | PostgreSQL username | No | — |
| `POSTGRES_PASSWORD` | PostgreSQL password | No | — |
| `POSTGRES_DB` | PostgreSQL database name | No | `financeos` |
| `NODE_ENV` | Environment mode (development/production) | Yes | `development` |
| `PORT` | Backend server port (legacy, see BACKEND_PORT) | No | `3001` |
| `BACKEND_PORT` | Backend server port | No | `3001` |
| `FRONTEND_PORT` | Frontend port (used for CORS origin) | No | `3000` |
| `JWT_SECRET` | Secret key for JWT token signing | Yes | — (rejects default/short values in production) |
| `JWT_EXPIRES_IN` | JWT token expiration time | No | `24h` |
| `MAX_FILE_SIZE` | Maximum upload file size in bytes | No | `52428800` (50MB) |
| `UPLOAD_PATH` | Directory for file uploads | No | `./uploads` |
| `LOG_LEVEL` | Logging level (debug/info/warn/error) | No | Depends on NODE_ENV |
| `REDIS_URL` | Redis connection string for BullMQ | No (required for GL worker) | `redis://localhost:6379` |
| `VITE_API_URL` | Backend API URL (frontend) | No | `http://localhost:3001` |

## Known Issues

### Critical

1. **JWT_SECRET uses default value in .env**: The `.env` file contains the placeholder `your-super-secret-jwt-key-change-this-in-production` as the actual JWT secret. This is a security risk if the system is ever exposed beyond localhost.

2. **Development auth bypass always active**: The `X-Dev-Bypass-Auth` header bypass in `app.ts` is active whenever `NODE_ENV=development`. There is no separate flag to disable it, meaning anyone who can reach the dev server can bypass authentication.

3. **Inconsistent auth header usage in api.ts**: Some functions in `packages/frontend/src/services/api.ts` use `getAuthHeaders()` (the centralized function), while others (like `fetchCompanyDetails`, `processIndividualPayroll`, `terminateEmployee`, `deleteEmployee`) make raw `fetch()` calls without any auth headers at all. This means these endpoints are either unprotected or rely entirely on the dev bypass header.

### Architectural

4. **Empty packages**: `packages/database/` and `packages/shared/` are empty. The database schema lives in `packages/backend/prisma/` rather than the database package. Shared types are duplicated between frontend and backend rather than centralized.

5. **Monolithic route files**: Several route files contain thousands of lines of business logic mixed with HTTP handling — `payrollRoutes.ts` (3,712 lines), `glUploadRoutes.ts` (2,395 lines), `company.ts` (2,248 lines). These violate separation of concerns.

6. **Large reporting service files**: Reporting services are very large — `DimensionalBSService.ts` (79.5 KB), `CashFlowStatementService.ts` (53.3 KB), `NotesToPLService.ts` (52.6 KB). These likely contain duplicated patterns.

7. **Two Prisma client instances**: Both `config/database.ts` and `config/prisma.ts` create Prisma clients. It is unclear which one is used where, risking connection pool fragmentation.

8. **Frontend strict mode disabled**: `tsconfig.json` has `strict: false`, meaning type safety is not enforced. This allows `any` types and unchecked null access throughout the frontend.

### Suspicious

9. **`html2pdf.js` still in dependencies**: Recent commit messages indicate migration to `@react-pdf/renderer`, but `html2pdf.js` is still listed as a production dependency. May be partially removed.

10. **`axios` installed but possibly unused**: The `api.ts` service layer uses native `fetch()`. `axios` is in `package.json` but may not be actively imported anywhere.

11. **`@hookform/resolvers` without `react-hook-form`**: The resolvers package is installed but `react-hook-form` itself is not in the dependencies. This may indicate an incomplete integration.

12. **`New folder` directories**: Both the root and `packages/` contain directories literally named "New folder". Their purpose is unknown — they may be accidental or contain work-in-progress files.

13. **Root-level SQL and script files**: Several SQL files (`backfill-consolidation-members.sql`, `check-2025-transactions.sql`), PowerShell/bash scripts (`cleanup-uploads.ps1`, `clear-company-data.ps1`), and a database dump (`financeos_backup.dump`) sit in the project root. These appear to be ad-hoc maintenance scripts that should be organized.

14. **`-Kiwanukaphil.env` file**: A file literally named `-Kiwanukaphil.env` exists in the root directory. This appears to be an accidental file or mis-named env file that may contain credentials.

15. **Frontend Zod version mismatch**: Backend uses `zod@^3.23.8` while frontend uses `zod@^4.1.12`. These are different major versions which may have incompatible APIs if shared validation logic is ever introduced.

16. **Almost no tests**: Only one test file exists (`PAYECalculator.config.test.ts`). There is no test framework configured for the frontend.

17. **844 console.log calls**: Per the existing codebase analysis report (`docs/CODEBASE_ANALYSIS_REPORT.md`), there are approximately 844 `console.log` calls across 46 files, despite Pino structured logging being set up.
