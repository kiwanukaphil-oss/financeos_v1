# Payroll Form Validation with Zod

Comprehensive validation system for payroll forms using Zod for runtime type safety and user-friendly error messages.

## Features

- ✅ Runtime type validation with Zod
- ✅ User-friendly error messages
- ✅ Auto-scroll to first error
- ✅ Visual error indicators
- ✅ Toast notifications for validation errors
- ✅ Field-level error display

## Quick Start

### 1. Import Validation Schema

```typescript
import { employeeSchema, FieldError, getFieldErrorClass } from '../validation';
```

### 2. Add Validation State

```typescript
const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});
```

### 3. Validate on Submit

```typescript
const handleSubmit = async (e: React.FormEvent) => {
  e.preventDefault();
  setValidationErrors({});

  const formData = {
    // ... collect form data
  };

  const validation = employeeSchema.safeParse(formData);

  if (!validation.success) {
    const errors: Record<string, string> = {};
    validation.error.errors.forEach((error) => {
      errors[error.path.join('.')] = error.message;
    });

    setValidationErrors(errors);

    addToast({
      type: 'error',
      title: 'Validation Error',
      description: `Please fix ${validation.error.errors.length} error(s)`,
    });

    return;
  }

  // Submit valid data
  await onSubmit(validation.data);
};
```

### 4. Display Field Errors

```tsx
<div>
  <label htmlFor="firstName">First Name *</label>
  <input
    id="firstName"
    name="firstName"
    className={getFieldErrorClass(!!validationErrors.firstName)}
    data-error={!!validationErrors.firstName}
  />
  <FieldError error={validationErrors.firstName} />
</div>
```

## Available Schemas

### Employee Schema
```typescript
import { employeeSchema, type EmployeeFormData } from './validation/schemas';
```

**Validates:**
- Employee ID (alphanumeric, required)
- Names (letters only, required)
- Email (valid format, optional)
- Phone (valid format, optional)
- TIN & NSSF numbers (format validation)
- Employment type & classification
- Salary & currency
- Dates (hire, contract)
- Bank details & mobile money

**Custom Rules:**
- Contract end date must be after start date
- Full-time employees require NSSF number
- Hire date cannot be in future

### Salary Advance Schema
```typescript
import { salaryAdvanceSchema, type SalaryAdvanceFormData } from './validation/schemas';
```

**Validates:**
- Advance amount (positive, required)
- Repayment months (1-36)
- Interest rate (0-100%)
- Dates (advance & repayment dates)
- Advance date must be before repayment start

### Deduction Template Schema
```typescript
import { deductionTemplateSchema, type DeductionTemplateFormData } from './validation/schemas';
```

**Validates:**
- Deduction code (alphanumeric, required)
- Calculation type (fixed/percentage)
- Default amount/rate based on type
- Fixed deductions require amount
- Percentage deductions require rate

### Bulk Assign Deduction Schema
```typescript
import { bulkAssignDeductionSchema, type BulkAssignDeductionFormData } from './validation/schemas';
```

**Validates:**
- Template selection (required)
- Employee selection (1-1000 employees)
- Start date (cannot be in past)

### Personal Savings Upload Schema
```typescript
import { personalSavingsUploadSchema, type PersonalSavingsUploadFormData } from './validation/schemas';
```

**Validates:**
- File type (Excel only)
- File size (max 5MB)
- Period format (YYYY-MM)

## Helper Functions

### formatZodErrors
```typescript
import { formatZodErrors } from './validation/schemas';

const errors = formatZodErrors(zodError);
// Returns: { fieldName: 'Error message', ... }
```

### validateData
```typescript
import { validateData } from './validation/schemas';

const result = validateData(employeeSchema, formData);

if (!result.success) {
  console.log(result.errors); // { field: 'error message' }
} else {
  console.log(result.data); // Validated & typed data
}
```

## Examples

### Complete Employee Form Validation

