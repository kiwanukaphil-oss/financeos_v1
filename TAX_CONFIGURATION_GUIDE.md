# Tax Configuration System - Technical Guide

## Overview

The FinanceOS Tax Configuration System provides a **world-class, database-driven approach** to managing payroll tax rules. Instead of hardcoding tax brackets, NSSF rates, and withholding tax percentages in code, all rules are stored in the database and can be updated by administrators without requiring code deployments.

## Why This Matters

### Before (Hardcoded Approach)
```typescript
// ❌ Hardcoded - requires code deployment to change
const NSSF_RATE = 0.05; // 5%
const WHT_RATE = 0.06; // 6%
const TAX_BRACKETS = [
  { min: 0, max: 235000, rate: 0 },
  { min: 235001, max: 335000, rate: 0.10 },
  // ...
];
```

**Problems:**
- Annual tax bracket changes require code deployments
- Multi-jurisdiction expansion requires separate code paths
- Testing edge cases is difficult
- No audit trail for configuration changes
- Risk of production errors during updates

### After (Configuration-Driven)
```typescript
// ✅ Configuration-driven - updates via admin UI
const taxConfig = await TaxConfigurationService.getIncomeTaxConfig('UG', payDate);
const nssfConfig = await TaxConfigurationService.getSocialSecurityConfig('UG', 'NSSF', payDate);
const result = PAYECalculator.calculatePAYE(grossSalary, taxConfig.taxBrackets);
```

**Benefits:**
- ✅ Zero-downtime configuration updates
- ✅ Historical versioning (effective dates)
- ✅ Multi-jurisdiction support out of the box
- ✅ Database audit trail
- ✅ Safe rollback to previous configurations

---

## Architecture

### Database Models

#### 1. **TaxConfiguration** (Income Tax / PAYE)
Stores progressive tax brackets for different jurisdictions.

```prisma
model TaxConfiguration {
  id            String   @id @default(cuid())
  jurisdiction  String   // 'UG', 'KE', 'RW', etc.
  taxType       String   // 'income_tax'
  configName    String   // 'Uganda PAYE (2024)'
  taxBrackets   Json     // Progressive tax brackets
  effectiveFrom DateTime
  effectiveTo   DateTime?
  isActive      Boolean
  isDefault     Boolean
}
```

**Tax Brackets JSON Structure:**
```json
[
  {
    "min": 0,
    "max": 235000,
    "rate": 0,
    "baseAmount": 0,
    "threshold": 0
  },
  {
    "min": 235001,
    "max": 335000,
    "rate": 0.1,
    "baseAmount": 0,
    "threshold": 235000
  }
]
```

#### 2. **SocialSecurityConfiguration** (NSSF, NHIF, Pension)
Stores social security rates and contribution limits.

```prisma
model SocialSecurityConfiguration {
  id                     String
  jurisdiction           String
  schemeName             String  // 'NSSF', 'NHIF'
  employeeRate           Decimal // 0.0500 (5%)
  employerRate           Decimal // 0.1000 (10%)
  calculationBase        String  // 'gross_salary'
  hasMinimumContribution Boolean
  minimumContribution    Decimal?
  hasMaximumContribution Boolean
  maximumContribution    Decimal?
  hasSalaryCap           Boolean
  salaryCap              Decimal?
  effectiveFrom          DateTime
  effectiveTo            DateTime?
}
```

#### 3. **WithholdingTaxConfiguration** (Contractor WHT)
Stores withholding tax rates for different payment types.

```prisma
model WithholdingTaxConfiguration {
  id                    String
  jurisdiction          String
  whtType               String   // 'professional_services'
  whtRate               Decimal  // 0.0600 (6%)
  calculationBase       String   // 'gross_payment'
  hasExemptionThreshold Boolean
  exemptionThreshold    Decimal?
  effectiveFrom         DateTime
  effectiveTo           DateTime?
}
```

---

## Usage Guide

### 1. **Setting Up Initial Configurations**

Run the seed script to populate default configurations:

```bash
cd packages/backend
npx ts-node prisma/seeds/taxConfiguration.seed.ts
```

