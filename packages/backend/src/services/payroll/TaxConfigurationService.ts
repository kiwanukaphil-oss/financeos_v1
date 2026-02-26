/**
 * TaxConfigurationService
 *
 * Responsible for: Loading, caching, and applying tax/NSSF/WHT configurations from the database
 * NOT responsible for: Running full payroll calculations (delegated to PayrollService which orchestrates this service)
 *
 * Key functions:
 *   - getIncomeTaxConfig: Fetches active PAYE tax brackets for a jurisdiction, with company-specific override support
 *   - getSocialSecurityConfig: Fetches NSSF/social security rates with min/max contribution caps
 *   - getWithholdingTaxConfig: Fetches WHT rates for contractor payments with exemption thresholds
 *   - calculateNSSF: Computes NSSF contribution applying salary cap and min/max rules
 *   - calculateWHT: Computes withholding tax with exemption threshold logic
 *
 * Dependencies: config/database (Prisma client), PAYECalculator, utils/logger
 *
 * Notes: All configs are cached for 1 hour (clearCache resets). Falls back to null when no DB config exists,
 *        allowing callers to apply hardcoded defaults. Company-specific tax overrides take precedence over jurisdiction defaults.
 */

import prisma from '../../config/database';
import { PAYETaxBracket } from './PAYECalculator';
import { loggers } from '../../utils/logger';

const log = loggers.payroll;

// Runtime validator/guard to safely coerce JSON into PAYETaxBracket[]
function isPAYEBracketArray(val: unknown): val is PAYETaxBracket[] {
  if (!Array.isArray(val)) return false;
  return val.every((b: any) =>
    b && typeof b.min === 'number' &&
    (typeof b.max === 'number' || b.max === null) &&
    typeof b.baseAmount === 'number' &&
    typeof b.rate === 'number' &&
    typeof b.threshold === 'number'
  );
}

function toPAYEBrackets(val: unknown): PAYETaxBracket[] {
  if (isPAYEBracketArray(val)) return val;
  try {
    if (typeof val === 'string') {
      const parsed = JSON.parse(val);
      if (isPAYEBracketArray(parsed)) return parsed;
    }
  } catch (_) {
    // fallthrough to empty
  }
  return [];
}

export interface TaxConfigurationData {
  id: string;
  jurisdiction: string;
  taxType: string;
  configName: string;
  taxBrackets: PAYETaxBracket[];
  calculationMethod: string;
  currency: string;
  effectiveFrom: Date;
  effectiveTo: Date | null;
}

export interface SocialSecurityConfig {
  id: string;
  jurisdiction: string;
  schemeName: string;
  employeeRate: number;
  employerRate: number;
  calculationBase: string;
  effectiveFrom: Date;
  effectiveTo: Date | null;
  hasMinimumContribution: boolean;
  minimumContribution: number | null;
  hasMaximumContribution: boolean;
  maximumContribution: number | null;
  hasSalaryCap: boolean;
  salaryCap: number | null;
}

export interface WithholdingTaxConfig {
  id: string;
  jurisdiction: string;
  whtType: string;
  whtRate: number;
  calculationBase: string;
  effectiveFrom: Date;
  effectiveTo: Date | null;
  hasExemptionThreshold: boolean;
  exemptionThreshold: number | null;
}

export class TaxConfigurationService {
  // Cache configurations for performance (reset every hour)
  private static configCache = new Map<string, TaxConfigurationData>();
  private static nssfCache = new Map<string, SocialSecurityConfig>();
  private static whtCache = new Map<string, WithholdingTaxConfig>();
  private static cacheExpiry = Date.now() + 3600000; // 1 hour

