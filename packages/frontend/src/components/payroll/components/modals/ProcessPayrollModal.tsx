// FILE: packages/frontend/src/components/payroll/components/modals/ProcessPayrollModal.tsx
import React from "react";
import { X, Play } from "lucide-react";

interface Employee {
  id: string;
  employeeId: string;
  firstName: string;
  lastName: string;
  expenseClassification: string;
  employmentType: "full_time" | "contractor";
  baseSalary?: number;
}

interface ProcessPayrollModalProps {
  isOpen: boolean;
  onClose: () => void;
  onProcess: () => Promise<void>;
  employee: Employee;
  period: string;
  setPeriod: (period: string) => void;
  grossSalary: string;
  setGrossSalary: (salary: string) => void;
  periodOptions: string[];
  isProcessing: boolean;
}

const ProcessPayrollModal: React.FC<ProcessPayrollModalProps> = ({
  isOpen,
  onClose,
  onProcess,
  employee,
  period,
  setPeriod,
  grossSalary,
  setGrossSalary,
  periodOptions,
  isProcessing,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-md w-full">
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-gray-900">Process Payroll</h3>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="px-6 py-4 space-y-4">
          {/* Employee Info */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
            <p className="text-sm font-medium text-blue-900">
              {employee.firstName} {employee.lastName}
            </p>
            <p className="text-xs text-blue-700 mt-1">
              {employee.employeeId} • {employee.expenseClassification}
            </p>
            <p className="text-xs text-blue-600 mt-1">
              {employee.employmentType === "full_time" ? "Full Time" : "Contractor"}
            </p>
          </div>

          {/* Period Selection */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Payroll Period <span className="text-red-500">*</span>
            </label>
            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">Select Period</option>
              {periodOptions.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          {/* Gross Salary */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Gross Salary (UGX) <span className="text-red-500">*</span>
            </label>
            <input
              type="number"
              value={grossSalary}
              onChange={(e) => setGrossSalary(e.target.value)}
              placeholder="Enter gross salary"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            {employee.baseSalary && (
              <p className="text-xs text-gray-500 mt-1">
                Base Salary: UGX {employee.baseSalary.toLocaleString()}
              </p>
            )}
          </div>

          {/* Info Box */}
          <div className="bg-green-50 border border-green-200 rounded-lg p-3">
            <p className="text-sm text-green-800">
              {employee.employmentType === "full_time"
                ? "PAYE and NSSF will be calculated automatically based on URA tax tables."
                : "WHT (6%) will be applied. NSSF not applicable for contractors."}
            </p>
          </div>
        </div>
        <div className="px-6 py-4 border-t border-gray-200 flex justify-end space-x-2">
          <button
            onClick={onClose}
            className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
            disabled={isProcessing}
          >
            Cancel
          </button>
          <button
            onClick={onProcess}
            disabled={isProcessing || !period || !grossSalary}
            className="flex items-center px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isProcessing ? (
              <>
                <div className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full mr-2"></div>
                Processing...
              </>
            ) : (
              <>
                <Play className="h-4 w-4 mr-2" />
                Process Payroll
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ProcessPayrollModal;
