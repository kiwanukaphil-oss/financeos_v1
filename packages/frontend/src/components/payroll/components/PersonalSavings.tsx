// FILE: packages/frontend/src/components/payroll/components/PersonalSavings.tsx
import React, { useState, useEffect } from "react";
import { Upload, TrendingDown, Users, DollarSign, Download, Plus, Trash2, ArrowUp, ArrowDown, Minus, ChevronDown, ChevronUp } from "lucide-react";
import PersonalSavingsUploadModal from "./modals/PersonalSavingsUploadModal";
import { useToast } from "../../ui/toast";
import { PersonalSavingsTableSkeleton } from "./skeletons/PayrollSkeletons";
import { API_URL, getAuthHeaders } from "../../../services/api";

interface PersonalSavingsProps {
  companyId: string;
  period: string;
  setPeriod: (period: string) => void;
}

interface Deduction {
  id: string;
  employeeId: string;
  period: string;
  amount: number;
  accountReference?: string;
  notes?: string;
  employee: {
    id: string;
    employeeId: string;
    firstName: string;
    lastName: string;
    department?: string;
    status: string;
  };
}

interface Summary {
  period: string;
  employeeCount: number;
  totalAmount: number;
  averageAmount: number;
}

interface ComparisonData {
  increased: Array<{employee: Deduction['employee'], currentAmount: number, previousAmount: number, change: number}>;
  decreased: Array<{employee: Deduction['employee'], currentAmount: number, previousAmount: number, change: number}>;
  unchanged: Array<{employee: Deduction['employee'], amount: number}>;
  newStaff: Array<{employee: Deduction['employee'], amount: number}>;
  removedStaff: Array<{employee: Deduction['employee'], previousAmount: number}>;
}

