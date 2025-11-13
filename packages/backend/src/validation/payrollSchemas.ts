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

