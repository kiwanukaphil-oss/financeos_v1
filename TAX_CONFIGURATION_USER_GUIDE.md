# Tax Configuration User Guide

## World-Class Tax Management System

Welcome to the FinanceOS Tax Configuration System - a comprehensive, multi-jurisdiction tax management solution designed with a world-class user experience.

---

## Table of Contents

1. [Overview](#overview)
2. [Getting Started](#getting-started)
3. [Tax Management Dashboard](#tax-management-dashboard)
4. [Managing PAYE (Income Tax)](#managing-paye-income-tax)
5. [Managing NSSF (Social Security)](#managing-nssf-social-security)
6. [Managing WHT (Withholding Tax)](#managing-wht-withholding-tax)
7. [Tax Calculator Tool](#tax-calculator-tool)
8. [Multi-Jurisdiction Support](#multi-jurisdiction-support)
9. [Company-Specific Tax Configurations](#company-specific-tax-configurations)
10. [Best Practices](#best-practices)

---

## Overview

### What's New?

The enhanced tax configuration system provides:

✅ **Unified Dashboard** - Manage all tax types (PAYE, NSSF, WHT) from one place
✅ **Visual Status Indicators** - See configuration status at a glance
✅ **Real-Time Previews** - Test tax calculations before saving
✅ **Multi-Jurisdiction Support** - Configure taxes for Uganda, Kenya, Rwanda, Tanzania, Nigeria, Ghana
✅ **Interactive Calculator** - Preview tax deductions for different scenarios
✅ **Mobile-Responsive Design** - Works seamlessly on tablets and phones

### System Architecture

```
Tax Configuration System
├── PAYE (Income Tax) - Progressive tax brackets for employees
├── NSSF (Social Security) - Employee & employer contributions with caps
└── WHT (Withholding Tax) - Flat rates for contractors and other payments
```

---

## Getting Started

### Accessing the Tax Configuration System

1. Navigate to **Tax Configuration** from the main sidebar
2. You'll land on the **Tax Management Dashboard**
3. Select a jurisdiction to view/edit configurations

### System Requirements

- Modern web browser (Chrome, Firefox, Edge, Safari)
- Administrative access to FinanceOS
- Understanding of local tax regulations

---

## Tax Management Dashboard

### Overview

The Tax Management Dashboard is your central hub for all tax-related configurations.

### Features

#### **Jurisdiction Selector**
- Tab-style interface with country flags
- Visual indicators:
  - ✅ Green checkmark = All configs complete
  - ⚠️ Yellow warning = Partial configuration
  - ❌ Red cross = No configuration

#### **Configuration Cards**
Each tax type is displayed as a colored card:

- **PAYE** - Blue/Indigo (#4F46E5)
- **NSSF** - Green (#10B981)
- **WHT** - Orange (#F59E0B)

#### **Status Badges**
- **Active** (Green) - Currently in use
- **Expiring Soon** (Yellow) - Ends within 30 days
- **Inactive** (Gray) - Not currently active
- **Using Fallback** (Red) - No configuration found

### Navigation

From the dashboard, you can:
- Click **View** to see configuration details
- Click **Edit** to modify existing configurations
- Click **Create Config** to add new configurations
- Click **Tax Calculator** to test calculations

---

## Managing PAYE (Income Tax)

### Overview

PAYE (Pay As You Earn) is the income tax deducted from employee salaries. FinanceOS supports progressive tax brackets.

### Creating a PAYE Configuration

1. Navigate to **Tax Management Dashboard**
2. Select a jurisdiction (e.g., Uganda)
3. Click **Create Config** on the PAYE card
4. Fill in the form:

#### **Basic Information**
- **Jurisdiction**: Country code (UG, KE, etc.)
- **Tax Type**: Income Tax (PAYE)
- **Configuration Name**: e.g., "Uganda PAYE 2024"
- **Description**: Brief explanation
- **Effective From/To**: Date range
- **Currency**: Local currency
- **Calculation Method**: Progressive, Flat, or Tiered
- **Set as Default**: Check to make this the default config

#### **Tax Brackets**
Add progressive tax brackets:

Example for Uganda:
```
Bracket 1: 0 - 235,000 @ 0% (Tax-free threshold)
Bracket 2: 235,001 - 335,000 @ 10%
Bracket 3: 335,001 - 410,000 @ 20%
Bracket 4: 410,001 - 10,000,000 @ 30%
Bracket 5: 10,000,001+ @ 40%
```

**Fields per bracket:**
- **Min Amount**: Starting salary for this bracket
- **Max Amount**: Ending salary (leave blank for infinity)
- **Tax Rate**: Percentage (0-1 decimal, e.g., 0.1 = 10%)
- **Base Amount**: Cumulative tax from previous brackets
- **Threshold**: Income level where this rate applies

#### **Visual Preview**
Each bracket shows a formula preview:
```
If income is between UGX 235,000 and UGX 335,000,
tax = UGX 0 + 10% × (income - UGX 235,000)
```

### Best Practices

- Always set an effective from date
- Don't overlap date ranges
- Test with the Tax Calculator before saving
- Mark one configuration as "default" per jurisdiction

---

## Managing NSSF (Social Security)

### Overview

NSSF (National Social Security Fund) manages employee and employer social security contributions. Configurations can include salary caps and contribution limits.

### Creating an NSSF Configuration

1. Navigate to **Tax Management Dashboard**
2. Select a jurisdiction
3. Click **Create Config** on the NSSF card

#### **Basic Information**
- **Jurisdiction**: Country code
- **Scheme Name**: NSSF, NHIF, Pension Fund, etc.
- **Currency**: Local currency
- **Description**: Brief explanation
- **Effective From/To**: Date range

#### **Contribution Rates**
- **Employee Rate**: Percentage deducted from salary (e.g., 5% = 0.05)
- **Employer Rate**: Percentage paid by employer (e.g., 10% = 0.10)
- **Calculation Base**: Gross Salary, Basic Salary, or Pensionable Salary
- **Total Rate**: Automatically calculated

#### **Caps & Limits** (Optional)

##### Salary Cap
- Enable when contributions are calculated up to a maximum salary
- Example: Kenya NSSF caps at KES 36,000
- Calculation: `contribution = min(salary, cap) × rate`

##### Maximum Contribution
- Enable to cap the actual contribution amount
- Example: Kenya NSSF max contribution is KES 2,160/month
- Calculation: `contribution = min(calculated, max_contribution)`

##### Minimum Contribution
- Enable to enforce a minimum contribution
- Useful for ensuring minimum coverage

#### **Real-Time Preview Calculator**
On the right side, test your configuration:
- Enter a test salary
- See employee, employer, and total contributions
- Caps and limits are visually highlighted

### Example Configurations

#### Uganda NSSF (Simple)
```
Employee Rate: 5%
Employer Rate: 10%
No salary cap
No contribution limits
```

#### Kenya NSSF (With Caps)
```
Employee Rate: 6%
Employer Rate: 6%
Salary Cap: KES 36,000
Maximum Contribution: KES 2,160
```

---

## Managing WHT (Withholding Tax)

### Overview

WHT (Withholding Tax) is tax deducted from payments to contractors, rent, royalties, and other payment types.

### Creating a WHT Configuration

1. Navigate to **Tax Management Dashboard**
2. Select a jurisdiction
3. Click **Create Config** on the WHT card

#### **Basic Information**
- **Jurisdiction**: Country code
- **WHT Type**: Select from:
  - Contractors / Professional Services
  - Rent
  - Royalties
  - Interest
  - Dividends
  - Management Fees
  - Technical Fees
  - Commissions
- **Currency**: Local currency
- **Description**: Brief explanation
- **Effective From/To**: Date range

#### **Tax Rate Configuration**
- **WHT Rate**: Percentage (e.g., 6% = 0.06)
- **Calculation Base**:
  - Gross Payment (most common)
  - Net of Expenses
  - Statutory Income
- **Exemption Threshold**: (Optional)
  - Enable to exempt small payments
  - Payments below threshold have no WHT deducted

#### **Real-Time Preview Calculator**
Test your configuration:
- Enter a test payment amount
- See WHT deduction and net payment
- Exemption threshold applies automatically

### Common WHT Rates

| Payment Type | Typical Rate |
|-------------|--------------|
| Contractors | 6% |
| Rent | 10% |
| Royalties | 15% |
| Interest | 15% |
| Dividends | 15% |
| Management Fees | 6% |

---

## Tax Calculator Tool

### Overview

The Tax Calculator is an interactive tool to preview tax calculations before applying configurations.

### How to Use

1. Click **Tax Calculator** from the Tax Management Dashboard
2. Select your inputs:
   - **Jurisdiction**: Country
   - **Employment Type**: Full-Time Employee or Contractor
   - **Gross Salary/Payment**: Amount
   - **Other Deductions**: Additional deductions

3. Click **Calculate** to see the breakdown

### Full-Time Employee Breakdown

```
Gross Salary:                   3,000,000 UGX

Statutory Deductions:
├─ NSSF (5%):                    -150,000 UGX
└─ PAYE (Progressive):           -450,000 UGX

Taxable Income:                 2,850,000 UGX

PAYE Calculation:
• Bracket 1: 0 - 235k @ 0%    =        0 UGX
• Bracket 2: 235k - 335k @ 10% =   10,000 UGX
• Bracket 3: 335k - 410k @ 20% =   15,000 UGX
• Bracket 4: 410k - 10M @ 30%  =  732,000 UGX

NET PAY:                        2,400,000 UGX

Effective Tax Rate: 20% | Take-home: 80%
```

### Contractor Breakdown

```
Gross Payment:                  3,000,000 UGX
WHT (6%):                        -180,000 UGX
NET PAYMENT:                    2,820,000 UGX
```

### Export Options

- **Export PDF**: Download calculation summary
- **Share Link**: Generate shareable link (coming soon)

---

## Multi-Jurisdiction Support

### Supported Jurisdictions

| Country | Code | Currency | Status |
|---------|------|----------|--------|
| 🇺🇬 Uganda | UG | UGX | ✅ Full Support |
| 🇰🇪 Kenya | KE | KES | ✅ Full Support |
| 🇷🇼 Rwanda | RW | RWF | ✅ Full Support |
| 🇹🇿 Tanzania | TZ | TZS | ✅ Full Support |
| 🇳🇬 Nigeria | NG | NGN | ✅ Full Support |
| 🇬🇭 Ghana | GH | GHS | ✅ Full Support |

### Adding a New Jurisdiction

1. Navigate to Tax Management Dashboard
2. Select the jurisdiction from the tabs
3. Create configurations for PAYE, NSSF, and WHT
4. Test with the Tax Calculator
5. Set one configuration as "default" for each tax type

### Jurisdiction-Specific Features

#### Kenya
- NSSF salary cap (KES 36,000)
- Maximum contribution limits
- Different PAYE brackets

#### Uganda
- Simple NSSF structure (5% employee, 10% employer)
- Progressive PAYE with 5 brackets
- 6% contractor WHT

---

## Company-Specific Tax Configurations

### Overview

Some companies may have special tax treatment (e.g., free zones, special economic zones).

### Creating Company Overrides

1. Navigate to **Tax Management Dashboard**
2. Click **Company Tax Config** (if available)
3. Select company
4. Choose override type:
   - Use jurisdiction default (no override)
   - Create custom tax brackets
   - Link to another jurisdiction's config

### Example: Free Zone Company

ABC Free Zone Ltd gets 50% tax reduction:

```
Standard Uganda PAYE:
• Bracket 4: 410k - 10M @ 30%

ABC Free Zone Override:
• Bracket 4: 410k - 10M @ 15% (50% reduction)
```

### Priority Logic

When processing payroll, the system checks in this order:
1. **Company-specific override** (if exists)
2. **Jurisdiction default** (isDefault=true)
3. **System fallback** (hardcoded defaults)

---

## Best Practices

### Configuration Management

1. **Always Test Before Saving**
   - Use the real-time preview calculator
   - Test with the Tax Calculator tool
   - Verify calculations match regulatory requirements

2. **Set Effective Dates**
   - Always specify effectiveFrom
   - Set effectiveTo when regulations change
   - Don't overlap date ranges

3. **Mark Defaults**
   - Each jurisdiction should have ONE default per tax type
   - Defaults are used when no company-specific override exists

4. **Document Changes**
   - Use the description field to explain changes
   - Reference regulatory notices (e.g., "URA Notice 2024/01")
   - Keep a change log externally

### Data Integrity

1. **Backup Before Changes**
   - Major changes should be tested in staging
   - Keep records of previous configurations

2. **Validate Calculations**
   - Cross-check with official tax calculators
   - Verify with your tax authority
   - Test edge cases (minimum wage, high earners)

3. **Monitor Expiring Configurations**
   - Dashboard shows "Expiring Soon" badges
   - Update before expiry date
   - Communicate changes to payroll team

### Security

1. **Access Control**
   - Only authorized personnel should edit tax configs
   - Changes are logged with user information
   - Regular audit trails

2. **Regulatory Compliance**
   - Ensure configurations match current tax laws
   - Update when regulations change
   - Consult tax professionals for complex scenarios

---

## Troubleshooting

### Common Issues

#### "Using Fallback" Status

**Problem**: Configuration shows red "Using Fallback" badge

**Solution**:
1. No configuration exists for this jurisdiction
2. Click **Create Config** to add one
3. Test with Tax Calculator
4. Save and mark as default

#### Incorrect Tax Calculations

**Problem**: Payroll shows unexpected tax amounts

**Solution**:
1. Check which configuration is active
2. Verify effectiveFrom/To dates
3. Use Tax Calculator to test
4. Check for company-specific overrides
5. Verify NSSF is calculated before PAYE

#### Configuration Not Appearing

**Problem**: Saved configuration doesn't show up

**Solution**:
1. Check isActive status
2. Verify effective dates include today
3. Clear cache (Admin → Cache → Clear)
4. Refresh the page

---

## Support

### Getting Help

- **Documentation**: This guide
- **Technical Support**: Contact your system administrator
- **Tax Advice**: Consult with tax professionals
- **Regulatory Questions**: Contact your local tax authority

### Feature Requests

Have ideas to improve the tax configuration system? Contact the FinanceOS development team.

---

## Changelog

### Version 2.0 (Current)
- ✅ Unified Tax Management Dashboard
- ✅ NSSF Configuration UI
- ✅ WHT Configuration UI
- ✅ Real-time preview calculators
- ✅ Interactive Tax Calculator tool
- ✅ Multi-jurisdiction support
- ✅ Visual status indicators
- ✅ Mobile-responsive design

### Version 1.0
- ✅ PAYE configuration
- ✅ Basic tax calculations
- ✅ Database-driven configs

---

**© 2024 FinanceOS. All rights reserved.**
