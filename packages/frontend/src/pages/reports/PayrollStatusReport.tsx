// FILE: packages/frontend/src/pages/reports/PayrollStatusReport.tsx
/**
 * Payroll Status Report
 * Comprehensive overview of payroll processing status across all periods
 * and employee configuration warnings
 */

import React, { useState, useEffect } from "react";
import {
  Calendar,
  AlertTriangle,
  CheckCircle,
  Clock,
  FileText,
  Users,
  DollarSign,
  TrendingUp,
  AlertCircle,
  ChevronDown,
  ChevronRight,
  Building2,
  CreditCard,
  UserX,
  FileWarning,
  ArrowLeft,
  Eye,
} from "lucide-react";
import MonthlyPayrollReportModal from "../../components/payroll/components/modals/MonthlyPayrollReportModal";
import { API_URL, getAuthHeaders } from "../../services/api";

interface Company {
  id: string;
  name: string;
  code?: string;
}

interface PeriodStatus {
  period: string;
  totalEmployees: number;
  draftCount: number;
  approvedCount: number;
  paidCount: number;
  totalGross: number;
  totalNet: number;
  totalTax: number;
  status: "not_started" | "in_progress" | "approved" | "paid" | "partial";
  bankFilesGenerated: boolean;
  lastUpdated: string;
}

interface EmployeeWarning {
  employeeId: string;
  employeeNumber: string;
  name: string;
  department?: string;
  issues: string[];
  severity: "critical" | "warning";
}

interface ConfigurationSummary {
  total: number;
  missingBankAccount: number;
  missingTaxInfo: number;
  expiringContracts: number;
  missingNSSF: number;
  inactive: number;
}

interface PayrollStatusReportProps {}

