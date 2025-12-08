// FILE: packages/frontend/src/components/payroll/components/modals/PendingPayrollsModal.tsx
import React, { useEffect, useState } from "react";
import { X, Clock, FileCheck, User, Calendar, Briefcase, DollarSign } from "lucide-react";
import { API_URL, getAuthHeaders } from "../../../../services/api";

interface Employee {
  id: string;
  employeeId: string;
  firstName: string;
  lastName: string;
  department?: string;
  jobTitle?: string;
}

interface PendingPayrollRecord {
  id: string;
  period: string;
  status: string;
  grossSalary: number;
  netPay: number;
  employee: Employee;
  createdAt: string;
}

interface PendingPayrollsModalProps {
  isOpen: boolean;
  onClose: () => void;
  companyId: string;
  onSelectRecord?: (record: PendingPayrollRecord) => void;
}

const PendingPayrollsModal: React.FC<PendingPayrollsModalProps> = ({
  isOpen,
  onClose,
  companyId,
  onSelectRecord,
}) => {
  const [records, setRecords] = useState<PendingPayrollRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && companyId) {
      loadPendingRecords();
    }
  }, [isOpen, companyId]);

  const loadPendingRecords = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`${API_URL}/api/payroll/pending/${companyId}`, {
        headers: getAuthHeaders()
      });
      const data = await response.json();

      if (data.success) {
        setRecords(data.records);
      } else {
        setError(data.error || "Failed to load pending payrolls");
      }
    } catch (err) {
      console.error("Failed to load pending payrolls:", err);
      setError("An unexpected error occurred");
    } finally {
      setLoading(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "draft":
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-800">
            <Clock className="h-3 w-3 mr-1" />
            Draft
          </span>
        );
      case "processed":
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
            <FileCheck className="h-3 w-3 mr-1" />
            Pending Approval
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-800">
            {status}
          </span>
        );
    }
  };

  // Group records by period
  const groupedRecords = records.reduce((acc, record) => {
    if (!acc[record.period]) {
      acc[record.period] = [];
    }
    acc[record.period].push(record);
    return acc;
  }, {} as Record<string, PendingPayrollRecord[]>);

  const periods = Object.keys(groupedRecords).sort().reverse();

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-5xl w-full max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
          <div>
            <h3 className="text-lg font-semibold text-gray-900">Pending Payrolls</h3>
            <p className="text-sm text-gray-600 mt-0.5">
              Draft and processed records awaiting approval
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-6 py-4">
          {loading ? (
            <div className="text-center py-12">
              <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
              <p className="text-gray-500 mt-4">Loading pending payrolls...</p>
            </div>
          ) : error ? (
            <div className="text-center py-12">
              <p className="text-red-600 mb-2">{error}</p>
              <button
                onClick={loadPendingRecords}
                className="text-blue-600 hover:text-blue-700 text-sm font-medium"
              >
                Retry
              </button>
            </div>
          ) : records.length === 0 ? (
            <div className="text-center py-12">
              <FileCheck className="h-12 w-12 text-gray-400 mx-auto mb-4" />
              <p className="text-gray-500 mb-2">No pending payrolls</p>
              <p className="text-sm text-gray-400">All payroll records have been approved or paid</p>
            </div>
          ) : (
            <div className="space-y-6">
              {periods.map((period) => (
                <div key={period} className="space-y-3">
                  {/* Period Header */}
                  <div className="flex items-center justify-between sticky top-0 bg-white py-2 border-b border-gray-200">
                    <div className="flex items-center gap-2">
                      <Calendar className="h-4 w-4 text-gray-500" />
                      <h4 className="text-sm font-semibold text-gray-900">
                        Period: {period}
                      </h4>
                    </div>
                    <span className="text-xs text-gray-500">
                      {groupedRecords[period].length} record(s)
                    </span>
                  </div>

                  {/* Records for this period */}
                  <div className="space-y-2">
                    {groupedRecords[period].map((record) => (
                      <div
                        key={record.id}
                        className="border border-gray-200 rounded-lg p-4 hover:bg-gray-50 transition-colors cursor-pointer"
                        onClick={() => onSelectRecord?.(record)}
                      >
                        <div className="flex items-start justify-between">
                          <div className="flex-1 space-y-2">
                            {/* Employee Info */}
                            <div className="flex items-center gap-3">
                              <User className="h-4 w-4 text-gray-400" />
                              <div>
                                <p className="text-sm font-medium text-gray-900">
                                  {record.employee.firstName} {record.employee.lastName}
                                </p>
                                <p className="text-xs text-gray-500">
                                  ID: {record.employee.employeeId}
                                </p>
                              </div>
                            </div>

                            {/* Additional Info */}
                            <div className="flex items-center gap-4 text-xs text-gray-600">
                              {record.employee.department && (
                                <div className="flex items-center gap-1">
                                  <Briefcase className="h-3 w-3" />
                                  {record.employee.department}
                                </div>
                              )}
                              {record.employee.jobTitle && (
                                <span>• {record.employee.jobTitle}</span>
                              )}
                            </div>

                            {/* Salary Info */}
                            <div className="flex items-center gap-4 text-sm">
                              <div className="flex items-center gap-1">
                                <DollarSign className="h-4 w-4 text-gray-400" />
                                <span className="text-gray-600">Gross:</span>
                                <span className="font-medium text-gray-900">
                                  {Number(record.grossSalary).toLocaleString()}
                                </span>
                              </div>
                              <div className="flex items-center gap-1">
                                <span className="text-gray-600">Net:</span>
                                <span className="font-medium text-green-600">
                                  {Number(record.netPay).toLocaleString()}
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Status Badge */}
                          <div>{getStatusBadge(record.status)}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-200 flex justify-between items-center">
          <div className="text-sm text-gray-600">
            {records.length > 0 && (
              <>
                <span className="font-medium">{records.length}</span> pending record(s) across{" "}
                <span className="font-medium">{periods.length}</span> period(s)
              </>
            )}
          </div>
          <button
            onClick={onClose}
            className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default PendingPayrollsModal;