```tsx
import React, { useState } from 'react';
import { employeeSchema } from './validation/schemas';
import { FieldError, getFieldErrorClass } from './validation/FieldError';
import { useToast } from '../ui/toast';

const EmployeeForm = () => {
  const { addToast } = useToast();
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setValidationErrors({});

    const formData = new FormData(e.currentTarget);

    const data = {
      employeeId: formData.get('employeeId') as string,
      firstName: formData.get('firstName') as string,
      lastName: formData.get('lastName') as string,
      email: formData.get('email') as string || '',
      employmentType: formData.get('employmentType') as string,
      expenseClassification: formData.get('expenseClassification') as string,
      hireDate: new Date(formData.get('hireDate') as string),
      bankId: formData.get('bankId') as string,
      // ... other fields
    };

    // Validate
    const validation = employeeSchema.safeParse(data);

    if (!validation.success) {
      const errors: Record<string, string> = {};
      validation.error.errors.forEach((error) => {
        errors[error.path.join('.')] = error.message;
      });

      setValidationErrors(errors);

      addToast({
        type: 'error',
        title: 'Validation Failed',
        description: `Please fix ${validation.error.errors.length} error(s)`,
        duration: 5000,
      });

      // Scroll to first error
      document.querySelector('[data-error="true"]')
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });

      return;
    }

    // Submit validated data
    try {
      await submitEmployee(validation.data);
      addToast({
        type: 'success',
        title: 'Employee Added',
        description: 'Employee record created successfully',
      });
    } catch (error) {
      addToast({
        type: 'error',
        title: 'Submission Failed',
        description: 'Failed to create employee record',
      });
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Employee ID Field */}
      <div>
        <label htmlFor="employeeId" className="block text-sm font-medium text-gray-700 mb-1">
          Employee ID *
        </label>
        <input
          id="employeeId"
          name="employeeId"
          type="text"
          className={`
            w-full px-3 py-2 rounded-md
            ${getFieldErrorClass(!!validationErrors.employeeId)}
          `}
          data-error={!!validationErrors.employeeId}
          placeholder="EMP-001"
        />
        <FieldError error={validationErrors.employeeId} />
      </div>

      {/* First Name Field */}
      <div>
        <label htmlFor="firstName" className="block text-sm font-medium text-gray-700 mb-1">
          First Name *
        </label>
        <input
          id="firstName"
          name="firstName"
          type="text"
          className={`
            w-full px-3 py-2 rounded-md
            ${getFieldErrorClass(!!validationErrors.firstName)}
          `}
          data-error={!!validationErrors.firstName}
        />
        <FieldError error={validationErrors.firstName} />
      </div>

      {/* ... more fields ... */}

      <button type="submit" className="btn-primary">
        Submit
      </button>
    </form>
  );
};
```

### Salary Advance Validation

```tsx
import { salaryAdvanceSchema } from './validation/schemas';

const handleSubmit = async (data: unknown) => {
  const validation = salaryAdvanceSchema.safeParse(data);

  if (!validation.success) {
    // Handle errors
    return;
  }

  // validation.data is fully typed and validated
  await createAdvance(validation.data);
};
```

## Testing

```typescript
import { employeeSchema } from './validation/schemas';

describe('Employee Validation', () => {
  it('should validate correct employee data', () => {
    const validData = {
      employeeId: 'EMP-001',
      firstName: 'John',
      lastName: 'Doe',
      employmentType: 'full_time',
      expenseClassification: 'G&A',
      hireDate: new Date(),
      bankId: 'bank-123',
      nssfNumber: '12345678',
    };

    const result = employeeSchema.safeParse(validData);
    expect(result.success).toBe(true);
  });

  it('should reject invalid employee ID', () => {
    const invalidData = {
      employeeId: 'invalid@#$',
      // ... other fields
    };

    const result = employeeSchema.safeParse(invalidData);
    expect(result.success).toBe(false);
    expect(result.error?.errors[0].message).toContain('Employee ID');
  });
});
```

## Best Practices

1. **Always validate on submit** - Don't trust client-side data
2. **Clear errors on new submission** - Reset `validationErrors` state
3. **Show user-friendly messages** - Use toast notifications
4. **Highlight error fields** - Use `getFieldErrorClass` for visual feedback
5. **Scroll to first error** - Improve UX with auto-scroll
6. **Use TypeScript types** - Import form data types from schemas
7. **Test validation rules** - Write unit tests for schemas

## Migration Guide

### Before (No Validation)
```typescript
const handleSubmit = async (data: any) => {
  await onSubmit(data); // Hope for the best!
};
```

### After (With Zod Validation)
```typescript
const handleSubmit = async (data: unknown) => {
  const validation = employeeSchema.safeParse(data);

  if (!validation.success) {
    showErrors(validation.error);
    return;
  }

  await onSubmit(validation.data); // Type-safe, validated data
};
```

## Troubleshooting

### Issue: Validation passes but API rejects data
**Solution:** Ensure Zod schema matches backend validation rules

### Issue: Error messages not showing
**Solution:** Check that `validationErrors` state is set correctly and `FieldError` component is imported

### Issue: Form submits despite errors
**Solution:** Ensure you `return` early after setting validation errors

### Issue: TypeScript errors with schema
**Solution:** Import type using `import type { EmployeeFormData } from './schemas'`

## Future Enhancements

- [ ] Real-time validation on blur
- [ ] Debounced validation on change
- [ ] Custom error messages per field
- [ ] Integration with React Hook Form
- [ ] Server-side validation sync
