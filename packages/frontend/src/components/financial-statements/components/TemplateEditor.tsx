// FILE: packages/frontend/src/components/financial-statements/components/TemplateEditor.tsx
// Template editor component for designing financial statement structure

import React, { useState } from 'react';
import {
  Plus,
  Edit,
  Trash2,
  ChevronDown,
  ChevronRight,
  Settings,
  Save,
  GripVertical,
  Link2,
  Eye,
  EyeOff,
  Bold,
  Italic,
  ArrowUp,
  ArrowDown,
  AlertCircle,
  X,
  Loader2,
  FileText,
  PlusCircle,
  Play,
} from 'lucide-react';

import { useFSTemplates } from '../hooks/useFSTemplates';
import {
  FSTemplate,
  FSTemplateSection,
  FSLineItem,
  FSLineItemType,
  LINE_ITEM_TYPE_LABELS,
  TEMPLATE_TYPE_LABELS,
} from '../types/fsTypes';
import { SectionEditor } from './SectionEditor';
import { LineItemEditor } from './LineItemEditor';
import { AccountMapper } from './AccountMapper';
import { TemplatePreview } from './TemplatePreview';
import { StatementViewer } from './StatementViewer';

interface TemplateEditorProps {
  template: FSTemplate;
  onBack: () => void;
}

const LINE_ITEM_TYPE_COLORS: Record<FSLineItemType, string> = {
  HEADER: 'bg-gray-100 text-gray-700 border-gray-300',
  DETAIL: 'bg-blue-50 text-blue-700 border-blue-200',
  SUBTOTAL: 'bg-orange-50 text-orange-700 border-orange-200',
  TOTAL: 'bg-green-50 text-green-800 border-green-300',
  BLANK: 'bg-white text-gray-400 border-gray-200',
  FORMULA: 'bg-purple-50 text-purple-700 border-purple-200',
};

