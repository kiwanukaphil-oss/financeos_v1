# Complete Tax Configuration System - Testing Guide

## 🎯 What You're Testing

A complete, working tax configuration management system that allows you to:
1. ✅ View existing tax configurations (Uganda & Kenya PAYE already seeded)
2. ✅ Create new tax configurations through the UI
3. ✅ Set company country codes
4. ✅ Process payroll that automatically uses the correct tax rules
5. ✅ Verify the audit trail

---

## ✅ Pre-Check: Is Everything Running?

### 1. Check Backend Server
```bash
# Should be running on port 3001
curl http://localhost:3001/api/admin/tax-configurations
# Expected: JSON response with Uganda and Kenya configurations
```

### 2. Check Frontend Server
```bash
# Check Vite output - should show port (likely 3004)
# Look for: "Local: http://localhost:3004/"
```

### 3. Check Database
```bash
cd packages/backend
npx prisma studio
# Opens database GUI at http://localhost:5555
# Check tables: tax_configurations, companies, employees
```

---

## 📋 Complete End-to-End Test (30 minutes)

### TEST 1: View Existing Tax Configurations (5 min)

**Goal:** Verify the tax configuration UI works and data is loaded

**Steps:**
1. Open browser: `http://localhost:3004` (or whatever port Vite shows)
2. Look at left sidebar
3. Find **"Tax Configuration"** module (Settings icon)
4. Click it

**✅ You Should See:**
```
┌─────────────────────────────────────────┐
│ Tax Configurations                      │
│                        [+ New Config]   │
├─────────────────────────────────────────┤
│ Filters: [UG ▼] [All Types ▼] [Apply]  │
├─────────────────────────────────────────┤
│ ┌─ Uganda PAYE (2024) ──┐              │
│ │ Jurisdiction: UG       │              │
│ │ Currency: UGX          │              │
│ │ 5 tax brackets         │              │
│ │ [View] [Delete]        │              │
│ └───────────────────────┘              │
│                                         │
│ ┌─ Kenya PAYE (2024) ───┐              │
│ │ Jurisdiction: KE       │              │
│ │ Currency: KES          │              │
│ │ 5 tax brackets         │              │
│ │ [View] [Delete]        │              │
│ └───────────────────────┘              │
└─────────────────────────────────────────┘
```

**💡 Actions to Test:**
- [ ] Click **"View"** on Uganda PAYE → Should show all 5 tax brackets with formulas
- [ ] Click **"Back to List"** → Should return to list view
- [ ] Change filter to "Kenya" → Should show only Kenya configurations
- [ ] Click **"Apply Filters"** → Filters should work

**❌ If Something's Wrong:**
- Not seeing configs? Run seed script: `cd packages/backend && npx ts-node prisma/seeds/taxConfiguration.seed.ts`
- Page is blank? Check browser console for errors (F12)

---

### TEST 2: Create a New Tax Configuration (10 min)

**Goal:** Create Rwanda PAYE tax configuration from scratch

**Steps:**

1. Click **"New Configuration"** button
2. Fill in the form:

```
Basic Information:
- Jurisdiction: Rwanda (RW)
- Tax Type: Income Tax (PAYE)
- Config Name: "Rwanda PAYE (2024)"
- Description: "Rwanda progressive income tax"
- Effective From: 2024-01-01
- Effective To: (leave empty)
- Currency: RWF
- Calculation Method: Progressive
- Regulatory Reference: "Rwanda Revenue Authority 2024"
- ☑ Set as default
```

3. Configure Tax Brackets:

**Bracket 1:**
- Min: 0
- Max: 360000
- Rate: 0 (0%)
- Base Amount: 0
- Threshold: 0

**Bracket 2:**
- Min: 360001
- Max: 1200000
- Rate: 0.2 (20%)
- Base Amount: 0
- Threshold: 360000

**Bracket 3:**
- Min: 1200001
- Max: (leave empty for infinity)
- Rate: 0.3 (30%)
- Base Amount: 168000
- Threshold: 1200000

4. Click **"Create Configuration"**

**✅ You Should See:**
- Alert: "Configuration created successfully!"
- Redirected back to list
- New "Rwanda PAYE (2024)" appears in the list

**💡 Test the Bracket Builder:**
- [ ] Click **"Add Bracket"** → Should add a new empty bracket
- [ ] Fill in bracket details → Should update formula preview
- [ ] Click **"Remove"** on a bracket → Should delete it (must keep at least 1)
- [ ] Try invalid data (rate > 1) → Should show validation error

**❌ Troubleshooting:**
- Error: "Failed to create" → Check backend logs
- Validation errors → Make sure all required fields are filled
- Brackets not saving → Check that rates are between 0 and 1

---

### TEST 3: Set Company Country Codes (5 min)

**Goal:** Configure companies to use different tax jurisdictions

**Steps:**

1. Click **"Companies"** in sidebar
2. Find or create a test company

