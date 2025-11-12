# Tax Configuration System - Quick Start Guide

## What Was Built

A complete database-driven tax configuration system with admin UI that allows you to manage payroll tax rules without code deployments.

### Features Implemented

✅ **Backend Infrastructure**
- Database models for tax configurations (PAYE, NSSF, WHT)
- Company-specific tax override support
- RESTful API endpoints for CRUD operations
- Automatic configuration caching (1-hour TTL)
- Configuration versioning with effective dates
- Audit trail for all changes

✅ **Frontend Admin UI**
- Tax Configuration Manager module
- List view with filtering by jurisdiction and tax type
- Visual tax bracket builder
- Support for progressive tax brackets
- Multi-jurisdiction support (UG, KE, RW, TZ, etc.)
- Configuration duplication feature

✅ **Seed Data**
- Uganda PAYE (2024) with 5 tax brackets
- Uganda NSSF (5% employee, 10% employer)
- Uganda WHT (6% for professional services)
- Kenya PAYE (2024) with 5 tax brackets
- Kenya NSSF (6% each with salary cap)
- Kenya NHIF (tiered contributions)

---

## How to Access the Admin UI

### Step 1: Ensure Servers Are Running

**Backend** (should be on port 3001):
```bash
cd packages/backend
npm run dev
```

