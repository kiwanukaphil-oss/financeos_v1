/**
 * CashFlowAdjustmentService
 *
 * Responsible for: CRUD operations and approval workflow for manual cash flow statement adjustments
 *                  (overrides, additions, and reclassifications across Operating/Investing/Financing sections).
 * NOT responsible for: Generating the cash flow statement itself (handled by CashFlowStatementService)
 *                      or automatic working capital movement calculations.
 *
 * Key functions:
 *   - createAdjustment: Creates a new manual CFS adjustment with input validation.
 *   - getAdjustments: Retrieves all adjustments for an entity (company or group) and period.
 *   - approveAdjustment: Marks an adjustment as approved, preventing further edits.
 *   - copyAdjustments: Copies adjustments from one period to another (copied entries require re-approval).
 *   - deleteAdjustment: Deletes an unapproved adjustment.
 *
 * Dependencies: config/database (Prisma)
 *
 * Notes: Approved adjustments cannot be updated or deleted -- they must be unapproved first.
 *        Reclassification-type adjustments require a sourceLineItem to be specified.
 */
import prisma from "../config/database";
import { CashFlowAdjustment, Prisma } from "@prisma/client";

/**
 * Input for creating a cash flow adjustment
 */
export interface CreateCashFlowAdjustmentInput {
  consolidationGroupId?: string;
  companyId?: string;
  period: string;
  cashFlowSection: "Operating" | "Investing" | "Financing";
  lineItem: string;
  adjustmentType: "override" | "addition" | "reclassification";
  description: string;
  amount: number;
  currency?: string;
  sourceLineItem?: string;
  targetLineItem?: string;
  supportingDocRef?: string;
  createdBy?: string;
}

/**
 * Input for updating a cash flow adjustment
 */
export interface UpdateCashFlowAdjustmentInput {
  lineItem?: string;
  adjustmentType?: "override" | "addition" | "reclassification";
  description?: string;
  amount?: number;
  currency?: string;
  sourceLineItem?: string;
  targetLineItem?: string;
  supportingDocRef?: string;
}

/**
 * Service for managing cash flow statement adjustments
 */
export class CashFlowAdjustmentService {
  /**
   * Create a new cash flow adjustment
   */
  async createAdjustment(input: CreateCashFlowAdjustmentInput): Promise<CashFlowAdjustment> {
    // Validate input
    if (!input.consolidationGroupId && !input.companyId) {
      throw new Error("Either consolidationGroupId or companyId is required");
    }

    if (!input.period || !/^\d{4}-\d{2}$/.test(input.period)) {
      throw new Error("Period must be in YYYY-MM format");
    }

    if (!["Operating", "Investing", "Financing"].includes(input.cashFlowSection)) {
      throw new Error("cashFlowSection must be Operating, Investing, or Financing");
    }

    if (!["override", "addition", "reclassification"].includes(input.adjustmentType)) {
      throw new Error("adjustmentType must be override, addition, or reclassification");
    }

    // For reclassification, both source and target are required
    if (input.adjustmentType === "reclassification") {
      if (!input.sourceLineItem) {
        throw new Error("sourceLineItem is required for reclassification adjustments");
      }
    }

    const adjustment = await prisma.cashFlowAdjustment.create({
      data: {
        consolidationGroupId: input.consolidationGroupId,
        companyId: input.companyId,
        period: input.period,
        cashFlowSection: input.cashFlowSection,
        lineItem: input.lineItem,
        adjustmentType: input.adjustmentType,
        description: input.description,
        amount: new Prisma.Decimal(input.amount),
        currency: input.currency || "USD",
        sourceLineItem: input.sourceLineItem,
        targetLineItem: input.targetLineItem || input.lineItem,
        supportingDocRef: input.supportingDocRef,
        createdBy: input.createdBy,
      },
    });

    return adjustment;
  }

  /**
   * Get all adjustments for an entity and period
   */
  async getAdjustments(
    entityId: string,
    period: string,
    isGroup: boolean
  ): Promise<CashFlowAdjustment[]> {
    const whereClause = isGroup
      ? { consolidationGroupId: entityId }
      : { companyId: entityId };

    return prisma.cashFlowAdjustment.findMany({
      where: {
        ...whereClause,
        period,
      },
      orderBy: [
        { cashFlowSection: "asc" },
        { createdAt: "asc" },
      ],
    });
  }

  /**
   * Get a single adjustment by ID
   */
  async getAdjustmentById(id: string): Promise<CashFlowAdjustment | null> {
    return prisma.cashFlowAdjustment.findUnique({
      where: { id },
    });
  }

  /**
   * Update an existing adjustment
   */
  async updateAdjustment(
    id: string,
    updates: UpdateCashFlowAdjustmentInput
  ): Promise<CashFlowAdjustment> {
    // Check if adjustment exists
    const existing = await prisma.cashFlowAdjustment.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new Error(`Adjustment ${id} not found`);
    }

