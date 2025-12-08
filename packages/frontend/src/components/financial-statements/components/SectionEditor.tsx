// FILE: packages/frontend/src/components/financial-statements/components/SectionEditor.tsx
// Modal for creating/editing template sections

import React, { useState } from 'react';
import { X, FolderOpen } from 'lucide-react';
import { FSTemplateSection } from '../types/fsTypes';

interface SectionEditorProps {
  section?: FSTemplateSection;
  onClose: () => void;
  onSave: (data: {
    name: string;
    code: string;
    showSectionHeader?: boolean;
    headerBold?: boolean;
    headerFontSize?: number;
    headerBackgroundColor?: string;
  }) => Promise<void>;
}

export const SectionEditor: React.FC<SectionEditorProps> = ({
  section,
  onClose,
  onSave,
}) => {
  const [formData, setFormData] = useState({
    name: section?.name || '',
    code: section?.code || '',
    showSectionHeader: section?.showSectionHeader ?? true,
    headerBold: section?.headerBold ?? true,
    headerFontSize: section?.headerFontSize || 12,
    headerBackgroundColor: section?.headerBackgroundColor || '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!formData.name.trim()) {
      setError('Section name is required');
      return;
    }

    if (!formData.code.trim()) {
      setError('Section code is required');
      return;
    }

    setSaving(true);
    try {
      await onSave(formData);
    } catch (err) {
      setError('Failed to save section');
    } finally {
      setSaving(false);
    }
  };

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) => {
    const { name, value, type } = e.target;
    const checked = (e.target as HTMLInputElement).checked;

    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  // Auto-generate code from name
  const generateCode = () => {
    const code = formData.name
      .toUpperCase()
      .replace(/[^A-Z0-9\s]/g, '')
      .replace(/\s+/g, '_')
      .substring(0, 20);
    setFormData((prev) => ({ ...prev, code }));
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl max-w-md w-full mx-4">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
          <div className="flex items-center gap-3">
            <FolderOpen className="w-5 h-5 text-blue-600" />
            <h2 className="text-lg font-semibold text-gray-900">
              {section ? 'Edit Section' : 'Add Section'}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-gray-400 hover:text-gray-600 rounded"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
              {error}
            </div>
          )}

          {/* Section Name */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Section Name *
            </label>
            <input
              type="text"
              name="name"
              value={formData.name}
              onChange={handleChange}
              onBlur={() => !formData.code && generateCode()}
              placeholder="e.g., Non-Current Assets"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>

          {/* Section Code */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Section Code *
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                name="code"
                value={formData.code}
                onChange={handleChange}
                placeholder="e.g., NON_CURRENT_ASSETS"
                className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 uppercase"
              />
              <button
                type="button"
                onClick={generateCode}
                className="px-3 py-2 text-sm text-blue-600 hover:bg-blue-50 rounded-lg"
              >
                Auto
              </button>
            </div>
            <p className="text-xs text-gray-500 mt-1">
              Unique identifier for this section (used in formulas)
            </p>
          </div>

          {/* Show Header */}
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="showSectionHeader"
              name="showSectionHeader"
              checked={formData.showSectionHeader}
              onChange={handleChange}
              className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
            />
            <label htmlFor="showSectionHeader" className="text-sm text-gray-700">
              Show section header in output
            </label>
          </div>

          {/* Header Bold */}
          {formData.showSectionHeader && (
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="headerBold"
                name="headerBold"
                checked={formData.headerBold}
                onChange={handleChange}
                className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
              />
              <label htmlFor="headerBold" className="text-sm text-gray-700">
                Bold header text
              </label>
            </div>
          )}

          {/* Header Font Size */}
          {formData.showSectionHeader && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Header Font Size
              </label>
              <select
                name="headerFontSize"
                value={formData.headerFontSize}
                onChange={handleChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value={10}>10pt</option>
                <option value={11}>11pt</option>
                <option value={12}>12pt (default)</option>
                <option value={14}>14pt</option>
                <option value={16}>16pt</option>
              </select>
            </div>
          )}

          {/* Actions */}
          <div className="flex justify-end gap-3 pt-4 border-t border-gray-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
            >
              {saving ? 'Saving...' : section ? 'Update Section' : 'Add Section'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
