// FILE: packages/frontend/src/components/financial-statements/components/TemplatePreview.tsx
// Preview component to visualize the financial statement template

import React from 'react';
import { X, FileSpreadsheet, Printer } from 'lucide-react';
import {
  FSTemplate,
  FSTemplateSection,
  FSLineItem,
  TEMPLATE_TYPE_LABELS,
} from '../types/fsTypes';

interface TemplatePreviewProps {
  template: FSTemplate;
  onClose: () => void;
}

export const TemplatePreview: React.FC<TemplatePreviewProps> = ({
  template,
  onClose,
}) => {
  // Get current date for preview header
  const currentDate = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  // Render a line item with proper styling
  const renderLineItem = (lineItem: FSLineItem, indentPixels: number) => {
    const indent = (lineItem.indentLevel || 0) * indentPixels;

    // Skip rendering if BLANK
    if (lineItem.lineItemType === 'BLANK') {
      return (
        <tr key={lineItem.id} className="h-4">
          <td colSpan={3}>&nbsp;</td>
        </tr>
      );
    }

    const labelStyle: React.CSSProperties = {
      paddingLeft: `${indent + 8}px`,
      fontWeight: lineItem.isBold || lineItem.lineItemType === 'TOTAL' ? 'bold' : 'normal',
      fontStyle: lineItem.isItalic ? 'italic' : 'normal',
      fontSize: lineItem.fontSize ? `${lineItem.fontSize}px` : undefined,
      color: lineItem.fontColor || undefined,
      backgroundColor: lineItem.backgroundColor || undefined,
    };

    const rowStyle: React.CSSProperties = {
      borderTop: lineItem.topBorder ? getBorderStyle(lineItem.topBorder) : undefined,
      borderBottom: lineItem.bottomBorder ? getBorderStyle(lineItem.bottomBorder) : undefined,
    };

    // Determine what to show in the amount column
    const showAmount = ['DETAIL', 'SUBTOTAL', 'TOTAL', 'FORMULA'].includes(lineItem.lineItemType);
    const isHeader = lineItem.lineItemType === 'HEADER';

    return (
      <tr key={lineItem.id} style={rowStyle} className="hover:bg-gray-50">
        <td style={labelStyle} className="py-1.5 pr-4">
          {lineItem.label}
        </td>
        <td className="py-1.5 text-right pr-4 font-mono text-sm w-32">
          {showAmount && (
            <span className="text-gray-400">
              {lineItem.lineItemType === 'TOTAL' ? '0.00' : '0.00'}
            </span>
          )}
          {isHeader && <span>&nbsp;</span>}
        </td>
        <td className="py-1.5 text-right font-mono text-sm w-32">
          {showAmount && (
            <span className="text-gray-400">
              {lineItem.lineItemType === 'TOTAL' ? '0.00' : '0.00'}
            </span>
          )}
          {isHeader && <span>&nbsp;</span>}
        </td>
      </tr>
    );
  };

  // Render a section with its line items
  const renderSection = (section: FSTemplateSection) => {
    const sortedLineItems = [...section.lineItems].sort((a, b) => a.sortOrder - b.sortOrder);

    return (
      <React.Fragment key={section.id}>
        {section.showSectionHeader && (
          <tr className="bg-gray-100">
            <td
              colSpan={3}
              className="py-2 px-2"
              style={{
                fontWeight: section.headerBold ? 'bold' : 'normal',
                fontSize: section.headerFontSize ? `${section.headerFontSize}px` : '14px',
                backgroundColor: section.headerBackgroundColor || undefined,
              }}
            >
              {section.name}
            </td>
          </tr>
        )}
        {sortedLineItems.map((lineItem) => renderLineItem(lineItem, template.indentPixels))}
      </React.Fragment>
    );
  };

  // Convert border type to CSS
  const getBorderStyle = (borderType: string): string => {
    switch (borderType) {
      case 'thin':
        return '1px solid #374151';
      case 'medium':
        return '2px solid #374151';
      case 'thick':
        return '3px solid #374151';
      case 'double':
        return '3px double #374151';
      default:
        return 'none';
    }
  };

  const sortedSections = [...template.sections].sort((a, b) => a.sortOrder - b.sortOrder);

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full mx-4 max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
          <div className="flex items-center gap-3">
            <FileSpreadsheet className="w-5 h-5 text-blue-600" />
            <div>
              <h2 className="text-lg font-semibold text-gray-900">Template Preview</h2>
              <p className="text-sm text-gray-500">Preview how your statement will look</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="p-2 text-gray-500 hover:bg-gray-100 rounded-lg"
              title="Print preview"
            >
              <Printer className="w-5 h-5" />
            </button>
            <button
              onClick={onClose}
              className="p-2 text-gray-400 hover:text-gray-600 rounded"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Preview Content */}
        <div className="flex-1 overflow-y-auto p-6 bg-gray-50">
          <div className="bg-white shadow-sm rounded-lg p-8 max-w-3xl mx-auto" style={{ fontFamily: template.defaultFontFamily }}>
            {/* Statement Header */}
            <div className="text-center mb-8">
              <h1 className="text-xl font-bold text-gray-900 mb-1">
                [Company Name]
              </h1>
              <h2 className="text-lg font-semibold text-gray-700 mb-2">
                {TEMPLATE_TYPE_LABELS[template.templateType]}
              </h2>
              <p className="text-sm text-gray-500">
                As at {currentDate}
              </p>
              <p className="text-xs text-gray-400 mt-1">
                (Preview - amounts shown as placeholders)
              </p>
            </div>

            {/* Column Headers */}
            <table className="w-full">
              <thead>
                <tr className="border-b-2 border-gray-300">
                  <th className="text-left py-2 px-2 font-semibold text-gray-700">
                    Description
                  </th>
                  <th className="text-right py-2 pr-4 font-semibold text-gray-700 w-32">
                    Current Period
                  </th>
                  <th className="text-right py-2 font-semibold text-gray-700 w-32">
                    Prior Period
                  </th>
                </tr>
              </thead>
              <tbody>
                {sortedSections.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-12 text-center text-gray-400">
                      No sections defined yet. Add sections and line items to see the preview.
                    </td>
                  </tr>
                ) : (
                  sortedSections.map((section) => renderSection(section))
                )}
              </tbody>
            </table>

            {/* Footer */}
            <div className="mt-8 pt-4 border-t border-gray-200 text-center">
              <p className="text-xs text-gray-400">
                Template: {template.name} (v{template.version}) | {template.reportingStandard}
              </p>
            </div>
          </div>
        </div>

        {/* Legend */}
        <div className="px-6 py-4 bg-gray-50 border-t border-gray-200">
          <div className="flex flex-wrap gap-4 text-xs text-gray-500">
            <span className="flex items-center gap-1">
              <span className="w-3 h-3 bg-gray-100 border rounded"></span>
              Section Header
            </span>
            <span className="flex items-center gap-1">
              <span className="font-bold">Bold</span> = Total/Emphasized
            </span>
            <span className="flex items-center gap-1">
              <span className="italic">Italic</span> = Notes/Subtotals
            </span>
            <span className="flex items-center gap-1">
              <span className="text-gray-400">0.00</span> = Amount placeholder
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
