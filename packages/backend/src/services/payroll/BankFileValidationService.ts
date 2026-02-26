/**
 * BankFileValidationService
 *
 * Responsible for: Comprehensive pre-generation validation ensuring zero errors before bank file creation
 * NOT responsible for: Generating bank files or marking records as paid (delegated to BankFileGenerationService)
 *
 * Key functions:
 *   - validateBeforeGeneration: Runs all validation checks (config, bank details, amounts, savings, duplicates)
 *   - quickValidate: Returns a simple boolean pass/fail for pre-flight checks
 *   - formatErrors: Formats validation errors into a human-readable grouped report
 *
 * Dependencies: config/database (Prisma client), BankConfigurationService
 *
 * Notes: Implements a ZERO-ERROR policy -- ALL validations must pass before generation is allowed.
 *        Checks include: company config, employee bank assignments, account number format (digits only),
 *        negative/zero net pay, savings account references, and duplicate account number detection.
 */

import prisma from '../../config/database';
import { BankConfigurationService } from './BankConfigurationService';

export interface ValidationResult {
  isValid: boolean;
  errors: ValidationError[];
  warnings: ValidationWarning[];
  summary: {
    totalEmployees: number;
    primaryBankEmployees: number;
    otherBankEmployees: number;
    totalSalaryAmount: number;
    totalSavingsAmount: number;
    totalAmount: number;
  };
}

export interface ValidationError {
  category: string;
  severity: 'critical' | 'error';
  message: string;
  employeeId?: string;
  employeeName?: string;
}

export interface ValidationWarning {
  category: string;
  message: string;
  employeeId?: string;
  employeeName?: string;
}

