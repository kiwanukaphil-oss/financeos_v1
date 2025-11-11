-- Migration: Add Intercompany Fields to Account Table
-- Date: 2025-11-09
-- Purpose: Enable intercompany account tagging for consolidated TB elimination

-- Add intercompany fields to accounts table
ALTER TABLE accounts
ADD COLUMN IF NOT EXISTS is_intercompany BOOLEAN DEFAULT FALSE;

ALTER TABLE accounts
ADD COLUMN IF NOT EXISTS intercompany_type VARCHAR(50);

-- Create index for performance (filter intercompany accounts quickly)
CREATE INDEX IF NOT EXISTS idx_accounts_is_intercompany
ON accounts(is_intercompany)
WHERE is_intercompany = TRUE;

-- Add helpful comments
COMMENT ON COLUMN accounts.is_intercompany IS
'Flags account as intercompany - will be EXCLUDED from consolidated trial balance';

COMMENT ON COLUMN accounts.intercompany_type IS
'Type of intercompany account: receivable, payable, revenue, expense, loan';

-- Sample data: Mark common intercompany accounts
-- (You can customize these patterns based on your account code structure)

-- Intercompany Receivables (example: 1100-IC or accounts with "IC" in name)
UPDATE accounts
SET is_intercompany = TRUE, intercompany_type = 'receivable'
WHERE (account_code LIKE '%IC%' OR account_name ILIKE '%intercompany%')
  AND account_type = 'Assets';

-- Intercompany Payables
UPDATE accounts
SET is_intercompany = TRUE, intercompany_type = 'payable'
WHERE (account_code LIKE '%IC%' OR account_name ILIKE '%intercompany%')
  AND account_type = 'Liabilities';

-- Intercompany Revenue
UPDATE accounts
SET is_intercompany = TRUE, intercompany_type = 'revenue'
WHERE (account_code LIKE '%IC%' OR account_name ILIKE '%intercompany%')
  AND account_type = 'Revenue';

-- Intercompany Expense
UPDATE accounts
SET is_intercompany = TRUE, intercompany_type = 'expense'
WHERE (account_code LIKE '%IC%' OR account_name ILIKE '%intercompany%')
  AND account_type = 'Expense';
