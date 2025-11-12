# Company-Specific Tax Configuration Guide

## Overview

The FinanceOS tax system supports **two levels of configuration**:
1. **Jurisdiction-based** (automatic): Based on company's `countryCode`
2. **Company-specific overrides** (manual): Custom tax rules for specific companies

---

## How It Works

### Automatic Selection (Default Behavior)

```
Company.countryCode = 'UG' → Uses Uganda tax configuration
Company.countryCode = 'KE' → Uses Kenya tax configuration
Company.countryCode = 'RW' → Uses Rwanda tax configuration
```

The system automatically fetches the correct configuration based on jurisdiction:

```typescript
// Automatically selects configuration based on company's country
const company = { countryCode: 'KE' }; // Kenyan company
const taxConfig = await TaxConfigurationService.getIncomeTaxConfig('KE');
// Returns: Kenya PAYE (2024) with Kenyan tax brackets
```

---

## Scenario 1: Standard Multi-Jurisdiction Setup

**Goal**: Different companies in different countries use their country's default tax rules.

### Step 1: Label Companies by Country

```sql
-- Uganda companies
UPDATE companies
SET country_code = 'UG'
WHERE name IN ('ABC Uganda Ltd', 'XYZ Kampala Branch');

-- Kenya companies
UPDATE companies
SET country_code = 'KE'
WHERE name IN ('ABC Kenya Ltd', 'XYZ Nairobi Office');

-- Rwanda companies
UPDATE companies
SET country_code = 'RW'
WHERE name = 'ABC Rwanda Ltd';
```

Or via Prisma:

```typescript
// Update multiple companies at once
await prisma.company.updateMany({
  where: {
    name: { in: ['ABC Uganda Ltd', 'XYZ Kampala Branch'] },
  },
  data: {
    countryCode: 'UG',
  },
});

await prisma.company.updateMany({
  where: {
    name: { in: ['ABC Kenya Ltd', 'XYZ Nairobi Office'] },
  },
  data: {
    countryCode: 'KE',
  },
});
```

### Step 2: Create Jurisdiction Configurations

```bash
# Run the seed script (already includes UG and KE)
cd packages/backend
npx ts-node prisma/seeds/taxConfiguration.seed.ts
```

This creates:
- **Uganda**: `jurisdiction = 'UG'`, `isDefault = true`
- **Kenya**: `jurisdiction = 'KE'`, `isDefault = true`

### Step 3: Test

```typescript
// Process payroll for Ugandan employee
const ugandanEmployee = await prisma.employee.findFirst({
  where: { companyId: 'ugandan-company-id' },
});

const calculation = await payrollService.calculatePayroll(
  500000, // Gross salary
  ugandanEmployee,
  'UG', // Jurisdiction
  new Date()
);
// Uses Uganda tax brackets automatically
```

---

## Scenario 2: Company-Specific Override

**Goal**: One specific company needs custom tax rules (e.g., special economic zone, tax holiday).

### Example: ABC Free Zone Ltd (Uganda) has 50% tax reduction

#### Step 1: Create Base Configuration (if not exists)

```sql
-- Ensure Uganda base config exists
INSERT INTO tax_configurations (
  id, jurisdiction, tax_type, config_name,
  effective_from, is_active, is_default,
  calculation_method, currency, tax_brackets, created_at, updated_at
) VALUES (
  gen_random_uuid(),
  'UG',
  'income_tax',
  'Uganda PAYE (2024)',
  '2024-01-01',
  true,
  true,
  'progressive',
  'UGX',
  '[
    {"min": 0, "max": 235000, "rate": 0, "baseAmount": 0, "threshold": 0},
    {"min": 235001, "max": 335000, "rate": 0.1, "baseAmount": 0, "threshold": 235000},
    {"min": 335001, "max": 410000, "rate": 0.2, "baseAmount": 10000, "threshold": 335000},
    {"min": 410001, "max": 10000000, "rate": 0.3, "baseAmount": 25000, "threshold": 410000},
    {"min": 10000001, "max": null, "rate": 0.4, "baseAmount": 2902000, "threshold": 10000000}
  ]'::jsonb,
  NOW(),
  NOW()
) ON CONFLICT DO NOTHING;
```

#### Step 2: Create Company-Specific Override

