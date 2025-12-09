// FILE: packages/frontend/src/components/financial-statements/components/LineItemEditor.tsx
// Modal for creating/editing line items

import React, { useState } from 'react';
import { X, FileText, Bold, Italic } from 'lucide-react';
import { FSLineItem, FSLineItemType, LINE_ITEM_TYPE_LABELS } from '../types/fsTypes';

interface LineItemEditorProps {
  lineItem?: FSLineItem;
  sectionId: string;
  onClose: () => void;
  onSave: (data: {
    code: string;
    label: string;
    lineItemType: FSLineItemType;
    description?: string;
    indentLevel?: number;
    isBold?: boolean;
    isItalic?: boolean;
    hideIfZero?: boolean;
    formulaType?: string;
    formulaExpression?: string;
    referencedLineItems?: string[];
    signConvention?: string;
    reverseSign?: boolean;
    topBorder?: string;
    bottomBorder?: string;
  }) => Promise<void>;
  insertMode?: boolean;
}

export const LineItemEditor: React.FC<LineItemEditorProps> = ({
  lineItem,
  sectionId,
  onClose,
  onSave,
  insertMode = false,
}) => {
  const [formData, setFormData] = useState({
    code: lineItem?.code || '',
    label: lineItem?.label || '',
    lineItemType: lineItem?.lineItemType || ('DETAIL' as FSLineItemType),
    description: lineItem?.description || '',
    indentLevel: lineItem?.indentLevel || 0,
    isBold: lineItem?.isBold || false,
    isItalic: lineItem?.isItalic || false,
    hideIfZero: lineItem?.hideIfZero || false,
    formulaType: lineItem?.formulaType || 'SUM',
    formulaExpression: lineItem?.formulaExpression || '',
    referencedLineItems: lineItem?.referencedLineItems || [],
    signConvention: lineItem?.signConvention || 'NATURAL',
    reverseSign: lineItem?.reverseSign || false,
    topBorder: lineItem?.topBorder || '',
    bottomBorder: lineItem?.bottomBorder || '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!formData.label.trim() && formData.lineItemType !== 'BLANK') {
      setError('Label is required');
      return;
    }

    if (!formData.code.trim()) {
      setError('Code is required');
      return;
    }

    setSaving(true);
    try {
      await onSave(formData);
    } catch (err) {
      setError('Failed to save line item');
    } finally {
      setSaving(false);
    }
  };

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    const { name, value, type } = e.target;
    const checked = (e.target as HTMLInputElement).checked;

    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  // Auto-generate code from label
  const generateCode = () => {
    const code = formData.label
      .toUpperCase()
      .replace(/[^A-Z0-9\s]/g, '')
      .replace(/\s+/g, '_')
      .substring(0, 30);
    setFormData((prev) => ({ ...prev, code }));
  };

  // Line type determines which fields are shown
  const isCalculatedType = ['SUBTOTAL', 'TOTAL', 'FORMULA'].includes(formData.lineItemType);
  const isBlankType = formData.lineItemType === 'BLANK';

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl max-w-lg w-full mx-4 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 sticky top-0 bg-white">
          <div className="flex items-center gap-3">
            <FileText className={`w-5 h-5 ${insertMode ? 'text-green-600' : 'text-blue-600'}`} />
            <div>
              <h2 className="text-lg font-semibold text-gray-900">
                {lineItem ? 'Edit Line Item' : insertMode ? 'Insert Line Item' : 'Add Line Item'}
              </h2>
              {insertMode && (
                <p className="text-xs text-green-600">Will be inserted below the selected line</p>
              )}
            </div>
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

          {/* Line Item Type */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Line Type *
            </label>
            <select
              name="lineItemType"
              value={formData.lineItemType}
              onChange={handleChange}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            >
              {(Object.entries(LINE_ITEM_TYPE_LABELS) as [FSLineItemType, string][]).map(
                ([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                )
              )}
            </select>
            <p className="text-xs text-gray-500 mt-1">
              {formData.lineItemType === 'HEADER' && 'Section header text, no amounts'}
              {formData.lineItemType === 'DETAIL' && 'Line with account mapping and amounts'}
              {formData.lineItemType === 'SUBTOTAL' && 'Calculated subtotal of lines above'}
              {formData.lineItemType === 'TOTAL' && 'Grand total line'}
              {formData.lineItemType === 'BLANK' && 'Empty spacer line'}
              {formData.lineItemType === 'FORMULA' && 'Custom calculated formula'}
            </p>
          </div>

          {/* Label */}
          {!isBlankType && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Label *
              </label>
              <input
                type="text"
                name="label"
                value={formData.label}
                onChange={handleChange}
                onBlur={() => !formData.code && generateCode()}
                placeholder="e.g., Trade and other receivables"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
          )}

          {/* Code */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Code *
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                name="code"
                value={formData.code}
                onChange={handleChange}
                placeholder="e.g., TRADE_RECEIVABLES"
                className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 uppercase"
              />
              {!isBlankType && (
                <button
                  type="button"
                  onClick={generateCode}
                  className="px-3 py-2 text-sm text-blue-600 hover:bg-blue-50 rounded-lg"
                >
                  Auto
                </button>
              )}
            </div>
            <p className="text-xs text-gray-500 mt-1">
              Unique identifier (used in formulas and references)
            </p>
          </div>

          {/* Description */}
          {!isBlankType && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Description
              </label>
              <textarea
                name="description"
                value={formData.description}
                onChange={handleChange}
                rows={2}
                placeholder="Optional notes about this line..."
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
          )}

          {/* Indentation */}
          {!isBlankType && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Indentation Level
              </label>
              <select
                name="indentLevel"
                value={formData.indentLevel}
                onChange={handleChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value={0}>No indent</option>
                <option value={1}>Level 1</option>
                <option value={2}>Level 2</option>
                <option value={3}>Level 3</option>
                <option value={4}>Level 4</option>
              </select>
            </div>
          )}

          {/* Formula Settings (for calculated types) */}
          {isCalculatedType && (
            <div className="p-4 bg-purple-50 rounded-lg space-y-3">
              <h4 className="font-medium text-purple-900">Formula Settings</h4>

              <div>
                <label className="block text-sm font-medium text-purple-700 mb-1">
                  Formula Type
                </label>
                <select
                  name="formulaType"
                  value={formData.formulaType}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-purple-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500"
                >
                  <option value="SUM">Sum of referenced lines</option>
                  <option value="SUBTRACT">Subtract referenced lines</option>
                  <option value="CUSTOM">Custom expression</option>
                </select>
              </div>

              {formData.formulaType === 'CUSTOM' && (
                <div>
                  <label className="block text-sm font-medium text-purple-700 mb-1">
                    Formula Expression
                  </label>
                  <input
                    type="text"
                    name="formulaExpression"
                    value={formData.formulaExpression}
                    onChange={handleChange}
                    placeholder="e.g., REVENUE - COST_OF_SALES"
                    className="w-full px-3 py-2 border border-purple-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 font-mono text-sm"
                  />
                  <p className="text-xs text-purple-600 mt-1">
                    Reference other line items by their code
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Formatting */}
          {!isBlankType && (
            <div className="space-y-3">
              <h4 className="font-medium text-gray-700">Formatting</h4>

              <div className="flex items-center gap-4">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    name="isBold"
                    checked={formData.isBold}
                    onChange={handleChange}
                    className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  />
                  <Bold className="w-4 h-4 text-gray-500" />
                  <span className="text-sm text-gray-700">Bold</span>
                </label>

                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    name="isItalic"
                    checked={formData.isItalic}
                    onChange={handleChange}
                    className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  />
                  <Italic className="w-4 h-4 text-gray-500" />
                  <span className="text-sm text-gray-700">Italic</span>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm text-gray-600 mb-1">Top Border</label>
                  <select
                    name="topBorder"
                    value={formData.topBorder}
                    onChange={handleChange}
                    className="w-full px-2 py-1.5 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">None</option>
                    <option value="thin">Thin</option>
                    <option value="medium">Medium</option>
                    <option value="thick">Thick</option>
                    <option value="double">Double</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm text-gray-600 mb-1">Bottom Border</label>
                  <select
                    name="bottomBorder"
                    value={formData.bottomBorder}
                    onChange={handleChange}
                    className="w-full px-2 py-1.5 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">None</option>
                    <option value="thin">Thin</option>
                    <option value="medium">Medium</option>
                    <option value="thick">Thick</option>
                    <option value="double">Double</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* Display Options */}
          {!isBlankType && (
            <div>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  name="hideIfZero"
                  checked={formData.hideIfZero}
                  onChange={handleChange}
                  className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                />
                <span className="text-sm text-gray-700">Hide line if amount is zero</span>
              </label>
            </div>
          )}

          {/* Sign Handling (for DETAIL lines) */}
          {formData.lineItemType === 'DETAIL' && (
            <div className="p-4 bg-gray-50 rounded-lg space-y-3">
              <h4 className="font-medium text-gray-700">Sign Handling</h4>

              <div>
                <label className="block text-sm text-gray-600 mb-1">Sign Convention</label>
                <select
                  name="signConvention"
                  value={formData.signConvention}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                >
                  <option value="NATURAL">Natural (as per account)</option>
                  <option value="POSITIVE">Always positive</option>
                  <option value="NEGATIVE">Always negative</option>
                </select>
              </div>

              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  name="reverseSign"
                  checked={formData.reverseSign}
                  onChange={handleChange}
                  className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                />
                <span className="text-sm text-gray-700">Reverse sign (multiply by -1)</span>
              </label>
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
              className={`px-4 py-2 text-white rounded-lg transition-colors disabled:opacity-50 ${
                insertMode ? 'bg-green-600 hover:bg-green-700' : 'bg-blue-600 hover:bg-blue-700'
              }`}
            >
              {saving ? 'Saving...' : lineItem ? 'Update' : insertMode ? 'Insert Line' : 'Add Line Item'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
