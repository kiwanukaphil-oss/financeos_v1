// FILE: packages/frontend/src/components/payroll/components/PayrollReconciliation.tsx
import React, { useState, useEffect } from "react";
import {
  FileCheck,
  AlertCircle,
  CheckCircle,
  TrendingUp,
  AlertTriangle,
  RefreshCw,
  Calendar,
} from "lucide-react";
import { useToast } from "../../ui/toast";
import { API_URL, getAuthHeaders } from "../../../services/api";

interface ReconciliationResult {
  companyId: string;
  period: string;
  glTotal: number;
  payrollTotal: number;
  variance: number;
  variancePercent: number;
  isReconciled: boolean;
  allocation: {
    rd: number;
    sm: number;
    ga: number;
    total: number;
  };
  details: {
    glAccountsUsed: string[];
    payrollRecordCount: number;
    employeeCount: number;
  };
}

interface ReconciliationRecord {
  id: string;
  period: string;
  totalPayrollExpense: number;
  payrollAccountCode: string;
  rdAllocation: number;
  smAllocation: number;
  gaAllocation: number;
  totalClassified: number;
  variance: number;
  status: string;
  createdAt: string;
}

interface PayrollReconciliationProps {
  selectedCompanyId: string;
}

const PayrollReconciliation: React.FC<PayrollReconciliationProps> = ({ selectedCompanyId }) => {
  const { addToast } = useToast();
  const [result, setResult] = useState<ReconciliationResult | null>(null);
  const [history, setHistory] = useState<ReconciliationRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedPeriod, setSelectedPeriod] = useState<string>("");
  const [payrollAccountCode, setPayrollAccountCode] = useState<string>("");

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

  // Run reconciliation
  const runReconciliation = async () => {
    if (!selectedCompanyId || !selectedPeriod) {
      addToast({
        type: "warning",
        title: "Missing Information",
        description: "Please select company and period",
      });
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/payroll/reconcile`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          companyId: selectedCompanyId,
          period: selectedPeriod,
          payrollAccountCode: payrollAccountCode || undefined,
        }),
      });

      const data = await response.json();

      if (data.success) {
        setResult(data.reconciliation);
        loadHistory();
        addToast({
          type: "success",
          title: "Reconciliation Complete",
          description: `Variance: ${data.reconciliation.variancePercent.toFixed(2)}%`,
        });
      } else {
        addToast({
          type: "error",
          title: "Reconciliation Failed",
          description: data.error || "Failed to reconcile payroll",
        });
      }
    } catch (error) {
      console.error("Failed to run reconciliation:", error);
      addToast({
        type: "error",
        title: "Reconciliation Failed",
        description: "An unexpected error occurred",
      });
    } finally {
      setLoading(false);
    }
  };

  // Load reconciliation history
  const loadHistory = async () => {
    if (!selectedCompanyId) return;

    try {
      const response = await fetch(
        `${API_URL}/api/payroll/reconciliation/history?companyId=${selectedCompanyId}`,
        { headers: getAuthHeaders() }
      );
      const data = await response.json();

      if (data.success) {
        setHistory(data.history);
      }
    } catch (error) {
      console.error("Failed to load history:", error);
    }
  };

  useEffect(() => {
    loadHistory();
  }, [selectedCompanyId]);

  const formatCurrency = (amount: number) => {
    return `UGX ${amount.toLocaleString()}`;
  };

  const getVarianceColor = (variance: number) => {
    const absVariance = Math.abs(variance);
    if (absVariance < 1) return "text-green-600";
    if (absVariance < 1000) return "text-yellow-600";
    return "text-red-600";
  };

  const getVarianceBgColor = (variance: number) => {
    const absVariance = Math.abs(variance);
    if (absVariance < 1) return "bg-green-50 border-green-200";
    if (absVariance < 1000) return "bg-yellow-50 border-yellow-200";
    return "bg-red-50 border-red-200";
  };

  return (
    <div className="space-y-6">
      {/* Reconciliation Controls */}
      <div className="bg-white rounded-lg shadow p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">
          Run Payroll Reconciliation
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Period</label>
            <select
              value={selectedPeriod}
              onChange={(e) => setSelectedPeriod(e.target.value)}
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

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              GL Payroll Account (Optional)
            </label>
            <input
              type="text"
              value={payrollAccountCode}
              onChange={(e) => setPayrollAccountCode(e.target.value)}
              placeholder="e.g., 5000"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <p className="text-xs text-gray-500 mt-1">
              Leave blank to auto-detect payroll accounts
            </p>
          </div>

          <div className="flex items-end">
            <button
              onClick={runReconciliation}
              disabled={loading || !selectedCompanyId || !selectedPeriod}
              className="w-full flex items-center justify-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:bg-gray-400 disabled:cursor-not-allowed"
            >
              {loading ? (
                <>
                  <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                  Reconciling...
                </>
              ) : (
                <>
                  <FileCheck className="h-4 w-4 mr-2" />
                  Run Reconciliation
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Reconciliation Result */}
      {result && (
        <>
          {/* Status Banner */}
          <div
            className={`rounded-lg border p-6 ${
              result.isReconciled
                ? "bg-green-50 border-green-200"
                : "bg-red-50 border-red-200"
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-3">
                {result.isReconciled ? (
                  <CheckCircle className="h-8 w-8 text-green-600" />
                ) : (
                  <AlertTriangle className="h-8 w-8 text-red-600" />
                )}
                <div>
                  <h3
                    className={`text-lg font-semibold ${
                      result.isReconciled ? "text-green-900" : "text-red-900"
                    }`}
                  >
                    {result.isReconciled ? "Reconciliation Passed" : "Variance Detected"}
                  </h3>
                  <p
                    className={`text-sm ${
                      result.isReconciled ? "text-green-700" : "text-red-700"
                    }`}
                  >
                    {result.isReconciled
                      ? "Payroll matches GL within tolerance"
                      : "Payroll does not match GL - review required"}
                  </p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-sm text-gray-600">Variance</p>
                <p className={`text-2xl font-bold ${getVarianceColor(result.variance)}`}>
                  {formatCurrency(Math.abs(result.variance))}
                </p>
                <p className="text-sm text-gray-500">
                  {result.variancePercent.toFixed(2)}%
                </p>
              </div>
            </div>
          </div>

          {/* Reconciliation Details */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* GL vs Payroll Comparison */}
            <div className="bg-white rounded-lg shadow p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">
                GL vs Payroll Comparison
              </h3>
              <div className="space-y-4">
                <div className="flex justify-between items-center pb-3 border-b border-gray-200">
                  <span className="text-sm text-gray-600">GL Payroll Total</span>
                  <span className="text-lg font-semibold text-gray-900">
                    {formatCurrency(result.glTotal)}
                  </span>
                </div>
                <div className="flex justify-between items-center pb-3 border-b border-gray-200">
                  <span className="text-sm text-gray-600">Payroll System Total</span>
                  <span className="text-lg font-semibold text-gray-900">
                    {formatCurrency(result.payrollTotal)}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm font-semibold text-gray-700">Variance</span>
                  <span className={`text-lg font-bold ${getVarianceColor(result.variance)}`}>
                    {formatCurrency(Math.abs(result.variance))}
                  </span>
                </div>
              </div>

              <div className="mt-4 pt-4 border-t border-gray-200">
                <p className="text-sm text-gray-600 mb-2">GL Accounts Used:</p>
                <div className="flex flex-wrap gap-2">
                  {result.details.glAccountsUsed.map((account) => (
                    <span
                      key={account}
                      className="px-2 py-1 bg-gray-100 text-gray-800 text-xs rounded"
                    >
                      {account}
                    </span>
                  ))}
                </div>
              </div>

              <div className="mt-4 pt-4 border-t border-gray-200">
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="text-gray-600">Payroll Records</p>
                    <p className="text-lg font-semibold text-gray-900">
                      {result.details.payrollRecordCount}
                    </p>
                  </div>
                  <div>
                    <p className="text-gray-600">Employees</p>
                    <p className="text-lg font-semibold text-gray-900">
                      {result.details.employeeCount}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Function Allocation */}
            <div className="bg-white rounded-lg shadow p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">
                Function-Based Allocation
              </h3>
              <div className="space-y-4">
                <div className="border border-blue-200 rounded-lg p-4 bg-blue-50">
                  <div className="flex justify-between items-center mb-1">
                    <span className="text-sm font-medium text-blue-900">R&D</span>
                    <span className="text-xs text-blue-700">
                      {((result.allocation.rd / result.allocation.total) * 100).toFixed(1)}%
                    </span>
                  </div>
                  <p className="text-lg font-bold text-blue-900">
                    {formatCurrency(result.allocation.rd)}
                  </p>
                </div>

                <div className="border border-purple-200 rounded-lg p-4 bg-purple-50">
                  <div className="flex justify-between items-center mb-1">
                    <span className="text-sm font-medium text-purple-900">S&M</span>
                    <span className="text-xs text-purple-700">
                      {((result.allocation.sm / result.allocation.total) * 100).toFixed(1)}%
                    </span>
                  </div>
                  <p className="text-lg font-bold text-purple-900">
                    {formatCurrency(result.allocation.sm)}
                  </p>
                </div>

                <div className="border border-orange-200 rounded-lg p-4 bg-orange-50">
                  <div className="flex justify-between items-center mb-1">
                    <span className="text-sm font-medium text-orange-900">G&A</span>
                    <span className="text-xs text-orange-700">
                      {((result.allocation.ga / result.allocation.total) * 100).toFixed(1)}%
                    </span>
                  </div>
                  <p className="text-lg font-bold text-orange-900">
                    {formatCurrency(result.allocation.ga)}
                  </p>
                </div>

                <div className="border-t border-gray-200 pt-3">
                  <div className="flex justify-between items-center">
                    <span className="text-sm font-semibold text-gray-700">Total</span>
                    <span className="text-lg font-bold text-gray-900">
                      {formatCurrency(result.allocation.total)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Reconciliation History */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-200">
          <h3 className="text-lg font-semibold text-gray-900">Reconciliation History</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Period
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Total Expense
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  R&D
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  S&M
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  G&A
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Variance
                </th>
                <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {history.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center text-gray-500">
                    No reconciliation history available
                  </td>
                </tr>
              ) : (
                history.map((record) => (
                  <tr key={record.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                      {record.period}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-right text-gray-900">
                      {formatCurrency(record.totalPayrollExpense)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-right text-gray-600">
                      {formatCurrency(record.rdAllocation)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-right text-gray-600">
                      {formatCurrency(record.smAllocation)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-right text-gray-600">
                      {formatCurrency(record.gaAllocation)}
                    </td>
                    <td
                      className={`px-6 py-4 whitespace-nowrap text-sm text-right font-semibold ${getVarianceColor(
                        record.variance
                      )}`}
                    >
                      {formatCurrency(Math.abs(record.variance))}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-center">
                      <span
                        className={`px-2 py-1 text-xs font-medium rounded-full ${
                          record.status === "active"
                            ? "bg-green-100 text-green-800"
                            : "bg-yellow-100 text-yellow-800"
                        }`}
                      >
                        {record.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default PayrollReconciliation;
