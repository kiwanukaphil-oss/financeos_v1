# Exchange Rate Bulk Upload via Excel

## Overview
Upload multiple exchange rates at once using an Excel template. Perfect for setting up historical rates or bulk importing rates from external sources.

---

## Features

### **1. Download Template**
- Pre-formatted Excel template with:
  - Required column headers
  - Example data rows
  - Data validation rules
  - Instructions sheet

### **2. Fill Template**
- Add your exchange rates to the template
- Support for multiple currency pairs
- Support for multiple periods
- Support for both closing and average rate types

### **3. Upload & Validate**
- Upload completed template
- System validates all data
- Shows preview before import
- Reports any errors clearly

### **4. Import Results**
- Creates all valid rates
- Skips duplicates automatically
- Shows detailed summary
- Handles errors gracefully

---

## Excel Template Format

### **Sheet 1: Exchange Rates**

| Column | Required | Format | Example | Description |
|--------|----------|--------|---------|-------------|
| **From Currency** | Yes | 3-letter code | KES | Source currency (ISO 4217) |
| **To Currency** | Yes | 3-letter code | USD | Target currency (ISO 4217) |
| **Rate Type** | Yes | closing/average/spot | closing | Type of exchange rate |
| **Period** | Yes | YYYY-MM | 2025-01 | Period in YYYY-MM format |
| **Rate Date** | Yes | YYYY-MM-DD | 2025-01-31 | Effective date of rate |
| **Exchange Rate** | Yes | Decimal | 0.0073 | 1 FROM = X TO |
| **Rate Source** | No | Text | CBK | Source of the rate |
| **Confidence** | No | high/medium/low | high | Confidence level |

### **Sheet 2: Instructions**
- Detailed instructions on how to fill the template
- Examples for different scenarios
- Common mistakes to avoid
- Tips for bulk uploads

---

## Template Example

```
From Currency | To Currency | Rate Type | Period   | Rate Date  | Exchange Rate | Rate Source | Confidence
-------------|-------------|-----------|----------|------------|---------------|-------------|------------
KES          | USD         | closing   | 2024-01  | 2024-01-31 | 0.0076       | CBK         | high
KES          | USD         | closing   | 2024-02  | 2024-02-29 | 0.0075       | CBK         | high
KES          | USD         | closing   | 2024-03  | 2024-03-31 | 0.0074       | CBK         | high
EUR          | USD         | closing   | 2024-01  | 2024-01-31 | 1.0850       | ECB         | high
EUR          | USD         | closing   | 2024-02  | 2024-02-29 | 1.0875       | ECB         | high
GBP          | USD         | closing   | 2024-01  | 2024-01-31 | 1.2650       | BOE         | high
```

---

## User Workflow

### **Step 1: Download Template**

1. Go to **Currency Management** page
2. Click **"Download Template"** button (Excel icon)
3. Save the Excel file to your computer

### **Step 2: Fill Template**

1. Open the downloaded Excel file
2. Read the **Instructions** sheet
3. Fill in the **Exchange Rates** sheet with your data
4. Save the file

**Tips:**
- One row per exchange rate
- Use consistent currency codes (KES, USD, EUR, etc.)
- Period must be YYYY-MM format
- Rate Date must be YYYY-MM-DD format
- Exchange Rate should be decimal (e.g., 0.0073)

### **Step 3: Upload Template**

1. Click **"Upload Rates"** button (Upload icon)
2. Select your filled template
3. Wait for validation

### **Step 4: Review Preview**

System shows preview:
```
Preview of 12 rates to be imported:

✓ Valid Rates: 12
✗ Invalid Rates: 0
⚠ Duplicates: 0 (will be skipped)

Currency Pairs:
  • KES/USD: 6 rates
  • EUR/USD: 4 rates
  • GBP/USD: 2 rates

Periods:
  • 2024-01 to 2024-06

Rate Types:
  • Closing: 12
  • Average: 0
```

### **Step 5: Confirm Import**

Click **"Import Rates"** to proceed

### **Step 6: View Results**

```
✅ Import Complete!

Created: 12 new rates
Skipped: 0 duplicates
Errors: 0

Details:
  • KES/USD 2024-01: 0.0076 (closing)
  • KES/USD 2024-02: 0.0075 (closing)
  • ... (10 more)
```

---

## Validation Rules

### **Required Field Validation**

