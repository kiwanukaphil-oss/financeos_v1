-- Migration: Add Consolidated Trial Balance Support
-- Date: 2025-11-09
-- Purpose: Enable account-level consolidated TB with intercompany elimination

-- 1. Add intercompany fields to Account table
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS is_intercompany BOOLEAN DEFAULT FALSE;
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS intercompany_type VARCHAR(50); -- 'receivable', 'payable', 'revenue', 'expense', 'loan'
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS intercompany_counterparty VARCHAR(255); -- Company ID
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS eliminate_on_consolidation BOOLEAN DEFAULT TRUE;
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS consolidation_account_code VARCHAR(50); -- Standardized code in group COA

-- 2. Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_accounts_is_intercompany ON accounts(is_intercompany) WHERE is_intercompany = TRUE;
CREATE INDEX IF NOT EXISTS idx_accounts_consolidation_code ON accounts(consolidation_account_code) WHERE consolidation_account_code IS NOT NULL;

-- 3. Create ConsolidatedChartOfAccounts table
CREATE TABLE IF NOT EXISTS consolidated_chart_of_accounts (
  id VARCHAR(255) PRIMARY KEY,
  consolidation_group_id VARCHAR(255) NOT NULL,

  -- Account identification
  account_code VARCHAR(50) NOT NULL,
  account_name VARCHAR(255) NOT NULL,
  account_type VARCHAR(50) NOT NULL, -- Assets, Liabilities, Equity, Revenue, Expense
  normal_balance VARCHAR(10) NOT NULL, -- debit, credit

  -- Classification
  financial_statement_category VARCHAR(100),
  reporting_line_item VARCHAR(255),

  -- Hierarchy
  parent_account_code VARCHAR(50),
  account_level INTEGER DEFAULT 0,

  -- Properties
  is_active BOOLEAN DEFAULT TRUE,
  sort_order INTEGER,

  -- Audit
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  created_by VARCHAR(255),

  UNIQUE(consolidation_group_id, account_code),
  FOREIGN KEY (consolidation_group_id) REFERENCES consolidation_groups(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_consol_coa_group ON consolidated_chart_of_accounts(consolidation_group_id);
CREATE INDEX IF NOT EXISTS idx_consol_coa_code ON consolidated_chart_of_accounts(consolidation_group_id, account_code);

-- 4. Create ConsolidatedTrialBalance table
CREATE TABLE IF NOT EXISTS consolidated_trial_balance (
  id VARCHAR(255) PRIMARY KEY,

  -- Identification
  consolidation_group_id VARCHAR(255) NOT NULL,
  period VARCHAR(20) NOT NULL, -- "2025-11"
  consolidated_account_code VARCHAR(50) NOT NULL,

  -- Balances in consolidation currency
  debit_balance DECIMAL(15,2) DEFAULT 0,
  credit_balance DECIMAL(15,2) DEFAULT 0,
  net_balance DECIMAL(15,2) DEFAULT 0,

  -- Breakdown by source
  pre_elimination_balance DECIMAL(15,2) DEFAULT 0,
  elimination_adjustment DECIMAL(15,2) DEFAULT 0,

  -- Metadata
  consolidation_currency VARCHAR(10),
  account_type VARCHAR(50),
  account_name VARCHAR(255),

  -- Audit
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  consolidation_run_id VARCHAR(255),

  UNIQUE(consolidation_group_id, period, consolidated_account_code),
  FOREIGN KEY (consolidation_group_id) REFERENCES consolidation_groups(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_consol_tb_group_period ON consolidated_trial_balance(consolidation_group_id, period);
CREATE INDEX IF NOT EXISTS idx_consol_tb_account_code ON consolidated_trial_balance(consolidated_account_code);

-- 5. Create ConsolidatedTrialBalanceDetail table
CREATE TABLE IF NOT EXISTS consolidated_trial_balance_detail (
  id VARCHAR(255) PRIMARY KEY,

  consolidated_tb_id VARCHAR(255) NOT NULL,
  source_company_id VARCHAR(255) NOT NULL,
  source_account_code VARCHAR(50) NOT NULL,

  -- Original amounts
  original_currency VARCHAR(10),
  original_debit DECIMAL(15,2) DEFAULT 0,
  original_credit DECIMAL(15,2) DEFAULT 0,

  -- Translated amounts
  exchange_rate DECIMAL(10,6),
  rate_type VARCHAR(20), -- 'closing', 'average', 'historical'
  translated_debit DECIMAL(15,2) DEFAULT 0,
  translated_credit DECIMAL(15,2) DEFAULT 0,

  -- Ownership adjustment
  ownership_percentage DECIMAL(5,2),
  adjusted_debit DECIMAL(15,2) DEFAULT 0,
  adjusted_credit DECIMAL(15,2) DEFAULT 0,

  -- Elimination
  is_eliminated BOOLEAN DEFAULT FALSE,
  elimination_amount DECIMAL(15,2),

  FOREIGN KEY (consolidated_tb_id) REFERENCES consolidated_trial_balance(id) ON DELETE CASCADE,
  FOREIGN KEY (source_company_id) REFERENCES companies(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_consol_tb_detail_tb ON consolidated_trial_balance_detail(consolidated_tb_id);
CREATE INDEX IF NOT EXISTS idx_consol_tb_detail_company ON consolidated_trial_balance_detail(source_company_id);

-- 6. Add average exchange rate support to global_exchange_rates
-- Note: The table already supports rate_type, just ensure we have both closing and average rates

-- Comments for reference
COMMENT ON COLUMN accounts.is_intercompany IS 'Flags account as intercompany for automatic elimination';
COMMENT ON COLUMN accounts.intercompany_type IS 'Type of intercompany account: receivable, payable, revenue, expense, loan';
COMMENT ON COLUMN accounts.consolidation_account_code IS 'Maps to standardized account code in consolidated COA';
COMMENT ON TABLE consolidated_trial_balance IS 'Stores consolidated trial balance by account for each period';
COMMENT ON TABLE consolidated_trial_balance_detail IS 'Stores source company details for each consolidated TB line';
