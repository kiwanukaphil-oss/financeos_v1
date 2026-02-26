/**
 * BankConfigurationService
 *
 * Responsible for: Managing bank master data (sort codes, names) and company payment configuration (primary bank, investment accounts)
 * NOT responsible for: Bank file generation or payroll processing (delegated to BankFileGenerationService and PayrollService)
 *
 * Key functions:
 *   - getAllBanks: Lists all active banks, optionally filtered by country
 *   - createBank: Creates a new bank record with unique sort code and name validation
 *   - upsertCompanyPaymentConfig: Creates or updates company payment settings (primary bank, narration prefixes)
 *   - validateCompanyPaymentConfig: Checks if all required payment settings are configured and valid
 *   - deleteBank: Soft-deletes a bank (blocked if employees are assigned to it)
 *
 * Dependencies: config/database (Prisma client)
 *
 * Notes: Bank deletion is soft (sets isActive=false) and is blocked if any employees reference the bank.
 *        Company payment config includes investment account details needed for savings file generation.
 */

import prisma from '../../config/database';

export interface CreateBankDto {
  bankName: string;
  sortCode: string;
  bankCode?: string;
  country?: string;
  isActive?: boolean;
}

export interface UpdateBankDto {
  bankName?: string;
  sortCode?: string;
  bankCode?: string;
  country?: string;
  isActive?: boolean;
}

export interface CompanyPaymentConfigDto {
  companyId: string;
  primaryBankId: string;
  investmentAccountNumber: string;
  investmentAccountName: string;
  salaryNarrationPrefix?: string;
  savingsNarrationPrefix?: string;
  investmentNarrationPrefix?: string;
}

export class BankConfigurationService {
  /**
   * Get all active banks
   *
   * @param country - Filter by country (optional)
   * @returns List of active banks
   */
  static async getAllBanks(country?: string) {
    const where: any = {
      isActive: true,
    };

    if (country) {
      where.country = country;
    }

    const banks = await prisma.bank.findMany({
      where,
      orderBy: {
        bankName: 'asc',
      },
    });

    return banks;
  }

  /**
   * Get bank by ID
   *
   * @param bankId - Bank ID
   * @returns Bank record
   */
  static async getBankById(bankId: string) {
    const bank = await prisma.bank.findUnique({
      where: { id: bankId },
    });

    if (!bank) {
      throw new Error('Bank not found');
    }

    return bank;
  }

  /**
   * Get bank by sort code
   *
   * @param sortCode - Bank sort code
   * @returns Bank record
   */
  static async getBankBySortCode(sortCode: string) {
    const bank = await prisma.bank.findUnique({
      where: { sortCode },
    });

    if (!bank) {
      throw new Error(`Bank with sort code ${sortCode} not found`);
    }

    return bank;
  }

  /**
   * Create new bank
   *
   * @param data - Bank data
   * @returns Created bank
   */
  static async createBank(data: CreateBankDto) {
    // Check if sort code already exists
    const existing = await prisma.bank.findUnique({
      where: { sortCode: data.sortCode },
    });

    if (existing) {
      throw new Error(`Bank with sort code ${data.sortCode} already exists`);
    }

    // Check if bank name already exists
    const existingName = await prisma.bank.findUnique({
      where: { bankName: data.bankName },
    });

    if (existingName) {
      throw new Error(`Bank with name "${data.bankName}" already exists`);
    }

    const bank = await prisma.bank.create({
      data: {
        bankName: data.bankName,
        sortCode: data.sortCode,
        bankCode: data.bankCode,
        country: data.country || 'Uganda',
        isActive: data.isActive !== undefined ? data.isActive : true,
      },
    });

    return {
      success: true,
      message: 'Bank created successfully',
      bank,
    };
  }

  /**
   * Update bank
   *
   * @param bankId - Bank ID
   * @param data - Update data
   * @returns Updated bank
   */
  static async updateBank(bankId: string, data: UpdateBankDto) {
    // Verify bank exists
    await this.getBankById(bankId);

    // If updating sort code, check it doesn't exist
    if (data.sortCode) {
      const existing = await prisma.bank.findFirst({
        where: {
          sortCode: data.sortCode,
          id: { not: bankId },
        },
      });

      if (existing) {
        throw new Error(`Bank with sort code ${data.sortCode} already exists`);
      }
    }

    // If updating bank name, check it doesn't exist
    if (data.bankName) {
      const existingName = await prisma.bank.findFirst({
        where: {
          bankName: data.bankName,
          id: { not: bankId },
        },
      });

      if (existingName) {
        throw new Error(`Bank with name "${data.bankName}" already exists`);
      }
    }

    const bank = await prisma.bank.update({
      where: { id: bankId },
      data,
    });

    return {
      success: true,
      message: 'Bank updated successfully',
      bank,
    };
  }