```sql
-- Get the base tax configuration ID
SELECT id FROM tax_configurations
WHERE jurisdiction = 'UG' AND tax_type = 'income_tax' AND is_default = true;
-- Let's say the ID is: 'base-config-id-123'

-- Get the company ID
SELECT id FROM companies WHERE name = 'ABC Free Zone Ltd';
-- Let's say the ID is: 'company-abc-free-zone'

-- Create company-specific override with custom 50% reduced rates
INSERT INTO company_tax_configurations (
  id,
  company_id,
  tax_configuration_id,
  custom_tax_brackets,
  effective_from,
  effective_to,
  is_active,
  created_at,
  updated_at,
  created_by
) VALUES (
  gen_random_uuid(),
  'company-abc-free-zone',
  'base-config-id-123',
  '[
    {"min": 0, "max": 235000, "rate": 0, "baseAmount": 0, "threshold": 0},
    {"min": 235001, "max": 335000, "rate": 0.05, "baseAmount": 0, "threshold": 235000},
    {"min": 335001, "max": 410000, "rate": 0.10, "baseAmount": 5000, "threshold": 335000},
    {"min": 410001, "max": 10000000, "rate": 0.15, "baseAmount": 12500, "threshold": 410000},
    {"min": 10000001, "max": null, "rate": 0.20, "baseAmount": 1451000, "threshold": 10000000}
  ]'::jsonb,
  '2024-01-01',
  '2029-12-31',
  true,
  NOW(),
  NOW(),
  'admin@financeos.com'
);
```

Or via Prisma:

```typescript
// Step 1: Get base config
const baseConfig = await prisma.taxConfiguration.findFirst({
  where: {
    jurisdiction: 'UG',
    taxType: 'income_tax',
    isDefault: true,
  },
});

// Step 2: Get company
const company = await prisma.company.findUnique({
  where: { name: 'ABC Free Zone Ltd' },
});

// Step 3: Create override with 50% reduced rates
await prisma.companyTaxConfiguration.create({
  data: {
    companyId: company!.id,
    taxConfigurationId: baseConfig!.id,
    effectiveFrom: new Date('2024-01-01'),
    effectiveTo: new Date('2029-12-31'), // 5-year tax holiday
    isActive: true,
    customTaxBrackets: [
      { min: 0, max: 235000, rate: 0, baseAmount: 0, threshold: 0 },
      { min: 235001, max: 335000, rate: 0.05, baseAmount: 0, threshold: 235000 }, // 50% of 10%
      { min: 335001, max: 410000, rate: 0.10, baseAmount: 5000, threshold: 335000 }, // 50% of 20%
      { min: 410001, max: 10000000, rate: 0.15, baseAmount: 12500, threshold: 410000 }, // 50% of 30%
      { min: 10000001, max: null, rate: 0.20, baseAmount: 1451000, threshold: 10000000 }, // 50% of 40%
    ],
    createdBy: 'admin@financeos.com',
  },
});
```

#### Step 3: Verify

```typescript
// Process payroll for ABC Free Zone Ltd employee
const freeZoneEmployee = await prisma.employee.findFirst({
  where: { companyId: company.id },
});

const calculation = await payrollService.calculatePayroll(
  1000000, // Gross salary
  freeZoneEmployee,
  'UG',
  new Date()
);

// Expected: Tax calculated with 50% reduced rates
// Normal UG: UGX 202,000 tax
// Free Zone: UGX 101,000 tax (50% reduction)
```

---

## Scenario 3: Multiple Configurations Per Jurisdiction

**Goal**: Have multiple tax configurations for the same country (e.g., Old vs New tax regime).

### Example: India's Old Tax Regime vs New Tax Regime