  /**
   * Get active income tax configuration for a jurisdiction and date
   *
   * @param jurisdiction - Tax jurisdiction (e.g., 'UG', 'KE')
   * @param effectiveDate - Date to determine which config version to use
   * @param companyId - Optional: Check for company-specific overrides first
   */
  static async getIncomeTaxConfig(
    jurisdiction: string,
    effectiveDate: Date = new Date(),
    companyId?: string
  ): Promise<TaxConfigurationData | null> {
    const cacheKey = companyId
      ? `${companyId}-${jurisdiction}-${effectiveDate.toISOString().split('T')[0]}`
      : `${jurisdiction}-${effectiveDate.toISOString().split('T')[0]}`;

    // Check cache
    if (Date.now() < this.cacheExpiry && this.configCache.has(cacheKey)) {
      return this.configCache.get(cacheKey)!;
    }

    try {
      // First, check for company-specific override
      if (companyId) {
        const companyConfig = await prisma.companyTaxConfiguration.findFirst({
          where: {
            companyId,
            isActive: true,
            effectiveFrom: { lte: effectiveDate },
            OR: [{ effectiveTo: null }, { effectiveTo: { gte: effectiveDate } }],
          },
          include: {
            taxConfiguration: true,
          },
          orderBy: { effectiveFrom: 'desc' },
        });

        if (companyConfig) {
          // Use custom brackets if provided, otherwise use parent config
          const brackets = companyConfig.customTaxBrackets
            ? toPAYEBrackets(companyConfig.customTaxBrackets as unknown)
            : toPAYEBrackets(companyConfig.taxConfiguration.taxBrackets as unknown);

          const configData: TaxConfigurationData = {
            id: companyConfig.taxConfiguration.id,
            jurisdiction: companyConfig.taxConfiguration.jurisdiction,
            taxType: companyConfig.taxConfiguration.taxType,
            configName: `${companyConfig.taxConfiguration.configName} (Company Override)`,
            taxBrackets: brackets,
            calculationMethod: companyConfig.taxConfiguration.calculationMethod,
            currency: companyConfig.taxConfiguration.currency,
            effectiveFrom: companyConfig.effectiveFrom,
            effectiveTo: companyConfig.effectiveTo,
          };

          // Cache it
          this.configCache.set(cacheKey, configData);
          return configData;
        }
      }

      // Query database for active tax configuration (jurisdiction default)
      const config = await prisma.taxConfiguration.findFirst({
        where: {
          jurisdiction,
          taxType: 'income_tax',
          isActive: true,
          isDefault: true, // Only get default config for jurisdiction
          effectiveFrom: { lte: effectiveDate },
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: effectiveDate } }],
        },
        orderBy: { effectiveFrom: 'desc' },
      });

      if (!config) {
        return null;
      }

      const configData: TaxConfigurationData = {
        id: config.id,
        jurisdiction: config.jurisdiction,
        taxType: config.taxType,
        configName: config.configName,
        taxBrackets: toPAYEBrackets(config.taxBrackets as unknown),
        calculationMethod: config.calculationMethod,
        currency: config.currency,
        effectiveFrom: config.effectiveFrom,
        effectiveTo: config.effectiveTo,
      };

      // Cache it
      this.configCache.set(cacheKey, configData);

      return configData;
    } catch (error) {
      log.error({ error }, 'Error loading tax configuration');
      return null;
    }
  }

  /**
   * Get active social security configuration (NSSF, etc.)
   */
  static async getSocialSecurityConfig(
    jurisdiction: string,
    schemeName: string = 'NSSF',
    effectiveDate: Date = new Date()
  ): Promise<SocialSecurityConfig | null> {
    const cacheKey = `${jurisdiction}-${schemeName}-${effectiveDate.toISOString().split('T')[0]}`;

    // Check cache
    if (Date.now() < this.cacheExpiry && this.nssfCache.has(cacheKey)) {
      return this.nssfCache.get(cacheKey)!;
    }

    try {
      const config = await prisma.socialSecurityConfiguration.findFirst({
        where: {
          jurisdiction,
          schemeName,
          isActive: true,
          effectiveFrom: { lte: effectiveDate },
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: effectiveDate } }],
        },
        orderBy: { effectiveFrom: 'desc' },
      });

      if (!config) {
        return null;
      }

      const configData: SocialSecurityConfig = {
        id: config.id,
        jurisdiction: config.jurisdiction,
        schemeName: config.schemeName,
        employeeRate: parseFloat(config.employeeRate.toString()),
        employerRate: parseFloat(config.employerRate.toString()),
        calculationBase: config.calculationBase,
        effectiveFrom: config.effectiveFrom,
        effectiveTo: config.effectiveTo,
        hasMinimumContribution: config.hasMinimumContribution,
        minimumContribution: config.minimumContribution
          ? parseFloat(config.minimumContribution.toString())
          : null,
        hasMaximumContribution: config.hasMaximumContribution,
        maximumContribution: config.maximumContribution
          ? parseFloat(config.maximumContribution.toString())
          : null,
        hasSalaryCap: config.hasSalaryCap,
        salaryCap: config.salaryCap ? parseFloat(config.salaryCap.toString()) : null,
      };

      // Cache it
      this.nssfCache.set(cacheKey, configData);

      return configData;
    } catch (error) {
      log.error({ error }, 'Error loading social security configuration');
      return null;
    }
  }

  /**
   * Get active withholding tax configuration (for contractors)
   */
  static async getWithholdingTaxConfig(
    jurisdiction: string,
    whtType: string = 'professional_services',
    effectiveDate: Date = new Date()
  ): Promise<WithholdingTaxConfig | null> {
    const cacheKey = `${jurisdiction}-${whtType}-${effectiveDate.toISOString().split('T')[0]}`;

    // Check cache
    if (Date.now() < this.cacheExpiry && this.whtCache.has(cacheKey)) {
      return this.whtCache.get(cacheKey)!;
    }

    try {
      const config = await prisma.withholdingTaxConfiguration.findFirst({
        where: {
          jurisdiction,
          whtType,
          isActive: true,
          effectiveFrom: { lte: effectiveDate },
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: effectiveDate } }],
        },
        orderBy: { effectiveFrom: 'desc' },
      });

      if (!config) {
        return null;
      }

      const configData: WithholdingTaxConfig = {
        id: config.id,
        jurisdiction: config.jurisdiction,
        whtType: config.whtType,
        whtRate: parseFloat(config.whtRate.toString()),
        calculationBase: config.calculationBase,
        effectiveFrom: config.effectiveFrom,
        effectiveTo: config.effectiveTo,
        hasExemptionThreshold: config.hasExemptionThreshold,
        exemptionThreshold: config.exemptionThreshold
          ? parseFloat(config.exemptionThreshold.toString())
          : null,
      };

      // Cache it
      this.whtCache.set(cacheKey, configData);

      return configData;
    } catch (error) {
      log.error({ error }, 'Error loading withholding tax configuration');
      return null;
    }
  }

  /**
   * Calculate NSSF contribution with configuration support
   */
  static calculateNSSF(grossSalary: number, config: SocialSecurityConfig): number {
    let calculationBase = grossSalary;

    // Apply salary cap if configured
    if (config.hasSalaryCap && config.salaryCap !== null) {
      calculationBase = Math.min(calculationBase, config.salaryCap);
    }

    // Calculate contribution
    let contribution = Math.round(calculationBase * config.employeeRate);

    // Apply minimum contribution
    if (config.hasMinimumContribution && config.minimumContribution !== null) {
      contribution = Math.max(contribution, config.minimumContribution);
    }

    // Apply maximum contribution
    if (config.hasMaximumContribution && config.maximumContribution !== null) {
      contribution = Math.min(contribution, config.maximumContribution);
    }

    return contribution;
  }

  /**
   * Calculate WHT with configuration support
   */
  static calculateWHT(grossPayment: number, config: WithholdingTaxConfig): number {
    // Check exemption threshold
    if (config.hasExemptionThreshold && config.exemptionThreshold !== null) {
      if (grossPayment < config.exemptionThreshold) {
        return 0;
      }
    }

    return Math.round(grossPayment * config.whtRate);
  }

  /**
   * Clear cache (useful for testing or when configurations are updated)
   */
  static clearCache(): void {
    this.configCache.clear();
    this.nssfCache.clear();
    this.whtCache.clear();
    this.cacheExpiry = Date.now() + 3600000;
  }

  /**
   * Get all available jurisdictions
   */
  static async getAvailableJurisdictions(): Promise<string[]> {
    try {
      const jurisdictions = await prisma.taxConfiguration.findMany({
        where: { isActive: true },
        select: { jurisdiction: true },
        distinct: ['jurisdiction'],
      });

      return jurisdictions.map((j) => j.jurisdiction);
    } catch (error) {
      log.error({ error }, 'Error loading jurisdictions');
      return [];
    }
  }

  /**
   * Create or update a tax configuration
   */
  static async upsertTaxConfiguration(data: {
    jurisdiction: string;
    taxType: string;
    configName: string;
    description?: string;
    effectiveFrom: Date;
    effectiveTo?: Date | null;
    taxBrackets: PAYETaxBracket[];
    calculationMethod?: string;
    currency?: string;
    regulatoryReference?: string;
    createdBy?: string;
  }): Promise<TaxConfigurationData> {
    const config = await prisma.taxConfiguration.create({
      data: {
        jurisdiction: data.jurisdiction,
        taxType: data.taxType,
        configName: data.configName,
        description: data.description,
        effectiveFrom: data.effectiveFrom,
        effectiveTo: data.effectiveTo,
        taxBrackets: data.taxBrackets as any,
        calculationMethod: data.calculationMethod || 'progressive',
        currency: data.currency || 'USD',
        regulatoryReference: data.regulatoryReference,
        isActive: true,
        createdBy: data.createdBy,
      },
    });

    // Clear cache when configuration changes
    this.clearCache();

    return {
      id: config.id,
      jurisdiction: config.jurisdiction,
      taxType: config.taxType,
      configName: config.configName,
      taxBrackets: toPAYEBrackets(config.taxBrackets as unknown),
      calculationMethod: config.calculationMethod,
      currency: config.currency,
      effectiveFrom: config.effectiveFrom,
      effectiveTo: config.effectiveTo,
    };
  }
}

export const taxConfigService = TaxConfigurationService;