This will create:
- Uganda PAYE (2024) with progressive tax brackets
- Uganda NSSF (5% employee, 10% employer)
- Uganda WHT (6% for professional services)
- Kenya PAYE, NSSF, and NHIF (as examples)

### 2. **Using Configuration in Payroll Service**

The `PayrollService` now automatically fetches configurations:

```typescript
// Automatic configuration loading based on company jurisdiction
const calculation = await payrollService.calculatePayroll(
  grossSalary,
  employee,
  'UG',          // Jurisdiction
  new Date(),    // Pay date (determines which config version to use)
  overrides      // Optional manual overrides
);
```

**How it works:**
1. Service checks company's `countryCode` to determine jurisdiction
2. Fetches active tax configuration for that jurisdiction and date
3. Uses configuration to calculate PAYE, NSSF, and WHT
4. Falls back to default Uganda rates if configuration not found
5. Stores configuration snapshot in `PayrollRecord.taxRatesSnapshot` for audit trail

### 3. **Using Configuration in PAYECalculator**

Direct usage of the calculator with custom brackets:

```typescript
import { PAYECalculator } from './PAYECalculator';
import { TaxConfigurationService } from './TaxConfigurationService';

// Load configuration from database
const taxConfig = await TaxConfigurationService.getIncomeTaxConfig('KE', new Date());

// Calculate PAYE with Kenya tax brackets
const result = PAYECalculator.calculatePAYE(
  grossSalary,
  taxConfig.taxBrackets // Kenya brackets
);

// Or use NSSF configuration
const nssfConfig = await TaxConfigurationService.getSocialSecurityConfig('KE', 'NSSF');
const nssf = TaxConfigurationService.calculateNSSF(grossSalary, nssfConfig);
```

---

## Administrative Operations

### Adding a New Tax Configuration

When tax brackets change (e.g., Uganda announces new 2025 rates):

```typescript
import { TaxConfigurationService } from './TaxConfigurationService';

// Create new configuration effective from 2025-01-01
await TaxConfigurationService.upsertTaxConfiguration({
  jurisdiction: 'UG',
  taxType: 'income_tax',
  configName: 'Uganda PAYE (2025)',
  description: 'Updated tax brackets for 2025',
  effectiveFrom: new Date('2025-01-01'),
  effectiveTo: null, // Currently active
  taxBrackets: [
    {
      min: 0,
      max: 250000, // Updated threshold
      rate: 0,
      baseAmount: 0,
      threshold: 0,
    },
    {
      min: 250001,
      max: 350000, // Updated threshold
      rate: 0.1,
      baseAmount: 0,
      threshold: 250000,
    },
    // ... rest of brackets
  ],
  regulatoryReference: 'URA Notice 2025/01',
  createdBy: 'admin@financeos.com',
});
```

**Key Points:**
- Old configuration remains in database for historical payroll records
- New configuration becomes active on `effectiveFrom` date
- System automatically uses correct version based on payroll period date
- No code deployment required!

### Adding a New Jurisdiction (e.g., Rwanda)

```sql
-- Insert Rwanda PAYE configuration
INSERT INTO tax_configurations (
  jurisdiction,
  tax_type,
  config_name,
  description,
  effective_from,
  is_active,
  is_default,
  tax_brackets
) VALUES (
  'RW',
  'income_tax',
  'Rwanda PAYE (2024)',
  'Rwanda progressive income tax',
  '2024-01-01',
  true,
  true,
  '[
    {"min": 0, "max": 30000, "rate": 0, "baseAmount": 0, "threshold": 0},
    {"min": 30001, "max": 100000, "rate": 0.2, "baseAmount": 0, "threshold": 30000}
  ]'::json
);

-- Insert Rwanda Social Security (RSSB)
INSERT INTO social_security_configurations (
  jurisdiction,
  scheme_name,
  scheme_type,
  employee_rate,
  employer_rate,
  effective_from,
  is_active
) VALUES (
  'RW',
  'RSSB',
  'mandatory',
  0.03,  -- 3% employee
  0.05,  -- 5% employer
  '2024-01-01',
  true
);
```

---

