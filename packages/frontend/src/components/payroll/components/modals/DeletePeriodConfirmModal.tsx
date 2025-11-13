// FILE: packages/frontend/src/components/payroll/components/modals/DeletePeriodConfirmModal.tsx
import React from "react";
import { X, AlertCircle, Trash2 } from "lucide-react";

interface PayrollSummary {
  period: string;
  employeeCount: number;
  totalGrossSalary: number;
  totalNetPay: number;
}

interface DeletePeriodConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDelete: () => Promise<void>;
  period: string;
  recordCount: number;
  summary: PayrollSummary | null;
  isDeleting: boolean;
  formatCurrency: (amount: number) => string;
}

const DeletePeriodConfirmModal: React.FC<DeletePeriodConfirmModalProps> = ({
  isOpen,
  onClose,
  onDelete,
  period,
  recordCount,
  summary,
  isDeleting,
  formatCurrency,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-md w-full">
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-gray-900">Delete Period Payroll</h3>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600"
            disabled={isDeleting}
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="px-6 py-4 space-y-4">
          {/* Warning Info */}
          <div className="bg-red-50 border border-red-200 rounded-lg p-4">
            <div className="flex items-start">
              <AlertCircle className="h-5 w-5 text-red-600 mt-0.5 mr-3 flex-shrink-0" />
              <div>
                <p className="text-sm font-medium text-red-900">
                  Delete all payroll records for {period}?
                </p>
                <p className="text-sm text-red-700 mt-2">
                  This will delete {recordCount} payroll record{recordCount !== 1 ? 's' : ''} for this period.
                </p>
              </div>
            </div>
          </div>

          {/* Info Box */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
            <p className="text-sm text-blue-800">
              After deletion, you can correct any errors and reprocess payroll for this period.
              This action cannot be undone.
            </p>
          </div>

          {/* Summary of what will be deleted */}
          {summary && (
            <div className="border border-gray-200 rounded-lg p-3 space-y-2">
              <p className="text-xs font-medium text-gray-700 uppercase">Records to Delete:</p>
              <div className="grid grid-cols-2 gap-2 text-sm">
                <div>
                  <span className="text-gray-600">Employees:</span>
                  <span className="font-medium text-gray-900 ml-2">{summary.employeeCount}</span>
                </div>
                <div>
                  <span className="text-gray-600">Total Gross:</span>
                  <span className="font-medium text-gray-900 ml-2">
                    {formatCurrency(summary.totalGrossSalary)}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
        <div className="px-6 py-4 border-t border-gray-200 flex justify-end space-x-2">
          <button
            onClick={onClose}
            className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
            disabled={isDeleting}
          >
            Cancel
          </button>
          <button
            onClick={onDelete}
            disabled={isDeleting}
            className="flex items-center px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isDeleting ? (
              <>
                <div className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full mr-2"></div>
                Deleting...
              </>
            ) : (
              <>
                <Trash2 className="h-4 w-4 mr-2" />
                Delete All Records
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default DeletePeriodConfirmModal;