const PayrollStatusReport: React.FC<PayrollStatusReportProps> = () => {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>("");
  const [periodStatuses, setPeriodStatuses] = useState<PeriodStatus[]>([]);
  const [employeeWarnings, setEmployeeWarnings] = useState<EmployeeWarning[]>([]);
  const [configSummary, setConfigSummary] = useState<ConfigurationSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [expandedPeriod, setExpandedPeriod] = useState<string | null>(null);
  const [view, setView] = useState<"company-selection" | "report">("company-selection");
  const [viewingReportPeriod, setViewingReportPeriod] = useState<string | null>(null);

  // Load companies
  useEffect(() => {
    loadCompanies();
  }, []);

  // Load report data when company is selected
  useEffect(() => {
    if (selectedCompanyId) {
      loadReportData();
    }
  }, [selectedCompanyId]);

  const loadCompanies = async () => {
    try {
      const response = await fetch(`${API_URL}/api/companies`, {
        headers: getAuthHeaders()
      });
      const data = await response.json();
      if (data.success) {
        setCompanies(data.companies || []);
      }
    } catch (error) {
      console.error("Failed to load companies:", error);
    }
  };

  const loadReportData = async () => {
    if (!selectedCompanyId) return;

    setLoading(true);
    try {
      // Load all report data in parallel
      await Promise.all([
        loadPeriodStatuses(),
        loadEmployeeWarnings(),
        loadConfigurationSummary(),
      ]);
    } catch (error) {
      console.error("Failed to load report data:", error);
    } finally {
      setLoading(false);
    }
  };

  const loadPeriodStatuses = async () => {
    try {
      const response = await fetch(
        `${API_URL}/api/payroll/period-status-summary/${selectedCompanyId}`,
        { headers: getAuthHeaders() }
      );
      const data = await response.json();
      if (data.success) {
        setPeriodStatuses(data.periods || []);
      }
    } catch (error) {
      console.error("Failed to load period statuses:", error);
    }
  };

  const loadEmployeeWarnings = async () => {
    try {
      const response = await fetch(
        `${API_URL}/api/payroll/employee-warnings/${selectedCompanyId}`,
        { headers: getAuthHeaders() }
      );
      const data = await response.json();
      if (data.success) {
        setEmployeeWarnings(data.warnings || []);
      }
    } catch (error) {
      console.error("Failed to load employee warnings:", error);
    }
  };

  const loadConfigurationSummary = async () => {
    try {
      const response = await fetch(
        `${API_URL}/api/payroll/configuration-summary/${selectedCompanyId}`,
        { headers: getAuthHeaders() }
      );
      const data = await response.json();
      if (data.success) {
        setConfigSummary(data.summary);
      }
    } catch (error) {
      console.error("Failed to load configuration summary:", error);
    }
  };

  const handleCompanySelect = (companyId: string) => {
    setSelectedCompanyId(companyId);
    setView("report");
  };

  const handleBackToSelection = () => {
    setView("company-selection");
    setSelectedCompanyId("");
    setPeriodStatuses([]);
    setEmployeeWarnings([]);
    setConfigSummary(null);
  };

  const getStatusBadge = (status: PeriodStatus["status"]) => {
    const badges = {
      not_started: { label: "Not Started", color: "bg-gray-100 text-gray-800" },
      in_progress: { label: "In Progress", color: "bg-yellow-100 text-yellow-800" },
      approved: { label: "Approved", color: "bg-blue-100 text-blue-800" },
      paid: { label: "Paid", color: "bg-green-100 text-green-800" },
      partial: { label: "Partial", color: "bg-orange-100 text-orange-800" },
    };

    const badge = badges[status];
    return (
      <span className={`px-2 py-1 text-xs font-semibold rounded-full ${badge.color}`}>
        {badge.label}
      </span>
    );
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-US", {
      style: "decimal",
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);
  };

  // Company Selection View
  if (view === "company-selection") {
    return (
      <div className="p-6">
        <div className="max-w-7xl mx-auto">
          <div className="mb-8">
            <h1 className="text-3xl font-bold text-gray-900">Payroll Status Report</h1>
            <p className="text-gray-600 mt-2">
              Select a company to view comprehensive payroll status and employee configuration warnings
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {companies.map((company) => (
              <button
                key={company.id}
                onClick={() => handleCompanySelect(company.id)}
                className="p-6 bg-white rounded-lg border-2 border-gray-200 hover:border-blue-500 hover:shadow-lg transition-all text-left"
              >
                <div className="flex items-center mb-3">
                  <Building2 className="h-8 w-8 text-blue-600 mr-3" />
                  <div>
                    <h3 className="text-lg font-semibold text-gray-900">{company.name}</h3>
                    {company.code && (
                      <p className="text-sm text-gray-500">{company.code}</p>
                    )}
                  </div>
                </div>
                <p className="text-sm text-gray-600">Click to view payroll status report</p>
              </button>
            ))}
          </div>

          {companies.length === 0 && (
            <div className="text-center py-12">
              <Building2 className="h-12 w-12 text-gray-400 mx-auto mb-4" />
              <p className="text-gray-600">No companies found</p>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Report View
  const selectedCompany = companies.find((c) => c.id === selectedCompanyId);

  return (
    <div className="p-6">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-6">
          <button
            onClick={handleBackToSelection}
            className="flex items-center text-blue-600 hover:text-blue-700 mb-4"
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Company Selection
          </button>
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">Payroll Status Report</h1>
              <p className="text-gray-600 mt-1">{selectedCompany?.name}</p>
            </div>
            <button
              onClick={loadReportData}
              disabled={loading}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
            >
              {loading ? "Refreshing..." : "Refresh"}
            </button>
          </div>
        </div>

        {loading && !periodStatuses.length ? (
          <div className="text-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
            <p className="text-gray-600 mt-4">Loading report data...</p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Configuration Summary Cards */}
            {configSummary && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                <div className="bg-white p-6 rounded-lg shadow">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-gray-600">Total Employees</p>
                      <p className="text-3xl font-bold text-gray-900 mt-2">
                        {configSummary.total}
                      </p>
                    </div>
                    <Users className="h-12 w-12 text-blue-600" />
                  </div>
                </div>

                <div className="bg-white p-6 rounded-lg shadow">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-gray-600">Missing Bank Info</p>
                      <p className="text-3xl font-bold text-red-600 mt-2">
                        {configSummary.missingBankAccount}
                      </p>
                    </div>
                    <CreditCard className="h-12 w-12 text-red-600" />
                  </div>
                </div>

                <div className="bg-white p-6 rounded-lg shadow">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-gray-600">Missing Tax Info</p>
                      <p className="text-3xl font-bold text-orange-600 mt-2">
                        {configSummary.missingTaxInfo}
                      </p>
                    </div>
                    <FileWarning className="h-12 w-12 text-orange-600" />
                  </div>
                </div>

                <div className="bg-white p-6 rounded-lg shadow">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-gray-600">Expiring Contracts</p>
                      <p className="text-3xl font-bold text-yellow-600 mt-2">
                        {configSummary.expiringContracts}
                      </p>
                    </div>
                    <Clock className="h-12 w-12 text-yellow-600" />
                  </div>
                </div>
              </div>
            )}

            {/* Employee Warnings Section */}
            {employeeWarnings.length > 0 && (
              <div className="bg-white rounded-lg shadow">
                <div className="px-6 py-4 border-b border-gray-200">
                  <div className="flex items-center">
                    <AlertTriangle className="h-5 w-5 text-red-600 mr-2" />
                    <h2 className="text-lg font-semibold text-gray-900">
                      Employee Configuration Warnings ({employeeWarnings.length})
                    </h2>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                          Employee
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                          Department
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                          Issues
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                          Severity
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {employeeWarnings.map((warning) => (
                        <tr key={warning.employeeId} className="hover:bg-gray-50">
                          <td className="px-6 py-4 whitespace-nowrap">
                            <div>
                              <div className="text-sm font-medium text-gray-900">
                                {warning.name}
                              </div>
                              <div className="text-sm text-gray-500">
                                {warning.employeeNumber}
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                            {warning.department || "-"}
                          </td>
                          <td className="px-6 py-4">
                            <div className="space-y-1">
                              {warning.issues.map((issue, idx) => (
                                <div key={idx} className="text-sm text-gray-700">
                                  • {issue}
                                </div>
                              ))}
                            </div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            {warning.severity === "critical" ? (
                              <span className="px-2 py-1 text-xs font-semibold text-red-800 bg-red-100 rounded-full">
                                Critical
                              </span>
                            ) : (
                              <span className="px-2 py-1 text-xs font-semibold text-yellow-800 bg-yellow-100 rounded-full">
                                Warning
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Period Status Table */}
            <div className="bg-white rounded-lg shadow">
              <div className="px-6 py-4 border-b border-gray-200">
                <div className="flex items-center">
                  <Calendar className="h-5 w-5 text-blue-600 mr-2" />
                  <h2 className="text-lg font-semibold text-gray-900">
                    Payroll Period Status (YTD)
                  </h2>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                        Period
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                        Employees
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                        Draft
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                        Approved
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                        Paid
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                        Total Net Pay
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                        Status
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                        Bank Files
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {periodStatuses.map((period) => (
                      <tr key={period.period} className="hover:bg-gray-50">
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                          {period.period}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                          {period.totalEmployees}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                          {period.draftCount}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                          {period.approvedCount}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                          {period.paidCount}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                          {formatCurrency(period.totalNet)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          {getStatusBadge(period.status)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          {period.bankFilesGenerated ? (
                            <CheckCircle className="h-5 w-5 text-green-600" />
                          ) : (
                            <span className="text-sm text-gray-400">-</span>
                          )}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          {period.totalEmployees > 0 && (
                            <button
                              onClick={() => setViewingReportPeriod(period.period)}
                              className="flex items-center px-3 py-1.5 text-sm text-blue-600 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-colors"
                            >
                              <Eye className="h-4 w-4 mr-1.5" />
                              View Report
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {periodStatuses.length === 0 && (
                <div className="text-center py-12">
                  <Calendar className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                  <p className="text-gray-600">No payroll periods found</p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Monthly Payroll Report Modal */}
      {viewingReportPeriod && selectedCompany && (
        <MonthlyPayrollReportModal
          period={viewingReportPeriod}
          companyId={selectedCompanyId}
          companyName={selectedCompany.name}
          onClose={() => setViewingReportPeriod(null)}
        />
      )}
    </div>
  );
};

export default PayrollStatusReport;