## Testing

### Unit Tests

```typescript
import { PAYECalculator } from './PAYECalculator';

describe('Custom Tax Brackets', () => {
  it('should calculate Kenya PAYE correctly', () => {
    const kenyaBrackets = [
      { min: 0, max: 24000, rate: 0.1, baseAmount: 0, threshold: 0 },
      { min: 24001, max: 32333, rate: 0.25, baseAmount: 2400, threshold: 24000 },
      // ...
    ];

    const result = PAYECalculator.calculatePAYE(100000, kenyaBrackets);
    expect(result.taxAmount).toBe(24783);
  });
});
```

### Integration Tests

Run the complete test suite:

```bash
cd packages/backend
npm test -- PAYECalculator.config.test.ts
```

---

## Migration Path

### Phase 1: Backward Compatibility (Current)
- ✅ PAYECalculator accepts optional `taxBrackets` parameter
- ✅ Falls back to hardcoded Uganda defaults if no configuration provided
- ✅ Existing code continues to work without changes

### Phase 2: Database-First (Recommended)
- Update all payroll processing to fetch configurations from database
- Remove hardcoded defaults after testing
- Enable admin UI for configuration management

### Phase 3: Multi-Jurisdiction
- Add company `countryCode` field to determine jurisdiction
- Create configurations for Kenya, Rwanda, Tanzania, etc.
- Support multiple currencies

---

## API Endpoints (To Be Implemented)

### GET /api/tax-configurations
List all tax configurations.

**Query Parameters:**
- `jurisdiction` - Filter by jurisdiction (e.g., 'UG', 'KE')
- `taxType` - Filter by type (e.g., 'income_tax')
- `effectiveDate` - Get configurations active on a specific date

**Response:**
```json
{
  "data": [
    {
      "id": "cuid123",
      "jurisdiction": "UG",
      "taxType": "income_tax",
      "configName": "Uganda PAYE (2024)",
      "effectiveFrom": "2024-01-01",
      "effectiveTo": null,
      "isActive": true,
      "taxBrackets": [...]
    }
  ]
}
```

### POST /api/tax-configurations
Create a new tax configuration.

**Request Body:**
```json
{
  "jurisdiction": "UG",
  "taxType": "income_tax",
  "configName": "Uganda PAYE (2025)",
  "effectiveFrom": "2025-01-01",
  "taxBrackets": [
    {
      "min": 0,
      "max": 250000,
      "rate": 0,
      "baseAmount": 0,
      "threshold": 0
    }
  ]
}
```

### PUT /api/tax-configurations/:id
Update an existing configuration (creates new version with new effective date).

### GET /api/social-security-configurations
List all social security configurations.

### GET /api/withholding-tax-configurations
List all withholding tax configurations.

---

## Audit Trail

Every payroll record stores a snapshot of the tax configuration used:

```json
{
  "payrollRecord": {
    "id": "rec123",
    "employeeId": "emp456",
    "period": "2024-11",
    "grossSalary": 500000,
    "paye": 52000,
    "nssf": 25000,
    "taxRatesSnapshot": {
      "jurisdiction": "UG",
      "nssfRate": 0.05,
      "whtRate": 0.06,
      "payeTaxConfig": "Uganda PAYE (2024)",
      "nssfConfigName": "Uganda NSSF",
      "calculationDate": "2024-11-08T10:00:00Z",
      "configEffectiveDate": "2024-01-01T00:00:00Z"
    }
  }
}
```

This ensures:
- Complete audit trail of which rates were used
- Ability to explain historical calculations
- Regulatory compliance (tax authority audits)
- Debugging and reconciliation

---

## Performance Considerations

### Caching Strategy

The `TaxConfigurationService` implements in-memory caching:

```typescript
// Cache configurations for 1 hour
private static configCache = new Map<string, TaxConfigurationData>();
private static cacheExpiry = Date.now() + 3600000;
```

**Cache Invalidation:**
- Automatically expires after 1 hour
- Manually cleared when configurations are updated
- Keyed by `${jurisdiction}-${effectiveDate}`

### Database Indexes

Optimized indexes for fast lookups:

