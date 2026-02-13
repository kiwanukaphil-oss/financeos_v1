// Consolidated TypeScript interfaces for PDF components

export interface NoteAccountDetail {
  accountCode: string;
  accountName: string;
  currentBalance: number;
  comparativeBalance?: number;
  variance?: number;
}

export interface PPESubCategory {
  name: string;
  costOpening: number;
  costAdditions: number;
  costClosing: number;
  depOpening: number;
  depCharge: number;
  depClosing: number;
  nbvCurrent: number;
  nbvComparative: number;
}

export interface PPEMovementSchedule {
  subCategories: PPESubCategory[];
  totalCostOpening: number;
  totalCostAdditions: number;
  totalCostClosing: number;
  totalDepOpening: number;
  totalDepCharge: number;
  totalDepClosing: number;
  totalNbvCurrent: number;
  totalNbvComparative: number;
  depreciationNarrative: string;
}

export interface NoteSection {
  noteNumber: number;
  title: string;
  sectionType: "Assets" | "Liabilities" | "Equity";
  subsection?: "Current" | "Non-Current";
  narrative: string;
  accounts: NoteAccountDetail[];
  currentTotal: number;
  comparativeTotal?: number;
  variance?: number;
  noteType?: "standard" | "movement-schedule";
  movementSchedule?: PPEMovementSchedule;
}

export interface NotesToFinancialsReport {
  reportTitle: string;
  asAtDate: string;
  comparativeDate?: string;
  currency: string;
  consolidationGroupName?: string;
  companyName?: string;
  notes: NoteSection[];
  generatedAt: string;
}

// P&L Notes types
export interface PLNoteAccountDetail {
  accountCode: string;
  accountName: string;
  currentBalance: number;
  comparativeBalance?: number;
  variance?: number;
}

export interface SubCategoryBreakdown {
  subCategory: string;
  subCategoryLabel: string;
  accounts: PLNoteAccountDetail[];
  currentTotal: number;
  comparativeTotal?: number;
  variance?: number;
  isCollapsible: boolean;
}

export interface PLNoteSection {
  noteNumber: number;
  title: string;
  sectionType: "Revenue" | "COGS" | "Operating Expenses" | "Non-Operating" | "Tax";
  narrative: string;
  accounts: PLNoteAccountDetail[];
  subCategoryBreakdown?: SubCategoryBreakdown[];
  currentTotal: number;
  comparativeTotal?: number;
  variance?: number;
}

export interface NotesToPLReport {
  reportTitle: string;
  periodDescription: string;
  currency: string;
  consolidationGroupName?: string;
  companyName?: string;
  notes: PLNoteSection[];
  companySummary: any;
  generatedAt: string;
}

// CFS types
export interface CFSLineItem {
  lineItemCode: string;
  lineItemName: string;
  currentAmount: number;
  comparativeAmount?: number;
  variance?: number;
  isSubtotal?: boolean;
  isHeader?: boolean;
  indent?: number;
}

export interface CFSSection {
  sectionName: string;
  lineItems: CFSLineItem[];
  sectionTotal: number;
  comparativeSectionTotal?: number;
}

export interface CashReconciliation {
  netChangeInCash: number;
  beginningCashBalance: number;
  fxEffectsOnCash: number;
  endingCashBalance: number;
  calculatedEndingCash: number;
  variance: number;
  isReconciled: boolean;
  comparativeNetChangeInCash?: number;
  comparativeBeginningCash?: number;
  comparativeFxEffectsOnCash?: number;
  comparativeEndingCash?: number;
}

export interface CFSReport {
  periodEnd: string;
  comparativePeriodEnd?: string;
  consolidationCurrency: string;
  operatingActivities: CFSSection;
  investingActivities: CFSSection;
  financingActivities: CFSSection;
  reconciliation: CashReconciliation;
}

// SOCE types
export interface SOCEMovement {
  movementCode: string;
  movementName: string;
  equityInstruments: number;
  accumulatedDeficit: number;
  otherComprehensive: number;
  totalEquity: number;
}

export interface SOCEYear {
  fiscalYear: number;
  openingPeriodLabel: string;
  closingPeriodLabel: string;
  movements: SOCEMovement[];
  openingBalance: {
    equityInstruments: number;
    accumulatedDeficit: number;
    otherComprehensive: number;
    totalEquity: number;
  };
  closingBalance: {
    equityInstruments: number;
    accumulatedDeficit: number;
    otherComprehensive: number;
    totalEquity: number;
  };
}

export interface SOCEResult {
  consolidationCurrency: string;
  years: SOCEYear[];
}
