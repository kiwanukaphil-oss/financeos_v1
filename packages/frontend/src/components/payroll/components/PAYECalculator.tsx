// FILE: packages/frontend/src/components/payroll/components/PAYECalculator.tsx
import React, { useState, useEffect } from "react";
import { Calculator, TrendingUp, Info, AlertCircle } from "lucide-react";
import { useToast } from "../../ui/toast";
import { API_URL, getAuthHeaders } from "../../../services/api";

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

interface TaxConfiguration {
  id: string;
  jurisdiction: string;
  jurisdictionName: string;
  currency: string;
  brackets: Array<{
    min: number;
    max: number | null;
    rate: number;
    baseAmount: number;
  }>;
}

interface PAYECalculatorProps {
  selectedCompanyId: string;
}

const PAYECalculator: React.FC<PAYECalculatorProps> = ({ selectedCompanyId }) => {
  const { addToast } = useToast();
  const [grossSalary, setGrossSalary] = useState<string>("");
  const [includeNSSF, setIncludeNSSF] = useState<boolean>(true);
  const [result, setResult] = useState<PAYEResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [taxConfig, setTaxConfig] = useState<TaxConfiguration | null>(null);
  const [loadingConfig, setLoadingConfig] = useState(false);
  const [jurisdiction, setJurisdiction] = useState<string>("");

  // Load company details and tax configuration
  useEffect(() => {
    const loadTaxConfiguration = async () => {
      if (!selectedCompanyId) return;

      setLoadingConfig(true);
      try {
        // Get company details to find jurisdiction
        const companyResponse = await fetch(`${API_URL}/api/companies/${selectedCompanyId}`, {
          headers: getAuthHeaders()
        });
        const companyData = await companyResponse.json();

        if (companyData.success && companyData.company) {
          const companyJurisdiction = companyData.company.countryCode;
          setJurisdiction(companyJurisdiction);

          // Get active PAYE tax configuration for this jurisdiction
          // Note: PAYE configurations are stored as taxType="income_tax"
          const configResponse = await fetch(
            `${API_URL}/api/admin/tax-configurations?jurisdiction=${companyJurisdiction}&taxType=income_tax&isActive=true`,
            { headers: getAuthHeaders() }
          );
          const configData = await configResponse.json();

          if (configData.success && configData.data.length > 0) {
            const config = configData.data[0];
            // Map taxBrackets to our expected format
            const brackets = (config.taxBrackets || []).map((bracket: any) => ({
              min: bracket.min,
              max: bracket.max,
              rate: bracket.rate,
              baseAmount: bracket.baseAmount,
            }));

            setTaxConfig({
              id: config.id,
              jurisdiction: config.jurisdiction,
              jurisdictionName: config.configName || companyJurisdiction,
              currency: companyData.company.defaultPayrollCurrency || companyData.company.functionalCurrency || "USD",
              brackets: brackets,
            });
          } else {
            setTaxConfig(null);
          }
        }
      } catch (error) {
        console.error("Failed to load tax configuration:", error);
      } finally {
        setLoadingConfig(false);
      }
    };

    loadTaxConfiguration();
  }, [selectedCompanyId, API_URL]);

  const calculatePAYE = async () => {
    if (!grossSalary || Number(grossSalary) <= 0) {
      addToast({
        type: "warning",
        title: "Invalid Input",
        description: "Please enter a valid gross salary",
      });
      return;
    }

    if (!jurisdiction) {
      addToast({
        type: "error",
        title: "Configuration Error",
        description: "Jurisdiction not found for this company",
      });
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/payroll/calculate-paye`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          grossSalary: Number(grossSalary),
          includeNSSF,
          jurisdiction,
        }),
      });

      const data = await response.json();

      if (data.success) {
        setResult(data.calculation);
      } else {
        addToast({
          type: "error",
          title: "Calculation Failed",
          description: data.error || "Failed to calculate PAYE",
        });
      }
    } catch (error) {
      console.error("Failed to calculate PAYE:", error);
      addToast({
        type: "error",
        title: "Calculation Failed",
        description: "An unexpected error occurred",
      });
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (amount: number) => {
    const currency = taxConfig?.currency || "USD";
    return `${currency} ${amount.toLocaleString()}`;
  };

  const formatBracket = (bracket: { min: number; max: number | null; rate: number; baseAmount: number }, index: number) => {
    const currency = taxConfig?.currency || "USD";
    const min = bracket.min.toLocaleString();
    const max = bracket.max ? bracket.max.toLocaleString() : "∞";
    const range = bracket.max ? `${min} - ${max}` : `Above ${min}`;
    const ratePercent = `${(bracket.rate * 100).toFixed(0)}%`;

    let calculation = "";
    if (bracket.rate === 0) {
      calculation = "No tax";
    } else if (bracket.baseAmount === 0) {
      calculation = `${ratePercent} of amount above ${min}`;
    } else {
      calculation = `${bracket.baseAmount.toLocaleString()} + ${ratePercent} of amount above ${min}`;
    }

    return { range, rate: ratePercent, calculation };
  };

  const handleSalaryChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value.replace(/,/g, ''); // Remove existing commas

    // Only allow numbers
    if (value === '' || /^\d+$/.test(value)) {
      setGrossSalary(value);
    }
  };

  const formatSalaryDisplay = (value: string) => {
    if (!value) return '';
    return Number(value).toLocaleString();
  };

  return (
    <div className="space-y-6">
      {/* Loading State */}
      {loadingConfig && (
        <div className="bg-gray-50 border border-gray-200 rounded-lg p-6 text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mb-3"></div>
          <p className="text-gray-600">Loading tax configuration...</p>
        </div>
      )}

      {/* No Tax Configuration Warning */}
      {!loadingConfig && !taxConfig && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-6">
          <div className="flex items-start space-x-3">
            <AlertCircle className="h-5 w-5 text-yellow-600 mt-0.5 flex-shrink-0" />
            <div>
              <h3 className="text-sm font-semibold text-yellow-900">No Tax Configuration Found</h3>
              <p className="text-sm text-yellow-800 mt-1">
                No active PAYE tax configuration found for {jurisdiction || "this jurisdiction"}. Please set up tax configuration in the Tax Management section.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Tax Brackets Reference */}
      {!loadingConfig && taxConfig && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-6">
          <div className="flex items-start space-x-3">
            <Info className="h-5 w-5 text-blue-600 mt-0.5 flex-shrink-0" />
            <div className="flex-1">
              <h3 className="text-sm font-semibold text-blue-900 mb-3">
                {taxConfig.jurisdictionName} PAYE Tax Brackets
              </h3>
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead>
                    <tr className="border-b border-blue-300">
                      <th className="text-left py-2 text-blue-900">Income Range ({taxConfig.currency}/month)</th>
                      <th className="text-left py-2 text-blue-900">Rate</th>
                      <th className="text-left py-2 text-blue-900">Tax Calculation</th>
                    </tr>
                  </thead>
                  <tbody>
                    {taxConfig.brackets.map((bracket, index) => {
                      const formatted = formatBracket(bracket, index);
                      return (
                        <tr key={index} className="border-b border-blue-200">
                          <td className="py-2 text-blue-800 font-mono">{formatted.range}</td>
                          <td className="py-2 text-blue-800 font-semibold">{formatted.rate}</td>
                          <td className="py-2 text-blue-700">{formatted.calculation}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="mt-3 pt-3 border-t border-blue-200 text-xs text-blue-800">
                <p>
                  <strong>Social Security:</strong> Deducted after PAYE calculation (rate varies by jurisdiction)
                </p>
                <p className="mt-1">
                  <strong>Chargeable Income:</strong> Full gross salary (no deductions)
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Calculator Form */}
      {!loadingConfig && taxConfig && (
        <div className="bg-white rounded-lg shadow p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">PAYE Calculator</h3>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Gross Monthly Salary ({taxConfig.currency})
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-500 font-medium">
                  {taxConfig.currency}
                </span>
                <input
                  type="text"
                  value={formatSalaryDisplay(grossSalary)}
                  onChange={handleSalaryChange}
                  placeholder="e.g., 1,000,000"
                  className="w-full pl-16 pr-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-lg"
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
                Include Social Security deduction in net pay calculation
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
      )}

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