const PersonalSavings: React.FC<PersonalSavingsProps> = ({
  companyId,
  period,
  setPeriod,
}) => {
  const { addToast } = useToast();
  const [deductions, setDeductions] = useState<Deduction[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(false);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [periodOptions, setPeriodOptions] = useState<string[]>([]);
  const [previousDeductions, setPreviousDeductions] = useState<Deduction[]>([]);
  const [comparisonData, setComparisonData] = useState<ComparisonData | null>(null);
  const [showComparison, setShowComparison] = useState(false);

  // Generate period options
  useEffect(() => {
    const currentDate = new Date();
    const options: string[] = [];
    for (let i = 0; i < 12; i++) {
      const date = new Date(currentDate.getFullYear(), currentDate.getMonth() - i, 1);
      const periodStr = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
      options.push(periodStr);
    }
    setPeriodOptions(options);

    // Set current period if not set
    if (!period) {
      setPeriod(options[0]);
    }
  }, [period, setPeriod]);

  // Load deductions and summary when period changes
  useEffect(() => {
    if (period && companyId) {
      loadData();
    }
  }, [period, companyId]);

  const loadData = async () => {
    setLoading(true);
    try {
      // Load deductions
      const deductionsResponse = await fetch(
        `${API_URL}/api/payroll/personal-savings/${companyId}/${period}`,
        {
          headers: getAuthHeaders(),
        }
      );
      const deductionsData = await deductionsResponse.json();

      if (deductionsData.success) {
        setDeductions(deductionsData.deductions);
      }

      // Load summary
      const summaryResponse = await fetch(
        `${API_URL}/api/payroll/personal-savings/summary/${companyId}/${period}`,
        {
          headers: getAuthHeaders(),
        }
      );
      const summaryData = await summaryResponse.json();

      if (summaryData.success) {
        setSummary(summaryData.summary);
      }

      // Load previous period for comparison
      const previousPeriod = getPreviousPeriod(period);
      if (previousPeriod) {
        const prevResponse = await fetch(
          `${API_URL}/api/payroll/personal-savings/${companyId}/${previousPeriod}`,
          {
            headers: getAuthHeaders(),
          }
        );
        const prevData = await prevResponse.json();

        if (prevData.success && prevData.deductions.length > 0) {
          setPreviousDeductions(prevData.deductions);

          // Generate comparison
          if (deductionsData.success) {
            const comparison = generateComparison(deductionsData.deductions, prevData.deductions);
            setComparisonData(comparison);
          }
        } else {
          setPreviousDeductions([]);
          setComparisonData(null);
        }
      }
    } catch (error) {
      console.error("Failed to load personal savings data:", error);
    } finally {
      setLoading(false);
    }
  };

  const getPreviousPeriod = (currentPeriod: string): string | null => {
    const [year, month] = currentPeriod.split('-').map(Number);
    const date = new Date(year, month - 2, 1); // Go back 1 month
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
  };

  const generateComparison = (current: Deduction[], previous: Deduction[]): ComparisonData => {
    const comparison: ComparisonData = {
      increased: [],
      decreased: [],
      unchanged: [],
      newStaff: [],
      removedStaff: [],
    };

    // Create maps for easy lookup
    const currentMap = new Map(current.map(d => [d.employee.employeeId, d]));
    const previousMap = new Map(previous.map(d => [d.employee.employeeId, d]));

    // Check current deductions
    current.forEach(curr => {
      const prev = previousMap.get(curr.employee.employeeId);
      if (prev) {
        const change = curr.amount - prev.amount;
        if (change > 0) {
          comparison.increased.push({
            employee: curr.employee,
            currentAmount: curr.amount,
            previousAmount: prev.amount,
            change,
          });
        } else if (change < 0) {
          comparison.decreased.push({
            employee: curr.employee,
            currentAmount: curr.amount,
            previousAmount: prev.amount,
            change: Math.abs(change),
          });
        } else {
          comparison.unchanged.push({
            employee: curr.employee,
            amount: curr.amount,
          });
        }
      } else {
        comparison.newStaff.push({
          employee: curr.employee,
          amount: curr.amount,
        });
      }
    });

    // Check for removed staff
    previous.forEach(prev => {
      if (!currentMap.has(prev.employee.employeeId)) {
        comparison.removedStaff.push({
          employee: prev.employee,
          previousAmount: prev.amount,
        });
      }
    });

    return comparison;
  };

  const handleClearPeriod = async () => {
    if (!confirm(`Are you sure you want to clear all personal savings deductions for period ${period}? This action cannot be undone.`)) {
      return;
    }

    try {
      const response = await fetch(
        `${API_URL}/api/payroll/personal-savings/clear/${companyId}/${period}`,
        {
          method: "DELETE",
          headers: getAuthHeaders(),
        }
      );

      const data = await response.json();
      if (data.success) {
        addToast({
          type: "success",
          title: "Deductions Cleared",
          description: data.message,
        });
        loadData();
      } else {
        addToast({
          type: "error",
          title: "Clear Failed",
          description: data.error || "Failed to clear deductions",
        });
      }
    } catch (error) {
      console.error("Failed to clear deductions:", error);
      addToast({
        type: "error",
        title: "Clear Failed",
        description: "An unexpected error occurred",
      });
    }
  };

  const handleDownloadTemplate = async () => {
    try {
      const response = await fetch(
        `${API_URL}/api/payroll/personal-savings/template/${companyId}/${period}`,
        {
          headers: getAuthHeaders(),
        }
      );

      if (!response.ok) {
        throw new Error("Failed to download template");
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `personal-savings-template-${period}.xlsx`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (error) {
      console.error("Failed to download template:", error);
      addToast({
        type: "error",
        title: "Download Failed",
        description: "Failed to download template",
      });
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  };

  return (
    <div className="space-y-6">
      {/* Header Section */}
      <div className="bg-white rounded-lg shadow p-6 border-l-4 border-blue-600">
        <div className="flex items-start justify-between">
          <div className="flex-1">
            <div className="flex items-center gap-3 mb-2">
              <div className="h-12 w-12 rounded-lg bg-blue-100 flex items-center justify-center">
                <TrendingDown className="h-6 w-6 text-blue-600" />
              </div>
              <div>
                <h2 className="text-2xl font-bold text-gray-900">Personal Savings & Investments</h2>
                <p className="text-sm text-gray-600 mt-1">
                  Manage period-specific variable deductions for SACCO contributions, investment accounts, and personal savings
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Period Selection and Actions */}
      <div className="bg-white rounded-lg shadow p-6">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Period
              </label>
              <select
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
                className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {periodOptions.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={handleDownloadTemplate}
              className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              <Download className="h-4 w-4 mr-2" />
              Template
            </button>

            <button
              onClick={() => setShowUploadModal(true)}
              className="flex items-center px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
            >
              <Upload className="h-4 w-4 mr-2" />
              Upload Schedule
            </button>

            {deductions.length > 0 && (
              <button
                onClick={handleClearPeriod}
                className="flex items-center px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
              >
                <Trash2 className="h-4 w-4 mr-2" />
                Clear Period
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      {summary && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Total Employees</p>
                <p className="text-2xl font-bold text-gray-900 mt-1">{summary.employeeCount}</p>
              </div>
              <Users className="h-10 w-10 text-blue-600" />
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Total Amount</p>
                <p className="text-2xl font-bold text-gray-900 mt-1">{formatCurrency(summary.totalAmount)}</p>
              </div>
              <DollarSign className="h-10 w-10 text-green-600" />
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Average Amount</p>
                <p className="text-2xl font-bold text-gray-900 mt-1">{formatCurrency(summary.averageAmount)}</p>
              </div>
              <TrendingDown className="h-10 w-10 text-blue-600" />
            </div>
          </div>
        </div>
      )}

      {/* Comparison Panel */}
      {comparisonData && (
        <div className="bg-white rounded-lg shadow">
          <button
            onClick={() => setShowComparison(!showComparison)}
            className="w-full px-6 py-4 flex items-center justify-between hover:bg-gray-50 transition-colors"
          >
            <div className="flex items-center gap-3">
              <DollarSign className="h-5 w-5 text-blue-600" />
              <h3 className="text-lg font-semibold text-gray-900">
                Changes from Previous Period
              </h3>
              <span className="text-sm text-gray-500">
                ({comparisonData.increased.length + comparisonData.decreased.length + comparisonData.newStaff.length + comparisonData.removedStaff.length} changes)
              </span>
            </div>
            {showComparison ? (
              <ChevronUp className="h-5 w-5 text-gray-400" />
            ) : (
              <ChevronDown className="h-5 w-5 text-gray-400" />
            )}
          </button>

          {showComparison && (
            <div className="p-6 border-t border-gray-200 space-y-6">
              {/* Increased */}
              {comparisonData.increased.length > 0 && (
                <div>
                  <div className="flex items-center gap-2 mb-3">
                    <ArrowUp className="h-5 w-5 text-green-600" />
                    <h4 className="font-semibold text-gray-900">
                      Increased ({comparisonData.increased.length})
                    </h4>
                  </div>
                  <div className="space-y-2">
                    {comparisonData.increased.map((item, idx) => (
                      <div key={idx} className="flex items-center justify-between p-3 bg-green-50 rounded-lg">
                        <div>
                          <span className="font-medium text-gray-900">
                            {item.employee.employeeId} - {item.employee.firstName} {item.employee.lastName}
                          </span>
                          {item.employee.department && (
                            <span className="text-sm text-gray-500 ml-2">({item.employee.department})</span>
                          )}
                        </div>
                        <div className="text-right">
                          <div className="font-semibold text-green-700">
                            {formatCurrency(item.currentAmount)}
                          </div>
                          <div className="text-xs text-gray-600">
                            was {formatCurrency(item.previousAmount)} (+{formatCurrency(item.change)})
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Decreased */}
              {comparisonData.decreased.length > 0 && (
                <div>
                  <div className="flex items-center gap-2 mb-3">
                    <ArrowDown className="h-5 w-5 text-red-600" />
                    <h4 className="font-semibold text-gray-900">
                      Decreased ({comparisonData.decreased.length})
                    </h4>
                  </div>
                  <div className="space-y-2">
                    {comparisonData.decreased.map((item, idx) => (
                      <div key={idx} className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                        <div>
                          <span className="font-medium text-gray-900">
                            {item.employee.employeeId} - {item.employee.firstName} {item.employee.lastName}
                          </span>
                          {item.employee.department && (
                            <span className="text-sm text-gray-500 ml-2">({item.employee.department})</span>
                          )}
                        </div>
                        <div className="text-right">
                          <div className="font-semibold text-red-700">
                            {formatCurrency(item.currentAmount)}
                          </div>
                          <div className="text-xs text-gray-600">
                            was {formatCurrency(item.previousAmount)} (-{formatCurrency(item.change)})
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* New Staff */}
              {comparisonData.newStaff.length > 0 && (
                <div>
                  <div className="flex items-center gap-2 mb-3">
                    <Plus className="h-5 w-5 text-blue-600" />
                    <h4 className="font-semibold text-gray-900">
                      New Savings ({comparisonData.newStaff.length})
                    </h4>
                  </div>
                  <div className="space-y-2">
                    {comparisonData.newStaff.map((item, idx) => (
                      <div key={idx} className="flex items-center justify-between p-3 bg-blue-50 rounded-lg">
                        <div>
                          <span className="font-medium text-gray-900">
                            {item.employee.employeeId} - {item.employee.firstName} {item.employee.lastName}
                          </span>
                          {item.employee.department && (
                            <span className="text-sm text-gray-500 ml-2">({item.employee.department})</span>
                          )}
                        </div>
                        <div className="font-semibold text-blue-700">
                          {formatCurrency(item.amount)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Removed Staff */}
              {comparisonData.removedStaff.length > 0 && (
                <div>
                  <div className="flex items-center gap-2 mb-3">
                    <Minus className="h-5 w-5 text-gray-600" />
                    <h4 className="font-semibold text-gray-900">
                      Removed ({comparisonData.removedStaff.length})
                    </h4>
                  </div>
                  <div className="space-y-2">
                    {comparisonData.removedStaff.map((item, idx) => (
                      <div key={idx} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                        <div>
                          <span className="font-medium text-gray-900">
                            {item.employee.employeeId} - {item.employee.firstName} {item.employee.lastName}
                          </span>
                          {item.employee.department && (
                            <span className="text-sm text-gray-500 ml-2">({item.employee.department})</span>
                          )}
                        </div>
                        <div className="text-sm text-gray-600">
                          had {formatCurrency(item.previousAmount)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Unchanged (collapsed by default, show count only) */}
              {comparisonData.unchanged.length > 0 && (
                <div className="text-sm text-gray-600 border-t pt-4">
                  <span className="flex items-center gap-2">
                    <Minus className="h-4 w-4" />
                    {comparisonData.unchanged.length} staff with unchanged amounts
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Deductions Table */}
      <div className="bg-white rounded-lg shadow">
        <div className="px-6 py-4 border-b border-gray-200">
          <h3 className="text-lg font-semibold text-gray-900">
            Personal Savings Deductions - {period}
          </h3>
        </div>

        <div className="overflow-x-auto">
          {loading ? (
            <PersonalSavingsTableSkeleton />
          ) : deductions.length === 0 ? (
            <div className="text-center py-12">
              <TrendingDown className="h-12 w-12 text-gray-400 mx-auto mb-4" />
              <p className="text-gray-500 mb-2">No personal savings deductions for this period</p>
              <p className="text-sm text-gray-400 mb-4">
                Upload a savings schedule to add deductions for {period}
              </p>
              <button
                onClick={() => setShowUploadModal(true)}
                className="inline-flex items-center px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
              >
                <Upload className="h-4 w-4 mr-2" />
                Upload Schedule
              </button>
            </div>
          ) : (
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
                    Department
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Amount
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Account Reference
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Notes
                  </th>
                  <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {deductions.map((deduction) => (
                  <tr key={deduction.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                      {deduction.employee.employeeId}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      {deduction.employee.firstName} {deduction.employee.lastName}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {deduction.employee.department || "-"}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-gray-900 text-right">
                      {formatCurrency(deduction.amount)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {deduction.accountReference || "-"}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-500 max-w-xs truncate">
                      {deduction.notes || "-"}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-center">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                        deduction.employee.status === "active"
                          ? "bg-green-100 text-green-800"
                          : "bg-gray-100 text-gray-800"
                      }`}>
                        {deduction.employee.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Upload Modal */}
      <PersonalSavingsUploadModal
        isOpen={showUploadModal}
        onClose={() => setShowUploadModal(false)}
        companyId={companyId}
        period={period}
        onUploadComplete={() => {
          setShowUploadModal(false);
          loadData();
        }}
      />
    </div>
  );
};

export default PersonalSavings;
