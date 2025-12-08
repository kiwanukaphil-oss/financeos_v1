// FILE: packages/frontend/src/components/financial-statements/components/TemplateLibrary.tsx
// Template library browser component

import React, { useState } from 'react';
import {
  FileSpreadsheet,
  Edit,
  Trash2,
  Copy,
  CheckCircle,
  Building2,
  Users,
  Search,
  Filter,
  X,
  MoreVertical,
  AlertCircle,
  Loader2,
} from 'lucide-react';

import {
  FSTemplate,
  FSTemplateType,
  FSTemplateScope,
  TEMPLATE_TYPE_LABELS,
  TEMPLATE_TYPE_SHORT_LABELS,
  SCOPE_LABELS,
  ValidationResult,
} from '../types/fsTypes';

interface TemplateLibraryProps {
  templates: FSTemplate[];
  searchTerm: string;
  filterType: FSTemplateType | '';
  filterScope: FSTemplateScope | '';
  onSearchChange: (term: string) => void;
  onFilterTypeChange: (type: FSTemplateType | '') => void;
  onFilterScopeChange: (scope: FSTemplateScope | '') => void;
  onEdit: (template: FSTemplate) => void;
  onClone: (template: FSTemplate) => void;
  onDelete: (id: string) => Promise<boolean>;
  onValidate: (id: string) => Promise<ValidationResult | null>;
}

const getTemplateTypeColor = (type: FSTemplateType) => {
  switch (type) {
    case 'SOFP':
      return 'bg-blue-100 text-blue-800';
    case 'PL':
      return 'bg-green-100 text-green-800';
    case 'CASH_FLOW':
      return 'bg-purple-100 text-purple-800';
    case 'EQUITY':
      return 'bg-orange-100 text-orange-800';
    default:
      return 'bg-gray-100 text-gray-800';
  }
};

const getScopeIcon = (scope: FSTemplateScope) => {
  return scope === 'COMPANY' ? Building2 : Users;
};

