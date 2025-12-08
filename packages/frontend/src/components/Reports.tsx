// FILE: packages/frontend/src/components/Reports.tsx
import React, { useState, useEffect } from "react";
import {
  FileText,
  BarChart3,
  Download,
  Calendar,
  Building2,
  DollarSign,
  TrendingUp,
  Eye,
  Filter,
} from "lucide-react";
import { API_URL, getAuthHeaders } from "../services/api";

const API_BASE = `${API_URL}/api`;

interface Company {
  id: string;
  name: string;
  functionalCurrency: string;
}

interface ConsolidationGroup {
  id: string;
  groupName: string;
  consolidationCurrency: string;
}

const Reports = () => {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [consolidationGroups, setConsolidationGroups] = useState<
    ConsolidationGroup[]
  >([]);
  const [selectedCompany, setSelectedCompany] = useState("");
  const [selectedGroup, setSelectedGroup] = useState("");
  const [selectedPeriod, setSelectedPeriod] = useState("2024-08");
  const [reportType, setReportType] = useState("consolidation");
  const [loading, setLoading] = useState(false);
  const [reportData, setReportData] = useState<any>(null);

  useEffect(() => {
    fetchInitialData();
  }, []);

  const fetchInitialData = async () => {
    try {
      const headers = getAuthHeaders();
      const [companiesRes, groupsRes] = await Promise.all([
        fetch(`${API_BASE}/companies`, { headers }),
        fetch(`${API_BASE}/companies/consolidation-groups`, { headers }),
      ]);

      const companiesData = await companiesRes.json();
      const groupsData = await groupsRes.json();

      setCompanies(companiesData.companies || []);
      setConsolidationGroups(groupsData.consolidationGroups || []);

      if (groupsData.consolidationGroups?.length > 0) {
        setSelectedGroup(groupsData.consolidationGroups[0].id);
      }
    } catch (error) {
      console.error("Error fetching data:", error);
    }
  };

  const generateReport = async () => {
    if (!selectedGroup && reportType === "consolidation") {
      alert("Please select a consolidation group");
      return;
    }

    if (!selectedCompany && reportType === "company") {
      alert("Please select a company");
      return;
    }

    setLoading(true);
    try {
      let endpoint = "";
      let body = {};

      if (reportType === "consolidation") {
        endpoint = `${API_BASE}/companies/consolidation-groups/${selectedGroup}/consolidate`;
        body = { period: selectedPeriod };
      } else if (reportType === "company") {
        endpoint = `${API_BASE}/upload/report/function-pl/${selectedCompany}/${selectedPeriod}`;
      }

      const response = await fetch(endpoint, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify(body),
      });

      if (response.ok) {
        const data = await response.json();
        setReportData(data);
      }
    } catch (error) {
      console.error("Error generating report:", error);
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (amount: number, currency = "USD") => {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);
  };

  const reportTypes = [
    {
      id: "consolidation",
      name: "Consolidation Report",
      description: "Multi-company consolidated financials",
      icon: BarChart3,
    },
    {
      id: "company",
      name: "Company P&L",
      description: "Individual company profit & loss",
      icon: Building2,
    },
    {
      id: "balance-sheet",
      name: "Balance Sheet",
      description: "Assets, liabilities, and equity",
      icon: FileText,
    },
  ];

  const periods = [
    "2024-08",
    "2024-07",
    "2024-06",
    "2024-05",
    "2024-04",
    "2024-03",
  ];

  return (
    <div className="p-6">
      {/* Header */}
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-gray-900">Financial Reports</h2>
        <p className="text-gray-600 mt-1">
          Generate comprehensive financial statements and analysis
        </p>
      </div>

      {/* Report Configuration */}
      <div className="bg-white rounded-lg shadow border border-gray-200 p-6 mb-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">
          Report Configuration
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          {/* Report Type */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Report Type
            </label>
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {reportTypes.map((type) => (
                <option key={type.id} value={type.id}>
                  {type.name}
                </option>
              ))}
            </select>
          </div>

          {/* Period */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Period
            </label>
            <select
              value={selectedPeriod}
              onChange={(e) => setSelectedPeriod(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {periods.map((period) => (
                <option key={period} value={period}>
                  {period}
                </option>
              ))}
            </select>
          </div>

          {/* Consolidation Group (if consolidation report) */}
          {reportType === "consolidation" && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Consolidation Group
              </label>
              <select
                value={selectedGroup}
                onChange={(e) => setSelectedGroup(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {consolidationGroups.map((group) => (
                  <option key={group.id} value={group.id}>
                    {group.groupName} ({group.consolidationCurrency})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Company (if company report) */}
          {reportType === "company" && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Company
              </label>
              <select
                value={selectedCompany}
                onChange={(e) => setSelectedCompany(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Select company...</option>
                {companies.map((company) => (
                  <option key={company.id} value={company.id}>
                    {company.name} ({company.functionalCurrency})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Generate Button */}
        <button
          onClick={generateReport}
          disabled={loading}
          className="flex items-center px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {loading ? (
            <>
              <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
              Generating Report...
            </>
          ) : (
            <>
              <BarChart3 className="h-4 w-4 mr-2" />
              Generate Report
            </>
          )}
        </button>
      </div>

      {/* Report Results */}
      {reportData && (
        <div className="space-y-6">
          {/* Report Header */}
          <div className="bg-white rounded-lg shadow border border-gray-200 p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-xl font-bold text-gray-900">
                  {reportType === "consolidation"
                    ? "Consolidated Financial Statement"
                    : "Company Financial Report"}
                </h3>
                <p className="text-gray-600">
                  Period: {selectedPeriod} | Generated:{" "}
                  {new Date().toLocaleDateString()}
                </p>
              </div>
              <div className="flex space-x-2">
                <button className="flex items-center px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700">
                  <Download className="h-4 w-4 mr-2" />
                  Export PDF
                </button>
                <button className="flex items-center px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700">
                  <Download className="h-4 w-4 mr-2" />
                  Export Excel
                </button>
              </div>
            </div>
          </div>

          {/* Consolidation Report */}
          {reportType === "consolidation" && reportData.consolidation && (
            <div className="space-y-6">
              {/* Financial Summary */}
              <div className="bg-white rounded-lg shadow border border-gray-200 p-6">
                <h4 className="text-lg font-semibold text-gray-900 mb-4">
                  Consolidated Financial Summary
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div className="bg-blue-50 rounded-lg p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-blue-600">
                          Total Revenue
                        </p>
                        <p className="text-2xl font-bold text-blue-900">
                          {formatCurrency(
                            reportData.consolidation.consolidatedFinancials
                              .totalRevenue
                          )}
                        </p>
                      </div>
                      <TrendingUp className="h-8 w-8 text-blue-600" />
                    </div>
                  </div>

                  <div className="bg-red-50 rounded-lg p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-red-600">
                          Total Expenses
                        </p>
                        <p className="text-2xl font-bold text-red-900">
                          {formatCurrency(
                            reportData.consolidation.consolidatedFinancials
                              .totalExpenses
                          )}
                        </p>
                      </div>
                      <TrendingUp className="h-8 w-8 text-red-600" />
                    </div>
                  </div>

                  <div className="bg-green-50 rounded-lg p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-green-600">
                          Net Income
                        </p>
                        <p className="text-2xl font-bold text-green-900">
                          {formatCurrency(
                            reportData.consolidation.consolidatedFinancials
                              .netIncome
                          )}
                        </p>
                      </div>
                      <DollarSign className="h-8 w-8 text-green-600" />
                    </div>
                  </div>

                  <div className="bg-purple-50 rounded-lg p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-purple-600">
                          Total Assets
                        </p>
                        <p className="text-2xl font-bold text-purple-900">
                          {formatCurrency(
                            reportData.consolidation.consolidatedFinancials
                              .totalAssets
                          )}
                        </p>
                      </div>
                      <Building2 className="h-8 w-8 text-purple-600" />
                    </div>
                  </div>
                </div>
              </div>

              {/* Company Breakdown */}
              <div className="bg-white rounded-lg shadow border border-gray-200">
                <div className="px-6 py-4 border-b border-gray-200">
                  <h4 className="text-lg font-semibold text-gray-900">
                    Company Breakdown
                  </h4>
                </div>
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Company
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Currency
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Exchange Rate
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Revenue (USD)
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Net Income (USD)
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {reportData.consolidation.companyBreakdown.map(
                        (company: any) => (
                          <tr
                            key={company.companyId}
                            className="hover:bg-gray-50"
                          >
                            <td className="px-6 py-4 whitespace-nowrap">
                              <div className="flex items-center">
                                <Building2 className="h-5 w-5 text-gray-400 mr-3" />
                                <div>
                                  <div className="text-sm font-medium text-gray-900">
                                    {company.companyName}
                                  </div>
                                  <div className="text-sm text-gray-500">
                                    {company.ownershipPercentage}% ownership
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                              {company.functionalCurrency}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                              {company.exchangeRate.toFixed(4)}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                              {formatCurrency(company.financials.revenue)}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                              {formatCurrency(company.financials.netIncome)}
                            </td>
                          </tr>
                        )
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Processing Summary */}
              <div className="bg-white rounded-lg shadow border border-gray-200 p-6">
                <h4 className="text-lg font-semibold text-gray-900 mb-4">
                  Processing Summary
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="text-center">
                    <p className="text-2xl font-bold text-blue-600">
                      {reportData.consolidation.summary.companiesConsolidated}
                    </p>
                    <p className="text-sm text-gray-600">
                      Companies Consolidated
                    </p>
                  </div>
                  <div className="text-center">
                    <p className="text-2xl font-bold text-green-600">
                      {reportData.consolidation.summary.processingTime}ms
                    </p>
                    <p className="text-sm text-gray-600">Processing Time</p>
                  </div>
                  <div className="text-center">
                    <p className="text-2xl font-bold text-purple-600">
                      {reportData.consolidation.summary.consolidationCurrency}
                    </p>
                    <p className="text-sm text-gray-600">Base Currency</p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Company Report */}
          {reportType === "company" && reportData.report && (
            <div className="space-y-6">
              {/* Profit & Loss Summary */}
              <div className="bg-white rounded-lg shadow border border-gray-200 p-6">
                <h4 className="text-lg font-semibold text-gray-900 mb-4">
                  Profit & Loss Summary
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-4">
                    <div className="flex justify-between items-center py-2 border-b border-gray-200">
                      <span className="text-gray-600">Total Revenue</span>
                      <span className="font-semibold text-green-600">
                        {formatCurrency(reportData.report.totalRevenue)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center py-2 border-b border-gray-200">
                      <span className="text-gray-600">Total Expenses</span>
                      <span className="font-semibold text-red-600">
                        {formatCurrency(reportData.report.totalExpenses)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center py-2 border-b border-gray-200 font-bold text-lg">
                      <span className="text-gray-900">Net Income</span>
                      <span className="text-blue-600">
                        {formatCurrency(reportData.report.netIncome)}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div className="flex justify-between items-center py-2 border-b border-gray-200">
                      <span className="text-gray-600">Gross Margin</span>
                      <span className="font-semibold">
                        {reportData.report.grossMargin?.toFixed(1)}%
                      </span>
                    </div>
                    <div className="flex justify-between items-center py-2 border-b border-gray-200">
                      <span className="text-gray-600">Operating Margin</span>
                      <span className="font-semibold">
                        {reportData.report.operatingMargin?.toFixed(1)}%
                      </span>
                    </div>
                    <div className="flex justify-between items-center py-2 border-b border-gray-200">
                      <span className="text-gray-600">Net Margin</span>
                      <span className="font-semibold">
                        {reportData.report.netMargin?.toFixed(1)}%
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Functional Breakdown */}
              {reportData.report.functionalBreakdown && (
                <div className="bg-white rounded-lg shadow border border-gray-200 p-6">
                  <h4 className="text-lg font-semibold text-gray-900 mb-4">
                    Functional Expense Breakdown
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="bg-blue-50 rounded-lg p-4">
                      <h5 className="text-sm font-medium text-blue-600 mb-2">
                        Research & Development
                      </h5>
                      <p className="text-xl font-bold text-blue-900">
                        {formatCurrency(
                          reportData.report.functionalBreakdown
                            .researchDevelopment?.amount || 0
                        )}
                      </p>
                      <p className="text-sm text-blue-600">
                        {reportData.report.functionalBreakdown.researchDevelopment?.percentage?.toFixed(
                          1
                        )}
                        %
                      </p>
                    </div>

                    <div className="bg-green-50 rounded-lg p-4">
                      <h5 className="text-sm font-medium text-green-600 mb-2">
                        Sales & Marketing
                      </h5>
                      <p className="text-xl font-bold text-green-900">
                        {formatCurrency(
                          reportData.report.functionalBreakdown
                            .salesAndMarketing?.amount || 0
                        )}
                      </p>
                      <p className="text-sm text-green-600">
                        {reportData.report.functionalBreakdown.salesAndMarketing?.percentage?.toFixed(
                          1
                        )}
                        %
                      </p>
                    </div>

                    <div className="bg-yellow-50 rounded-lg p-4">
                      <h5 className="text-sm font-medium text-yellow-600 mb-2">
                        General & Administrative
                      </h5>
                      <p className="text-xl font-bold text-yellow-900">
                        {formatCurrency(
                          reportData.report.functionalBreakdown
                            .generalAndAdministrative?.amount || 0
                        )}
                      </p>
                      <p className="text-sm text-yellow-600">
                        {reportData.report.functionalBreakdown.generalAndAdministrative?.percentage?.toFixed(
                          1
                        )}
                        %
                      </p>
                    </div>

                    <div className="bg-red-50 rounded-lg p-4">
                      <h5 className="text-sm font-medium text-red-600 mb-2">
                        Cost of Goods Sold
                      </h5>
                      <p className="text-xl font-bold text-red-900">
                        {formatCurrency(
                          reportData.report.functionalBreakdown.costOfGoodsSold
                            ?.amount || 0
                        )}
                      </p>
                      <p className="text-sm text-red-600">
                        {reportData.report.functionalBreakdown.costOfGoodsSold?.percentage?.toFixed(
                          1
                        )}
                        %
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Quick Reports */}
      <div className="bg-white rounded-lg shadow border border-gray-200 p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">
          Quick Reports
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {reportTypes.map((type) => {
            const Icon = type.icon;
            return (
              <div
                key={type.id}
                className="border border-gray-200 rounded-lg p-4 hover:bg-gray-50 cursor-pointer"
              >
                <div className="flex items-center mb-3">
                  <Icon className="h-6 w-6 text-blue-600 mr-3" />
                  <h4 className="font-medium text-gray-900">{type.name}</h4>
                </div>
                <p className="text-sm text-gray-600 mb-4">{type.description}</p>
                <button
                  onClick={() => {
                    setReportType(type.id);
                    generateReport();
                  }}
                  className="flex items-center text-sm text-blue-600 hover:text-blue-800"
                >
                  <Eye className="h-4 w-4 mr-1" />
                  Generate
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default Reports;