  /**
   * Delete bank (soft delete by setting isActive to false)
   *
   * @param bankId - Bank ID
   * @returns Success message
   */
  static async deleteBank(bankId: string) {
    // Verify bank exists
    await this.getBankById(bankId);

    // Check if bank is used by any employees
    const employeeCount = await prisma.employee.count({
      where: { bankId },
    });

    if (employeeCount > 0) {
      throw new Error(
        `Cannot delete bank. It is assigned to ${employeeCount} employee(s). Please reassign employees first.`
      );
    }

    // Soft delete
    const bank = await prisma.bank.update({
      where: { id: bankId },
      data: { isActive: false },
    });

    return {
      success: true,
      message: 'Bank deactivated successfully',
      bank,
    };
  }

  /**
   * Get company payment configuration
   *
   * @param companyId - Company ID
   * @returns Company payment configuration
   */
  static async getCompanyPaymentConfig(companyId: string) {
    const config = await prisma.companyPaymentConfig.findUnique({
      where: { companyId },
      include: {
        primaryBank: true,
        company: {
          select: {
            name: true,
          },
        },
      },
    });

    return config;
  }

  /**
   * Create or update company payment configuration
   *
   * @param data - Company payment configuration data
   * @returns Created/updated configuration
   */
  static async upsertCompanyPaymentConfig(data: CompanyPaymentConfigDto) {
    // Verify primary bank exists
    await this.getBankById(data.primaryBankId);

    // Verify company exists
    const company = await prisma.company.findUnique({
      where: { id: data.companyId },
    });

    if (!company) {
      throw new Error('Company not found');
    }

    // Validate investment account number format
    if (!data.investmentAccountNumber || data.investmentAccountNumber.trim() === '') {
      throw new Error('Investment account number is required');
    }

    if (!data.investmentAccountName || data.investmentAccountName.trim() === '') {
      throw new Error('Investment account name is required');
    }

    const config = await prisma.companyPaymentConfig.upsert({
      where: { companyId: data.companyId },
      create: {
        companyId: data.companyId,
        primaryBankId: data.primaryBankId,
        investmentAccountNumber: data.investmentAccountNumber,
        investmentAccountName: data.investmentAccountName,
        salaryNarrationPrefix: data.salaryNarrationPrefix || 'XENO SALARY',
        savingsNarrationPrefix: data.savingsNarrationPrefix || 'Savings',
        investmentNarrationPrefix: data.investmentNarrationPrefix || 'Investment',
      },
      update: {
        primaryBankId: data.primaryBankId,
        investmentAccountNumber: data.investmentAccountNumber,
        investmentAccountName: data.investmentAccountName,
        salaryNarrationPrefix: data.salaryNarrationPrefix,
        savingsNarrationPrefix: data.savingsNarrationPrefix,
        investmentNarrationPrefix: data.investmentNarrationPrefix,
      },
      include: {
        primaryBank: true,
      },
    });

    return {
      success: true,
      message: 'Company payment configuration saved successfully',
      config,
    };
  }

  /**
   * Validate company payment configuration
   * Checks if all required settings are configured
   *
   * @param companyId - Company ID
   * @returns Validation result
   */
  static async validateCompanyPaymentConfig(companyId: string) {
    const config = await this.getCompanyPaymentConfig(companyId);

    const errors: string[] = [];

    if (!config) {
      errors.push('Company payment configuration not found. Please configure payment settings first.');
      return {
        isValid: false,
        errors,
      };
    }

    if (!config.primaryBankId) {
      errors.push('Primary bank not configured');
    }

    if (!config.investmentAccountNumber) {
      errors.push('Investment account number not configured');
    }

    if (!config.investmentAccountName) {
      errors.push('Investment account name not configured');
    }

    // Verify primary bank exists and is active
    if (config.primaryBankId) {
      const bank = await prisma.bank.findUnique({
        where: { id: config.primaryBankId },
      });

      if (!bank) {
        errors.push('Configured primary bank no longer exists');
      } else if (!bank.isActive) {
        errors.push('Configured primary bank is not active');
      }
    }

    return {
      isValid: errors.length === 0,
      errors,
      config: errors.length === 0 ? config : null,
    };
  }
}

export const bankConfigurationService = new BankConfigurationService();
