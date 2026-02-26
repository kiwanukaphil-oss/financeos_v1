/**
 * JurisdictionService
 *
 * Responsible for: CRUD operations for tax jurisdictions (countries/regions), including validation,
 *                  soft deletion with dependency checks, and statistics.
 * NOT responsible for: Tax calculation logic (handled by tax calculator services) or tax bracket/rate
 *                      configuration (handled by TaxConfigurationService).
 *
 * Key functions:
 *   - getAllJurisdictions: Retrieves jurisdictions with optional filtering by region, active status, or search term.
 *   - createJurisdiction: Creates a new jurisdiction with ISO 2-letter code validation and default handling.
 *   - updateJurisdiction: Updates jurisdiction metadata and manages default jurisdiction exclusivity.
 *   - deleteJurisdiction: Soft-deletes a jurisdiction after verifying no tax configurations depend on it.
 *   - getStatistics: Returns aggregate counts by region and active/inactive status.
 *
 * Dependencies: config/database (Prisma)
 *
 * Notes: Jurisdiction codes must be 2-letter uppercase ISO codes (e.g., UG, KE, RW).
 *        Only one jurisdiction can be marked as default at a time. Deletion is blocked if tax,
 *        social security, or withholding tax configurations reference the jurisdiction.
 */
import prisma from '../../config/database';
import { Jurisdiction } from '@prisma/client';

export interface CreateJurisdictionDTO {
  code: string;
  name: string;
  description?: string;
  region?: string;
  defaultCurrency?: string;
  currencySymbol?: string;
  currencyName?: string;
  currencyDecimalPlaces?: number;
  taxAuthorityName?: string;
  taxAuthorityWebsite?: string;
  taxAuthorityContact?: string;
  flagEmoji?: string;
  displayOrder?: number;
  isActive?: boolean;
  isDefault?: boolean;
  createdBy?: string;
}

export interface UpdateJurisdictionDTO {
  name?: string;
  description?: string;
  region?: string;
  defaultCurrency?: string;
  currencySymbol?: string;
  currencyName?: string;
  currencyDecimalPlaces?: number;
  taxAuthorityName?: string;
  taxAuthorityWebsite?: string;
  taxAuthorityContact?: string;
  flagEmoji?: string;
  displayOrder?: number;
  isActive?: boolean;
  isDefault?: boolean;
  updatedBy?: string;
}

export interface JurisdictionFilter {
  isActive?: boolean;
  region?: string;
  searchTerm?: string;
}

class JurisdictionService {
  /**
   * Get all jurisdictions with optional filtering
   */
  async getAllJurisdictions(filter?: JurisdictionFilter): Promise<Jurisdiction[]> {
    const where: any = {};

    if (filter?.isActive !== undefined) {
      where.isActive = filter.isActive;
    }

    if (filter?.region) {
      where.region = filter.region;
    }

    if (filter?.searchTerm) {
      where.OR = [
        { code: { contains: filter.searchTerm, mode: 'insensitive' } },
        { name: { contains: filter.searchTerm, mode: 'insensitive' } },
        { description: { contains: filter.searchTerm, mode: 'insensitive' } },
      ];
    }

    return await prisma.jurisdiction.findMany({
      where,
      orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
    });
  }

  /**
   * Get active jurisdictions only (for dropdowns)
   */
  async getActiveJurisdictions(): Promise<Jurisdiction[]> {
    return await prisma.jurisdiction.findMany({
      where: { isActive: true },
      orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
    });
  }

  /**
   * Get jurisdiction by ID
   */
  async getJurisdictionById(id: string): Promise<Jurisdiction | null> {
    return await prisma.jurisdiction.findUnique({
      where: { id },
    });
  }

  /**
   * Get jurisdiction by code
   */
  async getJurisdictionByCode(code: string): Promise<Jurisdiction | null> {
    return await prisma.jurisdiction.findUnique({
      where: { code },
    });
  }

  /**
   * Create a new jurisdiction
   */
  async createJurisdiction(data: CreateJurisdictionDTO): Promise<Jurisdiction> {
    // Validate code format (should be 2-letter uppercase)
    const code = data.code.toUpperCase();
    if (!/^[A-Z]{2}$/.test(code)) {
      throw new Error('Jurisdiction code must be a 2-letter ISO code (e.g., UG, KE, RW)');
    }

    // Check if code already exists
    const existing = await this.getJurisdictionByCode(code);
    if (existing) {
      throw new Error(`Jurisdiction with code "${code}" already exists`);
    }

    // If this is marked as default, unset other defaults
    if (data.isDefault) {
      await prisma.jurisdiction.updateMany({
        where: { isDefault: true },
        data: { isDefault: false },
      });
    }

    return await prisma.jurisdiction.create({
      data: {
        code,
        name: data.name,
        description: data.description,
        region: data.region,
        defaultCurrency: data.defaultCurrency || 'USD',
        currencySymbol: data.currencySymbol,
        currencyName: data.currencyName,
        currencyDecimalPlaces: data.currencyDecimalPlaces ?? 2,
        taxAuthorityName: data.taxAuthorityName,
        taxAuthorityWebsite: data.taxAuthorityWebsite,
        taxAuthorityContact: data.taxAuthorityContact,
        flagEmoji: data.flagEmoji,
        displayOrder: data.displayOrder ?? 0,
        isActive: data.isActive ?? true,
        isDefault: data.isDefault ?? false,
        createdBy: data.createdBy,
      },
    });
  }

