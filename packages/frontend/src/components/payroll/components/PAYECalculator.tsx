// FILE: packages/frontend/src/components/payroll/components/PAYECalculator.tsx
import React, { useState } from "react";
import { Calculator, TrendingUp, DollarSign, Info } from "lucide-react";

interface PAYEResult {
  grossSalary: number;
  nssfDeduction: number;
  chargeableIncome: number;
  taxAmount: number;
  netIncome: number;
  taxBracket: string;
  taxRate: number;
  breakdown: {
    bracketMin: number;
    bracketMax: number | null;
    baseAmount: number;
    excessAmount: number;
    taxOnExcess: number;
  };
}

const PAYECalculator = () => {
  const [grossSalary, setGrossSalary] = useState<string>("");
  const [includeNSSF, setIncludeNSSF] = useState<boolean>(true);
  const [result, setResult] = useState<PAYEResult | null>(null);
  const [loading, setLoading] = useState(false);

  const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3001";

  const calculatePAYE = async () => {
    if (!grossSalary || Number(grossSalary) <= 0) {
      alert("Please enter a valid gross salary");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/payroll/calculate-paye`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          grossSalary: Number(grossSalary),
          includeNSSF,
        }),
      });

      const data = await response.json();

      if (data.success) {
        setResult(data.calculation);
      } else {
        alert(data.error || "Calculation failed");
      }
    } catch (error) {
      console.error("Failed to calculate PAYE:", error);
      alert("Calculation failed");
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (amount: number) => {
    return `UGX ${amount.toLocaleString()}`;
  };

  const taxBrackets = [
    { range: "0 - 235,000", rate: "0%", calculation: "No tax" },
    { range: "235,001 - 335,000", rate: "10%", calculation: "10% of amount above 235,000" },
    {
      range: "335,001 - 410,000",
      rate: "20%",
      calculation: "10,000 + 20% of amount above 335,000",
    },
    {
      range: "410,001 - 10,000,000",
      rate: "30%",
      calculation: "25,000 + 30% of amount above 410,000",
    },
    {
      range: "Above 10,000,000",
      rate: "40%",
      calculation: "2,902,000 + 40% of amount above 10,000,000",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Tax Brackets Reference */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-6">
        <div className="flex items-start space-x-3">
          <Info className="h-5 w-5 text-blue-600 mt-0.5 flex-shrink-0" />
          <div className="flex-1">
            <h3 className="text-sm font-semibold text-blue-900 mb-3">
              Uganda PAYE Tax Brackets (2025)
            </h3>
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b border-blue-300">
                    <th className="text-left py-2 text-blue-900">Income Range (UGX/month)</th>
                    <th className="text-left py-2 text-blue-900">Rate</th>
                    <th className="text-left py-2 text-blue-900">Tax Calculation</th>
                  </tr>
                </thead>
                <tbody>
                  {taxBrackets.map((bracket, index) => (
                    <tr key={index} className="border-b border-blue-200">
                      <td className="py-2 text-blue-800 font-mono">{bracket.range}</td>
                      <td className="py-2 text-blue-800 font-semibold">{bracket.rate}</td>
                      <td className="py-2 text-blue-700">{bracket.calculation}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-3 pt-3 border-t border-blue-200 text-xs text-blue-800">
              <p>
                <strong>NSSF:</strong> 5% of gross salary (deducted after PAYE calculation)
              </p>
              <p className="mt-1">
                <strong>Chargeable Income:</strong> Full gross salary (no deductions)
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Calculator Form */}
      <div className="bg-white rounded-lg shadow p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">PAYE Calculator</h3>
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Gross Monthly Salary (UGX)
            </label>
            <div className="relative">
              <DollarSign className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-gray-400" />
              <input
                type="number"
                value={grossSalary}
                onChange={(e) => setGrossSalary(e.target.value)}
                placeholder="e.g., 1000000"
                className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-lg"
              />
            </div>
          </div>

          <div className="flex items-center">
            <input
              type="checkbox"
              id="includeNSSF"
              checked={includeNSSF}
              onChange={(e) => setIncludeNSSF(e.target.checked)}
              className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
            />
            <label htmlFor="includeNSSF" className="ml-2 block text-sm text-gray-700">
              Include NSSF deduction (5%) in net pay calculation
            </label>
          </div>

          <button
            onClick={calculatePAYE}
            disabled={loading}
            className="w-full flex items-center justify-center px-4 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:bg-gray-400 disabled:cursor-not-allowed"
          >
            <Calculator className="h-5 w-5 mr-2" />
            {loading ? "Calculating..." : "Calculate PAYE"}
          </button>
        </div>
      </div>

      {/* Results */}
      {result && (
        <>
          {/* Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-green-50 rounded-lg p-4 border border-green-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-green-600 font-medium">Gross Salary</p>
                  <p className="text-2xl font-bold text-green-900 mt-1">
                    {formatCurrency(result.grossSalary)}
                  </p>
                </div>
                <TrendingUp className="h-8 w-8 text-green-600" />
              </div>
            </div>

            <div className="bg-red-50 rounded-lg p-4 border border-red-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-red-600 font-medium">PAYE Tax</p>
                  <p className="text-2xl font-bold text-red-900 mt-1">
                    {formatCurrency(result.taxAmount)}
                  </p>
                  <p className="text-xs text-red-700 mt-1">
                    Effective: {((result.taxAmount / result.grossSalary) * 100).toFixed(1)}%
                  </p>
                </div>
              </div>
            </div>

            <div className="bg-orange-50 rounded-lg p-4 border border-orange-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-orange-600 font-medium">NSSF</p>
                  <p className="text-2xl font-bold text-orange-900 mt-1">
                    {formatCurrency(result.nssfDeduction)}
                  </p>
                  <p className="text-xs text-orange-700 mt-1">5% of gross</p>
                </div>
              </div>
            </div>

            <div className="bg-blue-50 rounded-lg p-4 border border-blue-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-blue-600 font-medium">Net Pay</p>
                  <p className="text-2xl font-bold text-blue-900 mt-1">
                    {formatCurrency(result.netIncome)}
                  </p>
                  <p className="text-xs text-blue-700 mt-1">
                    Take-home: {((result.netIncome / result.grossSalary) * 100).toFixed(1)}%
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Detailed Breakdown */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Tax Calculation Details */}
            <div className="bg-white rounded-lg shadow p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">
                PAYE Calculation Breakdown
              </h3>
              <div className="space-y-3">
                <div className="flex justify-between pb-2 border-b border-gray-200">
                  <span className="text-sm text-gray-600">Chargeable Income</span>
                  <span className="text-sm font-medium text-gray-900">
                    {formatCurrency(result.chargeableIncome)}
                  </span>
                </div>
                <div className="flex justify-between pb-2 border-b border-gray-200">
                  <span className="text-sm text-gray-600">Tax Bracket</span>
                  <span className="text-sm font-medium text-gray-900">{result.taxBracket}</span>
                </div>
                <div className="flex justify-between pb-2 border-b border-gray-200">
                  <span className="text-sm text-gray-600">Marginal Tax Rate</span>
                  <span className="text-sm font-medium text-gray-900">
                    {(result.taxRate * 100).toFixed(0)}%
                  </span>
                </div>
                <div className="flex justify-between pb-2 border-b border-gray-200">
                  <span className="text-sm text-gray-600">Base Tax Amount</span>
                  <span className="text-sm font-medium text-gray-900">
                    {formatCurrency(result.breakdown.baseAmount)}
                  </span>
                </div>
                <div className="flex justify-between pb-2 border-b border-gray-200">
                  <span className="text-sm text-gray-600">
                    Excess Amount (above {formatCurrency(result.breakdown.bracketMin - 1)})
                  </span>
                  <span className="text-sm font-medium text-gray-900">
                    {formatCurrency(result.breakdown.excessAmount)}
                  </span>
                </div>
                <div className="flex justify-between pb-2 border-b border-gray-200">
                  <span className="text-sm text-gray-600">
                    Tax on Excess ({(result.taxRate * 100).toFixed(0)}%)
                  </span>
                  <span className="text-sm font-medium text-gray-900">
                    {formatCurrency(result.breakdown.taxOnExcess)}
                  </span>
                </div>
                <div className="flex justify-between pt-2">
                  <span className="text-sm font-semibold text-gray-700">Total PAYE Tax</span>
                  <span className="text-lg font-bold text-red-600">
                    {formatCurrency(result.taxAmount)}
                  </span>
                </div>
              </div>
            </div>

            {/* Net Pay Calculation */}
            <div className="bg-white rounded-lg shadow p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Net Pay Calculation</h3>
              <div className="space-y-3">
                <div className="flex justify-between pb-2 border-b border-gray-200">
                  <span className="text-sm font-semibold text-gray-700">Gross Salary</span>
                  <span className="text-sm font-semibold text-green-600">
                    {formatCurrency(result.grossSalary)}
                  </span>
                </div>
                <div className="flex justify-between pb-2 border-b border-gray-200">
                  <span className="text-sm text-gray-600">Less: PAYE Tax</span>
                  <span className="text-sm text-red-600">
                    -{formatCurrency(result.taxAmount)}
                  </span>
                </div>
                <div className="flex justify-between pb-2 border-b border-gray-200">
                  <span className="text-sm text-gray-600">Less: NSSF (5%)</span>
                  <span className="text-sm text-red-600">
                    -{formatCurrency(result.nssfDeduction)}
                  </span>
                </div>
                <div className="flex justify-between pt-2">
                  <span className="text-sm font-semibold text-gray-700">Net Pay (Take-home)</span>
                  <span className="text-lg font-bold text-blue-600">
                    {formatCurrency(result.netIncome)}
                  </span>
                </div>
              </div>

              <div className="mt-6 pt-6 border-t border-gray-200">
                <h4 className="text-sm font-semibold text-gray-700 mb-3">Deduction Summary</h4>
                <div className="space-y-2">
                  <div className="flex justify-between text-xs">
                    <span className="text-gray-600">Total Deductions</span>
                    <span className="font-medium text-gray-900">
                      {formatCurrency(result.taxAmount + result.nssfDeduction)}
                    </span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-gray-600">Deduction Rate</span>
                    <span className="font-medium text-gray-900">
                      {(
                        ((result.taxAmount + result.nssfDeduction) / result.grossSalary) *
                        100
                      ).toFixed(1)}
                      %
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default PAYECalculator;
