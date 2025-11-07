import prisma from "../config/database";

export interface ConsolidationResult {
  success: boolean;
  consolidationGroupId: string;
  period: string;
  consolidatedFinancials: {
    totalRevenue: number;
    totalExpenses: number;
    netIncome: number;
    totalAssets: number;
    totalLiabilities: number;
    totalEquity: number;
  };
  companyBreakdown: CompanyFinancials[];
  eliminationEntries: EliminationEntry[];
  exchangeRateUsed: ExchangeRateInfo[];
  summary: {
    companiesConsolidated: number;
    eliminationsCount: number;
    consolidationCurrency: string;
    processingTime: number;
  };
}

export interface CompanyFinancials {
  companyId: string;
  companyName: string;
  functionalCurrency: string;
  ownershipPercentage: number;
  financials: {
    revenue: number;
    expenses: number;
    netIncome: number;
    assets: number;
    liabilities: number;
    equity: number;
  };
  originalCurrency: {
    revenue: number;
    expenses: number;
    netIncome: number;
  };
  exchangeRate: number;
}

export interface EliminationEntry {
  id: string;
  eliminationType: string;
  companyA: string;
  companyB: string;
  description: string;
  amount: number;
  currency: string;
}

export interface ExchangeRateInfo {
  fromCurrency: string;
  toCurrency: string;
  rate: number;
  period: string;
  source: string;
}

export class ConsolidationEngine {
  /**
   * Main consolidation method - consolidates all companies in a group for a specific period
   */
  async consolidateGroup(
    consolidationGroupId: string,
    period: string
  ): Promise<ConsolidationResult> {
    const startTime = Date.now();

    try {
      console.log(
        `Starting consolidation for group ${consolidationGroupId}, period ${period}`
      );

      // 1. Get consolidation group details
      const consolidationGroup = await this.getConsolidationGroup(
        consolidationGroupId
      );

      // 2. Get all companies in the group
      const groupCompanies = await this.getGroupCompanies(consolidationGroupId);

      // 3. Get exchange rates for the period
      const exchangeRates = await this.getExchangeRates(
        period,
        consolidationGroup.consolidationCurrency
      );

      // 4. Get financial data for each company
      const companyFinancials = await this.getCompanyFinancials(
        groupCompanies,
        period
      );

      // 5. Apply currency translation
      const translatedFinancials = this.applyCurrencyTranslation(
        companyFinancials,
        exchangeRates,
        consolidationGroup.consolidationCurrency
      );

      // 6. Apply ownership percentages
      const proportionateFinancials =
        this.applyOwnershipPercentages(translatedFinancials);

      // 7. Identify and create elimination entries
      const eliminationEntries = await this.createEliminationEntries(
        groupCompanies,
        period
      );

      // 8. Calculate consolidated totals
      const consolidatedTotals = this.calculateConsolidatedTotals(
        proportionateFinancials,
        eliminationEntries
      );

      // 9. Create consolidation period record
      await this.createConsolidationPeriodRecord(
        consolidationGroupId,
        period,
        consolidatedTotals
      );

      const processingTime = Date.now() - startTime;

      return {
        success: true,
        consolidationGroupId,
        period,
        consolidatedFinancials: consolidatedTotals,
        companyBreakdown: translatedFinancials,
        eliminationEntries,
        exchangeRateUsed: exchangeRates,
        summary: {
          companiesConsolidated: groupCompanies.length,
          eliminationsCount: eliminationEntries.length,
          consolidationCurrency: consolidationGroup.consolidationCurrency,
          processingTime,
        },
      };
    } catch (error) {
      console.error("Consolidation failed:", error);
      throw new Error(
        `Consolidation failed: ${
          error instanceof Error ? error.message : "Unknown error"
        }`
      );
    }
  }

  /**
   * Get consolidation group details
   */
  private async getConsolidationGroup(consolidationGroupId: string) {
    const group = await prisma.consolidationGroup.findUnique({
      where: { id: consolidationGroupId },
      include: {
        parentCompany: true,
      },
    });

    if (!group) {
      throw new Error(`Consolidation group ${consolidationGroupId} not found`);
    }

    return group;
  }

