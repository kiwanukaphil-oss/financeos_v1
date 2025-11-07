-- AlterTable
ALTER TABLE "companies" ADD COLUMN     "companyType" TEXT NOT NULL DEFAULT 'subsidiary',
ADD COLUMN     "consolidationMethod" TEXT NOT NULL DEFAULT 'full',
ADD COLUMN     "consolidationStatus" TEXT NOT NULL DEFAULT 'active',
ADD COLUMN     "countryCode" TEXT,
ADD COLUMN     "fiscalYearEndMonth" INTEGER NOT NULL DEFAULT 12,
ADD COLUMN     "functionalCurrency" TEXT NOT NULL DEFAULT 'USD',
ADD COLUMN     "incorporationDate" TIMESTAMP(3),
ADD COLUMN     "isActive" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "presentationCurrency" TEXT NOT NULL DEFAULT 'USD';

-- CreateTable
CREATE TABLE "company_relationships" (
    "id" TEXT NOT NULL,
    "parentCompanyId" TEXT NOT NULL,
    "subsidiaryCompanyId" TEXT NOT NULL,
    "ownershipPercentage" DECIMAL(65,30) NOT NULL,
    "votingPercentage" DECIMAL(65,30),
    "acquisitionDate" TIMESTAMP(3) NOT NULL,
    "disposalDate" TIMESTAMP(3),
    "consolidationMethod" TEXT NOT NULL DEFAULT 'full',
    "eliminationRequired" BOOLEAN NOT NULL DEFAULT true,
    "investmentCost" DECIMAL(65,30),
    "investmentCurrency" TEXT NOT NULL DEFAULT 'USD',
    "goodwillAmount" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "relationshipStatus" TEXT NOT NULL DEFAULT 'active',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdBy" TEXT,

    CONSTRAINT "company_relationships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "global_exchange_rates" (
    "id" TEXT NOT NULL,
    "fromCurrency" TEXT NOT NULL,
    "toCurrency" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "rateDate" TIMESTAMP(3) NOT NULL,
    "rateType" TEXT NOT NULL DEFAULT 'closing',
    "exchangeRate" DECIMAL(65,30) NOT NULL,
    "rateSource" TEXT NOT NULL DEFAULT 'manual',
    "confidenceLevel" TEXT NOT NULL DEFAULT 'high',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isOfficial" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdBy" TEXT,

    CONSTRAINT "global_exchange_rates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "consolidation_groups" (
    "id" TEXT NOT NULL,
    "groupName" TEXT NOT NULL,
    "groupCode" TEXT NOT NULL,
    "parentCompanyId" TEXT NOT NULL,
    "consolidationCurrency" TEXT NOT NULL DEFAULT 'USD',
    "consolidationMethod" TEXT NOT NULL DEFAULT 'full',
    "fiscalYearEndMonth" INTEGER NOT NULL DEFAULT 12,
    "reportingStandard" TEXT NOT NULL DEFAULT 'IFRS',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdBy" TEXT,

    CONSTRAINT "consolidation_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "consolidation_group_members" (
    "id" TEXT NOT NULL,
    "consolidationGroupId" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "inclusionDate" TIMESTAMP(3) NOT NULL,
    "exclusionDate" TIMESTAMP(3),
    "consolidationPercentage" DECIMAL(65,30) NOT NULL DEFAULT 100.00,
    "eliminationCompany" BOOLEAN NOT NULL DEFAULT true,
    "memberStatus" TEXT NOT NULL DEFAULT 'active',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "consolidation_group_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "intercompany_elimination_rules" (
    "id" TEXT NOT NULL,
    "ruleName" TEXT NOT NULL,
    "ruleCode" TEXT NOT NULL,
    "consolidationGroupId" TEXT NOT NULL,
    "eliminationType" TEXT NOT NULL,
    "companyAAccountPattern" TEXT,
    "companyBAccountPattern" TEXT,
    "eliminationDebitAccount" TEXT,
    "eliminationCreditAccount" TEXT,
    "autoElimination" BOOLEAN NOT NULL DEFAULT true,
    "matchingTolerance" DECIMAL(65,30) NOT NULL DEFAULT 0.01,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdBy" TEXT,

    CONSTRAINT "intercompany_elimination_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "consolidation_periods" (
    "id" TEXT NOT NULL,
    "consolidationGroupId" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "periodStartDate" TIMESTAMP(3) NOT NULL,
    "periodEndDate" TIMESTAMP(3) NOT NULL,
    "consolidationStatus" TEXT NOT NULL DEFAULT 'open',
    "consolidationExchangeRateDate" TIMESTAMP(3),
    "totalCompanies" INTEGER NOT NULL DEFAULT 0,
    "companiesConsolidated" INTEGER NOT NULL DEFAULT 0,
    "eliminationEntriesCount" INTEGER NOT NULL DEFAULT 0,
    "totalEliminationAmount" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "consolidationVariance" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "consolidationStartedAt" TIMESTAMP(3),
    "consolidationCompletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "consolidation_periods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "intercompany_transactions" (
    "id" TEXT NOT NULL,
    "consolidationGroupId" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "companyAId" TEXT NOT NULL,
    "companyATransactionId" TEXT,
    "companyAAccountCode" TEXT,
    "companyAAmount" DECIMAL(65,30),
    "companyACurrency" TEXT,
    "companyBId" TEXT NOT NULL,
    "companyBTransactionId" TEXT,
    "companyBAccountCode" TEXT,
    "companyBAmount" DECIMAL(65,30),
    "companyBCurrency" TEXT,
    "transactionType" TEXT,
    "matchConfidence" DECIMAL(65,30),
    "matchMethod" TEXT NOT NULL DEFAULT 'manual',
    "eliminationRequired" BOOLEAN NOT NULL DEFAULT true,
    "eliminationStatus" TEXT NOT NULL DEFAULT 'pending',
    "eliminationAmount" DECIMAL(65,30),
    "eliminationCurrency" TEXT,
    "identifiedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "eliminatedAt" TIMESTAMP(3),
    "createdBy" TEXT,

    CONSTRAINT "intercompany_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "consolidation_adjustments" (
    "id" TEXT NOT NULL,
    "consolidationGroupId" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "adjustmentType" TEXT NOT NULL,
    "adjustmentDescription" TEXT NOT NULL,
    "debitAccount" TEXT,
    "creditAccount" TEXT,
    "adjustmentAmount" DECIMAL(65,30) NOT NULL,
    "adjustmentCurrency" TEXT NOT NULL,
    "supportingDocumentation" TEXT,
    "referenceNumber" TEXT,
    "adjustmentStatus" TEXT NOT NULL DEFAULT 'draft',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdBy" TEXT,
    "approvedBy" TEXT,
    "approvedAt" TIMESTAMP(3),

    CONSTRAINT "consolidation_adjustments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "company_relationships_parentCompanyId_subsidiaryCompanyId_a_key" ON "company_relationships"("parentCompanyId", "subsidiaryCompanyId", "acquisitionDate");

-- CreateIndex
CREATE UNIQUE INDEX "global_exchange_rates_fromCurrency_toCurrency_period_rateTy_key" ON "global_exchange_rates"("fromCurrency", "toCurrency", "period", "rateType");

-- CreateIndex
CREATE UNIQUE INDEX "consolidation_groups_groupCode_key" ON "consolidation_groups"("groupCode");

-- CreateIndex
CREATE UNIQUE INDEX "consolidation_group_members_consolidationGroupId_companyId__key" ON "consolidation_group_members"("consolidationGroupId", "companyId", "inclusionDate");

-- CreateIndex
CREATE UNIQUE INDEX "intercompany_elimination_rules_ruleCode_key" ON "intercompany_elimination_rules"("ruleCode");

-- CreateIndex
CREATE UNIQUE INDEX "consolidation_periods_consolidationGroupId_period_key" ON "consolidation_periods"("consolidationGroupId", "period");

-- AddForeignKey
ALTER TABLE "company_relationships" ADD CONSTRAINT "company_relationships_parentCompanyId_fkey" FOREIGN KEY ("parentCompanyId") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_relationships" ADD CONSTRAINT "company_relationships_subsidiaryCompanyId_fkey" FOREIGN KEY ("subsidiaryCompanyId") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consolidation_groups" ADD CONSTRAINT "consolidation_groups_parentCompanyId_fkey" FOREIGN KEY ("parentCompanyId") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consolidation_group_members" ADD CONSTRAINT "consolidation_group_members_consolidationGroupId_fkey" FOREIGN KEY ("consolidationGroupId") REFERENCES "consolidation_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consolidation_group_members" ADD CONSTRAINT "consolidation_group_members_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "intercompany_elimination_rules" ADD CONSTRAINT "intercompany_elimination_rules_consolidationGroupId_fkey" FOREIGN KEY ("consolidationGroupId") REFERENCES "consolidation_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consolidation_periods" ADD CONSTRAINT "consolidation_periods_consolidationGroupId_fkey" FOREIGN KEY ("consolidationGroupId") REFERENCES "consolidation_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "intercompany_transactions" ADD CONSTRAINT "intercompany_transactions_consolidationGroupId_fkey" FOREIGN KEY ("consolidationGroupId") REFERENCES "consolidation_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "intercompany_transactions" ADD CONSTRAINT "intercompany_transactions_companyAId_fkey" FOREIGN KEY ("companyAId") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "intercompany_transactions" ADD CONSTRAINT "intercompany_transactions_companyBId_fkey" FOREIGN KEY ("companyBId") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consolidation_adjustments" ADD CONSTRAINT "consolidation_adjustments_consolidationGroupId_fkey" FOREIGN KEY ("consolidationGroupId") REFERENCES "consolidation_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