  /**
   * Update a jurisdiction
   */
  async updateJurisdiction(
    id: string,
    data: UpdateJurisdictionDTO
  ): Promise<Jurisdiction> {
    // Check if jurisdiction exists
    const jurisdiction = await this.getJurisdictionById(id);
    if (!jurisdiction) {
      throw new Error('Jurisdiction not found');
    }

    // If setting as default, unset other defaults
    if (data.isDefault) {
      await prisma.jurisdiction.updateMany({
        where: { isDefault: true, id: { not: id } },
        data: { isDefault: false },
      });
    }

    return await prisma.jurisdiction.update({
      where: { id },
      data: {
        name: data.name,
        description: data.description,
        region: data.region,
        defaultCurrency: data.defaultCurrency,
        currencySymbol: data.currencySymbol,
        currencyName: data.currencyName,
        currencyDecimalPlaces: data.currencyDecimalPlaces,
        taxAuthorityName: data.taxAuthorityName,
        taxAuthorityWebsite: data.taxAuthorityWebsite,
        taxAuthorityContact: data.taxAuthorityContact,
        flagEmoji: data.flagEmoji,
        displayOrder: data.displayOrder,
        isActive: data.isActive,
        isDefault: data.isDefault,
        updatedBy: data.updatedBy,
      },
    });
  }

  /**
   * Soft delete a jurisdiction (set isActive = false)
   */
  async deleteJurisdiction(id: string): Promise<Jurisdiction> {
    // Check if jurisdiction exists
    const jurisdiction = await this.getJurisdictionById(id);
    if (!jurisdiction) {
      throw new Error('Jurisdiction not found');
    }

    // Check if jurisdiction is being used in tax configurations
    const taxConfigsCount = await prisma.taxConfiguration.count({
      where: { jurisdiction: jurisdiction.code },
    });

    const ssConfigsCount = await prisma.socialSecurityConfiguration.count({
      where: { jurisdiction: jurisdiction.code },
    });

    const whtConfigsCount = await prisma.withholdingTaxConfiguration.count({
      where: { jurisdiction: jurisdiction.code },
    });

    const totalConfigs = taxConfigsCount + ssConfigsCount + whtConfigsCount;

    if (totalConfigs > 0) {
      throw new Error(
        `Cannot delete jurisdiction "${jurisdiction.name}". It is being used by ${totalConfigs} tax configuration(s). Please delete or reassign those configurations first.`
      );
    }

    // Soft delete by setting isActive = false
    return await prisma.jurisdiction.update({
      where: { id },
      data: { isActive: false },
    });
  }

  /**
   * Hard delete a jurisdiction (permanent deletion)
   * Use with extreme caution!
   */
  async hardDeleteJurisdiction(id: string): Promise<Jurisdiction> {
    // Check if jurisdiction exists
    const jurisdiction = await this.getJurisdictionById(id);
    if (!jurisdiction) {
      throw new Error('Jurisdiction not found');
    }

    // Check if jurisdiction is being used
    const taxConfigsCount = await prisma.taxConfiguration.count({
      where: { jurisdiction: jurisdiction.code },
    });

    const ssConfigsCount = await prisma.socialSecurityConfiguration.count({
      where: { jurisdiction: jurisdiction.code },
    });

    const whtConfigsCount = await prisma.withholdingTaxConfiguration.count({
      where: { jurisdiction: jurisdiction.code },
    });

    const totalConfigs = taxConfigsCount + ssConfigsCount + whtConfigsCount;

    if (totalConfigs > 0) {
      throw new Error(
        `Cannot delete jurisdiction "${jurisdiction.name}". It is being used by ${totalConfigs} tax configuration(s).`
      );
    }

    return await prisma.jurisdiction.delete({
      where: { id },
    });
  }

  /**
   * Get available regions
   */
  async getAvailableRegions(): Promise<string[]> {
    const jurisdictions = await prisma.jurisdiction.findMany({
      where: { region: { not: null } },
      select: { region: true },
      distinct: ['region'],
    });

    return jurisdictions
      .map((j) => j.region)
      .filter((r): r is string => r !== null)
      .sort();
  }

  /**
   * Get statistics
   */
  async getStatistics(): Promise<{
    total: number;
    active: number;
    inactive: number;
    byRegion: { region: string; count: number }[];
  }> {
    const [total, active, all] = await Promise.all([
      prisma.jurisdiction.count(),
      prisma.jurisdiction.count({ where: { isActive: true } }),
      prisma.jurisdiction.findMany({
        where: { region: { not: null } },
        select: { region: true },
      }),
    ]);

    // Group by region
    const regionCounts = new Map<string, number>();
    all.forEach((j) => {
      if (j.region) {
        regionCounts.set(j.region, (regionCounts.get(j.region) || 0) + 1);
      }
    });

    const byRegion = Array.from(regionCounts.entries())
      .map(([region, count]) => ({ region, count }))
      .sort((a, b) => b.count - a.count);

    return {
      total,
      active,
      inactive: total - active,
      byRegion,
    };
  }
}

export default new JurisdictionService();