    // Cannot update approved adjustments
    if (existing.isApproved) {
      throw new Error("Cannot update an approved adjustment");
    }

    const updateData: Prisma.CashFlowAdjustmentUpdateInput = {};

    if (updates.lineItem !== undefined) {
      updateData.lineItem = updates.lineItem;
    }
    if (updates.adjustmentType !== undefined) {
      updateData.adjustmentType = updates.adjustmentType;
    }
    if (updates.description !== undefined) {
      updateData.description = updates.description;
    }
    if (updates.amount !== undefined) {
      updateData.amount = new Prisma.Decimal(updates.amount);
    }
    if (updates.currency !== undefined) {
      updateData.currency = updates.currency;
    }
    if (updates.sourceLineItem !== undefined) {
      updateData.sourceLineItem = updates.sourceLineItem;
    }
    if (updates.targetLineItem !== undefined) {
      updateData.targetLineItem = updates.targetLineItem;
    }
    if (updates.supportingDocRef !== undefined) {
      updateData.supportingDocRef = updates.supportingDocRef;
    }

    return prisma.cashFlowAdjustment.update({
      where: { id },
      data: updateData,
    });
  }

  /**
   * Delete an adjustment
   */
  async deleteAdjustment(id: string): Promise<void> {
    // Check if adjustment exists
    const existing = await prisma.cashFlowAdjustment.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new Error(`Adjustment ${id} not found`);
    }

    // Cannot delete approved adjustments
    if (existing.isApproved) {
      throw new Error("Cannot delete an approved adjustment");
    }

    await prisma.cashFlowAdjustment.delete({
      where: { id },
    });
  }

  /**
   * Approve an adjustment
   */
  async approveAdjustment(id: string, approvedBy: string): Promise<CashFlowAdjustment> {
    // Check if adjustment exists
    const existing = await prisma.cashFlowAdjustment.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new Error(`Adjustment ${id} not found`);
    }

    if (existing.isApproved) {
      throw new Error("Adjustment is already approved");
    }

    return prisma.cashFlowAdjustment.update({
      where: { id },
      data: {
        isApproved: true,
        approvedBy,
        approvedAt: new Date(),
      },
    });
  }

  /**
   * Unapprove an adjustment (for corrections)
   */
  async unapproveAdjustment(id: string): Promise<CashFlowAdjustment> {
    const existing = await prisma.cashFlowAdjustment.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new Error(`Adjustment ${id} not found`);
    }

    return prisma.cashFlowAdjustment.update({
      where: { id },
      data: {
        isApproved: false,
        approvedBy: null,
        approvedAt: null,
      },
    });
  }

  /**
   * Get adjustments summary by section
   */
  async getAdjustmentsSummary(
    entityId: string,
    period: string,
    isGroup: boolean
  ): Promise<{
    operating: { count: number; total: number };
    investing: { count: number; total: number };
    financing: { count: number; total: number };
  }> {
    const adjustments = await this.getAdjustments(entityId, period, isGroup);

    const summary = {
      operating: { count: 0, total: 0 },
      investing: { count: 0, total: 0 },
      financing: { count: 0, total: 0 },
    };

    for (const adj of adjustments) {
      const section = adj.cashFlowSection.toLowerCase() as keyof typeof summary;
      if (summary[section]) {
        summary[section].count++;
        summary[section].total += parseFloat(adj.amount.toString());
      }
    }

    return summary;
  }

  /**
   * Copy adjustments from one period to another
   */
  async copyAdjustments(
    entityId: string,
    fromPeriod: string,
    toPeriod: string,
    isGroup: boolean,
    createdBy?: string
  ): Promise<CashFlowAdjustment[]> {
    const sourceAdjustments = await this.getAdjustments(entityId, fromPeriod, isGroup);
    const copiedAdjustments: CashFlowAdjustment[] = [];

    for (const adj of sourceAdjustments) {
      const copied = await prisma.cashFlowAdjustment.create({
        data: {
          consolidationGroupId: adj.consolidationGroupId,
          companyId: adj.companyId,
          period: toPeriod,
          cashFlowSection: adj.cashFlowSection,
          lineItem: adj.lineItem,
          adjustmentType: adj.adjustmentType,
          description: `Copied from ${fromPeriod}: ${adj.description}`,
          amount: adj.amount,
          currency: adj.currency,
          sourceLineItem: adj.sourceLineItem,
          targetLineItem: adj.targetLineItem,
          supportingDocRef: adj.supportingDocRef,
          createdBy: createdBy || adj.createdBy,
          isApproved: false, // Copied adjustments need re-approval
        },
      });
      copiedAdjustments.push(copied);
    }

    return copiedAdjustments;
  }
}
