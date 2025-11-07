-- Add performance indexes for critical queries
-- This migration significantly improves query performance as data grows

-- Accounts table indexes
CREATE INDEX IF NOT EXISTS "accounts_companyId_idx" ON "accounts"("companyId");
CREATE INDEX IF NOT EXISTS "accounts_accountType_idx" ON "accounts"("accountType");
CREATE INDEX IF NOT EXISTS "accounts_isActive_idx" ON "accounts"("isActive");
CREATE INDEX IF NOT EXISTS "accounts_approvalStatus_idx" ON "accounts"("approvalStatus");

-- UploadBatch table indexes
CREATE INDEX IF NOT EXISTS "upload_batches_companyId_idx" ON "upload_batches"("companyId");
CREATE INDEX IF NOT EXISTS "upload_batches_companyId_uploadedAt_idx" ON "upload_batches"("companyId", "uploadedAt");
CREATE INDEX IF NOT EXISTS "upload_batches_processingStatus_idx" ON "upload_batches"("processingStatus");
CREATE INDEX IF NOT EXISTS "upload_batches_validationStatus_idx" ON "upload_batches"("validationStatus");

-- InvalidTransactionRecord table indexes
CREATE INDEX IF NOT EXISTS "invalid_transaction_records_uploadBatchId_idx" ON "invalid_transaction_records"("uploadBatchId");
CREATE INDEX IF NOT EXISTS "invalid_transaction_records_companyId_idx" ON "invalid_transaction_records"("companyId");
CREATE INDEX IF NOT EXISTS "invalid_transaction_records_companyId_createdAt_idx" ON "invalid_transaction_records"("companyId", "createdAt");

-- FinancialTransaction table indexes (CRITICAL for performance)
CREATE INDEX IF NOT EXISTS "financial_transactions_companyId_idx" ON "financial_transactions"("companyId");
CREATE INDEX IF NOT EXISTS "financial_transactions_companyId_period_idx" ON "financial_transactions"("companyId", "period");
CREATE INDEX IF NOT EXISTS "financial_transactions_companyId_transactionDate_idx" ON "financial_transactions"("companyId", "transactionDate");
CREATE INDEX IF NOT EXISTS "financial_transactions_uploadBatchId_idx" ON "financial_transactions"("uploadBatchId");
CREATE INDEX IF NOT EXISTS "financial_transactions_referenceNumber_idx" ON "financial_transactions"("referenceNumber");
CREATE INDEX IF NOT EXISTS "financial_transactions_period_idx" ON "financial_transactions"("period");
CREATE INDEX IF NOT EXISTS "financial_transactions_transactionDate_idx" ON "financial_transactions"("transactionDate");

-- TransactionLine table indexes (CRITICAL for performance)
CREATE INDEX IF NOT EXISTS "transaction_lines_transactionId_idx" ON "transaction_lines"("transactionId");
CREATE INDEX IF NOT EXISTS "transaction_lines_accountId_idx" ON "transaction_lines"("accountId");
CREATE INDEX IF NOT EXISTS "transaction_lines_expenseFunction_idx" ON "transaction_lines"("expenseFunction");
CREATE INDEX IF NOT EXISTS "transaction_lines_revenueType_idx" ON "transaction_lines"("revenueType");
CREATE INDEX IF NOT EXISTS "transaction_lines_businessSegment_idx" ON "transaction_lines"("businessSegment");
CREATE INDEX IF NOT EXISTS "transaction_lines_department_idx" ON "transaction_lines"("department");

-- Employee table indexes
CREATE INDEX IF NOT EXISTS "employees_companyId_idx" ON "employees"("companyId");
CREATE INDEX IF NOT EXISTS "employees_status_idx" ON "employees"("status");
CREATE INDEX IF NOT EXISTS "employees_expenseClassification_idx" ON "employees"("expenseClassification");
CREATE INDEX IF NOT EXISTS "employees_companyId_status_idx" ON "employees"("companyId", "status");

-- PayrollRecord table indexes
CREATE INDEX IF NOT EXISTS "payroll_records_employeeId_idx" ON "payroll_records"("employeeId");
CREATE INDEX IF NOT EXISTS "payroll_records_companyId_idx" ON "payroll_records"("companyId");
CREATE INDEX IF NOT EXISTS "payroll_records_period_idx" ON "payroll_records"("period");
CREATE INDEX IF NOT EXISTS "payroll_records_expenseFunction_idx" ON "payroll_records"("expenseFunction");
CREATE INDEX IF NOT EXISTS "payroll_records_companyId_period_idx" ON "payroll_records"("companyId", "period");

-- GlobalExchangeRate table indexes
CREATE INDEX IF NOT EXISTS "global_exchange_rates_fromCurrency_toCurrency_idx" ON "global_exchange_rates"("fromCurrency", "toCurrency");
CREATE INDEX IF NOT EXISTS "global_exchange_rates_period_idx" ON "global_exchange_rates"("period");
CREATE INDEX IF NOT EXISTS "global_exchange_rates_isActive_idx" ON "global_exchange_rates"("isActive");
CREATE INDEX IF NOT EXISTS "global_exchange_rates_rateDate_idx" ON "global_exchange_rates"("rateDate");

-- ConsolidationGroup table indexes
CREATE INDEX IF NOT EXISTS "consolidation_groups_parentCompanyId_idx" ON "consolidation_groups"("parentCompanyId");
CREATE INDEX IF NOT EXISTS "consolidation_groups_isActive_idx" ON "consolidation_groups"("isActive");

-- ConsolidationGroupMember table indexes
CREATE INDEX IF NOT EXISTS "consolidation_group_members_consolidationGroupId_idx" ON "consolidation_group_members"("consolidationGroupId");
CREATE INDEX IF NOT EXISTS "consolidation_group_members_companyId_idx" ON "consolidation_group_members"("companyId");
CREATE INDEX IF NOT EXISTS "consolidation_group_members_memberStatus_idx" ON "consolidation_group_members"("memberStatus");
