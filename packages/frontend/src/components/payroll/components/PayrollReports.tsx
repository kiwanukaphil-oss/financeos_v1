// FILE: packages/frontend/src/components/payroll/components/PayrollReports.tsx
import React, { useState } from "react";
import { BarChart3, TrendingUp, Download, Calendar } from "lucide-react";

const PayrollReports = () => {
  const [selectedPeriod, setSelectedPeriod] = useState<string>("");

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

  return (
    <div className="space-y-6">
      {/* Period Selector */}
      <div className="bg-white rounded-lg shadow p-4">
        <div className="flex items-center justify-between">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Report Period</label>
            <select
              value={selectedPeriod}
              onChange={(e) => setSelectedPeriod(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">Select Period</option>
              {getPeriodOptions().map((period) => (
                <option key={period} value={period}>
                  {period}
                </option>
              ))}
            </select>
          </div>
          <button className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors">
            <Download className="h-4 w-4 mr-2" />
            Export Report
          </button>
        </div>
      </div>

      {/* Coming Soon Notice */}
      <div className="bg-gray-50 rounded-lg border border-gray-200 p-12 text-center">
        <BarChart3 className="h-16 w-16 text-gray-400 mx-auto mb-4" />
        <h3 className="text-lg font-semibold text-gray-900 mb-2">Payroll Reports</h3>
        <p className="text-sm text-gray-600">
          Comprehensive payroll analytics and reporting features coming soon
        </p>
        <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4 max-w-2xl mx-auto">
          <div className="bg-white rounded-lg p-4 border border-gray-200">
            <TrendingUp className="h-8 w-8 text-blue-600 mx-auto mb-2" />
            <p className="text-sm font-medium text-gray-900">Payroll Trends</p>
            <p className="text-xs text-gray-500 mt-1">Track changes over time</p>
          </div>
          <div className="bg-white rounded-lg p-4 border border-gray-200">
            <Calendar className="h-8 w-8 text-blue-600 mx-auto mb-2" />
            <p className="text-sm font-medium text-gray-900">Period Comparisons</p>
            <p className="text-xs text-gray-500 mt-1">Month-over-month analysis</p>
          </div>
          <div className="bg-white rounded-lg p-4 border border-gray-200">
            <BarChart3 className="h-8 w-8 text-blue-600 mx-auto mb-2" />
            <p className="text-sm font-medium text-gray-900">Department Analysis</p>
            <p className="text-xs text-gray-500 mt-1">Cost center breakdowns</p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PayrollReports;
