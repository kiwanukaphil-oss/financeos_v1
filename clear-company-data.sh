#!/bin/bash

# Script to clear company data (transactions and optionally accounts)
# Usage: ./clear-company-data.sh <companyId> [clear-accounts]

COMPANY_ID=$1
CLEAR_ACCOUNTS=${2:-false}  # Default to false if not provided
API_URL="http://localhost:3001/api/companies"

if [ -z "$COMPANY_ID" ]; then
    echo "Usage: ./clear-company-data.sh <companyId> [clear-accounts]"
    echo ""
    echo "Examples:"
    echo "  ./clear-company-data.sh abc123              # Clear only transactions"
    echo "  ./clear-company-data.sh abc123 true         # Clear transactions AND accounts"
    exit 1
fi

echo "🗑️  Clearing data for company: $COMPANY_ID"
echo "   Clear Transactions: true"
echo "   Clear Accounts: $CLEAR_ACCOUNTS"
echo ""
echo "⚠️  This action cannot be undone!"
read -p "Are you sure you want to continue? (yes/no): " confirmation

if [ "$confirmation" != "yes" ]; then
    echo "Operation cancelled."
    exit 0
fi

echo ""
echo "Sending request to API..."

# Make the API call
response=$(curl -s -X POST "$API_URL/$COMPANY_ID/clear-data" \
  -H "Content-Type: application/json" \
  -d "{
    \"clearTransactions\": true,
    \"clearAccounts\": $CLEAR_ACCOUNTS,
    \"confirm\": true
  }")

# Check if curl succeeded
if [ $? -eq 0 ]; then
    echo ""
    echo "Response:"
    echo "$response" | jq '.' 2>/dev/null || echo "$response"
    echo ""

    # Check if the operation was successful
    if echo "$response" | grep -q '"success":true' || echo "$response" | grep -q '"success": true'; then
        echo "✅ Data cleared successfully!"
    else
        echo "❌ Failed to clear data. Check the response above for details."
    fi
else
    echo "❌ Failed to connect to the API. Make sure the backend is running on port 3001."
fi