**Option A: Update Existing Company**
1. Click **Edit** on any company
2. Find **"Country Code"** field
3. Change to: `UG` (Uganda)
4. Click **"Save"**

**Option B: Create New Company**
1. Click **"New Company"**
2. Fill in:
   - Name: "Test Uganda Company"
   - Functional Currency: UGX
   - Presentation Currency: UGX
   - **Country Code: UG**
   - Reporting Standard: IFRS
3. Click **"Create"**

**Repeat for Different Countries:**
- Create "Test Kenya Company" with Country Code: `KE`
- Create "Test Rwanda Company" with Country Code: `RW`

**✅ Verification:**
```sql
-- In Prisma Studio or SQL:
SELECT name, country_code FROM companies;
```

Expected:
```
Test Uganda Company  | UG
Test Kenya Company   | KE
Test Rwanda Company  | RW
```

---

### TEST 4: Process Payroll & Verify Tax Calculation (10 min)

**Goal:** Ensure payroll automatically uses the correct tax rules based on company country

**Setup: Create Test Employees**

1. Go to **"Payroll"** module
2. Create employees for each test company

**Test Employee 1: Ugandan**
- Name: John Mukasa
- Company: Test Uganda Company (UG)
- Email: john@test.ug
- Base Salary: UGX 500,000

**Test Employee 2: Kenyan**
- Name: Jane Wanjiku
- Company: Test Kenya Company (KE)
- Email: jane@test.ke
- Base Salary: KES 100,000

**Test Employee 3: Rwandan**
- Name: Paul Kagame Jr
- Company: Test Rwanda Company (RW)
- Email: paul@test.rw
- Base Salary: RWF 2,000,000

**Process Payroll:**

1. Go to Payroll module
2. Click "Create Payroll Record"
3. Select **John Mukasa** (Uganda)
4. Period: 2024-11
5. Gross Salary: UGX 500,000
6. Click **"Calculate" or "Save"**

**✅ Expected Result for John (Uganda):**
```
Gross Salary: UGX 500,000
NSSF (5%):    UGX 25,000
Chargeable:   UGX 475,000

PAYE Calculation (Uganda brackets):
- 0 - 235,000: 0% = 0
- 235,001 - 335,000: 10% × 100,000 = 10,000
- 335,001 - 475,000: 20% × 140,000 = 28,000
Total PAYE: UGX 38,000

Net Pay: UGX 437,000
```

**Repeat for Jane (Kenya) and Paul (Rwanda)**

**💡 Key Verification Points:**
- [ ] Uganda employee uses Uganda tax brackets (0%, 10%, 20%, 30%, 40%)
- [ ] Kenya employee uses Kenya tax brackets (different rates!)
- [ ] Rwanda employee uses Rwanda tax brackets (20%, 30%)
- [ ] Each uses correct currency (UGX, KES, RWF)

---

### TEST 5: Verify Audit Trail (5 min)

**Goal:** Confirm the system records which tax config was used

**Steps:**

1. Find the payroll record you just created (John Mukasa)
2. View the record details
3. Check the `taxRatesSnapshot` field

**✅ You Should See:**
```json
{
  "jurisdiction": "UG",
  "nssfRate": 0.05,
  "payeTaxConfig": "Uganda PAYE (2024)",
  "nssfConfigName": "Uganda NSSF",
  "calculationDate": "2024-11-12T10:00:00Z",
  "configEffectiveDate": "2024-01-01T00:00:00Z"
}
```

**💡 This Proves:**
- ✅ System recorded which configuration was used
- ✅ Can prove compliance to tax authorities
- ✅ Historical records remain accurate even if tax rates change

---

## 🧪 Advanced Tests (Optional)

### TEST 6: Create Company-Specific Override

**Scenario:** ABC Free Zone Ltd gets 50% tax reduction

**Steps:**

1. Via SQL or Prisma Studio:
```sql
-- Get IDs
SELECT id FROM companies WHERE name = 'Test Uganda Company';
-- Returns: company-id-123

SELECT id FROM tax_configurations
WHERE jurisdiction = 'UG' AND tax_type = 'income_tax';
-- Returns: config-id-456

-- Create override with 50% reduced rates
INSERT INTO company_tax_configurations (
  id, company_id, tax_configuration_id,
  effective_from, is_active, custom_tax_brackets, created_at, updated_at
) VALUES (
  gen_random_uuid(),
  'company-id-123',
  'config-id-456',
  '2024-01-01',
  true,
  '[
    {"min": 0, "max": 235000, "rate": 0, "baseAmount": 0, "threshold": 0},
    {"min": 235001, "max": 335000, "rate": 0.05, "baseAmount": 0, "threshold": 235000},
    {"min": 335001, "max": 410000, "rate": 0.10, "baseAmount": 5000, "threshold": 335000}
  ]'::jsonb,
  NOW(),
  NOW()
);
```

