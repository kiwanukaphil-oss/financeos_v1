/**
 * Payroll Validation Schemas
 *
 * Comprehensive Zod schemas for payroll form validation
 * Provides runtime type safety and user-friendly error messages
 */

import { z } from 'zod';

// ============================================================================
// EMPLOYEE VALIDATION
// ============================================================================

/**
 * Employee Form Validation Schema
 * Used for creating and updating employee records
 */
export const employeeSchema = z.object({
  employeeId: z
    .string()
    .min(1, 'Employee ID is required')
    .max(50, 'Employee ID must be less than 50 characters')
    .regex(/^[A-Z0-9-]+$/i, 'Employee ID can only contain letters, numbers, and hyphens'),

  firstName: z
    .string()
    .min(1, 'First name is required')
    .max(100, 'First name must be less than 100 characters')
    .regex(/^[a-zA-Z\s'-]+$/, 'First name can only contain letters, spaces, hyphens, and apostrophes'),

  lastName: z
    .string()
    .min(1, 'Last name is required')
    .max(100, 'Last name must be less than 100 characters')
    .regex(/^[a-zA-Z\s'-]+$/, 'Last name can only contain letters, spaces, hyphens, and apostrophes'),

  email: z
    .string()
    .email('Invalid email address')
    .optional()
    .or(z.literal('')),

  phone: z
    .string()
    .optional()
    .or(z.literal(''))
    .refine(
      (val) => !val || /^[+]?[(]?[0-9]{1,4}[)]?[-\s./0-9]*$/.test(val),
      'Invalid phone number format'
    ),

  tin: z
    .string()
    .optional()
    .or(z.literal(''))
    .refine(
      (val) => !val || val.length >= 10,
      'TIN must be at least 10 characters'
    ),

  nssfNumber: z
    .string()
    .optional()
    .or(z.literal(''))
    .refine(
      (val) => !val || /^[A-Z0-9]+$/i.test(val),
      'NSSF number can only contain letters and numbers'
    ),

  gender: z
    .enum(['Male', 'Female', 'Other', ''])
    .optional(),

  jobTitle: z
    .string()
    .max(100, 'Job title must be less than 100 characters')
    .optional()
    .or(z.literal('')),

  department: z
    .string()
    .max(100, 'Department must be less than 100 characters')
    .optional()
    .or(z.literal('')),

  employmentType: z
    .enum(['full_time', 'contractor'], {
      errorMap: () => ({ message: 'Invalid employment type' })
    }),

  expenseClassification: z
    .enum(['R&D', 'S&M', 'G&A'], {
      errorMap: () => ({ message: 'Invalid expense classification' })
    }),

  salaryType: z
    .enum(['monthly', 'hourly', 'fixed_contract', ''])
    .optional(),

  baseSalary: z
    .number()
    .positive('Base salary must be positive')
    .max(1000000000, 'Base salary exceeds maximum allowed')
    .optional()
    .or(z.nan()),

  currency: z
    .string()
    .min(3, 'Currency must be at least 3 characters')
    .max(3, 'Currency must be 3 characters')
    .regex(/^[A-Z]+$/, 'Currency must be uppercase letters')
    .optional(),

  hireDate: z
    .date({
      required_error: 'Hire date is required',
      invalid_type_error: 'Invalid hire date'
    })
    .refine((date) => date <= new Date(), 'Hire date cannot be in the future'),

  contractStartDate: z
    .date()
    .optional(),

  contractEndDate: z
    .date()
    .optional(),

  bankId: z
    .string()
    .min(1, 'Bank selection is required'),

  bankBranch: z
    .string()
    .max(100, 'Bank branch must be less than 100 characters')
    .optional()
    .or(z.literal('')),

  bankAccountNumber: z
    .string()
    .optional()
    .or(z.literal(''))
    .refine(
      (val) => !val || /^[0-9]{10,20}$/.test(val),
      'Bank account number must be 10-20 digits'
    ),

  bankAccountName: z
    .string()
    .max(200, 'Account name must be less than 200 characters')
    .optional()
    .or(z.literal('')),

  mobileMoneyNumber: z
    .string()
    .optional()
    .or(z.literal(''))
    .refine(
      (val) => !val || /^[0-9+]{10,15}$/.test(val),
      'Invalid mobile money number format'
    ),

  mobileMoneyName: z
    .enum(['MTN', 'Airtel', 'M-Pesa', ''])
    .optional(),
}).refine(
  (data) => {
    // Contract dates validation
    if (data.contractStartDate && data.contractEndDate) {
      return data.contractEndDate >= data.contractStartDate;
    }
    return true;
  },
  {
    message: 'Contract end date must be after start date',
    path: ['contractEndDate']
  }
).refine(
  (data) => {
    // Full-time employees should have NSSF and TIN for payroll
    if (data.employmentType === 'full_time' && !data.nssfNumber) {
      return false;
    }
    return true;
  },
  {
    message: 'NSSF number is required for full-time employees',
    path: ['nssfNumber']
  }
);

export type EmployeeFormData = z.infer<typeof employeeSchema>;

// ============================================================================
// SALARY ADVANCE VALIDATION
// ============================================================================

/**
 * Salary Advance Form Validation Schema
 */
export const salaryAdvanceSchema = z.object({
  employeeId: z
    .string()
    .min(1, 'Employee selection is required'),

  advanceAmount: z
    .number({
      required_error: 'Advance amount is required',
      invalid_type_error: 'Advance amount must be a number'
    })
    .positive('Advance amount must be positive')
    .max(100000000, 'Advance amount exceeds maximum allowed'),

  repaymentMonths: z
    .number({
      required_error: 'Repayment period is required',
      invalid_type_error: 'Repayment period must be a number'
    })
    .int('Repayment months must be a whole number')
    .min(1, 'Repayment period must be at least 1 month')
    .max(36, 'Repayment period cannot exceed 36 months'),

  interestRate: z
    .number({
      required_error: 'Interest rate is required',
      invalid_type_error: 'Interest rate must be a number'
    })
    .min(0, 'Interest rate cannot be negative')
    .max(100, 'Interest rate cannot exceed 100%'),

  startRepaymentDate: z
    .date({
      required_error: 'Start repayment date is required',
      invalid_type_error: 'Invalid repayment date'
    })
    .refine(
      (date) => {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        return date >= today;
      },
      'Repayment start date cannot be in the past'
    ),

  advanceDate: z
    .date({
      required_error: 'Advance date is required'
    }),

  reason: z
    .string()
    .max(500, 'Reason must be less than 500 characters')
    .optional()
    .or(z.literal('')),

  approvedBy: z
    .string()
    .max(100, 'Approver name must be less than 100 characters')
    .optional()
    .or(z.literal('')),

  approvalRef: z
    .string()
    .max(100, 'Approval reference must be less than 100 characters')
    .optional()
    .or(z.literal('')),
}).refine(
  (data) => {
    // Advance date should not be after repayment start date
    return data.advanceDate <= data.startRepaymentDate;
  },
  {
    message: 'Advance date cannot be after repayment start date',
    path: ['advanceDate']
  }
);

export type SalaryAdvanceFormData = z.infer<typeof salaryAdvanceSchema>;

// ============================================================================
// DEDUCTION TEMPLATE VALIDATION
// ============================================================================

/**
 * Deduction Template Validation Schema
 */
export const deductionTemplateSchema = z.object({
  deductionCode: z
    .string()
    .min(1, 'Deduction code is required')
    .max(20, 'Deduction code must be less than 20 characters')
    .regex(/^[A-Z0-9_-]+$/i, 'Deduction code can only contain letters, numbers, underscores, and hyphens'),

  deductionName: z
    .string()
    .min(1, 'Deduction name is required')
    .max(100, 'Deduction name must be less than 100 characters'),

  description: z
    .string()
    .max(500, 'Description must be less than 500 characters')
    .optional()
    .or(z.literal('')),

  calculationType: z
    .enum(['fixed', 'percentage'], {
      errorMap: () => ({ message: 'Calculation type must be either fixed or percentage' })
    }),

  defaultAmount: z
    .number()
    .positive('Default amount must be positive')
    .optional()
    .or(z.nan()),

  defaultRate: z
    .number()
    .min(0, 'Rate cannot be negative')
    .max(100, 'Rate cannot exceed 100%')
    .optional()
    .or(z.nan()),
}).refine(
  (data) => {
    // If calculation type is fixed, default amount is required
    if (data.calculationType === 'fixed' && !data.defaultAmount) {
      return false;
    }
    // If calculation type is percentage, default rate is required
    if (data.calculationType === 'percentage' && !data.defaultRate) {
      return false;
    }
    return true;
  },
  {
    message: 'Default amount is required for fixed deductions, default rate is required for percentage deductions',
    path: ['defaultAmount']
  }
);

export type DeductionTemplateFormData = z.infer<typeof deductionTemplateSchema>;

// ============================================================================
// BULK ASSIGN DEDUCTION VALIDATION
// ============================================================================

/**
 * Bulk Assign Deduction Validation Schema
 */
export const bulkAssignDeductionSchema = z.object({
  templateId: z
    .string()
    .min(1, 'Deduction template selection is required'),

  employeeIds: z
    .array(z.string())
    .min(1, 'At least one employee must be selected')
    .max(1000, 'Cannot assign to more than 1000 employees at once'),

  startDate: z
    .date({
      required_error: 'Start date is required',
      invalid_type_error: 'Invalid start date'
    })
    .refine(
      (date) => {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        return date >= today;
      },
      'Start date cannot be in the past'
    ),

  amount: z
    .number()
    .positive('Amount must be positive')
    .optional()
    .or(z.nan()),

  rate: z
    .number()
    .min(0, 'Rate cannot be negative')
    .max(100, 'Rate cannot exceed 100%')
    .optional()
    .or(z.nan()),
});

export type BulkAssignDeductionFormData = z.infer<typeof bulkAssignDeductionSchema>;

// ============================================================================
// PERSONAL SAVINGS UPLOAD VALIDATION
// ============================================================================

/**
 * Personal Savings Upload Validation Schema
 */
export const personalSavingsUploadSchema = z.object({
  file: z
    .instanceof(File, { message: 'File is required' })
    .refine(
      (file) => file.size <= 5 * 1024 * 1024,
      'File size must be less than 5MB'
    )
    .refine(
      (file) => ['application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'].includes(file.type),
      'File must be an Excel file (.xls or .xlsx)'
    ),

  period: z
    .string()
    .min(1, 'Period is required')
    .regex(/^\d{4}-\d{2}$/, 'Period must be in YYYY-MM format'),

  companyId: z
    .string()
    .min(1, 'Company selection is required'),
});

export type PersonalSavingsUploadFormData = z.infer<typeof personalSavingsUploadSchema>;

// ============================================================================
// PAYROLL PROCESSING VALIDATION
// ============================================================================

/**
 * Payroll Period Validation Schema
 */
export const payrollPeriodSchema = z.object({
  period: z
    .string()
    .min(1, 'Period is required')
    .regex(/^\d{4}-\d{2}$/, 'Period must be in YYYY-MM format')
    .refine(
      (period) => {
        const [year, month] = period.split('-').map(Number);
        return year >= 2000 && year <= 2100 && month >= 1 && month <= 12;
      },
      'Invalid period: year must be between 2000-2100 and month between 1-12'
    ),

  companyId: z
    .string()
    .min(1, 'Company selection is required'),
});

export type PayrollPeriodFormData = z.infer<typeof payrollPeriodSchema>;

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Format Zod errors for display in forms
 */
export const formatZodErrors = (errors: z.ZodError) => {
  const formattedErrors: Record<string, string> = {};

  errors.errors.forEach((error) => {
    const path = error.path.join('.');
    formattedErrors[path] = error.message;
  });

  return formattedErrors;
};

/**
 * Validate data against a schema and return formatted errors
 */
export const validateData = <T>(schema: z.ZodSchema<T>, data: unknown) => {
  const result = schema.safeParse(data);

  if (!result.success) {
    return {
      success: false,
      errors: formatZodErrors(result.error),
      data: null
    };
  }

  return {
    success: true,
    errors: {},
    data: result.data
  };
};