  /**
   * Get all companies in the consolidation group
   */
  private async getGroupCompanies(consolidationGroupId: string) {
    const members = await prisma.consolidationGroupMember.findMany({
      where: {
        consolidationGroupId,
        memberStatus: "active",
      },
      include: {
        company: {
          include: {
            parentRelationships: true,
            subsidiaryRelationships: true,
          },
        },
      },
    });

    return members.map((member: any) => ({
      ...member.company,
      consolidationPercentage: member.consolidationPercentage,
      inclusionDate: member.inclusionDate,
    }));
  }

  /**
   * Get exchange rates for the period
   */
  private async getExchangeRates(
    period: string,
    baseCurrency: string
  ): Promise<ExchangeRateInfo[]> {
    const rates = await prisma.globalExchangeRate.findMany({
      where: {
        period,
        rateType: "closing",
        isActive: true,
      },
    });

    return rates.map((rate: any) => ({
      fromCurrency: rate.fromCurrency,
      toCurrency: rate.toCurrency,
      rate: Number(rate.exchangeRate),
      period: rate.period,
      source: rate.rateSource,
    }));
  }

  /**
   * Get financial data for companies in the period
   */
  private async getCompanyFinancials(
    companies: any[],
    period: string
  ): Promise<CompanyFinancials[]> {
    const financials: CompanyFinancials[] = [];

    for (const company of companies) {
      // Get transactions for the company in the period
      const transactions = await prisma.financialTransaction.findMany({
        where: {
          companyId: company.id,
          period: period,
        },
        include: {
          lines: {
            include: {
              account: true,
            },
          },
        },
      });

      // Calculate financial totals
      const companyFinancials = this.calculateCompanyTotals(
        company,
        transactions
      );
      financials.push(companyFinancials);
    }

    return financials;
  }

  /**
   * Calculate totals for a single company
   */
  private calculateCompanyTotals(
    company: any,
    transactions: any[]
  ): CompanyFinancials {
    let revenue = 0,
      expenses = 0,
      assets = 0,
      liabilities = 0,
      equity = 0;

    transactions.forEach((transaction) => {
      transaction.lines.forEach((line: any) => {
        const debit = Number(line.debitAmountFunctional);
        const credit = Number(line.creditAmountFunctional);
        const netAmount = debit - credit;

        // Classify based on account type
        switch (line.account.accountType?.toLowerCase()) {
          case "revenue":
            revenue += credit - debit; // Revenue increases with credits
            break;
          case "expense":
            expenses += debit - credit; // Expenses increase with debits
            break;
          case "assets":
            assets += netAmount;
            break;
          case "liabilities":
            liabilities += credit - debit; // Liabilities increase with credits
            break;
          case "equity":
            equity += credit - debit; // Equity increases with credits
            break;
        }
      });
    });

    return {
      companyId: company.id,
      companyName: company.name,
      functionalCurrency: company.functionalCurrency,
      ownershipPercentage: company.consolidationPercentage || 100,
      financials: {
        revenue,
        expenses,
        netIncome: revenue - expenses,
        assets,
        liabilities,
        equity,
      },
      originalCurrency: {
        revenue,
        expenses,
        netIncome: revenue - expenses,
      },
      exchangeRate: 1.0, // Will be updated in currency translation
    };
  }

  /**
   * Apply currency translation
   */
  private applyCurrencyTranslation(
    companyFinancials: CompanyFinancials[],
    exchangeRates: ExchangeRateInfo[],
    baseCurrency: string
  ): CompanyFinancials[] {
    return companyFinancials.map((company) => {
      if (company.functionalCurrency === baseCurrency) {
        return company; // No translation needed
      }

      // Find exchange rate
      const rate =
        exchangeRates.find(
          (r) =>
            r.fromCurrency === company.functionalCurrency &&
            r.toCurrency === baseCurrency
        ) ||
        exchangeRates.find(
          (r) =>
            r.fromCurrency === baseCurrency &&
            r.toCurrency === company.functionalCurrency
        );

      const exchangeRate = rate
        ? rate.fromCurrency === company.functionalCurrency
          ? rate.rate
          : 1 / rate.rate
        : 1.0;

      return {
        ...company,
        exchangeRate,
        financials: {
          revenue: company.financials.revenue * exchangeRate,
          expenses: company.financials.expenses * exchangeRate,
          netIncome: company.financials.netIncome * exchangeRate,
          assets: company.financials.assets * exchangeRate,
          liabilities: company.financials.liabilities * exchangeRate,
          equity: company.financials.equity * exchangeRate,
        },
      };
    });
  }