export class BankFileValidationService {
  /**
   * Comprehensive validation before bank file generation
   *
   * @param companyId - Company ID
   * @param period - Period (YYYY-MM format)
   * @returns Validation result with detailed errors and warnings
   */
  static async validateBeforeGeneration(
    companyId: string,
    period: string
  ): Promise<ValidationResult> {
    const errors: ValidationError[] = [];
    const warnings: ValidationWarning[] = [];

    // 1. Validate company payment configuration
    const configValidation = await BankConfigurationService.validateCompanyPaymentConfig(
      companyId
    );

    if (!configValidation.isValid) {
      configValidation.errors.forEach((error) => {
        errors.push({
          category: 'Company Configuration',
          severity: 'critical',
          message: error,
        });
      });

      // If config is invalid, cannot proceed with further validation
      return {
        isValid: false,
        errors,
        warnings,
        summary: {
          totalEmployees: 0,
          primaryBankEmployees: 0,
          otherBankEmployees: 0,
          totalSalaryAmount: 0,
          totalSavingsAmount: 0,
          totalAmount: 0,
        },
      };
    }

    const config = configValidation.config!;
    const primaryBank = config.primaryBank;

    // 2. Get approved payroll records
    const payrollRecords = await prisma.payrollRecord.findMany({
      where: {
        companyId,
        period,
        status: 'approved',
      },
      include: {
        employee: {
          include: {
            bank: true,
          },
        },
      },
    });

    if (payrollRecords.length === 0) {
      errors.push({
        category: 'Payroll Data',
        severity: 'critical',
        message: `No approved payroll records found for period ${period}. Please approve payroll before generating bank files.`,
      });

      return {
        isValid: false,
        errors,
        warnings,
        summary: {
          totalEmployees: 0,
          primaryBankEmployees: 0,
          otherBankEmployees: 0,
          totalSalaryAmount: 0,
          totalSavingsAmount: 0,
          totalAmount: 0,
        },
      };
    }

    // 3. Validate each employee's bank details and payroll data
    let totalSalaryAmount = 0;
    let primaryBankCount = 0;
    let otherBankCount = 0;

    for (const record of payrollRecords) {
      const employee = record.employee;
      const employeeName = `${employee.firstName} ${employee.lastName}`;

      // 3.1. Bank assignment validation
      if (!employee.bankId) {
        errors.push({
          category: 'Employee Bank Details',
          severity: 'error',
          message: `No bank assigned`,
          employeeId: employee.employeeId,
          employeeName,
        });
      } else if (!employee.bank) {
        errors.push({
          category: 'Employee Bank Details',
          severity: 'error',
          message: `Bank record not found (bankId: ${employee.bankId})`,
          employeeId: employee.employeeId,
          employeeName,
        });
      } else if (!employee.bank.isActive) {
        errors.push({
          category: 'Employee Bank Details',
          severity: 'error',
          message: `Assigned bank "${employee.bank.bankName}" is not active`,
          employeeId: employee.employeeId,
          employeeName,
        });
      } else {
        // Count employees by bank type
        if (employee.bankId === primaryBank.id) {
          primaryBankCount++;
        } else {
          otherBankCount++;
        }
      }

      // 3.2. Bank account details validation
      if (!employee.bankAccountNumber || employee.bankAccountNumber.trim() === '') {
        errors.push({
          category: 'Employee Bank Details',
          severity: 'error',
          message: `Missing bank account number`,
          employeeId: employee.employeeId,
          employeeName,
        });
      } else {
        // Validate account number format (basic check - only digits)
        const accountNumber = employee.bankAccountNumber.trim();
        if (!/^\d+$/.test(accountNumber)) {
          errors.push({
            category: 'Employee Bank Details',
            severity: 'error',
            message: `Invalid bank account number format: "${accountNumber}". Must contain only digits.`,
            employeeId: employee.employeeId,
            employeeName,
          });
        }
      }

      if (!employee.bankAccountName || employee.bankAccountName.trim() === '') {
        errors.push({
          category: 'Employee Bank Details',
          severity: 'error',
          message: `Missing bank account name`,
          employeeId: employee.employeeId,
          employeeName,
        });
      }

      // 3.3. Salary amount validation
      const netPay = Number(record.netPay);

      if (isNaN(netPay)) {
        errors.push({
          category: 'Payroll Data',
          severity: 'critical',
          message: `Invalid net pay amount: "${record.netPay}"`,
          employeeId: employee.employeeId,
          employeeName,
        });
      } else if (netPay < 0) {
        errors.push({
          category: 'Payroll Data',
          severity: 'error',
          message: `Negative net pay amount: ${netPay}`,
          employeeId: employee.employeeId,
          employeeName,
        });
      } else if (netPay === 0) {
        warnings.push({
          category: 'Payroll Data',
          message: `Net pay is zero`,
          employeeId: employee.employeeId,
          employeeName,
        });
      } else {
        totalSalaryAmount += netPay;
      }

      // 3.4. Check if net pay has unreasonable decimal places (should be whole numbers for UGX)
      if (netPay % 1 !== 0) {
        warnings.push({
          category: 'Payroll Data',
          message: `Net pay has decimal places: ${netPay}. Will be rounded to whole number for bank file.`,
          employeeId: employee.employeeId,
          employeeName,
        });
      }
    }

    // 4. Get personal savings for the period
    const personalSavings = await prisma.personalSavingsDeduction.findMany({
      where: {
        companyId,
        period,
        amount: {
          gt: 0,
        },
      },
      include: {
        employee: {
          include: {
            bank: true,
          },
        },
      },
    });

    let totalSavingsAmount = 0;

    for (const saving of personalSavings) {
      const employee = saving.employee;
      const employeeName = `${employee.firstName} ${employee.lastName}`;

      // 4.1. Validate savings amount
      const savingsAmount = Number(saving.amount);

      if (isNaN(savingsAmount)) {
        errors.push({
          category: 'Personal Savings',
          severity: 'error',
          message: `Invalid savings amount: "${saving.amount}"`,
          employeeId: employee.employeeId,
          employeeName,
        });
      } else if (savingsAmount < 0) {
        errors.push({
          category: 'Personal Savings',
          severity: 'error',
          message: `Negative savings amount: ${savingsAmount}`,
          employeeId: employee.employeeId,
          employeeName,
        });
      } else if (savingsAmount > 0) {
        totalSavingsAmount += savingsAmount;

        // 4.2. Validate investment account reference
        if (!saving.accountReference || saving.accountReference.trim() === '') {
          warnings.push({
            category: 'Personal Savings',
            message: `Missing investment account reference. Will use default format.`,
            employeeId: employee.employeeId,
            employeeName,
          });
        }

        // 4.3. Check if savings amount has decimal places
        if (savingsAmount % 1 !== 0) {
          warnings.push({
            category: 'Personal Savings',
            message: `Savings amount has decimal places: ${savingsAmount}. Will be rounded to whole number for bank file.`,
            employeeId: employee.employeeId,
            employeeName,
          });
        }
      }
    }

    // 5. Verify investment account configuration
    if (totalSavingsAmount > 0) {
      if (!config.investmentAccountNumber || config.investmentAccountNumber.trim() === '') {
        errors.push({
          category: 'Company Configuration',
          severity: 'critical',
          message: `Investment account number not configured, but there are savings to process (${personalSavings.length} employees, total: ${totalSavingsAmount})`,
        });
      }

      if (!config.investmentAccountName || config.investmentAccountName.trim() === '') {
        errors.push({
          category: 'Company Configuration',
          severity: 'critical',
          message: `Investment account name not configured, but there are savings to process`,
        });
      }
    }

    // 6. Check for duplicate account numbers (potential fraud detection)
    const accountNumbers = new Map<string, string[]>();
    for (const record of payrollRecords) {
      const accountNumber = record.employee.bankAccountNumber?.trim();
      if (accountNumber) {
        if (!accountNumbers.has(accountNumber)) {
          accountNumbers.set(accountNumber, []);
        }
        accountNumbers.get(accountNumber)!.push(
          `${record.employee.firstName} ${record.employee.lastName} (${record.employee.employeeId})`
        );
      }
    }

    for (const [accountNumber, employeeNames] of accountNumbers.entries()) {
      if (employeeNames.length > 1) {
        warnings.push({
          category: 'Data Integrity',
          message: `Duplicate bank account number "${accountNumber}" found for multiple employees: ${employeeNames.join(', ')}. Please verify this is intentional.`,
        });
      }
    }

    // 7. Summary calculations
    const totalAmount = totalSalaryAmount + totalSavingsAmount;

    const summary = {
      totalEmployees: payrollRecords.length,
      primaryBankEmployees: primaryBankCount,
      otherBankEmployees: otherBankCount,
      totalSalaryAmount,
      totalSavingsAmount,
      totalAmount,
    };

    return {
      isValid: errors.length === 0,
      errors,
      warnings,
      summary,
    };
  }

