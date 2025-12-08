// FILE: packages/frontend/src/components/payroll/components/modals/BulkAssignDeductionModal.tsx
import React, { useState, useEffect } from "react";
import { X, UserPlus, Calendar, DollarSign, CheckCircle, AlertCircle, Search, Filter } from "lucide-react";
import { useToast } from "../../../ui/toast";
import { API_URL, getAuthHeaders } from "../../../../services/api";

interface DeductionTemplate {
  id: string;
  deductionCode: string;
  deductionName: string;
  description?: string;
  defaultAmount?: number;
  defaultRate?: number;
  calculationType: string;
}

interface Employee {
  id: string;
  employeeId: string;
  firstName: string;
  lastName: string;
  department?: string;
  jobTitle?: string;
  status: string;
}

interface BulkAssignDeductionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  companyId: string;
  templates: DeductionTemplate[];
}

const BulkAssignDeductionModal: React.FC<BulkAssignDeductionModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  companyId,
  templates,
}) => {
  const { addToast } = useToast();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState<string>("all");
  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState<Set<string>>(new Set());

  // Form fields
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("");
  const [deductionAmount, setDeductionAmount] = useState<string>("");
  const [deductionRate, setDeductionRate] = useState<string>("");
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [notes, setNotes] = useState<string>("");

  // Result state
  const [result, setResult] = useState<{
    successCount: number;
    failedCount: number;
    errors: Array<{ employeeId: string; error: string }>;
  } | null>(null);

  useEffect(() => {
    if (isOpen && companyId) {
      loadEmployees();
      // Set default start date to current month
      const today = new Date();
      const currentMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-01`;
      setStartDate(currentMonth);
    }
  }, [isOpen, companyId]);

  useEffect(() => {
    // Auto-fill amount/rate when template is selected
    if (selectedTemplateId) {
      const template = templates.find((t) => t.id === selectedTemplateId);
      if (template) {
        if (template.defaultAmount) {
          setDeductionAmount(template.defaultAmount.toString());
        }
        if (template.defaultRate) {
          setDeductionRate(template.defaultRate.toString());
        }
      }
    }
  }, [selectedTemplateId, templates]);

  const loadEmployees = async () => {
    setLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/payroll/employees?companyId=${companyId}&pageSize=1000`, {
        headers: getAuthHeaders()
      });
      const data = await response.json();
      if (data.success) {
        setEmployees(data.employees);
      }
    } catch (error) {
      console.error("Failed to load employees:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async () => {
    if (!selectedTemplateId || selectedEmployeeIds.size === 0 || !startDate) {
      addToast({
        type: "warning",
        title: "Missing Information",
        description: "Please select a deduction template, employees, and start date",
      });
      return;
    }

    setProcessing(true);
    setResult(null);

    try {
      const response = await fetch(`${API_URL}/api/deductions/bulk-assign`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          templateId: selectedTemplateId,
          employeeIds: Array.from(selectedEmployeeIds),
          deductionAmount: deductionAmount ? parseFloat(deductionAmount) : undefined,
          deductionRate: deductionRate ? parseFloat(deductionRate) : undefined,
          startDate,
          endDate: endDate || undefined,
          notes,
        }),
      });

      const data = await response.json();

      if (data.success) {
        setResult({
          successCount: data.successCount,
          failedCount: data.failedCount,
          errors: data.errors,
        });

        if (data.failedCount === 0) {
          // All succeeded, close after showing success message
          setTimeout(() => {
            onSuccess();
            handleClose();
          }, 2000);
        }
      } else {
        addToast({
          type: "error",
          title: "Assignment Failed",
          description: data.error || "Failed to assign deductions",
        });
      }
    } catch (error) {
      console.error("Failed to bulk assign:", error);
      addToast({
        type: "error",
        title: "Assignment Failed",
        description: "An unexpected error occurred",
      });
    } finally {
      setProcessing(false);
    }
  };

  const handleClose = () => {
    setSelectedEmployeeIds(new Set());
    setSelectedTemplateId("");
    setDeductionAmount("");
    setDeductionRate("");
    setStartDate("");
    setEndDate("");
    setNotes("");
    setResult(null);
    onClose();
  };

  const toggleEmployee = (employeeId: string) => {
    const newSet = new Set(selectedEmployeeIds);
    if (newSet.has(employeeId)) {
      newSet.delete(employeeId);
    } else {
      newSet.add(employeeId);
    }
    setSelectedEmployeeIds(newSet);
  };

  const toggleAll = () => {
    if (selectedEmployeeIds.size === filteredEmployees.length) {
      setSelectedEmployeeIds(new Set());
    } else {
      setSelectedEmployeeIds(new Set(filteredEmployees.map((e) => e.id)));
    }
  };

  const selectedTemplate = templates.find((t) => t.id === selectedTemplateId);

  // Get unique departments
  const departments = Array.from(new Set(employees.map((e) => e.department).filter(Boolean)));

  // Filter employees
  const filteredEmployees = employees.filter((emp) => {
    if (emp.status !== "active") return false;

    const matchesSearch =
      searchTerm === "" ||
      emp.firstName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      emp.lastName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      emp.employeeId.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesDepartment =
      departmentFilter === "all" || emp.department === departmentFilter;

    return matchesSearch && matchesDepartment;
  });

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-6xl w-full max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
          <div>
            <h3 className="text-lg font-semibold text-gray-900">Bulk Assign Deduction</h3>
            <p className="text-sm text-gray-600 mt-0.5">
              Assign a deduction to multiple employees at once
            </p>
          </div>
          <button onClick={handleClose} className="text-gray-400 hover:text-gray-600">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-6">
          {/* Result Banner */}
          {result && (
            <div
              className={`p-4 rounded-lg border ${
                result.failedCount === 0
                  ? "bg-green-50 border-green-200"
                  : "bg-yellow-50 border-yellow-200"
              }`}
            >
              <div className="flex items-start gap-3">
                {result.failedCount === 0 ? (
                  <CheckCircle className="h-5 w-5 text-green-600 mt-0.5" />
                ) : (
                  <AlertCircle className="h-5 w-5 text-yellow-600 mt-0.5" />
                )}
                <div className="flex-1">
                  <p
                    className={`text-sm font-medium ${
                      result.failedCount === 0 ? "text-green-900" : "text-yellow-900"
                    }`}
                  >
                    Assigned to {result.successCount} employee(s)
                    {result.failedCount > 0 && ` • ${result.failedCount} failed`}
                  </p>
                  {result.errors.length > 0 && (
                    <ul className="mt-2 text-xs text-yellow-800 space-y-1">
                      {result.errors.slice(0, 5).map((err, idx) => (
                        <li key={idx}>
                          Employee ID {err.employeeId}: {err.error}
                        </li>
                      ))}
                      {result.errors.length > 5 && (
                        <li>... and {result.errors.length - 5} more</li>
                      )}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Deduction Selection */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Select Deduction Template <span className="text-red-500">*</span>
            </label>
            <select
              value={selectedTemplateId}
              onChange={(e) => setSelectedTemplateId(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              disabled={processing}
            >
              <option value="">Choose a deduction...</option>
              {templates.map((template) => (
                <option key={template.id} value={template.id}>
                  {template.deductionName} ({template.deductionCode})
                  {template.defaultAmount && ` - ${template.defaultAmount}`}
                  {template.defaultRate && ` - ${template.defaultRate}%`}
                </option>
              ))}
            </select>
            {selectedTemplate && selectedTemplate.description && (
              <p className="mt-1 text-xs text-gray-500">{selectedTemplate.description}</p>
            )}
          </div>

          {/* Amount/Rate */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                <DollarSign className="h-4 w-4 inline mr-1" />
                Fixed Amount
              </label>
              <input
                type="number"
                step="0.01"
                value={deductionAmount}
                onChange={(e) => setDeductionAmount(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="Leave empty for template default"
                disabled={processing}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Percentage Rate
              </label>
              <input
                type="number"
                step="0.01"
                value={deductionRate}
                onChange={(e) => setDeductionRate(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="Leave empty for template default"
                disabled={processing}
              />
            </div>
          </div>

          {/* Date Range */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                <Calendar className="h-4 w-4 inline mr-1" />
                Start Date <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                disabled={processing}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                End Date (Optional)
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                disabled={processing}
              />
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Notes</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Optional notes about this deduction assignment"
              disabled={processing}
            />
          </div>

          {/* Employee Selection */}
          <div className="border-t border-gray-200 pt-4">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-sm font-semibold text-gray-900">
                Select Employees ({selectedEmployeeIds.size} selected)
              </h4>
              <button
                onClick={toggleAll}
                className="text-xs text-blue-600 hover:text-blue-700 font-medium"
                disabled={processing}
              >
                {selectedEmployeeIds.size === filteredEmployees.length
                  ? "Deselect All"
                  : "Select All"}
              </button>
            </div>

            {/* Filters */}
            <div className="flex gap-3 mb-3">
              <div className="flex-1 relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search employees..."
                  className="w-full pl-10 pr-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                  disabled={processing}
                />
              </div>
              <div className="relative">
                <Filter className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                <select
                  value={departmentFilter}
                  onChange={(e) => setDepartmentFilter(e.target.value)}
                  className="pl-10 pr-8 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm appearance-none"
                  disabled={processing}
                >
                  <option value="all">All Departments</option>
                  {departments.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Employee List */}
            <div className="border border-gray-200 rounded-lg max-h-64 overflow-y-auto">
              {loading ? (
                <div className="text-center py-8">
                  <div className="inline-block animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600"></div>
                  <p className="text-sm text-gray-500 mt-2">Loading employees...</p>
                </div>
              ) : filteredEmployees.length === 0 ? (
                <div className="text-center py-8">
                  <p className="text-sm text-gray-500">No employees found</p>
                </div>
              ) : (
                filteredEmployees.map((employee) => (
                  <label
                    key={employee.id}
                    className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50 cursor-pointer border-b border-gray-100 last:border-b-0"
                  >
                    <input
                      type="checkbox"
                      checked={selectedEmployeeIds.has(employee.id)}
                      onChange={() => toggleEmployee(employee.id)}
                      className="h-4 w-4 text-blue-600 rounded focus:ring-2 focus:ring-blue-500"
                      disabled={processing}
                    />
                    <div className="flex-1">
                      <p className="text-sm font-medium text-gray-900">
                        {employee.firstName} {employee.lastName}
                      </p>
                      <div className="flex items-center gap-3 text-xs text-gray-500">
                        <span>ID: {employee.employeeId}</span>
                        {employee.department && <span>• {employee.department}</span>}
                        {employee.jobTitle && <span>• {employee.jobTitle}</span>}
                      </div>
                    </div>
                  </label>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-200 flex justify-between items-center">
          <p className="text-sm text-gray-600">
            {selectedEmployeeIds.size > 0 && (
              <>
                Assigning to <span className="font-semibold">{selectedEmployeeIds.size}</span>{" "}
                employee(s)
              </>
            )}
          </p>
          <div className="flex gap-2">
            <button
              onClick={handleClose}
              className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
              disabled={processing}
            >
              {result && result.failedCount === 0 ? "Close" : "Cancel"}
            </button>
            <button
              onClick={handleSubmit}
              disabled={
                processing ||
                !selectedTemplateId ||
                selectedEmployeeIds.size === 0 ||
                !startDate
              }
              className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {processing ? (
                <>
                  <div className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full mr-2"></div>
                  Processing...
                </>
              ) : (
                <>
                  <UserPlus className="h-4 w-4 mr-2" />
                  Assign to {selectedEmployeeIds.size} Employee(s)
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default BulkAssignDeductionModal;