export const TemplateLibrary: React.FC<TemplateLibraryProps> = ({
  templates,
  searchTerm,
  filterType,
  filterScope,
  onSearchChange,
  onFilterTypeChange,
  onFilterScopeChange,
  onEdit,
  onClone,
  onDelete,
  onValidate,
}) => {
  const [activeMenu, setActiveMenu] = useState<string | null>(null);
  const [validating, setValidating] = useState<string | null>(null);
  const [validationResult, setValidationResult] = useState<{
    templateId: string;
    result: ValidationResult;
  } | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);

  const handleValidate = async (template: FSTemplate) => {
    setValidating(template.id);
    setActiveMenu(null);
    const result = await onValidate(template.id);
    if (result) {
      setValidationResult({ templateId: template.id, result });
    }
    setValidating(null);
  };

  const handleDelete = async (id: string) => {
    const success = await onDelete(id);
    if (success) {
      setDeleteConfirm(null);
    }
  };

  return (
    <div>
      {/* Search and Filters */}
      <div className="bg-white rounded-lg border border-gray-200 p-4 mb-6">
        <div className="flex flex-wrap gap-4">
          {/* Search */}
          <div className="flex-1 min-w-[200px]">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="text"
                placeholder="Search templates..."
                value={searchTerm}
                onChange={(e) => onSearchChange(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
              {searchTerm && (
                <button
                  onClick={() => onSearchChange('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Filter by Type */}
          <div className="w-48">
            <select
              value={filterType}
              onChange={(e) => onFilterTypeChange(e.target.value as FSTemplateType | '')}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="">All Types</option>
              <option value="SOFP">Balance Sheet</option>
              <option value="PL">Income Statement</option>
              <option value="CASH_FLOW">Cash Flow</option>
              <option value="EQUITY">Equity Changes</option>
            </select>
          </div>

          {/* Filter by Scope */}
          <div className="w-48">
            <select
              value={filterScope}
              onChange={(e) => onFilterScopeChange(e.target.value as FSTemplateScope | '')}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="">All Scopes</option>
              <option value="COMPANY">Company</option>
              <option value="GROUP">Consolidation Group</option>
            </select>
          </div>
        </div>
      </div>

      {/* Templates Grid */}
      {templates.length === 0 ? (
        <div className="bg-white rounded-lg border border-gray-200 p-12 text-center">
          <FileSpreadsheet className="w-16 h-16 text-gray-300 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-900 mb-2">No templates found</h3>
          <p className="text-gray-500">
            {searchTerm || filterType || filterScope
              ? 'Try adjusting your search or filters'
              : 'Create your first financial statement template to get started'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {templates.map((template) => {
            const ScopeIcon = getScopeIcon(template.scope);
            const isValidating = validating === template.id;
            const validation = validationResult?.templateId === template.id ? validationResult.result : null;

            return (
              <div
                key={template.id}
                className="bg-white rounded-lg border border-gray-200 hover:border-blue-300 hover:shadow-md transition-all"
              >
                {/* Card Header */}
                <div className="p-4 border-b border-gray-100">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <span
                          className={`px-2 py-0.5 text-xs font-medium rounded ${getTemplateTypeColor(
                            template.templateType
                          )}`}
                        >
                          {TEMPLATE_TYPE_SHORT_LABELS[template.templateType]}
                        </span>
                        {template.isDefault && (
                          <span className="px-2 py-0.5 text-xs font-medium rounded bg-yellow-100 text-yellow-800">
                            Default
                          </span>
                        )}
                      </div>
                      <h3 className="font-semibold text-gray-900">{template.name}</h3>
                      {template.description && (
                        <p className="text-sm text-gray-500 mt-1 line-clamp-2">
                          {template.description}
                        </p>
                      )}
                    </div>

                    {/* Actions Menu */}
                    <div className="relative">
                      <button
                        onClick={() => setActiveMenu(activeMenu === template.id ? null : template.id)}
                        className="p-1 text-gray-400 hover:text-gray-600 rounded"
                      >
                        <MoreVertical className="w-5 h-5" />
                      </button>

                      {activeMenu === template.id && (
                        <>
                          <div
                            className="fixed inset-0 z-10"
                            onClick={() => setActiveMenu(null)}
                          />
                          <div className="absolute right-0 mt-1 w-48 bg-white rounded-lg shadow-lg border border-gray-200 py-1 z-20">
                            <button
                              onClick={() => {
                                onEdit(template);
                                setActiveMenu(null);
                              }}
                              className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                            >
                              <Edit className="w-4 h-4" />
                              Edit Template
                            </button>
                            <button
                              onClick={() => {
                                onClone(template);
                                setActiveMenu(null);
                              }}
                              className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                            >
                              <Copy className="w-4 h-4" />
                              Clone Template
                            </button>
                            <button
                              onClick={() => handleValidate(template)}
                              className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                            >
                              <CheckCircle className="w-4 h-4" />
                              Validate
                            </button>
                            <hr className="my-1" />
                            <button
                              onClick={() => {
                                setDeleteConfirm(template.id);
                                setActiveMenu(null);
                              }}
                              className="w-full px-4 py-2 text-left text-sm text-red-600 hover:bg-red-50 flex items-center gap-2"
                            >
                              <Trash2 className="w-4 h-4" />
                              Delete
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Card Body */}
                <div className="p-4">
                  <div className="flex items-center gap-4 text-sm text-gray-600 mb-3">
                    <div className="flex items-center gap-1">
                      <ScopeIcon className="w-4 h-4" />
                      <span>{SCOPE_LABELS[template.scope]}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="text-gray-400">v{template.version}</span>
                    </div>
                  </div>

                  {/* Stats */}
                  <div className="flex items-center gap-3 text-sm text-gray-500">
                    <span>{template.sections.length} sections</span>
                    <span>•</span>
                    <span>
                      {template.sections.reduce((sum, s) => sum + s.lineItems.length, 0)} lines
                    </span>
                  </div>

                  {/* Validation Result */}
                  {isValidating && (
                    <div className="mt-3 flex items-center gap-2 text-sm text-gray-500">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Validating...
                    </div>
                  )}

                  {validation && (
                    <div
                      className={`mt-3 p-2 rounded ${
                        validation.isValid ? 'bg-green-50' : 'bg-yellow-50'
                      }`}
                    >
                      <div className="flex items-center gap-2 text-sm">
                        {validation.isValid ? (
                          <CheckCircle className="w-4 h-4 text-green-600" />
                        ) : (
                          <AlertCircle className="w-4 h-4 text-yellow-600" />
                        )}
                        <span className={validation.isValid ? 'text-green-700' : 'text-yellow-700'}>
                          {validation.isValid ? 'Template valid' : `${validation.warnings.length} warnings`}
                        </span>
                      </div>
                      {validation.warnings.length > 0 && (
                        <ul className="mt-2 text-xs text-yellow-700 list-disc list-inside">
                          {validation.warnings.slice(0, 3).map((w, i) => (
                            <li key={i}>{w}</li>
                          ))}
                          {validation.warnings.length > 3 && (
                            <li>...and {validation.warnings.length - 3} more</li>
                          )}
                        </ul>
                      )}
                    </div>
                  )}
                </div>

                {/* Card Footer */}
                <div className="px-4 py-3 bg-gray-50 border-t border-gray-100 rounded-b-lg">
                  <button
                    onClick={() => onEdit(template)}
                    className="w-full px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium"
                  >
                    Open Designer
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4">
            <h3 className="text-lg font-semibold text-gray-900 mb-2">Delete Template?</h3>
            <p className="text-gray-600 mb-4">
              This will deactivate the template. It can be restored later if needed.
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setDeleteConfirm(null)}
                className="px-4 py-2 text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => handleDelete(deleteConfirm)}
                className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