2. Process payroll for employee of that company
3. Verify tax is reduced by 50%

**✅ Expected:**
- Regular UG company: UGX 38,000 tax
- Free Zone company: UGX 19,000 tax (50% reduction)

---

### TEST 7: Test Year-End Tax Change

**Scenario:** Uganda announces new 2025 tax brackets

**Steps:**

1. Go to Tax Configuration → Create New
2. Create "Uganda PAYE (2025)" with updated brackets
3. Set Effective From: 2025-01-01
4. Mark as default
5. Process payroll dated December 2024 → Uses 2024 rates
6. Process payroll dated January 2025 → Uses 2025 rates automatically!

**✅ This Proves:** System handles tax year transitions automatically

---

## 🐛 Common Issues & Solutions

### Issue: "No configurations found"

**Cause:** Database not seeded
**Solution:**
```bash
cd packages/backend
npx ts-node prisma/seeds/taxConfiguration.seed.ts
```

---

### Issue: "Failed to create configuration"

**Cause:** Missing required fields or validation error
**Solutions:**
- Check all required fields are filled (marked with *)
- Ensure tax rates are between 0 and 1 (not 0-100)
- Verify min < max for each bracket
- Check effectiveFrom is a valid date

---

### Issue: Payroll calculates wrong tax amount

**Cause:** Company country code not set
**Solutions:**
1. Go to Companies → Edit company
2. Set country_code field
3. Retry payroll calculation

**Verify:**
```sql
SELECT name, country_code FROM companies WHERE country_code IS NULL;
```

---

### Issue: Form validation errors

**Common Mistakes:**
- ❌ Tax rate = 10 (should be 0.1 for 10%)
- ❌ Tax rate = 10% (should be 0.1, not a string)
- ❌ Min > Max (bracket ranges must be valid)
- ❌ Empty jurisdiction (required field)

---

### Issue: Page is blank or shows error

**Solutions:**
1. Open browser console (F12)
2. Check for JavaScript errors
3. Verify backend is running: `curl http://localhost:3001/api/admin/tax-configurations`
4. Check frontend compiling without errors

---

## 📊 Success Criteria Checklist

After completing all tests, you should be able to:

- [ ] ✅ View list of tax configurations
- [ ] ✅ Filter configurations by jurisdiction and type
- [ ] ✅ View detailed tax brackets with formulas
- [ ] ✅ Create new tax configuration via UI
- [ ] ✅ Add/edit/remove tax brackets using form
- [ ] ✅ Set company country codes
- [ ] ✅ Process payroll for Uganda company → Uses Uganda rates
- [ ] ✅ Process payroll for Kenya company → Uses Kenya rates
- [ ] ✅ Process payroll for Rwanda company → Uses Rwanda rates
- [ ] ✅ Verify audit trail in payroll records
- [ ] ✅ Create company-specific tax override (advanced)
- [ ] ✅ Test year-end tax transition (advanced)

---

## 🚀 Next Steps After Testing

### If Everything Works:

1. **Add More Countries:**
   - Tanzania (TZ)
   - Nigeria (NG)
   - Ghana (GH)

2. **Configure NSSF/Social Security:**
   - Same process, just change Tax Type to "Social Security"

3. **Set Up Free Zone Companies:**
   - Create company-specific overrides for special tax zones

### If Something Breaks:

1. **Check Logs:**
   ```bash
   # Backend logs (in terminal running backend)
   # Look for error messages

   # Frontend logs (browser console F12)
   # Look for red errors
   ```

2. **Reset Database:**
   ```bash
   cd packages/backend
   npx prisma migrate reset
   npx ts-node prisma/seeds/taxConfiguration.seed.ts
   ```

3. **Restart Servers:**
   ```bash
   # Stop both servers (Ctrl+C)
   # Start backend
   cd packages/backend && npm run dev

   # Start frontend (new terminal)
   cd packages/frontend && npm run dev
   ```

---

## 📞 Quick Reference

**Servers:**
- Backend: `http://localhost:3001`
- Frontend: `http://localhost:3004` (or check Vite output)
- Prisma Studio: `http://localhost:5555` (run `npx prisma studio`)

**API Endpoints:**
- List configs: `GET /api/admin/tax-configurations`
- Create config: `POST /api/admin/tax-configurations`
- View config: `GET /api/admin/tax-configurations/:id`
- Delete config: `DELETE /api/admin/tax-configurations/:id`

**Key Database Tables:**
- `tax_configurations` - Tax brackets and rates
- `social_security_configurations` - NSSF, NHIF, etc.
- `company_tax_configurations` - Company-specific overrides
- `companies` - Company info (country_code field)
- `payroll_records` - Payroll with taxRatesSnapshot

---

**System Status:** ✅ Fully Operational and Ready to Test!
**Estimated Testing Time:** 30-45 minutes for complete walkthrough
**Last Updated:** November 12, 2025
