// FILE: packages/frontend/src/components/financial-statements/FSDesigner.tsx
// Main Financial Statement Template Designer component

import React, { useState, useEffect } from 'react';
import {
  FileSpreadsheet,
  Plus,
  Edit,
  Trash2,
  Copy,
  ChevronDown,
  ChevronRight,
  Settings,
  AlertCircle,
  CheckCircle,
  Loader2,
  Building2,
  Users,
  Search,
  Filter,
  X,
  ArrowUp,
  ArrowDown,
  GripVertical,
  Eye,
  Link2,
} from 'lucide-react';

import { useFSTemplates } from './hooks/useFSTemplates';
import {
  FSTemplate,
  FSTemplateSection,
  FSLineItem,
  FSTemplateType,
  FSTemplateScope,
  FSLineItemType,
  TEMPLATE_TYPE_LABELS,
  TEMPLATE_TYPE_SHORT_LABELS,
  LINE_ITEM_TYPE_LABELS,
  SCOPE_LABELS,
} from './types/fsTypes';

// Components
import { TemplateLibrary } from './components/TemplateLibrary';
import { TemplateEditor } from './components/TemplateEditor';
import { CreateTemplateModal } from './components/CreateTemplateModal';

type ViewMode = 'library' | 'editor';

const FSDesigner: React.FC = () => {
  const {
    templates,
    currentTemplate,
    loading,
    error,
    fetchTemplates,
    fetchTemplate,
    createTemplate,
    deleteTemplate,
    cloneTemplate,
    validateTemplate,
    setCurrentTemplate,
    clearError,
  } = useFSTemplates();

  const [viewMode, setViewMode] = useState<ViewMode>('library');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<FSTemplateType | ''>('');
  const [filterScope, setFilterScope] = useState<FSTemplateScope | ''>('');

  // Fetch templates on mount
  useEffect(() => {
    fetchTemplates({ isActive: true });
  }, [fetchTemplates]);

  // Handle template selection for editing
  const handleEditTemplate = async (template: FSTemplate) => {
    await fetchTemplate(template.id);
    setViewMode('editor');
  };

  // Handle template creation
  const handleCreateTemplate = async (data: any) => {
    const result = await createTemplate(data);
    if (result) {
      setShowCreateModal(false);
      await fetchTemplate(result.id);
      setViewMode('editor');
    }
  };

  // Handle back to library
  const handleBackToLibrary = () => {
    setCurrentTemplate(null);
    setViewMode('library');
    fetchTemplates({ isActive: true });
  };

  // Handle template clone
  const handleCloneTemplate = async (template: FSTemplate) => {
    const newName = `${template.name} (Copy)`;
    const result = await cloneTemplate(template.id, newName);
    if (result) {
      await fetchTemplate(result.id);
      setViewMode('editor');
    }
  };

  // Filter templates
  const filteredTemplates = templates.filter(template => {
    const matchesSearch =
      template.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (template.description?.toLowerCase().includes(searchTerm.toLowerCase()) ?? false);
    const matchesType = !filterType || template.templateType === filterType;
    const matchesScope = !filterScope || template.scope === filterScope;
    return matchesSearch && matchesType && matchesScope;
  });

  return (
    <div className="p-6 max-w-full">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <FileSpreadsheet className="w-8 h-8 text-blue-600" />
          <div>
            <h1 className="text-2xl font-bold text-gray-900">
              Financial Statement Designer
            </h1>
            <p className="text-sm text-gray-500">
              Create and manage custom financial statement templates
            </p>
          </div>
        </div>

        {viewMode === 'library' && (
          <button
            onClick={() => setShowCreateModal(true)}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            <Plus className="w-4 h-4" />
            New Template
          </button>
        )}

        {viewMode === 'editor' && (
          <button
            onClick={handleBackToLibrary}
            className="flex items-center gap-2 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
          >
            <ChevronDown className="w-4 h-4 rotate-90" />
            Back to Library
          </button>
        )}
      </div>

      {/* Error Display */}
      {error && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg flex items-center gap-3">
          <AlertCircle className="w-5 h-5 text-red-600" />
          <span className="text-red-700">{error}</span>
          <button
            onClick={clearError}
            className="ml-auto text-red-600 hover:text-red-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Content */}
      {loading && templates.length === 0 ? (
        <div className="flex items-center justify-center h-64">
          <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
          <span className="ml-3 text-gray-600">Loading templates...</span>
        </div>
      ) : viewMode === 'library' ? (
        <TemplateLibrary
          templates={filteredTemplates}
          searchTerm={searchTerm}
          filterType={filterType}
          filterScope={filterScope}
          onSearchChange={setSearchTerm}
          onFilterTypeChange={setFilterType}
          onFilterScopeChange={setFilterScope}
          onEdit={handleEditTemplate}
          onClone={handleCloneTemplate}
          onDelete={deleteTemplate}
          onValidate={validateTemplate}
        />
      ) : currentTemplate ? (
        <TemplateEditor
          template={currentTemplate}
          onBack={handleBackToLibrary}
        />
      ) : (
        <div className="text-center py-12 text-gray-500">
          No template selected
        </div>
      )}

      {/* Create Template Modal */}
      {showCreateModal && (
        <CreateTemplateModal
          onClose={() => setShowCreateModal(false)}
          onCreate={handleCreateTemplate}
        />
      )}
    </div>
  );
};

export default FSDesigner;