  /**
   * Apply ownership percentages for partial ownership
   */
  private applyOwnershipPercentages(
    companyFinancials: CompanyFinancials[]
  ): CompanyFinancials[] {
    return companyFinancials.map((company) => ({
      ...company,
      financials: {
        revenue:
          company.financials.revenue * (company.ownershipPercentage / 100),
        expenses:
          company.financials.expenses * (company.ownershipPercentage / 100),
        netIncome:
          company.financials.netIncome * (company.ownershipPercentage / 100),
        assets: company.financials.assets * (company.ownershipPercentage / 100),
        liabilities:
          company.financials.liabilities * (company.ownershipPercentage / 100),
        equity: company.financials.equity * (company.ownershipPercentage / 100),
      },
    }));
  }

  /**
   * Create elimination entries for inter-company transactions
   */
  private async createEliminationEntries(
    companies: any[],
    period: string
  ): Promise<EliminationEntry[]> {
    const eliminations: EliminationEntry[] = [];

    // Find inter-company transactions
    const intercompanyTransactions =
      await prisma.intercompanyTransaction.findMany({
        where: {
          period,
          eliminationRequired: true,
          eliminationStatus: "pending",
        },
        include: {
          companyA: true,
          companyB: true,
        },
      });

    intercompanyTransactions.forEach((transaction: any) => {
      eliminations.push({
        id: transaction.id,
        eliminationType: transaction.transactionType || "inter_company",
        companyA: transaction.companyA.name,
        companyB: transaction.companyB.name,
        description: `Elimination: ${transaction.companyA.name} <-> ${transaction.companyB.name}`,
        amount: Number(transaction.eliminationAmount) || 0,
        currency: transaction.eliminationCurrency || "USD",
      });
    });

    return eliminations;
  }

  /**
   * Calculate consolidated totals
   */
  private calculateConsolidatedTotals(
    companyFinancials: CompanyFinancials[],
    eliminationEntries: EliminationEntry[]
  ) {
    const totals = companyFinancials.reduce(
      (acc, company) => ({
        totalRevenue: acc.totalRevenue + company.financials.revenue,
        totalExpenses: acc.totalExpenses + company.financials.expenses,
        netIncome: acc.netIncome + company.financials.netIncome,
        totalAssets: acc.totalAssets + company.financials.assets,
        totalLiabilities: acc.totalLiabilities + company.financials.liabilities,
        totalEquity: acc.totalEquity + company.financials.equity,
      }),
      {
        totalRevenue: 0,
        totalExpenses: 0,
        netIncome: 0,
        totalAssets: 0,
        totalLiabilities: 0,
        totalEquity: 0,
      }
    );

    // Apply eliminations
    const totalEliminations = eliminationEntries.reduce(
      (sum, entry) => sum + entry.amount,
      0
    );

    return {
      ...totals,
      totalRevenue: totals.totalRevenue - totalEliminations,
      netIncome: totals.netIncome - totalEliminations,
    };
  }

  /**
   * Create or update consolidation period record
   */
  private async createConsolidationPeriodRecord(
    consolidationGroupId: string,
    period: string,
    consolidatedTotals: any
  ) {
    // Try to update existing record first
    const existingPeriod = await prisma.consolidationPeriod.findUnique({
      where: {
        consolidationGroupId_period: {
          consolidationGroupId,
          period,
        },
      },
    });

    if (existingPeriod) {
      // Update existing record
      return await prisma.consolidationPeriod.update({
        where: {
          consolidationGroupId_period: {
            consolidationGroupId,
            period,
          },
        },
        data: {
          consolidationStatus: "completed",
          totalCompanies: 1,
          companiesConsolidated: 1,
          consolidationCompletedAt: new Date(),
        },
      });
    } else {
      // Create new record
      return await prisma.consolidationPeriod.create({
        data: {
          consolidationGroupId,
          period,
          periodStartDate: new Date(`${period}-01`),
          periodEndDate: new Date(`${period}-31`),
          consolidationStatus: "completed",
          totalCompanies: 1,
          companiesConsolidated: 1,
          consolidationCompletedAt: new Date(),
        },
      });
    }
  }
}
