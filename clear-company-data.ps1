# PowerShell script to clear company data (transactions and optionally accounts)
# Usage: .\clear-company-data.ps1 -CompanyId <companyId> [-ClearAccounts]

param(
    [Parameter(Mandatory=$true)]
    [string]$CompanyId,

    [Parameter(Mandatory=$false)]
    [switch]$ClearAccounts
)

$ApiUrl = "http://localhost:3001/api/companies"
$ClearAccountsValue = $ClearAccounts.IsPresent

Write-Host "🗑️  Clearing data for company: $CompanyId" -ForegroundColor Yellow
Write-Host "   Clear Transactions: true" -ForegroundColor Cyan
Write-Host "   Clear Accounts: $ClearAccountsValue" -ForegroundColor Cyan
Write-Host ""
Write-Host "⚠️  This action cannot be undone!" -ForegroundColor Red

$confirmation = Read-Host "Are you sure you want to continue? (yes/no)"

if ($confirmation -ne "yes") {
    Write-Host "Operation cancelled." -ForegroundColor Yellow
    exit
}

Write-Host ""
Write-Host "Sending request to API..." -ForegroundColor Cyan

$body = @{
    clearTransactions = $true
    clearAccounts = $ClearAccountsValue
    confirm = $true
} | ConvertTo-Json

try {
    $response = Invoke-RestMethod -Uri "$ApiUrl/$CompanyId/clear-data" `
        -Method Post `
        -Headers @{"Content-Type"="application/json"} `
        -Body $body `
        -ErrorAction Stop

    Write-Host ""
    Write-Host "Response:" -ForegroundColor Cyan
    $response | ConvertTo-Json -Depth 5
    Write-Host ""

    if ($response.success) {
        Write-Host "✅ Data cleared successfully!" -ForegroundColor Green
        Write-Host ""
        Write-Host "Details:" -ForegroundColor Cyan
        Write-Host "  - Transactions deleted: $($response.details.transactionsDeleted)" -ForegroundColor White
        Write-Host "  - Transaction lines deleted: $($response.details.transactionLinesDeleted)" -ForegroundColor White
        Write-Host "  - Upload batches deleted: $($response.details.uploadBatchesDeleted)" -ForegroundColor White
        if ($ClearAccountsValue) {
            Write-Host "  - Accounts deleted: $($response.details.accountsDeleted)" -ForegroundColor White
        }
    } else {
        Write-Host "❌ Failed to clear data." -ForegroundColor Red
        Write-Host "Error: $($response.error)" -ForegroundColor Red
    }
} catch {
    Write-Host ""
    Write-Host "❌ Failed to connect to the API or an error occurred." -ForegroundColor Red
    Write-Host "Error: $($_.Exception.Message)" -ForegroundColor Red
    Write-Host ""
    Write-Host "Make sure:" -ForegroundColor Yellow
    Write-Host "  1. The backend is running on port 3001" -ForegroundColor White
    Write-Host "  2. The company ID is correct" -ForegroundColor White
}
