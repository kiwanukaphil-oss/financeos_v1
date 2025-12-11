// FILE: packages/frontend/src/components/financial-statements/types/fsTypes.ts
// Type definitions for Financial Statement Designer

export type FSTemplateType = 'SOFP' | 'PL' | 'CASH_FLOW' | 'EQUITY';
export type FSLineItemType = 'HEADER' | 'DETAIL' | 'SUBTOTAL' | 'TOTAL' | 'BLANK' | 'FORMULA';
export type FSTemplateScope = 'COMPANY' | 'GROUP';

export interface FSAccountMapping {
  id: string;
  lineItemId: string;
  accountId?: string;
  consolidatedAccountId?: string;
  accountCodePattern?: string;
  aggregationWeight: number;
}

export interface FSLineItem {
  id: string;
  sectionId: string;
  lineItemType: FSLineItemType;
  code: string;
  label: string;
  description?: string;
  sortOrder: number;
  accountMappings: FSAccountMapping[];
  formulaType?: string;
  formulaExpression?: string;
  referencedLineItems: string[];
  signConvention: string;
  reverseSign: boolean;
  indentLevel: number;
  isBold: boolean;
  isItalic: boolean;
  fontSize?: number;
  fontColor?: string;
  backgroundColor?: string;
  topBorder?: string;
  bottomBorder?: string;
  hideIfZero: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FSTemplateSection {
  id: string;
  templateId: string;
  name: string;
  code: string;
  parentSectionId?: string;
  sortOrder: number;
  level: number;
  showSectionHeader: boolean;
  collapsible: boolean;
  headerBold: boolean;
  headerFontSize?: number;
  headerBackgroundColor?: string;
  lineItems: FSLineItem[];
  childSections?: FSTemplateSection[];
  createdAt: string;
  updatedAt: string;
}

export type FSTemplateStatus = 'DRAFT' | 'COMPLETED' | 'ARCHIVED';

export interface FSTemplate {
  id: string;
  name: string;
  description?: string;
  templateType: FSTemplateType;
  scope: FSTemplateScope;
  companyId?: string;
  consolidationGroupId?: string;
  reportingStandard: string;
  isDefault: boolean;
  isActive: boolean;
  status?: FSTemplateStatus;
  version: number;
  versionNotes?: string;
  defaultFontFamily: string;
  defaultFontSize: number;
  numberFormat: string;
  negativeFormat: string;
  showCentsInTotals: boolean;
  indentPixels: number;
  sections: FSTemplateSection[];
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
}

export interface FSTemplateCreateInput {
  name: string;
  description?: string;
  templateType: FSTemplateType;
  scope: FSTemplateScope;
  companyId?: string;
  consolidationGroupId?: string;
  reportingStandard?: string;
  isDefault?: boolean;
  defaultFontFamily?: string;
  defaultFontSize?: number;
  numberFormat?: string;
  negativeFormat?: string;
  showCentsInTotals?: boolean;
  indentPixels?: number;
}

export interface FSSectionCreateInput {
  templateId: string;
  name: string;
  code: string;
  parentSectionId?: string;
  sortOrder?: number;
  level?: number;
  showSectionHeader?: boolean;
  collapsible?: boolean;
  headerBold?: boolean;
  headerFontSize?: number;
  headerBackgroundColor?: string;
}

export interface FSLineItemCreateInput {
  sectionId: string;
  lineItemType: FSLineItemType;
  code: string;
  label: string;
  description?: string;
  sortOrder?: number;
  formulaType?: string;
  formulaExpression?: string;
  referencedLineItems?: string[];
  signConvention?: string;
  reverseSign?: boolean;
  indentLevel?: number;
  isBold?: boolean;
  isItalic?: boolean;
  fontSize?: number;
  fontColor?: string;
  backgroundColor?: string;
  topBorder?: string;
  bottomBorder?: string;
  hideIfZero?: boolean;
}

export interface ValidationResult {
  isValid: boolean;
  errors: string[];
  warnings: string[];
  stats: {
    sectionCount: number;
    lineItemCount: number;
    detailLineCount: number;
    unmappedAccountCount: number;
  };
}

export const TEMPLATE_TYPE_LABELS: Record<FSTemplateType, string> = {
  SOFP: 'Statement of Financial Position',
  PL: 'Profit & Loss',
  CASH_FLOW: 'Cash Flow Statement',
  EQUITY: 'Statement of Changes in Equity',
};

export const TEMPLATE_TYPE_SHORT_LABELS: Record<FSTemplateType, string> = {
  SOFP: 'Balance Sheet',
  PL: 'Income Statement',
  CASH_FLOW: 'Cash Flow',
  EQUITY: 'Equity Changes',
};

export const LINE_ITEM_TYPE_LABELS: Record<FSLineItemType, string> = {
  HEADER: 'Section Header',
  DETAIL: 'Detail Line',
  SUBTOTAL: 'Subtotal',
  TOTAL: 'Total',
  BLANK: 'Blank/Spacer',
  FORMULA: 'Custom Formula',
};

export const SCOPE_LABELS: Record<FSTemplateScope, string> = {
  COMPANY: 'Company',
  GROUP: 'Consolidation Group',
};
