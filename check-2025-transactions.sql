-- Check companies with 2025 transactions
SELECT
    c.id,
    c.name,
    c."functionalCurrency",
    COUNT(ft.id) as transaction_count,
    COUNT(DISTINCT ft."uploadBatchId") as upload_batch_count,
    MIN(ft."transactionDate") as earliest_transaction,
    MAX(ft."transactionDate") as latest_transaction
FROM companies c
LEFT JOIN financial_transactions ft ON c.id = ft."companyId"
WHERE ft."transactionDate" >= '2025-01-01'
  AND ft."transactionDate" < '2026-01-01'
GROUP BY c.id, c.name, c."functionalCurrency"
ORDER BY c.name;