  /**
   * Quick validation check - returns true/false only
   *
   * @param companyId - Company ID
   * @param period - Period (YYYY-MM format)
   * @returns True if valid, false otherwise
   */
  static async quickValidate(companyId: string, period: string): Promise<boolean> {
    const result = await this.validateBeforeGeneration(companyId, period);
    return result.isValid;
  }

  /**
   * Get validation errors as formatted string
   *
   * @param validationResult - Validation result
   * @returns Formatted error message
   */
  static formatErrors(validationResult: ValidationResult): string {
    if (validationResult.isValid) {
      return 'Validation passed - ready to generate bank files';
    }

    const lines: string[] = [];
    lines.push('❌ Bank File Generation Blocked - Validation Errors Found:');
    lines.push('');

    // Group errors by category
    const errorsByCategory = new Map<string, ValidationError[]>();
    for (const error of validationResult.errors) {
      if (!errorsByCategory.has(error.category)) {
        errorsByCategory.set(error.category, []);
      }
      errorsByCategory.get(error.category)!.push(error);
    }

    for (const [category, errors] of errorsByCategory.entries()) {
      lines.push(`[${category}]`);
      for (const error of errors) {
        if (error.employeeId) {
          lines.push(`  • ${error.employeeName} (${error.employeeId}): ${error.message}`);
        } else {
          lines.push(`  • ${error.message}`);
        }
      }
      lines.push('');
    }

    if (validationResult.warnings.length > 0) {
      lines.push('⚠️  Warnings (will not block generation):');
      for (const warning of validationResult.warnings) {
        if (warning.employeeId) {
          lines.push(`  • ${warning.employeeName} (${warning.employeeId}): ${warning.message}`);
        } else {
          lines.push(`  • ${warning.message}`);
        }
      }
    }

    return lines.join('\n');
  }
}

export const bankFileValidationService = new BankFileValidationService();
