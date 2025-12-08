// FILE: packages/frontend/src/components/financial-statements/index.ts
// Export all Financial Statement Designer components

export { default as FSDesigner } from './FSDesigner';
export { TemplateLibrary } from './components/TemplateLibrary';
export { TemplateEditor } from './components/TemplateEditor';
export { CreateTemplateModal } from './components/CreateTemplateModal';
export { SectionEditor } from './components/SectionEditor';
export { LineItemEditor } from './components/LineItemEditor';
export { AccountMapper } from './components/AccountMapper';

// Types
export * from './types/fsTypes';

// Hooks
export { useFSTemplates } from './hooks/useFSTemplates';