```sql
CREATE INDEX idx_tax_config_jurisdiction ON tax_configurations(jurisdiction, tax_type, is_active);
CREATE INDEX idx_tax_config_effective ON tax_configurations(effective_from, effective_to);
CREATE INDEX idx_nssf_jurisdiction ON social_security_configurations(jurisdiction, is_active);
```

---

## Security & Compliance

### Access Control
- Only users with `tax_admin` role can modify configurations
- All changes logged with `createdBy` / `updatedBy` fields
- Configurations are versioned (never deleted)

### Data Validation
- Tax rates must be between 0 and 1
- Effective dates cannot overlap for the same jurisdiction
- JSON schema validation for tax brackets structure

### Regulatory References
- Each configuration can link to official tax authority documents
- Supports `regulatoryReference` field for audit purposes
- `authorityWebsite` field for Kenya NSSF, NHIF, etc.

---

## Troubleshooting

### Issue: Configuration Not Found
**Symptom:** System logs "No tax configuration found for UG, using default"

**Solution:**
1. Check if seed script was run: `npx ts-node prisma/seeds/taxConfiguration.seed.ts`
2. Verify database connection
3. Check `effectiveFrom` dates match payroll period

### Issue: Wrong Tax Amount Calculated
**Symptom:** PAYE amount doesn't match manual calculation

**Solution:**
1. Check `PayrollRecord.taxRatesSnapshot` to see which configuration was used
2. Verify tax brackets in database match official rates
3. Ensure `effectiveFrom` date is correct

### Issue: Cache Not Refreshing
**Symptom:** Updated configuration not being used

**Solution:**
```typescript
TaxConfigurationService.clearCache();
```

---

## Roadmap

### Q1 2025
- [ ] Admin UI for tax configuration management
- [ ] Configuration change approval workflow
- [ ] Email notifications for upcoming configuration changes

### Q2 2025
- [ ] Support for tiered social security rates (like Kenya NHIF)
- [ ] Multi-currency payroll with FX rate integration
- [ ] Tax treaty support (cross-border employees)

### Q3 2025
- [ ] AI-powered tax bracket change detection (scrape tax authority websites)
- [ ] Automated regulatory compliance checks
- [ ] Payroll tax forecasting and scenario modeling

---

## Support

For questions or issues:
- Technical Documentation: `/docs/payroll/tax-configuration`
- API Reference: `/docs/api/tax-configurations`
- GitHub Issues: [financeos/issues](https://github.com/financeos/issues)

---

## Example: Complete Payroll Flow

```typescript
// 1. Load employee and company
const employee = await prisma.employee.findUnique({ where: { id: 'emp123' } });
const company = await prisma.company.findUnique({ where: { id: 'comp456' } });
const jurisdiction = company.countryCode || 'UG';

// 2. Load tax configurations (automatically cached)
const taxConfig = await TaxConfigurationService.getIncomeTaxConfig(jurisdiction, new Date());
const nssfConfig = await TaxConfigurationService.getSocialSecurityConfig(jurisdiction, 'NSSF');
const whtConfig = await TaxConfigurationService.getWithholdingTaxConfig(jurisdiction, 'professional_services');

// 3. Calculate payroll (automatically uses correct configurations)
const calculation = await payrollService.calculatePayroll(
  employee.baseSalary,
  employee,
  jurisdiction,
  new Date(),
  {} // No overrides
);

// 4. Create payroll record with audit trail
const record = await payrollService.createPayrollRecord({
  employeeId: employee.id,
  companyId: company.id,
  period: '2024-11',
  payDate: new Date('2024-11-30'),
  grossSalary: employee.baseSalary,
});

// 5. Payroll record includes complete snapshot
console.log(record.taxRatesSnapshot);
// {
//   jurisdiction: 'UG',
//   nssfRate: 0.05,
//   whtRate: 0.06,
//   payeTaxConfig: 'Uganda PAYE (2024)',
//   calculationDate: '2024-11-08T10:00:00Z'
// }
```

---

**Last Updated:** November 8, 2024
**Version:** 1.0
**Author:** FinanceOS Engineering Team
