// FILE: packages/frontend/src/components/financial-statements/index.ts
// Export all Financial Statement components

// Main page (new FS module)
export { default as FinancialStatementsPage } from './FinancialStatementsPage';

// Legacy FS Designer (for backwards compatibility)
export { default as FSDesigner } from './FSDesigner';

// Components
export { TemplateLibrary } from './components/TemplateLibrary';
export { TemplateEditor } from './components/TemplateEditor';
export { CreateTemplateModal } from './components/CreateTemplateModal';
export { SectionEditor } from './components/SectionEditor';
export { LineItemEditor } from './components/LineItemEditor';
export { AccountMapper } from './components/AccountMapper';

// Tabs
export { default as TrialBalanceTab } from './tabs/TrialBalanceTab';
export { default as BalanceSheetTab } from './tabs/BalanceSheetTab';
export { default as IncomeStatementTab } from './tabs/IncomeStatementTab';
export { default as CashFlowTab } from './tabs/CashFlowTab';
export { default as EquityStatementTab } from './tabs/EquityStatementTab';
export { default as TemplatesTab } from './tabs/TemplatesTab';

// Types
export * from './types/fsTypes';

// Hooks
export { useFSTemplates } from './hooks/useFSTemplates';
