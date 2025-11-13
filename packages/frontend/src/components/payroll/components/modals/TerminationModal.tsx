// FILE: packages/frontend/src/components/payroll/components/modals/TerminationModal.tsx
import React from "react";
import { X, UserX } from "lucide-react";

interface Employee {
  id: string;
  employeeId: string;
  firstName: string;
  lastName: string;
  jobTitle?: string;
}

interface TerminationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onTerminate: () => Promise<void>;
  employee: Employee;
  terminationDate: string;
  setTerminationDate: (date: string) => void;
  terminationReason: string;
  setTerminationReason: (reason: string) => void;
}

const TerminationModal: React.FC<TerminationModalProps> = ({
  isOpen,
  onClose,
  onTerminate,
  employee,
  terminationDate,
  setTerminationDate,
  terminationReason,
  setTerminationReason,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-md w-full">
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-gray-900">Terminate Employee</h3>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="px-6 py-4 space-y-4">
          {/* Employee Info */}
          <div className="bg-red-50 border border-red-200 rounded-lg p-3">
            <p className="text-sm font-medium text-red-900">
              {employee.firstName} {employee.lastName}
            </p>
            <p className="text-xs text-red-700 mt-1">
              {employee.employeeId} • {employee.jobTitle || "No title"}
            </p>
            <p className="text-xs text-red-600 mt-1">
              This action will change the employee status to "Terminated"
            </p>
          </div>

          {/* Termination Date */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Termination Date <span className="text-red-500">*</span>
            </label>
            <input
              type="date"
              value={terminationDate}
              onChange={(e) => setTerminationDate(e.target.value)}
              max={new Date().toISOString().split('T')[0]}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <p className="text-xs text-gray-500 mt-1">
              This will be recorded as the contract end date
            </p>
          </div>

          {/* Reason (optional) */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Reason (Optional)
            </label>
            <textarea
              value={terminationReason}
              onChange={(e) => setTerminationReason(e.target.value)}
              placeholder="Resignation, End of contract, etc."
              rows={3}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Warning Box */}
          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
            <p className="text-sm text-yellow-800">
              Terminated employees will no longer appear in active employee lists and cannot have payroll processed.
            </p>
          </div>
        </div>
        <div className="px-6 py-4 border-t border-gray-200 flex justify-end space-x-2">
          <button
            onClick={onClose}
            className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={onTerminate}
            disabled={!terminationDate}
            className="flex items-center px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <UserX className="h-4 w-4 mr-2" />
            Terminate Employee
          </button>
        </div>
      </div>
    </div>
  );
};

export default TerminationModal;