**Frontend** (check which port it's running on, likely 3000-3004):
```bash
cd packages/frontend
npm run dev
```

### Step 2: Access the Application

1. Open your browser to: `http://localhost:3004` (or whatever port Vite shows)
2. Look for the new **"Tax Configuration"** module in the left sidebar (with the Settings icon)
3. Click on "Tax Configuration" to open the manager

### Step 3: Explore Existing Configurations

The seed script has already populated:
- **2 Income Tax (PAYE) configurations** (Uganda and Kenya)
- **3 Social Security configurations** (Uganda NSSF, Kenya NSSF, Kenya NHIF)

---

## How to Use the Admin UI

### Viewing Configurations

1. Navigate to the Tax Configuration module
2. Use filters to narrow down by:
   - **Jurisdiction** (UG, KE, RW, TZ, etc.)
   - **Tax Type** (Income Tax, Social Security, Withholding Tax)
3. Click **"View"** on any configuration to see full details including:
   - All tax brackets with formulas
   - Example calculations
   - Effective dates
   - Audit information

### Creating a New Tax Configuration

1. Click the **"New Configuration"** button
2. Fill in basic information:
   - Jurisdiction (e.g., "RW" for Rwanda)
   - Tax Type (Income Tax, Social Security, Withholding Tax)
   - Configuration Name (e.g., "Rwanda PAYE (2024)")
   - Description
   - Effective From/To dates
   - Currency
   - Calculation Method (Progressive, Flat, Tiered)
   - Regulatory Reference (optional)
3. Build Tax Brackets:
   - Click **"Add Bracket"** to add a new tax bracket
   - For each bracket, enter:
     - **Min Amount**: Start of the bracket range
     - **Max Amount**: End of the bracket range (leave empty for infinity)
     - **Tax Rate**: As a decimal (e.g., 0.1 for 10%)
     - **Base Amount**: Cumulative tax from previous brackets
     - **Threshold**: Income level where this rate starts applying
4. Click **"Create Configuration"**

### Editing a Configuration

1. Click **"Edit"** on any configuration
2. Modify the fields (note: jurisdiction and tax type cannot be changed)
3. Click **"Update Configuration"**

### Deactivating a Configuration

1. Click **"Delete"** on any configuration
2. Confirm the action
3. The configuration will be marked as inactive (soft delete)

---

## Progressive Tax Bracket Example

Here's how to set up a simple 3-bracket progressive tax system:

**Example: Simplified Tax System**
- 0 - 100,000: 0% (tax-free)
- 100,001 - 500,000: 10%
- 500,001 and above: 20%

**Bracket 1:**
- Min: 0
- Max: 100000
- Rate: 0 (0%)
- Base Amount: 0
- Threshold: 0

**Bracket 2:**
- Min: 100001
- Max: 500000
- Rate: 0.1 (10%)
- Base Amount: 0 (no tax from previous bracket)
- Threshold: 100000 (start calculating from UGX 100,000)

**Bracket 3:**
- Min: 500001
- Max: (leave empty for infinity)
- Rate: 0.2 (20%)
- Base Amount: 40000 (tax from bracket 2: (500000-100000) × 0.1 = 40,000)
- Threshold: 500000 (start calculating from UGX 500,000)

### Tax Calculation Formula

For any bracket:
```
Tax = Base Amount + (Income - Threshold) × Rate
```

Example for UGX 1,000,000 income (falls in Bracket 3):
```
Tax = 40,000 + (1,000,000 - 500,000) × 0.2
    = 40,000 + 500,000 × 0.2
    = 40,000 + 100,000
    = UGX 140,000
```

---

## Company-Specific Configuration

### Scenario: ABC Free Zone Ltd needs 50% tax reduction

**Step 1: Ensure company has country code set**
```sql
UPDATE companies
SET country_code = 'UG'
WHERE name = 'ABC Free Zone Ltd';
```

**Step 2: Create company override via API or SQL**
```bash
# Get the company ID and base config ID first
curl -X POST http://localhost:3001/api/admin/company-tax-configurations \
  -H "Content-Type: application/json" \
  -d '{
    "companyId": "your-company-id",
    "taxConfigurationId": "uganda-paye-config-id",
    "effectiveFrom": "2024-01-01",
    "effectiveTo": "2029-12-31",
    "isActive": true,
    "customTaxBrackets": [
      {"min": 0, "max": 235000, "rate": 0, "baseAmount": 0, "threshold": 0},
      {"min": 235001, "max": 335000, "rate": 0.05, "baseAmount": 0, "threshold": 235000},
      {"min": 335001, "max": 410000, "rate": 0.10, "baseAmount": 5000, "threshold": 335000},
      {"min": 410001, "max": 10000000, "rate": 0.15, "baseAmount": 12500, "threshold": 410000},
      {"min": 10000001, "max": null, "rate": 0.20, "baseAmount": 1451000, "threshold": 10000000}
    ]
  }'
```

---

## API Endpoints Reference

### Tax Configurations

```bash
# List all configurations
GET /api/admin/tax-configurations

# Filter by jurisdiction
GET /api/admin/tax-configurations?jurisdiction=UG

# Filter by tax type
GET /api/admin/tax-configurations?taxType=income_tax

# Get single configuration
GET /api/admin/tax-configurations/:id

# Create new configuration
POST /api/admin/tax-configurations
Content-Type: application/json
{
  "jurisdiction": "UG",
  "taxType": "income_tax",
  "configName": "Uganda PAYE (2025)",
  "effectiveFrom": "2025-01-01",
  "taxBrackets": [...]
}

# Update configuration
PUT /api/admin/tax-configurations/:id

# Deactivate configuration
DELETE /api/admin/tax-configurations/:id
```

### Social Security Configurations

```bash
# List all social security configs
GET /api/admin/social-security-configurations

# Filter by jurisdiction
GET /api/admin/social-security-configurations?jurisdiction=KE

# Filter by scheme
GET /api/admin/social-security-configurations?schemeName=NSSF
```

### Utility Endpoints

```bash
# Get all available jurisdictions
GET /api/admin/tax-configurations/jurisdictions

# Clear configuration cache
POST /api/admin/tax-configurations/cache/clear
```

---

## Testing the System

### 1. Test API Directly

```bash
# Check Uganda configurations
curl http://localhost:3001/api/admin/tax-configurations?jurisdiction=UG | python -m json.tool

# Check Kenya configurations
curl http://localhost:3001/api/admin/tax-configurations?jurisdiction=KE | python -m json.tool

# Check NSSF configurations
curl http://localhost:3001/api/admin/social-security-configurations?schemeName=NSSF | python -m json.tool
```

### 2. Test Payroll Calculation with Config

```bash
# Process payroll for a Ugandan employee
# The system will automatically fetch Uganda PAYE configuration
POST /api/payroll/records
{
  "employeeId": "employee-id",
  "companyId": "company-id",
  "period": "2024-11",
  "grossSalary": 500000
}

# Check the payroll record's taxRatesSnapshot field
# It will show which configuration was used
GET /api/payroll/records/:id
```

---

## Troubleshooting

### Issue: Configuration Not Showing in UI

**Check:**
1. Backend server is running on port 3001
2. Frontend is making requests to correct API endpoint
3. Database connection is working
4. Seed script completed successfully

**Solution:**
```bash
# Re-run seed script
cd packages/backend
npx ts-node prisma/seeds/taxConfiguration.seed.ts

# Check API directly
curl http://localhost:3001/api/admin/tax-configurations
```

### Issue: Wrong Tax Amount Calculated

**Check:**
1. Which configuration was used (look at `taxRatesSnapshot` in payroll record)
2. Company's `countryCode` is set correctly
3. Effective dates match the payroll period
4. Tax bracket rates and thresholds are correct

**Debug:**
```typescript
// Check what config was loaded
const taxConfig = await TaxConfigurationService.getIncomeTaxConfig(
  'UG',
  new Date(),
  companyId
);
console.log('Loaded tax config:', taxConfig);
```

### Issue: Cache Not Refreshing

**Solution:**
```bash
# Clear cache via API
curl -X POST http://localhost:3001/api/admin/tax-configurations/cache/clear

# Or restart backend server
cd packages/backend
# Stop server (Ctrl+C)
npm run dev
```

---

## Next Steps

### Immediate
1. ✅ Access the Tax Configuration module in the UI
2. ✅ Review existing Uganda and Kenya configurations
3. ✅ Create a test configuration for another country
4. ✅ Update company country codes in database

### Short Term
1. Add tax configurations for Rwanda, Tanzania, Nigeria
2. Set up company-specific overrides for special economic zones
3. Configure WHT rates for different payment types
4. Test payroll calculations with different configurations

### Long Term
1. Build approval workflow for configuration changes
2. Add email notifications for upcoming tax rate changes
3. Implement configuration change history view
4. Add bulk import/export for tax configurations

---

## Documentation Files

- [TAX_CONFIGURATION_GUIDE.md](TAX_CONFIGURATION_GUIDE.md) - Complete technical documentation
- [ADMIN_UI_TAX_CONFIG.md](ADMIN_UI_TAX_CONFIG.md) - Admin UI implementation details
- [TAX_CONFIG_COMPANY_TAGGING_GUIDE.md](TAX_CONFIG_COMPANY_TAGGING_GUIDE.md) - Company-specific configuration guide

---

## Support

**Backend API Routes:** `packages/backend/src/routes/admin/taxConfigRoutes.ts`
**Frontend UI:** `packages/frontend/src/components/admin/TaxConfigurationManager.tsx`
**Service Layer:** `packages/backend/src/services/payroll/TaxConfigurationService.ts`
**Database Schema:** `packages/backend/prisma/schema.prisma` (lines 997-1162)

---

**System Status:** ✅ Fully Operational
**Last Updated:** November 12, 2025
**Version:** 1.0.0
