// FILE: packages/frontend/src/components/gl/recurring-templates/modals/ViewTemplateModal.tsx
// Modal for viewing recurring template details and history

import React from "react";
import { X, Calendar, PlayCircle } from "lucide-react";
import { formatCurrency } from "../../../../utils/currencyUtils";
import { RecurringTemplate, FREQUENCY_OPTIONS } from "../types";
import { getStatusConfig } from "../../../gl/journal-entries/utils";

interface ViewTemplateModalProps {
  template: RecurringTemplate;
  companyCurrency: string;
  onClose: () => void;
  onGenerate: (templateId: string) => void;
}

export const ViewTemplateModal: React.FC<ViewTemplateModalProps> = ({
  template,
  companyCurrency,
  onClose,
  onGenerate,
}) => {
  const getFrequencyLabel = (freq: string) => {
    const option = FREQUENCY_OPTIONS.find((opt) => opt.value === freq);
    return option?.label || freq;
  };

  const getTotalAmount = () => {
    return template.templateLines.reduce(
      (sum, line) => sum + (parseFloat(line.debit as string) || 0),
      0
    );
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-5xl w-full max-h-[90vh] overflow-hidden flex flex-col">
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <h3 className="text-xl font-bold text-gray-900">
              {template.templateName}
            </h3>
            <span
              className={`px-3 py-1 rounded-full text-xs font-medium ${
                template.isActive
                  ? "bg-green-100 text-green-800"
                  : "bg-gray-100 text-gray-800"
              }`}
            >
              {template.isActive ? "Active" : "Paused"}
            </span>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {/* Template Information */}
          <div className="grid grid-cols-2 gap-6 mb-6">
            <div className="bg-gray-50 rounded-lg p-4">
              <h4 className="text-sm font-medium text-gray-500 mb-3">
                Template Details
              </h4>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-600">Frequency:</span>
                  <span className="font-medium text-gray-900">
                    {getFrequencyLabel(template.frequency)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Reference Prefix:</span>
                  <span className="font-medium text-gray-900">
                    {template.referencePrefix}-*
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Total Amount:</span>
                  <span className="font-medium text-gray-900">
                    {formatCurrency(getTotalAmount(), companyCurrency)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Lines:</span>
                  <span className="font-medium text-gray-900">
                    {template.templateLines.length}
                  </span>
                </div>
                {template.department && (
                  <div className="flex justify-between">
                    <span className="text-gray-600">Department:</span>
                    <span className="font-medium text-gray-900">
                      {template.department}
                    </span>
                  </div>
                )}
                {template.projectCode && (
                  <div className="flex justify-between">
                    <span className="text-gray-600">Project:</span>
                    <span className="font-medium text-gray-900">
                      {template.projectCode}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="bg-blue-50 rounded-lg p-4">
              <h4 className="text-sm font-medium text-gray-500 mb-3 flex items-center">
                <Calendar className="h-4 w-4 mr-2" />
                Schedule
              </h4>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-600">Start Date:</span>
                  <span className="font-medium text-gray-900">
                    {new Date(template.startDate).toLocaleDateString()}
                  </span>
                </div>
                {template.endDate && (
                  <div className="flex justify-between">
                    <span className="text-gray-600">End Date:</span>
                    <span className="font-medium text-gray-900">
                      {new Date(template.endDate).toLocaleDateString()}
                    </span>
                  </div>
                )}
                {template.nextRunDate && (
                  <div className="flex justify-between">
                    <span className="text-gray-600">Next Run:</span>
                    <span className="font-medium text-blue-600">
                      {new Date(template.nextRunDate).toLocaleDateString()}
                    </span>
                  </div>
                )}
                {template.lastGeneratedAt && (
                  <div className="flex justify-between">
                    <span className="text-gray-600">Last Generated:</span>
                    <span className="font-medium text-gray-900">
                      {new Date(template.lastGeneratedAt).toLocaleDateString()}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Description */}
          {template.description && (
            <div className="mb-6">
              <h4 className="text-sm font-medium text-gray-500 mb-2">Notes</h4>
              <p className="text-sm text-gray-700 bg-gray-50 p-3 rounded-lg">
                {template.description}
              </p>
            </div>
          )}

          {/* Entry Description */}
          <div className="mb-6">
            <h4 className="text-sm font-medium text-gray-500 mb-2">
              Generated Entry Description
            </h4>
            <p className="text-sm text-gray-700 bg-gray-50 p-3 rounded-lg">
              {template.templateDescription}
            </p>
          </div>

          {/* Template Lines */}
          <div className="mb-6">
            <h4 className="text-sm font-medium text-gray-500 mb-2">
              Template Lines
            </h4>
            <div className="border border-gray-200 rounded-lg overflow-hidden">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                      Account
                    </th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                      Description
                    </th>
                    <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase">
                      Debit
                    </th>
                    <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase">
                      Credit
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {template.templateLines.map((line, index) => (
                    <tr key={index}>
                      <td className="px-4 py-2 text-sm">
                        <div className="font-medium text-gray-900">
                          {line.accountCode}
                        </div>
                        <div className="text-xs text-gray-500">
                          {line.accountName}
                        </div>
                      </td>
                      <td className="px-4 py-2 text-sm text-gray-700">
                        {line.description}
                      </td>
                      <td className="px-4 py-2 text-sm text-right font-medium text-gray-900">
                        {line.debit
                          ? formatCurrency(
                              parseFloat(line.debit as string),
                              companyCurrency
                            )
                          : "-"}
                      </td>
                      <td className="px-4 py-2 text-sm text-right font-medium text-gray-900">
                        {line.credit
                          ? formatCurrency(
                              parseFloat(line.credit as string),
                              companyCurrency
                            )
                          : "-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-gray-50">
                  <tr>
                    <td colSpan={2} className="px-4 py-2 text-right font-semibold text-sm">
                      Totals:
                    </td>
                    <td className="px-4 py-2 text-right font-semibold text-sm">
                      {formatCurrency(getTotalAmount(), companyCurrency)}
                    </td>
                    <td className="px-4 py-2 text-right font-semibold text-sm">
                      {formatCurrency(getTotalAmount(), companyCurrency)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* Generated Entries History */}
          {template.generatedEntries && template.generatedEntries.length > 0 && (
            <div>
              <h4 className="text-sm font-medium text-gray-500 mb-2">
                Generated Entries History ({template.generatedEntries.length})
              </h4>
              <div className="border border-gray-200 rounded-lg overflow-hidden max-h-64 overflow-y-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50 sticky top-0">
                    <tr>
                      <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                        Date
                      </th>
                      <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                        Reference
                      </th>
                      <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                        Status
                      </th>
                      <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase">
                        Amount
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {template.generatedEntries.map((entry) => {
                      const statusConfig = getStatusConfig(entry.status);
                      return (
                        <tr key={entry.id} className="hover:bg-gray-50">
                          <td className="px-4 py-2 text-sm text-gray-900">
                            {new Date(entry.transactionDate).toLocaleDateString()}
                          </td>
                          <td className="px-4 py-2 text-sm font-medium text-gray-900">
                            {entry.referenceNumber}
                          </td>
                          <td className="px-4 py-2">
                            <span
                              className={`px-2 py-1 rounded-full text-xs font-medium ${statusConfig.bg} ${statusConfig.text}`}
                            >
                              {statusConfig.label}
                            </span>
                          </td>
                          <td className="px-4 py-2 text-sm text-right font-medium text-gray-900">
                            {formatCurrency(
                              entry.totalAmountFunctional,
                              companyCurrency
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-gray-200 flex justify-between">
          <button
            onClick={onClose}
            className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
          >
            Close
          </button>
          {template.isActive && (
            <button
              onClick={() => onGenerate(template.id)}
              className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 flex items-center"
            >
              <PlayCircle className="h-5 w-5 mr-2" />
              Generate Entry Now
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
