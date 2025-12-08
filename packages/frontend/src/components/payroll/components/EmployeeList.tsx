// FILE: packages/frontend/src/components/payroll/components/EmployeeList.tsx
import React, { useState, useEffect, useMemo, useCallback } from "react";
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
  FileDown,
  ChevronDown,
  FileSpreadsheet,
} from "lucide-react";
import EmployeeDeductionsModal from "./EmployeeDeductionsModal";
import EmployeeFormModal from "./modals/EmployeeFormModal";
import ProcessPayrollModal from "./modals/ProcessPayrollModal";
import BulkProcessModal from "./modals/BulkProcessModal";
import TerminationModal from "./modals/TerminationModal";
import UploadResultsModal from "./modals/UploadResultsModal";
import { useToast } from "../../ui/toast";
import { EmployeeTableSkeleton } from "./skeletons/PayrollSkeletons";
import { API_URL, getAuthHeaders } from "../../../services/api";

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
  onProcessPayroll?: (period: string) => void;
}

const EmployeeList: React.FC<EmployeeListProps> = ({ selectedCompanyId, onProcessPayroll }) => {
  const { addToast } = useToast();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [stats, setStats] = useState<EmployeeStats | null>(null);
  const [companyDefaultCurrency, setCompanyDefaultCurrency] = useState<string>("USD");
  const [companyJurisdiction, setCompanyJurisdiction] = useState<string | undefined>(undefined);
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
  const [uploadingFile, setUploadingFile] = useState(false);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [uploadResults, setUploadResults] = useState<any | null>(null);
  const [processedPeriods, setProcessedPeriods] = useState<string[]>([]);
  const [showImportExportMenu, setShowImportExportMenu] = useState(false);
  const [showBulkActionsMenu, setShowBulkActionsMenu] = useState(false);

  // Fetch company details to get default payroll currency
  useEffect(() => {
    const fetchCompanyDetails = async () => {
      if (!selectedCompanyId) return;
      try {
        const response = await fetch(`${API_URL}/api/companies/${selectedCompanyId}`, {
          headers: getAuthHeaders(),
        });
        const data = await response.json();
        if (data.success && data.company) {
          setCompanyDefaultCurrency(data.company.defaultPayrollCurrency || data.company.functionalCurrency || "USD");
          setCompanyJurisdiction(data.company.jurisdiction);
        }
      } catch (error) {
        console.error("Failed to fetch company details:", error);
      }
    };
    fetchCompanyDetails();
  }, [selectedCompanyId, API_URL]);

  // Fetch processed periods for filtering bulk processing options
  const fetchProcessedPeriods = async () => {
    if (!selectedCompanyId) return;
    try {
      const response = await fetch(`${API_URL}/api/payroll/periods/processed/${selectedCompanyId}`, {
        headers: getAuthHeaders(),
      });
      const data = await response.json();
      if (data.success) {
        setProcessedPeriods(data.periods);
      }
    } catch (error) {
      console.error("Failed to fetch processed periods:", error);
    }
  };

  useEffect(() => {
    fetchProcessedPeriods();
  }, [selectedCompanyId, API_URL]);

  // Generate period options (last 12 months) - MEMOIZED
  // Only recalculates when month changes (virtually never during a session)
  const periodOptions = useMemo(() => {
    const periods = [];
    const today = new Date();
    for (let i = 0; i < 12; i++) {
      const date = new Date(today.getFullYear(), today.getMonth() - i, 1);
      const period = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
      periods.push(period);
    }
    return periods;
  }, []); // Empty deps - only calculate once per component mount

  // Generate period options for bulk processing (exclude already processed periods) - MEMOIZED
  // Only recalculates when processedPeriods changes
  const bulkProcessPeriodOptions = useMemo(() => {
    return periodOptions.filter(period => !processedPeriods.includes(period));
  }, [periodOptions, processedPeriods]);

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
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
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

        // Call parent callback to switch to payroll tab with this period
        if (onProcessPayroll) {
          onProcessPayroll(processingPeriod);
        }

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
            headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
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

      // Call parent callback to switch to payroll tab with this period
      if (successCount > 0 && onProcessPayroll) {
        onProcessPayroll(bulkProcessPeriod);
      }

      // Refetch processed periods to update the list
      if (successCount > 0) {
        await fetchProcessedPeriods();
      }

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
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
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

  // Load employees - MEMOIZED with useCallback
  // Prevents function recreation on every render, only when dependencies change
  const loadEmployees = useCallback(async () => {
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

      const response = await fetch(`${API_URL}/api/payroll/employees?${params}`, {
        headers: getAuthHeaders(),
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
  }, [selectedCompanyId, searchTerm, filterStatus, filterType, filterFunction, API_URL]);

  // Load stats - MEMOIZED with useCallback
  const loadStats = useCallback(async () => {
    if (!selectedCompanyId) return;

    try {
      const response = await fetch(
        `${API_URL}/api/payroll/employees/stats/${selectedCompanyId}`,
        {
          headers: getAuthHeaders(),
        }
      );
      const data = await response.json();

      if (data.success) {
        setStats(data.stats);
      }
    } catch (error) {
      console.error("Failed to load stats:", error);
    }
  }, [selectedCompanyId, API_URL]);

  useEffect(() => {
    loadEmployees();
    loadStats();
  }, [loadEmployees, loadStats]); // Now safe to use in dependencies!

  // Close dropdowns when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (!target.closest('.dropdown-menu')) {
        setShowImportExportMenu(false);
        setShowBulkActionsMenu(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this employee?")) return;

    try {
      const response = await fetch(`${API_URL}/api/payroll/employees/${id}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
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

  const handleDownloadTemplate = async () => {
    try {
      const response = await fetch(`${API_URL}/api/payroll/employees/template/${selectedCompanyId}`, {
        headers: getAuthHeaders(),
      });

      if (!response.ok) {
        throw new Error('Failed to download template');
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'Employee_Upload_Template.xlsx';
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      addToast({
        type: "success",
        title: "Template Downloaded",
        description: "Excel template has been downloaded successfully",
      });
      setShowImportExportMenu(false);
    } catch (error) {
      console.error("Failed to download template:", error);
      addToast({
        type: "error",
        title: "Download Failed",
        description: "Failed to download employee template",
      });
    }
  };

  const handleExportEmployeeList = async () => {
    try {
      // Build query params for current filters
      const params = new URLSearchParams({
        companyId: selectedCompanyId,
      });

      if (searchTerm) params.append("search", searchTerm);
      if (filterStatus !== "all") params.append("status", filterStatus);
      if (filterType !== "all") params.append("employmentType", filterType);
      if (filterFunction !== "all") params.append("expenseClassification", filterFunction);

      const response = await fetch(`${API_URL}/api/payroll/employees/export?${params}`, {
        headers: getAuthHeaders(),
      });

      if (!response.ok) {
        throw new Error('Failed to export employee list');
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;

      // Generate filename with current date
      const date = new Date().toISOString().split('T')[0];
      a.download = `Employee_List_${date}.xlsx`;

      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      addToast({
        type: "success",
        title: "Employee List Exported",
        description: `${employees.length} employees exported successfully`,
      });
      setShowImportExportMenu(false);
    } catch (error) {
      console.error("Failed to export employee list:", error);
      addToast({
        type: "error",
        title: "Export Failed",
        description: "Failed to export employee list",
      });
    }
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    // Check file type
    if (!file.name.endsWith('.xlsx') && !file.name.endsWith('.xls')) {
      addToast({
        type: "error",
        title: "Invalid File Type",
        description: "Please upload an Excel file (.xlsx or .xls)",
      });
      return;
    }

    setUploadingFile(true);
    setUploadResults(null);

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('companyId', selectedCompanyId);

      const headers = getAuthHeaders();
      delete (headers as any)["Content-Type"];

      const response = await fetch(`${API_URL}/api/payroll/employees/bulk-upload`, {
        method: 'POST',
        headers,
        body: formData,
      });

      const data = await response.json();

      if (data.success) {
        setUploadResults(data.results);
        setShowUploadModal(true);

        addToast({
          type: "success",
          title: "Upload Complete",
          description: data.message,
        });

        // Reload employees list
        loadEmployees();
        loadStats();
      } else {
        addToast({
          type: "error",
          title: "Upload Failed",
          description: data.error || "Failed to upload employees",
        });
      }
    } catch (error) {
      console.error("Failed to upload file:", error);
      addToast({
        type: "error",
        title: "Upload Failed",
        description: "An unexpected error occurred during upload",
      });
    } finally {
      setUploadingFile(false);
      // Reset file input
      event.target.value = '';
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
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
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

          <div className="flex flex-wrap gap-2">
            {/* Bulk Actions Dropdown */}
            <div className="relative dropdown-menu">
              <button
                onClick={() => setShowBulkActionsMenu(!showBulkActionsMenu)}
                className="flex items-center px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
              >
                <Play className="h-4 w-4 mr-2" />
                Bulk Actions
                <ChevronDown className="h-4 w-4 ml-2" />
              </button>

              {showBulkActionsMenu && (
                <div className="absolute right-0 mt-2 w-56 bg-white rounded-lg shadow-lg border border-gray-200 z-50 dropdown-menu">
                  <div className="py-1">
                    <button
                      onClick={() => {
                        const today = new Date();
                        const currentPeriod = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
                        setBulkProcessPeriod(currentPeriod);
                        setShowBulkProcessModal(true);
                        setShowBulkActionsMenu(false);
                      }}
                      className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-green-50 flex items-center"
                    >
                      <Play className="h-4 w-4 mr-3 text-green-600" />
                      Process All Employees
                    </button>
                    <button
                      onClick={handleExportEmployeeList}
                      className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-green-50 flex items-center"
                    >
                      <FileSpreadsheet className="h-4 w-4 mr-3 text-green-600" />
                      Export Employee List
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Import/Export Dropdown */}
            <div className="relative dropdown-menu">
              <button
                onClick={() => setShowImportExportMenu(!showImportExportMenu)}
                className="flex items-center px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors"
              >
                <FileDown className="h-4 w-4 mr-2" />
                Import/Export
                <ChevronDown className="h-4 w-4 ml-2" />
              </button>

              {showImportExportMenu && (
                <div className="absolute right-0 mt-2 w-56 bg-white rounded-lg shadow-lg border border-gray-200 z-50 dropdown-menu">
                  <div className="py-1">
                    <button
                      onClick={handleDownloadTemplate}
                      className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-purple-50 flex items-center"
                    >
                      <Download className="h-4 w-4 mr-3 text-purple-600" />
                      Download Template
                    </button>
                    <label className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-purple-50 flex items-center cursor-pointer">
                      <Upload className="h-4 w-4 mr-3 text-purple-600" />
                      {uploadingFile ? "Uploading..." : "Upload Excel"}
                      <input
                        type="file"
                        accept=".xlsx,.xls"
                        onChange={(e) => {
                          handleFileUpload(e);
                          setShowImportExportMenu(false);
                        }}
                        disabled={uploadingFile || !selectedCompanyId}
                        className="hidden"
                      />
                    </label>
                    <div className="border-t border-gray-100"></div>
                    <button
                      onClick={handleExportEmployeeList}
                      className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-purple-50 flex items-center"
                    >
                      <FileSpreadsheet className="h-4 w-4 mr-3 text-purple-600" />
                      Export Employee List
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Primary Action - Add Employee */}
            <button
              onClick={() => setShowCreateModal(true)}
              className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors shadow-sm"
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
        loading ? (
          <EmployeeTableSkeleton />
        ) : (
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
                  {employees.length === 0 ? (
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
                          ? `${employee.currency || "UGX"} ${Number(employee.baseSalary).toLocaleString()}`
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
        )
      )}

      {/* Create/Edit Employee Modal */}
      <EmployeeFormModal
        isOpen={showCreateModal || !!editingEmployee}
        onClose={() => {
          setShowCreateModal(false);
          setEditingEmployee(null);
        }}
        onSubmit={async (data) => {
          const employeeData = {
            companyId: selectedCompanyId,
            ...data,
          };

          try {
            const url = editingEmployee
              ? `${API_URL}/api/payroll/employees/${editingEmployee.id}`
              : `${API_URL}/api/payroll/employees`;

            const method = editingEmployee ? "PUT" : "POST";

            const response = await fetch(url, {
              method,
              headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
              body: JSON.stringify(employeeData),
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
        employee={editingEmployee}
        companyDefaultCurrency={companyDefaultCurrency}
        companyJurisdiction={companyJurisdiction}
      />

      {/* Process Payroll Modal */}
      {processingEmployee && (
        <ProcessPayrollModal
          isOpen={!!processingEmployee}
          onClose={() => {
            setProcessingEmployee(null);
            setProcessingPeriod("");
            setProcessingGrossSalary("");
          }}
          onProcess={handleProcessPayroll}
          employee={processingEmployee}
          period={processingPeriod}
          setPeriod={setProcessingPeriod}
          grossSalary={processingGrossSalary}
          setGrossSalary={setProcessingGrossSalary}
          periodOptions={periodOptions}
          isProcessing={isProcessing}
        />
      )}

      {/* Bulk Process Payroll Modal */}
      <BulkProcessModal
        isOpen={showBulkProcessModal}
        onClose={() => {
          setShowBulkProcessModal(false);
          setBulkProcessPeriod("");
        }}
        onProcess={handleBulkProcessPayroll}
        period={bulkProcessPeriod}
        setPeriod={setBulkProcessPeriod}
        periodOptions={bulkProcessPeriodOptions}
        isProcessing={bulkProcessing}
        employees={employees}
      />

      {/* Termination Modal */}
      {terminatingEmployee && (
        <TerminationModal
          isOpen={!!terminatingEmployee}
          onClose={() => {
            setTerminatingEmployee(null);
            setTerminationDate("");
            setTerminationReason("");
          }}
          onTerminate={handleTerminateEmployee}
          employee={terminatingEmployee}
          terminationDate={terminationDate}
          setTerminationDate={setTerminationDate}
          terminationReason={terminationReason}
          setTerminationReason={setTerminationReason}
        />
      )}

      {/* Deductions Management Modal */}
      {managingDeductionsEmployee && (
        <EmployeeDeductionsModal
          employee={managingDeductionsEmployee}
          companyId={selectedCompanyId}
          onClose={() => setManagingDeductionsEmployee(null)}
        />
      )}

      {/* Upload Results Modal */}
      <UploadResultsModal
        isOpen={showUploadModal && !!uploadResults}
        onClose={() => {
          setShowUploadModal(false);
          setUploadResults(null);
        }}
        results={uploadResults}
      />
    </div>
  );
};

export default EmployeeList;
