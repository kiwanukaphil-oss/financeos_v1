// FILE: packages/frontend/src/components/payroll/components/EmployeeList.tsx
import React, { useState, useEffect } from "react";
import {
  Plus,
  Search,
  Filter,
  Edit,
  Trash2,
  AlertCircle,
  Download,
  Upload,
  UserX,
  CheckCircle,
  X,
  DollarSign,
  Play,
  MinusCircle,
} from "lucide-react";
import EmployeeDeductionsModal from "./EmployeeDeductionsModal";
import { useToast } from "../../ui/toast";

interface Employee {
  id: string;
  employeeId: string;
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string;
  tin?: string;
  nssfNumber?: string;
  gender?: string;
  jobTitle?: string;
  department?: string;
  employmentType: "full_time" | "contractor";
  expenseClassification: "R&D" | "S&M" | "G&A";
  status: "active" | "inactive" | "terminated" | "expiring_soon";
  baseSalary?: number;
  salaryType?: "monthly" | "hourly" | "fixed_contract";
  currency?: string;
  hireDate: string;
  contractStartDate?: string;
  contractEndDate?: string;
  bankName?: string;
  bankBranch?: string;
  bankAccountNumber?: string;
  bankAccountName?: string;
  mobileMoneyNumber?: string;
  mobileMoneyName?: string;
}

interface EmployeeStats {
  total: number;
  byFunction: Array<{ function: string; count: number; active: number }>;
  byType: Array<{ type: string; count: number }>;
  byStatus: Array<{ status: string; count: number }>;
}

interface EmployeeListProps {
  selectedCompanyId: string;
}

