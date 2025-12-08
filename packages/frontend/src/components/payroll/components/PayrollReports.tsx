// FILE: packages/frontend/src/components/payroll/components/PayrollReports.tsx
/**
 * Payroll Reports Component (within Payroll Management)
 * Comprehensive payroll status overview without graphs
 */

import React, { useState, useEffect } from "react";
import {
  Calendar,
  AlertTriangle,
  CheckCircle,
  Clock,
  Users,
  CreditCard,
  FileWarning,
  RefreshCw,
  Eye,
} from "lucide-react";
import MonthlyPayrollReportModal from "./modals/MonthlyPayrollReportModal";
import { API_URL, getAuthHeaders } from "../../../services/api";

interface PayrollReportsProps {
  companyId: string;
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

const PayrollReports: React.FC<PayrollReportsProps> = ({ companyId }) => {
  const [periodStatuses, setPeriodStatuses] = useState<PeriodStatus[]>([]);
  const [employeeWarnings, setEmployeeWarnings] = useState<EmployeeWarning[]>([]);
  const [configSummary, setConfigSummary] = useState<ConfigurationSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [viewingReportPeriod, setViewingReportPeriod] = useState<string | null>(null);
  const [companyName, setCompanyName] = useState<string>("");

  useEffect(() => {
    if (companyId) {
      loadReportData();
      loadCompanyName();
    }
  }, [companyId]);

  const loadCompanyName = async () => {
    try {
      const response = await fetch(`${API_URL}/api/companies/${companyId}`, {
        headers: getAuthHeaders(),
      });
      const data = await response.json();
      if (data.success && data.company) {
        setCompanyName(data.company.name);
      }
    } catch (error) {
      console.error("Failed to load company name:", error);
    }
  };

  const loadReportData = async () => {
    setLoading(true);
    try {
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
        `${API_URL}/api/payroll/period-status-summary/${companyId}`,
        {
          headers: getAuthHeaders(),
        }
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
        `${API_URL}/api/payroll/employee-warnings/${companyId}`,
        {
          headers: getAuthHeaders(),
        }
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
        `${API_URL}/api/payroll/configuration-summary/${companyId}`,
        {
          headers: getAuthHeaders(),
        }
      );
      const data = await response.json();
      if (data.success) {
        setConfigSummary(data.summary);
      }
    } catch (error) {
      console.error("Failed to load configuration summary:", error);
    }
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

  if (loading && !periodStatuses.length) {
    return (
      <div className="text-center py-12">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
        <p className="text-gray-600 mt-4">Loading payroll status report...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Payroll Status Report</h2>
          <p className="text-sm text-gray-600 mt-1">
            Comprehensive overview of payroll processing and employee configuration
          </p>
        </div>
        <button
          onClick={loadReportData}
          disabled={loading}
          className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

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
              <h3 className="text-lg font-semibold text-gray-900">
                Employee Configuration Warnings ({employeeWarnings.length})
              </h3>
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
            <h3 className="text-lg font-semibold text-gray-900">
              Payroll Period Status (YTD)
            </h3>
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

      {/* Monthly Payroll Report Modal */}
      {viewingReportPeriod && companyName && (
        <MonthlyPayrollReportModal
          period={viewingReportPeriod}
          companyId={companyId}
          companyName={companyName}
          onClose={() => setViewingReportPeriod(null)}
        />
      )}
    </div>
  );
};

export default PayrollReports;
