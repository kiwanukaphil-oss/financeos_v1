// FILE: packages/frontend/src/components/payroll/components/modals/UploadResultsModal.tsx
import React from "react";
import { X, AlertCircle, CheckCircle } from "lucide-react";

interface UploadError {
  row: number;
  employeeId: string;
  error: string;
}

interface UploadResults {
  total: number;
  successful: number;
  failed: number;
  errors?: UploadError[];
}

interface UploadResultsModalProps {
  isOpen: boolean;
  onClose: () => void;
  results: UploadResults | null;
}

const UploadResultsModal: React.FC<UploadResultsModalProps> = ({
  isOpen,
  onClose,
  results,
}) => {
  if (!isOpen || !results) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg shadow-xl max-w-3xl w-full max-h-[80vh] overflow-hidden">
        <div className="p-6 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <h3 className="text-xl font-bold text-gray-900">Upload Results</h3>
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600 transition-colors"
            >
              <X className="h-6 w-6" />
            </button>
          </div>
        </div>

        <div className="p-6 overflow-y-auto max-h-[60vh]">
          {/* Summary */}
          <div className="grid grid-cols-3 gap-4 mb-6">
            <div className="bg-blue-50 rounded-lg p-4">
              <div className="text-2xl font-bold text-blue-600">{results.total}</div>
              <div className="text-sm text-blue-800">Total Rows</div>
            </div>
            <div className="bg-green-50 rounded-lg p-4">
              <div className="text-2xl font-bold text-green-600">{results.successful}</div>
              <div className="text-sm text-green-800">Successful</div>
            </div>
            <div className="bg-red-50 rounded-lg p-4">
              <div className="text-2xl font-bold text-red-600">{results.failed}</div>
              <div className="text-sm text-red-800">Failed</div>
            </div>
          </div>

          {/* Errors */}
          {results.errors && results.errors.length > 0 && (
            <div className="mt-6">
              <h4 className="text-lg font-semibold text-gray-900 mb-3">Errors</h4>
              <div className="space-y-2">
                {results.errors.map((error: UploadError, index: number) => (
                  <div key={index} className="bg-red-50 border border-red-200 rounded-lg p-3">
                    <div className="flex items-start">
                      <AlertCircle className="h-5 w-5 text-red-600 mt-0.5 mr-2 flex-shrink-0" />
                      <div>
                        <div className="text-sm font-medium text-red-900">
                          Row {error.row}: {error.employeeId}
                        </div>
                        <div className="text-sm text-red-700 mt-1">{error.error}</div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Success message */}
          {results.successful > 0 && results.failed === 0 && (
            <div className="mt-4 bg-green-50 border border-green-200 rounded-lg p-4">
              <div className="flex items-start">
                <CheckCircle className="h-5 w-5 text-green-600 mt-0.5 mr-2" />
                <div>
                  <div className="text-sm font-medium text-green-900">All employees uploaded successfully!</div>
                  <div className="text-sm text-green-700 mt-1">
                    {results.successful} employee{results.successful !== 1 ? 's' : ''} added to the system.
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="p-6 border-t border-gray-200 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default UploadResultsModal;