const EmployeeList: React.FC<EmployeeListProps> = ({ selectedCompanyId }) => {
  const { addToast } = useToast();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [stats, setStats] = useState<EmployeeStats | null>(null);
  const [companyDefaultCurrency, setCompanyDefaultCurrency] = useState<string>("USD");
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [filterType, setFilterType] = useState<string>("all");
  const [filterFunction, setFilterFunction] = useState<string>("all");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [processingEmployee, setProcessingEmployee] = useState<Employee | null>(null);
  const [processingPeriod, setProcessingPeriod] = useState<string>("");
  const [processingGrossSalary, setProcessingGrossSalary] = useState<string>("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [showBulkProcessModal, setShowBulkProcessModal] = useState(false);
  const [bulkProcessPeriod, setBulkProcessPeriod] = useState<string>("");
  const [bulkProcessing, setBulkProcessing] = useState(false);
  const [terminatingEmployee, setTerminatingEmployee] = useState<Employee | null>(null);
  const [terminationDate, setTerminationDate] = useState<string>("");
  const [terminationReason, setTerminationReason] = useState<string>("");
  const [managingDeductionsEmployee, setManagingDeductionsEmployee] = useState<Employee | null>(null);

  const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3001";

  // Fetch company details to get default payroll currency
  useEffect(() => {
    const fetchCompanyDetails = async () => {
      if (!selectedCompanyId) return;
      try {
        const response = await fetch(`${API_URL}/api/companies/${selectedCompanyId}`);
        const data = await response.json();
        if (data.success && data.company) {
          setCompanyDefaultCurrency(data.company.defaultPayrollCurrency || data.company.functionalCurrency || "USD");
        }
      } catch (error) {
        console.error("Failed to fetch company details:", error);
      }
    };
    fetchCompanyDetails();
  }, [selectedCompanyId, API_URL]);

  // Generate period options (last 12 months)
  const getPeriodOptions = () => {
    const periods = [];
    const today = new Date();
    for (let i = 0; i < 12; i++) {
      const date = new Date(today.getFullYear(), today.getMonth() - i, 1);
      const period = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
      periods.push(period);
    }
    return periods;
  };

  // Initialize processing modal with current period and base salary
  const handleProcessPayrollClick = (employee: Employee) => {
    const today = new Date();
    const currentPeriod = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
    setProcessingEmployee(employee);
    setProcessingPeriod(currentPeriod);
    setProcessingGrossSalary(employee.baseSalary?.toString() || "");
  };

  // Process individual employee payroll
  const handleProcessPayroll = async () => {
    if (!processingEmployee || !processingPeriod || !processingGrossSalary) {
      addToast({
        type: "warning",
        title: "Missing Information",
        description: "Please fill in all required fields",
      });
      return;
    }

    setIsProcessing(true);
    try {
      const response = await fetch(`${API_URL}/api/payroll/records`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId: selectedCompanyId,
          employeeId: processingEmployee.id,
          period: processingPeriod,
          payDate: new Date().toISOString(),
          grossSalary: Number(processingGrossSalary),
        }),
      });

      const data = await response.json();

      if (data.success) {
        addToast({
          type: "success",
          title: "Payroll Processed Successfully",
          description: `Gross: UGX ${Number(processingGrossSalary).toLocaleString()} | Net: UGX ${data.record.netPay.toLocaleString()}`,
        });
        setProcessingEmployee(null);
        setProcessingPeriod("");
        setProcessingGrossSalary("");
      } else {
        addToast({
          type: "error",
          title: "Payroll Processing Failed",
          description: data.error || "Failed to process payroll",
        });
      }
    } catch (error) {
      console.error("Failed to process payroll:", error);
      addToast({
        type: "error",
        title: "Payroll Processing Failed",
        description: "An unexpected error occurred",
      });
    } finally {
      setIsProcessing(false);
    }
  };

  // Process all active employees payroll
  const handleBulkProcessPayroll = async () => {
    if (!bulkProcessPeriod || !selectedCompanyId) {
      addToast({
        type: "warning",
        title: "Missing Information",
        description: "Please select a period",
      });
      return;
    }

    const activeEmployeesWithSalary = employees.filter(
      (emp) => emp.status === "active" && emp.baseSalary && emp.baseSalary > 0
    );

    if (activeEmployeesWithSalary.length === 0) {
      addToast({
        type: "warning",
        title: "No Employees Found",
        description: "No active employees with base salary found",
      });
      return;
    }

    if (
      !confirm(
        `Process payroll for ${activeEmployeesWithSalary.length} active employees for period ${bulkProcessPeriod}?\n\nEach employee will be processed with their base salary.`
      )
    ) {
      return;
    }

    setBulkProcessing(true);
    let successCount = 0;
    let failCount = 0;
    const errors: string[] = [];

    try {
      for (const employee of activeEmployeesWithSalary) {
        try {
          const response = await fetch(`${API_URL}/api/payroll/records`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              companyId: selectedCompanyId,
              employeeId: employee.id,
              period: bulkProcessPeriod,
              payDate: new Date().toISOString(),
              grossSalary: employee.baseSalary,
            }),
          });

          const data = await response.json();

          if (data.success) {
            successCount++;
          } else {
            failCount++;
            errors.push(`${employee.firstName} ${employee.lastName}: ${data.error}`);
          }
        } catch (error) {
          failCount++;
          errors.push(`${employee.firstName} ${employee.lastName}: Failed to process`);
        }
      }

      const message = `Successfully processed: ${successCount} | Failed: ${failCount}`;

      if (errors.length > 5) {
        console.error("Bulk processing errors:", errors);
      }

      addToast({
        type: successCount > 0 ? "success" : "error",
        title: "Bulk Payroll Processing Complete",
        description: message,
        duration: 7000,
      });

      setShowBulkProcessModal(false);
      setBulkProcessPeriod("");
    } catch (error) {
      console.error("Bulk processing failed:", error);
      addToast({
        type: "error",
        title: "Bulk Processing Failed",
        description: "An unexpected error occurred",
      });
    } finally {
      setBulkProcessing(false);
    }
  };

  // Terminate employee
  const handleTerminateEmployee = async () => {
    if (!terminatingEmployee || !terminationDate) {
      addToast({
        type: "warning",
        title: "Missing Information",
        description: "Please provide termination date",
      });
      return;
    }

    try {
      const response = await fetch(`${API_URL}/api/payroll/employees/${terminatingEmployee.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "terminated",
          contractEndDate: terminationDate,
        }),
      });

      const data = await response.json();

      if (data.success) {
        addToast({
          type: "success",
          title: "Employee Terminated",
          description: `${terminatingEmployee.firstName} ${terminatingEmployee.lastName} has been terminated`,
        });
        setTerminatingEmployee(null);
        setTerminationDate("");
        setTerminationReason("");
        loadEmployees();
        loadStats();
      } else {
        addToast({
          type: "error",
          title: "Termination Failed",
          description: data.error || "Failed to terminate employee",
        });
      }
    } catch (error) {
      console.error("Failed to terminate employee:", error);
      addToast({
        type: "error",
        title: "Termination Failed",
        description: "An unexpected error occurred",
      });
    }
  };

  // Load employees
  const loadEmployees = async () => {
    if (!selectedCompanyId) return;

    setLoading(true);
    try {
      const params = new URLSearchParams({
        companyId: selectedCompanyId,
      });

      if (searchTerm) params.append("search", searchTerm);
      if (filterStatus !== "all") params.append("status", filterStatus);
      if (filterType !== "all") params.append("employmentType", filterType);
      if (filterFunction !== "all") params.append("expenseClassification", filterFunction);

      const response = await fetch(`${API_URL}/api/payroll/employees?${params}`);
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

  // Load stats
  const loadStats = async () => {
    if (!selectedCompanyId) return;

    try {
      const response = await fetch(
        `${API_URL}/api/payroll/employees/stats/${selectedCompanyId}`
      );
      const data = await response.json();

      if (data.success) {
        setStats(data.stats);
      }
    } catch (error) {
      console.error("Failed to load stats:", error);
    }
  };

  useEffect(() => {
    loadEmployees();
    loadStats();
  }, [selectedCompanyId, filterStatus, filterType, filterFunction]);

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this employee?")) return;

    try {
      const response = await fetch(`${API_URL}/api/payroll/employees/${id}`, {
        method: "DELETE",
      });

      const data = await response.json();

      if (data.success) {
        addToast({
          type: "success",
          title: "Employee Deleted",
          description: "Employee has been successfully deleted",
        });
        loadEmployees();
        loadStats();
      } else {
        addToast({
          type: "error",
          title: "Delete Failed",
          description: data.error || "Failed to delete employee",
        });
      }
    } catch (error) {
      console.error("Failed to delete employee:", error);
      addToast({
        type: "error",
        title: "Delete Failed",
        description: "An unexpected error occurred",
      });
    }
  };

  const getStatusBadge = (status: string) => {
    const styles = {
      active: "bg-green-100 text-green-800",
      inactive: "bg-gray-100 text-gray-800",
      terminated: "bg-red-100 text-red-800",
      expiring_soon: "bg-yellow-100 text-yellow-800",
    };

    return (
      <span
        className={`px-2 py-1 text-xs font-medium rounded-full ${
          styles[status as keyof typeof styles] || styles.inactive
        }`}
      >
        {status.replace("_", " ").toUpperCase()}
      </span>
    );
  };

  const getFunctionBadge = (func: string) => {
    const styles = {
      "R&D": "bg-blue-100 text-blue-800",
      "S&M": "bg-purple-100 text-purple-800",
      "G&A": "bg-orange-100 text-orange-800",
    };

    return (
      <span
        className={`px-2 py-1 text-xs font-medium rounded ${
          styles[func as keyof typeof styles] || styles["G&A"]
        }`}
      >
        {func}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Stats Cards */}
      {stats && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="bg-blue-50 rounded-lg p-4 border border-blue-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-blue-600 font-medium">Total Employees</p>
                <p className="text-2xl font-bold text-blue-900 mt-1">{stats.total}</p>
              </div>
              <CheckCircle className="h-8 w-8 text-blue-600" />
            </div>
          </div>

          {stats.byFunction.map((item) => (
            <div key={item.function} className="bg-white rounded-lg p-4 border border-gray-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-600 font-medium">{item.function} Function</p>
                  <p className="text-2xl font-bold text-gray-900 mt-1">{item.active}</p>
                  <p className="text-xs text-gray-500 mt-1">of {item.count} total</p>
                </div>
                {getFunctionBadge(item.function)}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Filters and Actions */}
      <div className="bg-white rounded-lg shadow p-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between space-y-4 lg:space-y-0">
          <div className="flex flex-col sm:flex-row space-y-2 sm:space-y-0 sm:space-x-2 flex-1">
            {/* Search */}
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                type="text"
                placeholder="Search employees..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") loadEmployees();
                }}
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {/* Filters */}
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All Status</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="terminated">Terminated</option>
              <option value="expiring_soon">Expiring Soon</option>
            </select>

            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All Types</option>
              <option value="full_time">Full Time</option>
              <option value="contractor">Contractor</option>
            </select>

            <select
              value={filterFunction}
              onChange={(e) => setFilterFunction(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All Functions</option>
              <option value="R&D">R&D</option>
              <option value="S&M">S&M</option>
              <option value="G&A">G&A</option>
            </select>
          </div>

          <div className="flex space-x-2">
            <button
              onClick={() => {
                const today = new Date();
                const currentPeriod = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
                setBulkProcessPeriod(currentPeriod);
                setShowBulkProcessModal(true);
              }}
              className="flex items-center px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
            >
              <Play className="h-4 w-4 mr-2" />
              Process All Employees
            </button>
            <button
              onClick={() => setShowCreateModal(true)}
              className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              <Plus className="h-4 w-4 mr-2" />
              Add Employee
            </button>
          </div>
        </div>
      </div>

      {/* Company Selector */}
      {!selectedCompanyId && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 flex items-start space-x-3">
          <AlertCircle className="h-5 w-5 text-yellow-600 mt-0.5 flex-shrink-0" />
          <div>
            <h3 className="text-sm font-semibold text-yellow-900">Select a Company</h3>
            <p className="text-sm text-yellow-800 mt-1">
              Please select a company to view and manage employees.
            </p>
          </div>
        </div>
      )}

      {/* Employee Table */}
      {selectedCompanyId && (
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Employee ID
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Name
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Job Title
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Function
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Type
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Base Salary
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="px-6 py-12 text-center text-gray-500">
                      Loading employees...
                    </td>
                  </tr>
                ) : employees.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-6 py-12 text-center text-gray-500">
                      No employees found. Click "Add Employee" to get started.
                    </td>
                  </tr>
                ) : (
                  employees.map((employee) => (
                    <tr key={employee.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                        {employee.employeeId}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-medium text-gray-900">
                          {employee.firstName} {employee.lastName}
                        </div>
                        <div className="text-sm text-gray-500">{employee.email}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {employee.jobTitle || "-"}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        {getFunctionBadge(employee.expenseClassification)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {employee.employmentType === "full_time" ? "Full Time" : "Contractor"}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        {getStatusBadge(employee.status)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {employee.baseSalary
                          ? `${employee.currency || "UGX"} ${employee.baseSalary.toLocaleString()}`
                          : "-"}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                        {employee.status === "active" && (
                          <>
                            <button
                              onClick={() => handleProcessPayrollClick(employee)}
                              className="text-green-600 hover:text-green-900 mr-3"
                              title="Process Payroll"
                            >
                              <DollarSign className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => setManagingDeductionsEmployee(employee)}
                              className="text-purple-600 hover:text-purple-900 mr-3"
                              title="Manage Deductions"
                            >
                              <MinusCircle className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => {
                                const today = new Date().toISOString().split('T')[0];
                                setTerminationDate(today);
                                setTerminatingEmployee(employee);
                              }}
                              className="text-orange-600 hover:text-orange-900 mr-3"
                              title="Terminate Employee"
                            >
                              <UserX className="h-4 w-4" />
                            </button>
                          </>
                        )}
                        <button
                          onClick={() => setEditingEmployee(employee)}
                          className="text-blue-600 hover:text-blue-900 mr-3"
                          title="Edit Employee"
                        >
                          <Edit className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(employee.id)}
                          className="text-red-600 hover:text-red-900"
                          title="Delete Employee"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create/Edit Employee Modal */}
      {(showCreateModal || editingEmployee) && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between sticky top-0 bg-white">
              <h3 className="text-lg font-semibold text-gray-900">
                {editingEmployee ? "Edit Employee" : "Add New Employee"}
              </h3>
              <button
                onClick={() => {
                  setShowCreateModal(false);
                  setEditingEmployee(null);
                }}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="px-6 py-4">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const formData = new FormData(e.currentTarget);

                  const data = {
                    companyId: selectedCompanyId,
                    employeeId: formData.get("employeeId") as string,
                    firstName: formData.get("firstName") as string,
                    lastName: formData.get("lastName") as string,
                    email: formData.get("email") as string || undefined,
                    phone: formData.get("phone") as string || undefined,
                    hireDate: new Date(formData.get("hireDate") as string),
                    jobTitle: formData.get("jobTitle") as string || undefined,
                    department: formData.get("department") as string || undefined,
                    employmentType: formData.get("employmentType") as string,
                    expenseClassification: formData.get("expenseClassification") as string,
                    salaryType: formData.get("salaryType") as string || undefined,
                    baseSalary: formData.get("baseSalary") ? Number((formData.get("baseSalary") as string).replace(/,/g, '')) : undefined,
                    currency: formData.get("currency") as string || companyDefaultCurrency,
                    contractStartDate: formData.get("contractStartDate") ? new Date(formData.get("contractStartDate") as string) : undefined,
                    contractEndDate: formData.get("contractEndDate") ? new Date(formData.get("contractEndDate") as string) : undefined,
                    // Bank Details
                    bankName: formData.get("bankName") as string || undefined,
                    bankBranch: formData.get("bankBranch") as string || undefined,
                    bankAccountNumber: formData.get("bankAccountNumber") as string || undefined,
                    bankAccountName: formData.get("bankAccountName") as string || undefined,
                    mobileMoneyNumber: formData.get("mobileMoneyNumber") as string || undefined,
                    mobileMoneyName: formData.get("mobileMoneyName") as string || undefined,
                  };

                  try {
                    const url = editingEmployee
                      ? `${API_URL}/api/payroll/employees/${editingEmployee.id}`
                      : `${API_URL}/api/payroll/employees`;

                    const method = editingEmployee ? "PUT" : "POST";

                    const response = await fetch(url, {
                      method,
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify(data),
                    });

                    const result = await response.json();

                    if (result.success) {
                      addToast({
                        type: "success",
                        title: editingEmployee ? "Employee Updated" : "Employee Created",
                        description: "Employee information saved successfully",
                      });
                      loadEmployees();
                      loadStats();
                      setShowCreateModal(false);
                      setEditingEmployee(null);
                    } else {
                      addToast({
                        type: "error",
                        title: "Save Failed",
                        description: result.error || "Failed to save employee",
                      });
                    }
                  } catch (error) {
                    console.error("Failed to save employee:", error);
                    addToast({
                      type: "error",
                      title: "Save Failed",
                      description: "An unexpected error occurred",
                    });
                  }
                }}
                className="space-y-4"
              >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Employee ID <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      name="employeeId"
                      defaultValue={editingEmployee?.employeeId}
                      required
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder="EMP-001"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      First Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      name="firstName"
                      defaultValue={editingEmployee?.firstName}
                      required
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Last Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      name="lastName"
                      defaultValue={editingEmployee?.lastName}
                      required
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                    <input
                      type="email"
                      name="email"
                      defaultValue={editingEmployee?.email || ""}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
                    <input
                      type="tel"
                      name="phone"
                      defaultValue={editingEmployee?.phone || ""}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">TIN</label>
                    <input
                      type="text"
                      name="tin"
                      defaultValue={editingEmployee?.tin || ""}
                      placeholder="Tax Identification Number"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">NSSF Number</label>
                    <input
                      type="text"
                      name="nssfNumber"
                      defaultValue={editingEmployee?.nssfNumber || ""}
                      placeholder="NSSF Number"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Gender</label>
                    <select
                      name="gender"
                      defaultValue={editingEmployee?.gender || ""}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="">Select Gender</option>
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Hire Date <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="date"
                      name="hireDate"
                      defaultValue={editingEmployee?.hireDate ? new Date(editingEmployee.hireDate).toISOString().split('T')[0] : ""}
                      required
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Job Title</label>
                    <input
                      type="text"
                      name="jobTitle"
                      defaultValue={editingEmployee?.jobTitle || ""}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Department</label>
                    <input
                      type="text"
                      name="department"
                      defaultValue={editingEmployee?.department || ""}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Employment Type <span className="text-red-500">*</span>
                    </label>
                    <select
                      name="employmentType"
                      defaultValue={editingEmployee?.employmentType || "full_time"}
                      required
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="full_time">Full Time</option>
                      <option value="contractor">Contractor</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Expense Function <span className="text-red-500">*</span>
                    </label>
                    <select
                      name="expenseClassification"
                      defaultValue={editingEmployee?.expenseClassification || "G&A"}
                      required
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="R&D">R&D</option>
                      <option value="S&M">S&M</option>
                      <option value="G&A">G&A</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Salary Type</label>
                    <select
                      name="salaryType"
                      defaultValue={editingEmployee?.salaryType || "monthly"}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="monthly">Monthly</option>
                      <option value="hourly">Hourly</option>
                      <option value="fixed_contract">Fixed Contract</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Base Salary</label>
                    <input
                      type="text"
                      name="baseSalary"
                      defaultValue={editingEmployee?.baseSalary ? editingEmployee.baseSalary.toLocaleString() : ""}
                      placeholder="e.g., 5,000,000"
                      onChange={(e) => {
                        // Remove commas for validation
                        const value = e.target.value.replace(/,/g, '');
                        if (value && isNaN(Number(value))) {
                          e.target.value = editingEmployee?.baseSalary ? editingEmployee.baseSalary.toLocaleString() : "";
                        } else if (value) {
                          e.target.value = Number(value).toLocaleString();
                        }
                      }}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Currency</label>
                    <input
                      type="text"
                      name="currency"
                      defaultValue={editingEmployee?.currency || companyDefaultCurrency}
                      placeholder={`Default: ${companyDefaultCurrency}`}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <p className="text-xs text-gray-500 mt-1">Company default: {companyDefaultCurrency} (can be changed per employee)</p>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Contract Start Date
                    </label>
                    <input
                      type="date"
                      name="contractStartDate"
                      defaultValue={editingEmployee?.contractStartDate ? new Date(editingEmployee.contractStartDate).toISOString().split('T')[0] : ""}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Contract End Date
                    </label>
                    <input
                      type="date"
                      name="contractEndDate"
                      defaultValue={editingEmployee?.contractEndDate ? new Date(editingEmployee.contractEndDate).toISOString().split('T')[0] : ""}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>

                {/* Bank Details Section */}
                <div className="pt-4 border-t border-gray-200">
                  <h4 className="text-sm font-semibold text-gray-900 mb-3">Bank Details</h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Bank Name
                      </label>
                      <input
                        type="text"
                        name="bankName"
                        defaultValue={editingEmployee?.bankName || ""}
                        placeholder="e.g., Stanbic Bank"
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Bank Branch
                      </label>
                      <input
                        type="text"
                        name="bankBranch"
                        defaultValue={editingEmployee?.bankBranch || ""}
                        placeholder="e.g., Kampala Road"
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Account Number
                      </label>
                      <input
                        type="text"
                        name="bankAccountNumber"
                        defaultValue={editingEmployee?.bankAccountNumber || ""}
                        placeholder="e.g., 9030012345678"
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Account Name
                      </label>
                      <input
                        type="text"
                        name="bankAccountName"
                        defaultValue={editingEmployee?.bankAccountName || ""}
                        placeholder="As registered with bank"
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Mobile Money Number
                      </label>
                      <input
                        type="text"
                        name="mobileMoneyNumber"
                        defaultValue={editingEmployee?.mobileMoneyNumber || ""}
                        placeholder="e.g., 256700123456"
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Mobile Money Provider
                      </label>
                      <select
                        name="mobileMoneyName"
                        defaultValue={editingEmployee?.mobileMoneyName || ""}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        <option value="">Select Provider</option>
                        <option value="MTN">MTN Mobile Money</option>
                        <option value="Airtel">Airtel Money</option>
                        <option value="M-Pesa">M-Pesa (Vodafone)</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end space-x-2 pt-4 border-t border-gray-200">
                  <button
                    type="button"
                    onClick={() => {
                      setShowCreateModal(false);
                      setEditingEmployee(null);
                    }}
                    className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                  >
                    {editingEmployee ? "Update Employee" : "Create Employee"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Process Payroll Modal */}
      {processingEmployee && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-900">Process Payroll</h3>
              <button
                onClick={() => {
                  setProcessingEmployee(null);
                  setProcessingPeriod("");
                  setProcessingGrossSalary("");
                }}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="px-6 py-4 space-y-4">
              {/* Employee Info */}
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                <p className="text-sm font-medium text-blue-900">
                  {processingEmployee.firstName} {processingEmployee.lastName}
                </p>
                <p className="text-xs text-blue-700 mt-1">
                  {processingEmployee.employeeId} • {processingEmployee.expenseClassification}
                </p>
                <p className="text-xs text-blue-600 mt-1">
                  {processingEmployee.employmentType === "full_time" ? "Full Time" : "Contractor"}
                </p>
              </div>

              {/* Period Selection */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Payroll Period <span className="text-red-500">*</span>
                </label>
                <select
                  value={processingPeriod}
                  onChange={(e) => setProcessingPeriod(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Select Period</option>
                  {getPeriodOptions().map((period) => (
                    <option key={period} value={period}>
                      {period}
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
                  value={processingGrossSalary}
                  onChange={(e) => setProcessingGrossSalary(e.target.value)}
                  placeholder="Enter gross salary"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {processingEmployee.baseSalary && (
                  <p className="text-xs text-gray-500 mt-1">
                    Base Salary: UGX {processingEmployee.baseSalary.toLocaleString()}
                  </p>
                )}
              </div>

              {/* Info Box */}
              <div className="bg-green-50 border border-green-200 rounded-lg p-3">
                <p className="text-sm text-green-800">
                  {processingEmployee.employmentType === "full_time"
                    ? "PAYE and NSSF will be calculated automatically based on URA tax tables."
                    : "WHT (6%) will be applied. NSSF not applicable for contractors."}
                </p>
              </div>
            </div>
            <div className="px-6 py-4 border-t border-gray-200 flex justify-end space-x-2">
              <button
                onClick={() => {
                  setProcessingEmployee(null);
                  setProcessingPeriod("");
                  setProcessingGrossSalary("");
                }}
                className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
                disabled={isProcessing}
              >
                Cancel
              </button>
              <button
                onClick={handleProcessPayroll}
                disabled={isProcessing || !processingPeriod || !processingGrossSalary}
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
      )}

      {/* Bulk Process Payroll Modal */}
      {showBulkProcessModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-900">Process All Employees</h3>
              <button
                onClick={() => {
                  setShowBulkProcessModal(false);
                  setBulkProcessPeriod("");
                }}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="px-6 py-4 space-y-4">
              {/* Info */}
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                <p className="text-sm font-medium text-blue-900">
                  Process payroll for all active employees
                </p>
                <p className="text-xs text-blue-700 mt-1">
                  {employees.filter((e) => e.status === "active" && e.baseSalary && e.baseSalary > 0).length} active employees with base salary
                </p>
              </div>

              {/* Period Selection */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Payroll Period <span className="text-red-500">*</span>
                </label>
                <select
                  value={bulkProcessPeriod}
                  onChange={(e) => setBulkProcessPeriod(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Select Period</option>
                  {getPeriodOptions().map((period) => (
                    <option key={period} value={period}>
                      {period}
                    </option>
                  ))}
                </select>
              </div>

              {/* Warning Box */}
              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
                <p className="text-sm text-yellow-800">
                  Each employee will be processed with their base salary. PAYE/WHT and NSSF will be calculated automatically.
                </p>
              </div>
            </div>
            <div className="px-6 py-4 border-t border-gray-200 flex justify-end space-x-2">
              <button
                onClick={() => {
                  setShowBulkProcessModal(false);
                  setBulkProcessPeriod("");
                }}
                className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
                disabled={bulkProcessing}
              >
                Cancel
              </button>
              <button
                onClick={handleBulkProcessPayroll}
                disabled={bulkProcessing || !bulkProcessPeriod}
                className="flex items-center px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {bulkProcessing ? (
                  <>
                    <div className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full mr-2"></div>
                    Processing...
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4 mr-2" />
                    Process All
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Termination Modal */}
      {terminatingEmployee && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-900">Terminate Employee</h3>
              <button
                onClick={() => {
                  setTerminatingEmployee(null);
                  setTerminationDate("");
                  setTerminationReason("");
                }}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="px-6 py-4 space-y-4">
              {/* Employee Info */}
              <div className="bg-red-50 border border-red-200 rounded-lg p-3">
                <p className="text-sm font-medium text-red-900">
                  {terminatingEmployee.firstName} {terminatingEmployee.lastName}
                </p>
                <p className="text-xs text-red-700 mt-1">
                  {terminatingEmployee.employeeId} • {terminatingEmployee.jobTitle || "No title"}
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
                onClick={() => {
                  setTerminatingEmployee(null);
                  setTerminationDate("");
                  setTerminationReason("");
                }}
                className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleTerminateEmployee}
                disabled={!terminationDate}
                className="flex items-center px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <UserX className="h-4 w-4 mr-2" />
                Terminate Employee
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Deductions Management Modal */}
      {managingDeductionsEmployee && (
        <EmployeeDeductionsModal
          employee={managingDeductionsEmployee}
          companyId={selectedCompanyId}
          onClose={() => setManagingDeductionsEmployee(null)}
        />
      )}
    </div>
  );
};

export default EmployeeList;
