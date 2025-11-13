// FILE: packages/frontend/src/components/payroll/components/modals/BankFileGenerationModal.tsx
import React from "react";
import { X, AlertCircle, FileCheck } from "lucide-react";

interface PayrollRecord {
  status: string;
  netPay: number;
}

interface PayrollSummary {
  period: string;
  employeeCount: number;
  totalGrossSalary: number;
  totalNetPay: number;
}

interface StatusCounts {
  approved?: number;
}

interface BankFileGenerationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onGenerate: (paymentMethod: "bank_transfer" | "mobile_money") => Promise<void>;
  summary: PayrollSummary | null;
  records: PayrollRecord[];
  statusCounts: StatusCounts;
  formatCurrency: (amount: number) => string;
}

const BankFileGenerationModal: React.FC<BankFileGenerationModalProps> = ({
  isOpen,
  onClose,
  onGenerate,
  summary,
  records,
  statusCounts,
  formatCurrency,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full">
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-gray-900">Generate Bank File</h3>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="px-6 py-4 space-y-4">
          {/* Warning */}
          <div className="bg-purple-50 border border-purple-200 rounded-lg p-4">
            <div className="flex items-start">
              <AlertCircle className="h-5 w-5 text-purple-600 mt-0.5 mr-3 flex-shrink-0" />
              <div>
                <p className="text-sm font-medium text-purple-900">
                  THIS IS THE LOCK POINT
                </p>
                <p className="text-sm text-purple-700 mt-2">
                  Generating a bank file will automatically mark all {statusCounts.approved || 0} approved records as PAID and LOCK them.
                  Once locked, records become IMMUTABLE and cannot be modified or deleted.
                </p>
              </div>
            </div>
          </div>

          {/* Summary */}
          {summary && (
            <div className="border border-gray-200 rounded-lg p-4 space-y-2">
              <p className="text-xs font-medium text-gray-700 uppercase">Records to Process:</p>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <span className="text-gray-600">Employees:</span>
                  <span className="font-medium text-gray-900 ml-2">{statusCounts.approved || 0}</span>
                </div>
                <div>
                  <span className="text-gray-600">Total Amount:</span>
                  <span className="font-medium text-gray-900 ml-2">
                    {formatCurrency(
                      records
                        .filter(r => r.status === "approved")
                        .reduce((sum, r) => sum + Number(r.netPay), 0)
                    )}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Payment Method Selection */}
          <div className="space-y-3">
            <p className="text-sm font-medium text-gray-700">Select Payment Method:</p>
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => onGenerate("bank_transfer")}
                className="flex flex-col items-center justify-center p-6 border-2 border-gray-300 rounded-lg hover:border-blue-500 hover:bg-blue-50 transition-colors"
              >
                <FileCheck className="h-10 w-10 text-blue-600 mb-2" />
                <span className="font-medium text-gray-900">Bank Transfer</span>
                <span className="text-xs text-gray-600 mt-1">Generate TXT file for bank upload</span>
              </button>
              <button
                onClick={() => onGenerate("mobile_money")}
                className="flex flex-col items-center justify-center p-6 border-2 border-gray-300 rounded-lg hover:border-green-500 hover:bg-green-50 transition-colors"
              >
                <FileCheck className="h-10 w-10 text-green-600 mb-2" />
                <span className="font-medium text-gray-900">Mobile Money</span>
                <span className="text-xs text-gray-600 mt-1">Generate mobile money file</span>
              </button>
            </div>
          </div>

          {/* Info */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
            <p className="text-sm text-blue-800">
              The generated file will include payment details, SHA256 hash for integrity verification,
              and will create an audit trail of the transaction.
            </p>
          </div>
        </div>
        <div className="px-6 py-4 border-t border-gray-200 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};

export default BankFileGenerationModal;
