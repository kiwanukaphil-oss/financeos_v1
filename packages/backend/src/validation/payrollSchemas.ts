import { z } from 'zod';

export const periodSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'period must be YYYY-MM');

export const createPayrollRecordSchema = z.object({
  employeeId: z.string().min(1),
  companyId: z.string().min(1),
  period: periodSchema,
  payDate: z.union([z.string(), z.date()]).transform((v) => new Date(v as any)),
  grossSalary: z.coerce.number().min(0),
  nssf: z.coerce.number().min(0).optional(),
  paye: z.coerce.number().min(0).optional(),
  wht: z.coerce.number().min(0).optional(),
  savings: z.coerce.number().min(0).optional(),
  advanceRepayment: z.coerce.number().min(0).optional(),
  otherDeductions: z.coerce.number().min(0).optional(),
});

export const bulkPayrollRecordSchema = z.object({
  employeeId: z.string().min(1),
  grossSalary: z.coerce.number().min(0),
  nssf: z.coerce.number().min(0).optional(),
  paye: z.coerce.number().min(0).optional(),
  wht: z.coerce.number().min(0).optional(),
  savings: z.coerce.number().min(0).optional(),
  advanceRepayment: z.coerce.number().min(0).optional(),
  otherDeductions: z.coerce.number().min(0).optional(),
});

export const bulkImportSchema = z.object({
  companyId: z.string().min(1),
  period: periodSchema,
  payDate: z.union([z.string(), z.date()]).transform((v) => new Date(v as any)),
  records: z.array(bulkPayrollRecordSchema).min(1),
});

export const reconcileSchema = z.object({
  companyId: z.string().min(1),
  period: periodSchema,
  payrollAccountCode: z.string().optional(),
});

// Common schemas
const idSchema = z.string().min(1, "ID is required");

/**
 * Schema for creating a salary advance
 */
export const createSalaryAdvanceSchema = z.object({
  employeeId: idSchema,
  companyId: idSchema,
  advanceAmount: z.coerce.number().positive("Advance amount must be positive"),
  repaymentMonths: z.coerce.number().int().min(1, "Repayment months must be at least 1").max(60, "Repayment months cannot exceed 60"),
  interestRate: z.coerce.number().min(0).max(100).optional().default(0),
  startRepaymentDate: z.string().min(1, "Start repayment date is required"),
  advanceDate: z.string().optional(),
  reason: z.string().max(500).optional(),
  approvedBy: z.string().optional(),
  approvalRef: z.string().optional(),
});

/**
 * Schema for advance repayment
 */
export const advanceRepaymentSchema = z.object({
  amount: z.coerce.number().positive("Repayment amount must be positive"),
  paymentDate: z.string().optional(),
  notes: z.string().max(500).optional(),
});

/**
 * Schema for PAYE calculation
 */
export const calculatePayeSchema = z.object({
  grossSalary: z.coerce.number().min(0, "Gross salary must be non-negative"),
  jurisdiction: z.string().min(1, "Jurisdiction is required"),
  includeNSSF: z.boolean().optional().default(true),
});

/**
 * Schema for bank file generation
 */
export const generateBankFileSchema = z.object({
  companyId: idSchema,
  period: periodSchema,
  paymentMethod: z.enum(["bank_transfer", "mobile_money"], {
    errorMap: () => ({ message: "Payment method must be bank_transfer or mobile_money" }),
  }),
  bankName: z.string().optional(),
  userId: idSchema,
  payDate: z.string().optional(),
});

/**
 * Schema for bulk process operations
 */
export const bulkProcessSchema = z.object({
  companyId: idSchema,
  period: periodSchema,
  userId: z.string().optional(),
});

/**
 * Schema for bulk approve operations
 */
export const bulkApproveSchema = z.object({
  companyId: idSchema,
  period: periodSchema,
  userId: idSchema,
});

/**
 * Schema for employee termination
 */
export const terminateEmployeeSchema = z.object({
  terminationDate: z.string().min(1, "Termination date is required"),
  reason: z.string().max(500).optional(),
  processedBy: z.string().optional(),
});