export const TemplateEditor: React.FC<TemplateEditorProps> = ({
  template,
  onBack,
}) => {
  const {
    currentTemplate,
    loading,
    error,
    createSection,
    updateSection,
    deleteSection,
    createLineItem,
    updateLineItem,
    deleteLineItem,
    fetchTemplate,
    clearError,
  } = useFSTemplates();

  // Use the currentTemplate if available (fresher data)
  const activeTemplate = currentTemplate || template;

  const [expandedSections, setExpandedSections] = useState<Set<string>>(
    new Set(activeTemplate.sections.map((s) => s.id))
  );
  const [editingSection, setEditingSection] = useState<FSTemplateSection | null>(null);
  const [editingLineItem, setEditingLineItem] = useState<{
    lineItem: FSLineItem | null;
    sectionId: string;
  } | null>(null);
  const [showAddSection, setShowAddSection] = useState(false);
  const [showAddLineItem, setShowAddLineItem] = useState<{
    sectionId: string;
    insertAfterLineItemId?: string;
  } | null>(null);
  // Store only the lineItem ID so we always get fresh data from activeTemplate
  const [mappingLineItemId, setMappingLineItemId] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [showStatementViewer, setShowStatementViewer] = useState(false);

  // Find the fresh lineItem from activeTemplate for the Account Mapper
  const mappingLineItem = mappingLineItemId
    ? activeTemplate.sections
        .flatMap((s) => s.lineItems)
        .find((li) => li.id === mappingLineItemId)
    : null;

  // Toggle section expansion
  const toggleSection = (sectionId: string) => {
    setExpandedSections((prev) => {
      const next = new Set(prev);
      if (next.has(sectionId)) {
        next.delete(sectionId);
      } else {
        next.add(sectionId);
      }
      return next;
    });
  };

  // Handle section creation
  const handleCreateSection = async (data: {
    name: string;
    code: string;
    showSectionHeader?: boolean;
  }) => {
    const success = await createSection({
      templateId: activeTemplate.id,
      ...data,
    });
    if (success) {
      setShowAddSection(false);
    }
  };

  // Handle section update
  const handleUpdateSection = async (sectionId: string, data: any) => {
    const success = await updateSection(activeTemplate.id, sectionId, data);
    if (success) {
      setEditingSection(null);
    }
  };

  // Handle section delete
  const handleDeleteSection = async (sectionId: string) => {
    if (confirm('Delete this section and all its line items?')) {
      await deleteSection(activeTemplate.id, sectionId);
    }
  };

  // Handle line item creation
  const handleCreateLineItem = async (
    sectionId: string,
    data: {
      code: string;
      label: string;
      lineItemType: FSLineItemType;
      indentLevel?: number;
    },
    insertAfterLineItemId?: string
  ) => {
    const success = await createLineItem(
      sectionId,
      {
        ...data,
        sectionId,
      },
      insertAfterLineItemId
    );
    if (success) {
      setShowAddLineItem(null);
    }
  };

  // Handle line item update
  const handleUpdateLineItem = async (lineItemId: string, data: any) => {
    const success = await updateLineItem(lineItemId, data);
    if (success) {
      setEditingLineItem(null);
    }
  };

  // Handle line item delete
  const handleDeleteLineItem = async (lineItemId: string) => {
    if (confirm('Delete this line item?')) {
      await deleteLineItem(lineItemId);
    }
  };

  // Render indent indicator
  const renderIndent = (level: number) => {
    return (
      <span
        className="inline-block"
        style={{ width: `${level * 20}px` }}
      />
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-lg border border-gray-200 p-4">
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="px-2 py-0.5 text-xs font-medium rounded bg-blue-100 text-blue-800">
                {TEMPLATE_TYPE_LABELS[activeTemplate.templateType]}
              </span>
              <span className="text-gray-400">v{activeTemplate.version}</span>
            </div>
            <h2 className="text-xl font-semibold text-gray-900">{activeTemplate.name}</h2>
            {activeTemplate.description && (
              <p className="text-gray-500 mt-1">{activeTemplate.description}</p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowStatementViewer(true)}
              className="px-3 py-1.5 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors flex items-center gap-1"
            >
              <Play className="w-4 h-4" />
              Generate Statement
            </button>
            <button
              onClick={() => setShowPreview(true)}
              className="px-3 py-1.5 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors flex items-center gap-1"
            >
              <Eye className="w-4 h-4" />
              Preview
            </button>
            <button
              onClick={() => fetchTemplate(activeTemplate.id)}
              className="px-3 py-1.5 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors flex items-center gap-1"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              Refresh
            </button>
            <button
              onClick={() => setShowAddSection(true)}
              className="px-3 py-1.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-1"
            >
              <Plus className="w-4 h-4" />
              Add Section
            </button>
          </div>
        </div>
      </div>

      {/* Error Display */}
      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg flex items-center gap-3">
          <AlertCircle className="w-5 h-5 text-red-600" />
          <span className="text-red-700">{error}</span>
          <button onClick={clearError} className="ml-auto text-red-600 hover:text-red-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Sections */}
      {activeTemplate.sections.length === 0 ? (
        <div className="bg-white rounded-lg border border-gray-200 p-12 text-center">
          <FileText className="w-16 h-16 text-gray-300 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-900 mb-2">No sections yet</h3>
          <p className="text-gray-500 mb-4">
            Start by adding sections to structure your financial statement
          </p>
          <button
            onClick={() => setShowAddSection(true)}
            className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Add First Section
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {activeTemplate.sections
            .sort((a, b) => a.sortOrder - b.sortOrder)
            .map((section) => {
              const isExpanded = expandedSections.has(section.id);

              return (
                <div
                  key={section.id}
                  className="bg-white rounded-lg border border-gray-200 overflow-hidden"
                >
                  {/* Section Header */}
                  <div
                    className="flex items-center px-4 py-3 bg-gray-50 border-b border-gray-200 cursor-pointer hover:bg-gray-100"
                    onClick={() => toggleSection(section.id)}
                  >
                    <button className="p-1 mr-2">
                      {isExpanded ? (
                        <ChevronDown className="w-5 h-5 text-gray-500" />
                      ) : (
                        <ChevronRight className="w-5 h-5 text-gray-500" />
                      )}
                    </button>

                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-gray-900">{section.name}</span>
                        <span className="text-xs text-gray-400">({section.code})</span>
                      </div>
                      <div className="text-sm text-gray-500">
                        {section.lineItems.length} line items
                      </div>
                    </div>

                    <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => setShowAddLineItem({ sectionId: section.id })}
                        className="p-1.5 text-blue-600 hover:bg-blue-50 rounded"
                        title="Add line item at end"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setEditingSection(section)}
                        className="p-1.5 text-gray-500 hover:bg-gray-100 rounded"
                        title="Edit section"
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDeleteSection(section.id)}
                        className="p-1.5 text-red-500 hover:bg-red-50 rounded"
                        title="Delete section"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Section Content - Line Items */}
                  {isExpanded && (
                    <div className="divide-y divide-gray-100">
                      {section.lineItems.length === 0 ? (
                        <div className="p-8 text-center text-gray-500">
                          <p className="mb-2">No line items in this section</p>
                          <button
                            onClick={() => setShowAddLineItem({ sectionId: section.id })}
                            className="text-blue-600 hover:text-blue-700 text-sm font-medium"
                          >
                            + Add line item
                          </button>
                        </div>
                      ) : (
                        section.lineItems
                          .sort((a, b) => a.sortOrder - b.sortOrder)
                          .map((lineItem) => (
                            <div
                              key={lineItem.id}
                              className={`flex items-center px-4 py-2 hover:bg-gray-50 ${
                                lineItem.lineItemType === 'BLANK' ? 'min-h-[32px]' : ''
                              }`}
                            >
                              <GripVertical className="w-4 h-4 text-gray-300 mr-2 cursor-grab" />

                              {/* Line Item Type Badge */}
                              <span
                                className={`px-1.5 py-0.5 text-xs font-medium rounded border mr-3 w-16 text-center ${
                                  LINE_ITEM_TYPE_COLORS[lineItem.lineItemType]
                                }`}
                              >
                                {lineItem.lineItemType === 'HEADER'
                                  ? 'HDR'
                                  : lineItem.lineItemType === 'DETAIL'
                                  ? 'DTL'
                                  : lineItem.lineItemType === 'SUBTOTAL'
                                  ? 'SUB'
                                  : lineItem.lineItemType === 'TOTAL'
                                  ? 'TOT'
                                  : lineItem.lineItemType === 'FORMULA'
                                  ? 'FML'
                                  : '---'}
                              </span>

                              {/* Indent + Label */}
                              <div className="flex-1 flex items-center">
                                {renderIndent(lineItem.indentLevel)}
                                <span
                                  className={`${lineItem.isBold ? 'font-semibold' : ''} ${
                                    lineItem.isItalic ? 'italic' : ''
                                  } ${
                                    lineItem.lineItemType === 'TOTAL'
                                      ? 'font-bold'
                                      : lineItem.lineItemType === 'HEADER'
                                      ? 'font-semibold text-gray-700'
                                      : lineItem.lineItemType === 'BLANK'
                                      ? 'text-gray-300'
                                      : 'text-gray-900'
                                  }`}
                                >
                                  {lineItem.lineItemType === 'BLANK'
                                    ? '(blank line)'
                                    : lineItem.label}
                                </span>
                                <span className="ml-2 text-xs text-gray-400">
                                  {lineItem.code}
                                </span>
                              </div>

                              {/* Account Mapping Indicator */}
                              {lineItem.lineItemType === 'DETAIL' && (
                                <button
                                  onClick={() => setMappingLineItemId(lineItem.id)}
                                  className="flex items-center gap-1 mr-3 px-2 py-1 rounded hover:bg-blue-50 transition-colors"
                                  title="Map accounts to this line"
                                >
                                  <Link2
                                    className={`w-4 h-4 ${
                                      lineItem.accountMappings.length > 0
                                        ? 'text-green-500'
                                        : 'text-gray-300'
                                    }`}
                                  />
                                  <span className="text-xs text-gray-500">
                                    {lineItem.accountMappings.length}
                                  </span>
                                </button>
                              )}

                              {/* Formatting Indicators */}
                              {(lineItem.isBold || lineItem.isItalic) && (
                                <div className="flex items-center gap-0.5 mr-3">
                                  {lineItem.isBold && (
                                    <Bold className="w-3 h-3 text-gray-400" />
                                  )}
                                  {lineItem.isItalic && (
                                    <Italic className="w-3 h-3 text-gray-400" />
                                  )}
                                </div>
                              )}

                              {/* Actions */}
                              <div className="flex items-center gap-1">
                                <button
                                  onClick={() =>
                                    setShowAddLineItem({
                                      sectionId: section.id,
                                      insertAfterLineItemId: lineItem.id,
                                    })
                                  }
                                  className="p-1 text-green-500 hover:text-green-700 hover:bg-green-50 rounded"
                                  title="Insert line below"
                                >
                                  <PlusCircle className="w-4 h-4" />
                                </button>
                                <button
                                  onClick={() =>
                                    setEditingLineItem({
                                      lineItem,
                                      sectionId: section.id,
                                    })
                                  }
                                  className="p-1 text-gray-400 hover:text-gray-600 rounded"
                                  title="Edit line item"
                                >
                                  <Edit className="w-4 h-4" />
                                </button>
                                <button
                                  onClick={() => handleDeleteLineItem(lineItem.id)}
                                  className="p-1 text-gray-400 hover:text-red-600 rounded"
                                  title="Delete line item"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          ))
                      )}

                      {/* Add Line Item Row */}
                      <div className="px-4 py-2 bg-gray-50">
                        <button
                          onClick={() => setShowAddLineItem({ sectionId: section.id })}
                          className="text-blue-600 hover:text-blue-700 text-sm font-medium flex items-center gap-1"
                        >
                          <Plus className="w-4 h-4" />
                          Add line item at end
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
        </div>
      )}

      {/* Add Section Modal */}
      {showAddSection && (
        <SectionEditor
          onClose={() => setShowAddSection(false)}
          onSave={handleCreateSection}
        />
      )}

      {/* Edit Section Modal */}
      {editingSection && (
        <SectionEditor
          section={editingSection}
          onClose={() => setEditingSection(null)}
          onSave={(data) => handleUpdateSection(editingSection.id, data)}
        />
      )}

      {/* Add Line Item Modal */}
      {showAddLineItem && (
        <LineItemEditor
          sectionId={showAddLineItem.sectionId}
          onClose={() => setShowAddLineItem(null)}
          onSave={(data) =>
            handleCreateLineItem(
              showAddLineItem.sectionId,
              data,
              showAddLineItem.insertAfterLineItemId
            )
          }
          insertMode={!!showAddLineItem.insertAfterLineItemId}
        />
      )}

      {/* Edit Line Item Modal */}
      {editingLineItem?.lineItem && (
        <LineItemEditor
          lineItem={editingLineItem.lineItem}
          sectionId={editingLineItem.sectionId}
          onClose={() => setEditingLineItem(null)}
          onSave={(data) => handleUpdateLineItem(editingLineItem.lineItem!.id, data)}
        />
      )}

      {/* Account Mapper Modal */}
      {mappingLineItem && (
        <AccountMapper
          template={activeTemplate}
          lineItem={mappingLineItem}
          onClose={() => setMappingLineItemId(null)}
        />
      )}

      {/* Template Preview Modal */}
      {showPreview && (
        <TemplatePreview
          template={activeTemplate}
          onClose={() => setShowPreview(false)}
        />
      )}

      {/* Statement Viewer Modal */}
      {showStatementViewer && (
        <StatementViewer
          template={activeTemplate}
          onClose={() => setShowStatementViewer(false)}
        />
      )}
    </div>
  );
};