```typescript
// Old Tax Regime (higher rates, more deductions)
await prisma.taxConfiguration.create({
  data: {
    jurisdiction: 'IN',
    taxType: 'income_tax',
    configName: 'India PAYE - Old Regime (2024)',
    effectiveFrom: new Date('2024-01-01'),
    isActive: true,
    isDefault: false, // Not the default
    calculationMethod: 'progressive',
    currency: 'INR',
    taxBrackets: [
      { min: 0, max: 250000, rate: 0, baseAmount: 0, threshold: 0 },
      { min: 250001, max: 500000, rate: 0.05, baseAmount: 0, threshold: 250000 },
      { min: 500001, max: 1000000, rate: 0.2, baseAmount: 12500, threshold: 500000 },
      // ... more brackets
    ],
  },
});

// New Tax Regime (lower rates, fewer deductions) - DEFAULT
await prisma.taxConfiguration.create({
  data: {
    jurisdiction: 'IN',
    taxType: 'income_tax',
    configName: 'India PAYE - New Regime (2024)',
    effectiveFrom: new Date('2024-01-01'),
    isActive: true,
    isDefault: true, // This is the default for 'IN'
    calculationMethod: 'progressive',
    currency: 'INR',
    taxBrackets: [
      { min: 0, max: 300000, rate: 0, baseAmount: 0, threshold: 0 },
      { min: 300001, max: 600000, rate: 0.05, baseAmount: 0, threshold: 300000 },
      { min: 600001, max: 900000, rate: 0.1, baseAmount: 15000, threshold: 600000 },
      // ... more brackets
    ],
  },
});

// Assign specific companies to old regime via company override
const oldRegimeConfig = await prisma.taxConfiguration.findFirst({
  where: { jurisdiction: 'IN', configName: { contains: 'Old Regime' } },
});

await prisma.companyTaxConfiguration.create({
  data: {
    companyId: 'company-xyz-india',
    taxConfigurationId: oldRegimeConfig!.id,
    effectiveFrom: new Date('2024-01-01'),
    isActive: true,
    // No customTaxBrackets = uses the Old Regime brackets as-is
  },
});
```

---

## Configuration Priority

The system follows this priority order:

1. **Company-specific override** (`CompanyTaxConfiguration`)
   - If exists and active → Use this
2. **Jurisdiction default** (`TaxConfiguration` where `isDefault = true`)
   - If no company override → Use this
3. **Hardcoded fallback** (`PAYECalculator.DEFAULT_UG_TAX_BRACKETS`)
   - If no database config found → Use this

---

## Viewing Which Configuration Is Being Used

Check the payroll record's `taxRatesSnapshot`:

```typescript
const payrollRecord = await prisma.payrollRecord.findUnique({
  where: { id: 'record-id' },
});

console.log(payrollRecord.taxRatesSnapshot);
// {
//   "jurisdiction": "UG",
//   "nssfRate": 0.05,
//   "whtRate": 0.06,
//   "payeTaxConfig": "Uganda PAYE (2024) (Company Override)",
//   "nssfConfigName": "Uganda NSSF",
//   "calculationDate": "2024-11-12T10:00:00Z",
//   "configEffectiveDate": "2024-01-01T00:00:00Z"
// }
```

If it shows "(Company Override)", that employee's payroll used a company-specific configuration.

---

## Query Examples

### Get all companies using a specific tax configuration

```sql
SELECT c.name, c.country_code, ctc.effective_from, tc.config_name
FROM companies c
INNER JOIN company_tax_configurations ctc ON c.id = ctc.company_id
INNER JOIN tax_configurations tc ON ctc.tax_configuration_id = tc.id
WHERE ctc.is_active = true
ORDER BY c.name;
```

### Get all active tax configurations by jurisdiction

```sql
SELECT jurisdiction, config_name, effective_from, effective_to, is_default
FROM tax_configurations
WHERE is_active = true
ORDER BY jurisdiction, effective_from DESC;
```

### Check if a company has overrides

```sql
SELECT c.name, tc.config_name, ctc.custom_tax_brackets IS NOT NULL as has_custom_brackets
FROM companies c
LEFT JOIN company_tax_configurations ctc ON c.id = ctc.company_id AND ctc.is_active = true
LEFT JOIN tax_configurations tc ON ctc.tax_configuration_id = tc.id
WHERE c.id = 'your-company-id';
```

---

## Summary

| Approach | Use Case | Example |
|----------|----------|---------|
| **Jurisdiction Auto-Select** | Standard multi-country operations | UG companies use UG config, KE companies use KE config |
| **Company Override** | Special tax treatment | Free zones, tax holidays, pilot programs |
| **Multiple Configs per Jurisdiction** | Regime choices | India Old vs New tax regime |

**Best Practice**:
- Start with jurisdiction auto-select (simplest)
- Add company overrides only when needed
- Always document why an override exists in the `description` field

---

**Next Steps**:
1. Set `countryCode` for all companies
2. Run seed script to populate base configurations
3. Add company overrides for special cases
4. Monitor `taxRatesSnapshot` in payroll records to verify correct config usage