| Field | Rule | Error Message |
|-------|------|---------------|
| From Currency | Must be 3-letter code | "From Currency is required (Row X)" |
| To Currency | Must be 3-letter code | "To Currency is required (Row X)" |
| Rate Type | Must be closing/average/spot | "Invalid Rate Type (Row X)" |
| Period | Must be YYYY-MM | "Invalid Period format (Row X)" |
| Rate Date | Must be YYYY-MM-DD | "Invalid Rate Date (Row X)" |
| Exchange Rate | Must be positive number | "Invalid Exchange Rate (Row X)" |

### **Data Validation**

1. **Currency Codes**: Must be valid ISO 4217 codes
2. **Period Format**: Must match YYYY-MM (e.g., 2024-01)
3. **Rate Date**: Must be valid date within the period
4. **Exchange Rate**: Must be positive decimal
5. **Rate Type**: Must be one of: closing, average, spot
6. **Confidence**: If provided, must be: high, medium, low

### **Duplicate Detection**

System checks for duplicates based on:
- From Currency
- To Currency
- Period
- Rate Type

If duplicate exists: **Skip** (don't overwrite)

---

## Common Scenarios

### **Scenario 1: Import Historical Closing Rates**

**Goal:** Import 12 months of closing rates for KES/USD

**Template:**
```
From | To  | Type    | Period   | Date       | Rate
-----|-----|---------|----------|------------|--------
KES  | USD | closing | 2024-01  | 2024-01-31 | 0.0076
KES  | USD | closing | 2024-02  | 2024-02-29 | 0.0075
KES  | USD | closing | 2024-03  | 2024-03-31 | 0.0074
... (continue for all 12 months)
```

**After upload:**
1. System creates 12 closing rates
2. Click **"Auto-Calculate Average"** button
3. System generates 11 average rates automatically
4. Total: 23 rates created (12 closing + 11 average)

---

### **Scenario 2: Import Multiple Currency Pairs**

**Goal:** Import Q1 2024 rates for 3 currency pairs

**Template:**
```
From | To  | Type    | Period   | Date       | Rate
-----|-----|---------|----------|------------|--------
KES  | USD | closing | 2024-01  | 2024-01-31 | 0.0076
KES  | USD | closing | 2024-02  | 2024-02-29 | 0.0075
KES  | USD | closing | 2024-03  | 2024-03-31 | 0.0074
EUR  | USD | closing | 2024-01  | 2024-01-31 | 1.0850
EUR  | USD | closing | 2024-02  | 2024-02-29 | 1.0875
EUR  | USD | closing | 2024-03  | 2024-03-31 | 1.0900
GBP  | USD | closing | 2024-01  | 2024-01-31 | 1.2650
GBP  | USD | closing | 2024-02  | 2024-02-29 | 1.2680
GBP  | USD | closing | 2024-03  | 2024-03-31 | 1.2700
```

**Result:** 9 rates imported across 3 currency pairs

---

### **Scenario 3: Import Both Closing and Average**

**Goal:** Import complete rates (closing + average) for 6 months

**Template:**
```
From | To  | Type    | Period   | Date       | Rate
-----|-----|---------|----------|------------|--------
KES  | USD | closing | 2024-01  | 2024-01-31 | 0.0076
KES  | USD | average | 2024-01  | 2024-01-15 | 0.0077
KES  | USD | closing | 2024-02  | 2024-02-29 | 0.0075
KES  | USD | average | 2024-02  | 2024-02-15 | 0.0076
... (continue)
```

**Result:** 12 rates imported (6 closing + 6 average)

---

## Error Handling

### **Validation Errors**

If template has errors, import is blocked:

```
❌ Validation Failed - Cannot Import

Found 3 errors:

Row 5: Invalid Period format "2024-1" (must be YYYY-MM)
Row 8: Exchange Rate must be positive (got: -0.5)
Row 12: From Currency "XXX" is not a valid currency code

Please fix errors and upload again.
```

### **Partial Success**

If some rows are invalid but others are valid:

```
⚠️ Import Completed with Warnings

Created: 10 rates
Skipped: 2 duplicates
Errors: 3 invalid rows

Invalid rows were skipped:
  • Row 5: Invalid period format
  • Row 8: Negative exchange rate
  • Row 12: Invalid currency code

Valid rates have been imported. Fix errors and re-upload to add remaining rates.
```

---

## Best Practices

### ✅ **DO:**

1. **Download fresh template each time**
   - Ensures correct format
   - Includes latest instructions
   - Has proper validation

2. **Fill all required columns**
   - From Currency
   - To Currency
   - Rate Type
   - Period
   - Rate Date
   - Exchange Rate

3. **Use consistent formats**
   - Currencies: Always 3 letters uppercase (KES, USD)
   - Period: Always YYYY-MM (2024-01)
   - Date: Always YYYY-MM-DD (2024-01-31)
   - Rate: Decimal without formatting (0.0073)

4. **Import closing rates first**
   - Upload only closing rates
   - Then use Auto-Calculate for averages
   - Saves manual data entry

5. **Verify before upload**
   - Check for typos
   - Verify rate values are reasonable
   - Ensure dates are correct

### ❌ **DON'T:**

1. **Don't modify column headers**
   - Keep exact template format
   - Don't rename columns
   - Don't reorder columns

2. **Don't use formatted numbers**
   - ✗ "0.0073" (with quotes)
   - ✗ 0.73% (percentage)
   - ✓ 0.0073 (plain decimal)

3. **Don't include formulas**
   - Use calculated values
   - Paste as values only
   - No Excel formulas

4. **Don't leave gaps**
   - No empty rows between data
   - All data rows must be consecutive
   - Start from row 2 (after headers)

5. **Don't mix period formats**
   - ✗ "Jan 2024", "2024/01", "01-2024"
   - ✓ "2024-01" (always)

---

## Advanced Features

### **Bulk Update**

To update existing rates:
1. Export current rates
2. Modify in Excel
3. Upload with "overwrite" option

### **Rate Source Mapping**

Common sources are pre-configured:
- CBK (Central Bank of Kenya)
- BOU (Bank of Uganda)
- ECB (European Central Bank)
- BOE (Bank of England)
- FED (Federal Reserve)
- Custom sources allowed

### **Validation Preview**

Before import, system shows:
- Total rates to import
- Currency pairs coverage
- Period range
- Rate type breakdown
- Duplicate detection
- Missing average rates warning

---

## Troubleshooting

### **Q: Upload fails with "Invalid file format"**

**Solution:**
- Ensure file is .xlsx or .xls
- Don't save as .csv
- Use fresh downloaded template
- Don't modify template structure

---

### **Q: Some rates are marked as duplicates**

**Reason:** Rates with same From/To/Period/Type already exist

**Solution:**
- This is normal and safe
- Existing rates won't be overwritten
- Check existing rates in Currency Management
- Delete old rates if you want to replace them

---

### **Q: Import succeeds but consolidation still fails**

**Check:**
1. Do you have BOTH closing and average rates?
2. Are rates marked as Active?
3. Do periods exactly match consolidation period?
4. Are currency pairs correct for your group?

**Solution:**
- Run validation endpoint to check
- Use Auto-Calculate to generate missing averages
- Check Currency Management page for completeness

---

### **Q: Template download doesn't work**

**Try:**
1. Check browser pop-up blocker
2. Try different browser
3. Check file download permissions
4. Contact system administrator

---

## API Endpoints

### **Download Template**
```http
GET /api/companies/exchange-rates/template
Response: Excel file download
```

### **Upload Rates**
```http
POST /api/companies/exchange-rates/bulk-upload
Content-Type: multipart/form-data

Body: {
  file: <Excel file>
}

Response: {
  success: true,
  created: 12,
  skipped: 2,
  errors: [],
  rates: [...]
}
```

### **Validate Before Upload**
```http
POST /api/companies/exchange-rates/validate-upload
Content-Type: multipart/form-data

Body: {
  file: <Excel file>
}

Response: {
  valid: true,
  totalRows: 12,
  validRows: 12,
  invalidRows: [],
  duplicates: 0,
  preview: [...]
}
```

---

## Summary

**Time Savings:**
- Manual entry: 2-3 minutes per rate
- Bulk upload: Seconds for hundreds of rates
- Example: 100 rates = **3-5 hours saved**

**Error Reduction:**
- Pre-validated format
- Automatic duplicate detection
- Clear error messages
- Preview before import

**Perfect for:**
- ✅ Historical data import
- ✅ Year-end setup
- ✅ Multiple currency pairs
- ✅ Migrating from other systems
- ✅ Bulk rate updates

---

**Document Version:** 1.0
**Last Updated:** 2025-01-11
**System:** FinanceOS V2
