// FILE: packages/frontend/src/components/groups/components/ConsolidationResultsViewer.tsx
// Comprehensive Consolidation Results Display Component

import React, { useState, useEffect } from "react";
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  Building2,
  Users,
  ArrowRight,
  CheckCircle,
  AlertTriangle,
  XCircle,
  ChevronDown,
  ChevronRight,
  Download,
  X,
  Calendar,
  Globe,
  Repeat,
  BarChart3,
  PieChart,
  ArrowLeftRight,
  FileSpreadsheet,
  Scale,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  PieChart as RePieChart,
  Pie,
  Cell,
} from "recharts";
import { ConsolidationResult } from "../types/group.types";
import { ConsolidatedTBViewer } from "./ConsolidatedTBViewer";
import { StructuredPLViewer } from "./StructuredPLViewer";
import { StructuredBSViewer } from "./StructuredBSViewer";
import { API_URL, getAuthHeaders } from "../../../services/api";

interface ConsolidationResultsViewerProps {
  result: ConsolidationResult;
  onClose: () => void;
  currency: string;
}

export const ConsolidationResultsViewer: React.FC<
  ConsolidationResultsViewerProps
> = ({ result, onClose, currency }) => {
  const [expandedCompanies, setExpandedCompanies] = useState<Set<string>>(
    new Set()
  );
  const [activeTab, setActiveTab] = useState<
    "overview" | "companies" | "eliminations" | "currencies" | "trialbalance" | "pl" | "balancesheet"
  >("overview");
  const [tbData, setTbData] = useState<any>(null);
  const [tbLoading, setTbLoading] = useState(true);
  // Toggle between Period-Only (from consolidation engine) and YTD (from Trial Balance)
  const [viewMode, setViewMode] = useState<"period" | "ytd">("period");

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);
  };

  const formatPercentage = (value: number, total: number) => {
    if (total === 0) return "0.0";
    return ((value / total) * 100).toFixed(1);
  };

  const toggleCompanyExpansion = (companyId: string) => {
    const newExpanded = new Set(expandedCompanies);
    if (newExpanded.has(companyId)) {
      newExpanded.delete(companyId);
    } else {
      newExpanded.add(companyId);
    }
    setExpandedCompanies(newExpanded);
  };

  // Fetch Trial Balance data for accurate financials
  useEffect(() => {
    const fetchTBData = async () => {
      try {
        setTbLoading(true);
        const response = await fetch(
          `${API_URL}/api/companies/consolidation-groups/${result.groupId}/trial-balance?period=${result.period}`,
          { headers: getAuthHeaders() }
        );
        if (response.ok) {
          const data = await response.json();
          setTbData(data.trialBalance);
        }
      } catch (error) {
        console.error("Failed to fetch TB data:", error);
      } finally {
        setTbLoading(false);
      }
    };
    fetchTBData();
  }, [result.groupId, result.period]);

  // Calculate financials from Trial Balance (more accurate than old consolidation engine)
  const calculateFinancialsFromTB = () => {
    if (!tbData || !tbData.trialBalance) {
      return result.consolidatedFinancials || {};
    }

    const accounts = tbData.trialBalance;

    // Sum by account type
    const totalAssets = accounts
      .filter((a: any) => a.accountType === "Assets" && !a.isEliminated)
      .reduce((sum: number, a: any) => sum + Math.abs(a.netBalance), 0);

    const totalLiabilities = accounts
      .filter((a: any) => a.accountType === "Liabilities" && !a.isEliminated)
      .reduce((sum: number, a: any) => sum + Math.abs(a.netBalance), 0);

    const totalEquity = accounts
      .filter((a: any) => a.accountType === "Equity" && !a.isEliminated)
      .reduce((sum: number, a: any) => sum + Math.abs(a.netBalance), 0);

    // Revenue accounts have credit normal balance (negative netBalance means credit)
    const totalRevenue = accounts
      .filter((a: any) => a.accountType === "Revenue" && !a.isEliminated)
      .reduce((sum: number, a: any) => sum + a.creditBalance, 0);

    // Expense accounts have debit normal balance
    const totalExpenses = accounts
      .filter((a: any) => a.accountType === "Expenses" && !a.isEliminated)
      .reduce((sum: number, a: any) => sum + a.debitBalance, 0);

    const netIncome = totalRevenue - totalExpenses;

    return {
      totalAssets,
      totalLiabilities,
      totalEquity,
      totalRevenue,
      totalExpenses,
      netIncome,
    };
  };

  // Use period-only data from consolidation engine OR YTD from Trial Balance based on toggle
  const financials: any = viewMode === "period"
    ? (result.consolidatedFinancials || {})
    : (tbLoading ? (result.consolidatedFinancials || {}) : calculateFinancialsFromTB());

  // Use backend keys with sensible fallbacks
  const companies: any[] = (result as any).companyBreakdown || (result as any).participatingCompanies || [];

  // Get eliminations from TB data if available (more accurate)
  const eliminationsFromTB = tbData?.trialBalance
    ? tbData.trialBalance.filter((a: any) => a.isEliminated)
    : [];
  const eliminations: any[] = eliminationsFromTB.length > 0
    ? eliminationsFromTB
    : ((result as any).eliminationEntries || []);

  const translations: any[] = (result as any).exchangeRateUsed || (result as any).currencyTranslations || [];

  // Prepare chart data
  const companyRevenueData =
    companies.length > 0
      ? companies.map((company: any) => ({
          name: company.companyName || company,
          revenue: company.financials?.revenue || 0,
          netIncome: company.financials?.netIncome || 0,
        }))
      : [];

  const financialBreakdown = [
    { name: "Assets", value: financials.totalAssets || 0, color: "#3B82F6" },
    {
      name: "Liabilities",
      value: financials.totalLiabilities || 0,
      color: "#EF4444",
    },
    { name: "Equity", value: financials.totalEquity || 0, color: "#10B981" },
  ];

  const COLORS = ["#3B82F6", "#EF4444", "#10B981", "#F59E0B", "#8B5CF6"];

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg w-full max-w-7xl max-h-[95vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-200 bg-gradient-to-r from-blue-50 to-indigo-50">
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center">
                <CheckCircle className="h-6 w-6 text-green-600 mr-3" />
                <h2 className="text-2xl font-bold text-gray-900">
                  Consolidation Results
                </h2>
              </div>
              <div className="flex items-center mt-2 space-x-4 text-sm text-gray-600">
                <div className="flex items-center">
                  <Calendar className="h-4 w-4 mr-1" />
                  <span>Period: {result.period}</span>
                </div>
                <div className="flex items-center">
                  <Globe className="h-4 w-4 mr-1" />
                  <span>Currency: {currency}</span>
                </div>
                <div className="flex items-center">
                  <Users className="h-4 w-4 mr-1" />
                  <span>{companies.length} Companies</span>
                </div>
                <div className="flex items-center">
                  <ArrowLeftRight className="h-4 w-4 mr-1" />
                  <span>{eliminations.length} Eliminations</span>
                </div>
                {/* P&L View Mode Toggle */}
                <div className="flex items-center ml-4 pl-4 border-l border-gray-300">
                  <span className="text-xs text-gray-500 mr-2">P&L View:</span>
                  <div className="flex rounded-lg border border-gray-300 bg-white overflow-hidden">
                    <button
                      onClick={() => setViewMode("period")}
                      className={`px-3 py-1 text-xs font-medium transition-colors ${
                        viewMode === "period"
                          ? "bg-blue-600 text-white"
                          : "bg-white text-gray-600 hover:bg-gray-50"
                      }`}
                      title="Show Revenue/Expenses for the selected period only (e.g., June only for June 2025)"
                    >
                      Period Only
                    </button>
                    <button
                      onClick={() => setViewMode("ytd")}
                      className={`px-3 py-1 text-xs font-medium transition-colors ${
                        viewMode === "ytd"
                          ? "bg-blue-600 text-white"
                          : "bg-white text-gray-600 hover:bg-gray-50"
                      }`}
                      title="Show Revenue/Expenses Year-to-Date (e.g., Jan-Jun for June 2025)"
                    >
                      YTD
                    </button>
                  </div>
                </div>
              </div>
            </div>
            <div className="flex items-center space-x-2">
              <button
                onClick={() => {
                  /* TODO: Export functionality */
                }}
                className="px-3 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 flex items-center"
              >
                <Download className="h-4 w-4 mr-1" />
                Export
              </button>
              <button
                onClick={onClose}
                className="p-2 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="px-6 border-b border-gray-200 bg-gray-50">
          <div className="flex space-x-1">
            {[
              { key: "overview", label: "Overview", icon: BarChart3 },
              { key: "pl", label: "P&L Statement", icon: TrendingUp },
              { key: "balancesheet", label: "Balance Sheet", icon: Scale },
              { key: "trialbalance", label: "Trial Balance", icon: FileSpreadsheet },
              { key: "companies", label: "Company Breakdown", icon: Building2 },
              {
                key: "eliminations",
                label: "Eliminations",
                icon: ArrowLeftRight,
              },
              { key: "currencies", label: "FX Translations", icon: Globe },
            ].map((tab) => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key as any)}
                className={`flex items-center px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
                  activeTab === tab.key
                    ? "border-blue-600 text-blue-600"
                    : "border-transparent text-gray-600 hover:text-gray-900 hover:border-gray-300"
                }`}
              >
                <tab.icon className="h-4 w-4 mr-2" />
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {/* Overview Tab */}
          {activeTab === "overview" && (
            <div className="space-y-6">
              {/* Key Metrics */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <MetricCard
                  title="Total Assets"
                  value={formatCurrency(financials.totalAssets || 0)}
                  icon={Building2}
                  color="blue"
                />
                <MetricCard
                  title="Total Revenue"
                  value={formatCurrency(financials.totalRevenue || financials.revenue || 0)}
                  icon={TrendingUp}
                  color="green"
                />
                <MetricCard
                  title="Total Expenses"
                  value={formatCurrency(financials.totalExpenses || 0)}
                  icon={TrendingDown}
                  color="red"
                />
                <MetricCard
                  title="Net Income"
                  value={formatCurrency(financials.netIncome || 0)}
                  icon={DollarSign}
                  color="purple"
                  subtitle={`${formatPercentage(
                    financials.netIncome || 0,
                    financials.totalRevenue || financials.revenue || 1
                  )}% margin`}
                />
              </div>

              {/* Charts */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Balance Sheet Composition */}
                <div className="bg-white rounded-lg border border-gray-200 p-6">
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">
                    Balance Sheet Composition
                  </h3>
                  {financials.totalAssets ? (
                    <ResponsiveContainer width="100%" height={300}>
                      <RePieChart>
                        <Pie
                          data={financialBreakdown}
                          cx="50%"
                          cy="50%"
                          labelLine={false}
                          label={(entry) =>
                            `${entry.name}: ${formatCurrency(entry.value)}`
                          }
                          outerRadius={100}
                          fill="#8884d8"
                          dataKey="value"
                        >
                          {financialBreakdown.map((entry, index) => (
                            <Cell
                              key={`cell-${index}`}
                              fill={entry.color}
                            />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(value: any) => formatCurrency(value)}
                        />
                      </RePieChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-[300px] flex items-center justify-center text-gray-400">
                      No balance sheet data available
                    </div>
                  )}
                </div>

                {/* Company Revenue Breakdown */}
                <div className="bg-white rounded-lg border border-gray-200 p-6">
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">
                    Revenue by Company
                  </h3>
                  {companyRevenueData.length > 0 ? (
                    <ResponsiveContainer width="100%" height={300}>
                      <BarChart data={companyRevenueData}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="name" />
                        <YAxis />
                        <Tooltip
                          formatter={(value: any) => formatCurrency(value)}
                        />
                        <Legend />
                        <Bar dataKey="revenue" fill="#3B82F6" name="Revenue" />
                        <Bar
                          dataKey="netIncome"
                          fill="#10B981"
                          name="Net Income"
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-[300px] flex items-center justify-center text-gray-400">
                      No company data available
                    </div>
                  )}
                </div>
              </div>

              {/* Financial Summary Table */}
              <div className="bg-white rounded-lg border border-gray-200 p-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-semibold text-gray-900">
                    Financial Summary
                  </h3>
                  <span className={`px-3 py-1 text-xs font-medium rounded-full ${
                    viewMode === "period"
                      ? "bg-blue-100 text-blue-800"
                      : "bg-green-100 text-green-800"
                  }`}>
                    {viewMode === "period"
                      ? `Period Only: ${result.period}`
                      : `YTD through ${result.period}`}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Category
                        </th>
                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Amount ({currency})
                        </th>
                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                          % of Total
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      <tr>
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                          Total Assets
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-right text-gray-900">
                          {formatCurrency(financials.totalAssets || 0)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-right text-gray-500">
                          100.0%
                        </td>
                      </tr>
                      <tr>
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                          Total Liabilities
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-right text-gray-900">
                          {formatCurrency(financials.totalLiabilities || 0)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-right text-gray-500">
                          {formatPercentage(
                            financials.totalLiabilities || 0,
                            financials.totalAssets || 1
                          )}
                          %
                        </td>
                      </tr>
                      <tr>
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                          Total Equity
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-right text-gray-900">
                          {formatCurrency(financials.totalEquity || 0)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-right text-gray-500">
                          {formatPercentage(
                            financials.totalEquity || 0,
                            financials.totalAssets || 1
                          )}
                          %
                        </td>
                      </tr>
                      <tr className="bg-blue-50">
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-blue-900">
                          Total Revenue
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-right font-semibold text-blue-900">
                          {formatCurrency(financials.totalRevenue || financials.revenue || 0)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-right text-blue-700">
                          -
                        </td>
                      </tr>
                      <tr className="bg-red-50">
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-red-900">
                          Total Expenses
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-right font-semibold text-red-900">
                          {formatCurrency(financials.totalExpenses || 0)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-right text-red-700">
                          -
                        </td>
                      </tr>
                      <tr className="bg-green-50">
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-green-900">
                          Net Income
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-right font-semibold text-green-900">
                          {formatCurrency(financials.netIncome || 0)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-right text-green-700">
                          {formatPercentage(
                            financials.netIncome || 0,
                            financials.revenue || 1
                          )}
                          % margin
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Company Breakdown Tab */}
          {activeTab === "companies" && (
            <div className="space-y-4">
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <div className="flex items-start">
                  <Building2 className="h-5 w-5 text-blue-600 mt-0.5 mr-3 flex-shrink-0" />
                  <div>
                    <h4 className="text-sm font-medium text-blue-900 mb-1">
                      Company-Level Details
                    </h4>
                    <p className="text-sm text-blue-800">
                      Consolidated financial data from {companies.length} active
                      companies. Click on each company to view detailed
                      breakdown.
                    </p>
                  </div>
                </div>
              </div>

              {companies.length > 0 ? (
                companies.map((company: any, index: number) => (
                  <div
                    key={index}
                    className="bg-white rounded-lg border border-gray-200 overflow-hidden"
                  >
                    <div
                      className="p-4 cursor-pointer hover:bg-gray-50"
                      onClick={() =>
                        toggleCompanyExpansion(company.companyId || index)
                      }
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center flex-1">
                          {expandedCompanies.has(company.companyId || index) ? (
                            <ChevronDown className="h-5 w-5 text-gray-400 mr-2" />
                          ) : (
                            <ChevronRight className="h-5 w-5 text-gray-400 mr-2" />
                          )}
                          <Building2 className="h-5 w-5 text-blue-600 mr-3" />
                          <div className="flex-1">
                            <h4 className="text-sm font-semibold text-gray-900">
                              {company.companyName || `Company ${index + 1}`}
                            </h4>
                            <p className="text-xs text-gray-500">
                              {company.functionalCurrency || currency} •{" "}
                              {company.ownershipPercentage || 100}% ownership
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center space-x-6 text-sm">
                          <div className="text-right">
                            <p className="text-xs text-gray-500">Revenue</p>
                            <p className="font-medium text-gray-900">
                              {formatCurrency(
                                company.financials?.revenue || 0
                              )}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-xs text-gray-500">Net Income</p>
                            <p className="font-medium text-green-600">
                              {formatCurrency(
                                company.financials?.netIncome || 0
                              )}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>

                    {expandedCompanies.has(company.companyId || index) && (
                      <div className="border-t border-gray-200 bg-gray-50 p-4">
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <h5 className="text-xs font-medium text-gray-700 mb-2">
                              Balance Sheet
                            </h5>
                            <div className="space-y-1 text-sm">
                              <div className="flex justify-between">
                                <span className="text-gray-600">Assets:</span>
                                <span className="font-medium">
                                  {formatCurrency(
                                    company.financials?.assets || 0
                                  )}
                                </span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-gray-600">
                                  Liabilities:
                                </span>
                                <span className="font-medium">
                                  {formatCurrency(
                                    company.financials?.liabilities || 0
                                  )}
                                </span>
                              </div>
                              <div className="flex justify-between border-t pt-1">
                                <span className="text-gray-700 font-medium">
                                  Equity:
                                </span>
                                <span className="font-semibold text-green-600">
                                  {formatCurrency(
                                    company.financials?.equity || 0
                                  )}
                                </span>
                              </div>
                            </div>
                          </div>
                          <div>
                            <h5 className="text-xs font-medium text-gray-700 mb-2">
                              Income Statement
                            </h5>
                            <div className="space-y-1 text-sm">
                              <div className="flex justify-between">
                                <span className="text-gray-600">Revenue:</span>
                                <span className="font-medium">
                                  {formatCurrency(
                                    company.financials?.revenue || 0
                                  )}
                                </span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-gray-600">Expenses:</span>
                                <span className="font-medium">
                                  {formatCurrency(
                                    company.financials?.expenses || 0
                                  )}
                                </span>
                              </div>
                              <div className="flex justify-between border-t pt-1">
                                <span className="text-gray-700 font-medium">
                                  Net Income:
                                </span>
                                <span className="font-semibold text-green-600">
                                  {formatCurrency(
                                    company.financials?.netIncome || 0
                                  )}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                        {company.exchangeRate && company.exchangeRate !== 1 && (
                          <div className="mt-3 pt-3 border-t border-gray-200">
                            <div className="flex items-center text-xs text-gray-600">
                              <Repeat className="h-3 w-3 mr-1" />
                              <span>
                                Exchange Rate: {company.exchangeRate.toFixed(4)}{" "}
                                ({company.functionalCurrency} → {currency})
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))
              ) : (
                <div className="text-center py-12 text-gray-500">
                  <Building2 className="h-12 w-12 mx-auto mb-3 text-gray-300" />
                  <p className="text-sm">No company data available</p>
                </div>
              )}
            </div>
          )}

          {/* P&L Statement Tab */}
          {activeTab === "pl" && (
            <div className="p-6">
              {result.dimensionalPL ? (
                <StructuredPLViewer dimensionalPL={result.dimensionalPL} />
              ) : (
                <div className="text-center py-12 bg-white rounded-lg border border-gray-200">
                  <TrendingUp className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                  <p className="text-gray-600">
                    Dimensional P&L data not available for this consolidation
                  </p>
                  <p className="text-sm text-gray-500 mt-2">
                    Run consolidation again to generate P&L data
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Balance Sheet Tab */}
          {activeTab === "balancesheet" && (
            <div className="p-6">
              {result.dimensionalBS ? (
                <StructuredBSViewer dimensionalBS={result.dimensionalBS} />
              ) : (
                <div className="text-center py-12 bg-white rounded-lg border border-gray-200">
                  <Scale className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                  <p className="text-gray-600">
                    Dimensional Balance Sheet data not available for this consolidation
                  </p>
                  <p className="text-sm text-gray-500 mt-2">
                    Run consolidation again to generate Balance Sheet data
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Trial Balance Tab */}
          {activeTab === "trialbalance" && (
            <ConsolidatedTBViewer
              groupId={result.groupId}
              period={result.period}
              groupName={result.groupId}
            />
          )}

          {/* Eliminations Tab */}
          {activeTab === "eliminations" && (
            <div className="space-y-4">
              <div className="bg-orange-50 border border-orange-200 rounded-lg p-4">
                <div className="flex items-start">
                  <ArrowLeftRight className="h-5 w-5 text-orange-600 mt-0.5 mr-3 flex-shrink-0" />
                  <div>
                    <h4 className="text-sm font-medium text-orange-900 mb-1">
                      Inter-Company Eliminations
                    </h4>
                    <p className="text-sm text-orange-800">
                      {eliminations.length > 0
                        ? `${eliminations.length} elimination ${
                            eliminations.length === 1 ? "entry" : "entries"
                          } processed to remove inter-company transactions.`
                        : "No inter-company eliminations were necessary for this consolidation."}
                    </p>
                  </div>
                </div>
              </div>

              {eliminations.length > 0 ? (
                <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Account Code
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Account Name
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Account Type
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Reason
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {eliminations.map((elim: any, index: number) => (
                        <tr key={index} className="hover:bg-gray-50">
                          <td className="px-6 py-4 whitespace-nowrap text-sm font-mono text-gray-900">
                            {elim.accountCode || "-"}
                          </td>
                          <td className="px-6 py-4 text-sm text-gray-900">
                            {elim.accountName || elim.description || "-"}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm">
                            <span className="px-2 py-1 text-xs font-medium bg-blue-100 text-blue-800 rounded-full">
                              {elim.accountType || "N/A"}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-sm text-gray-600">
                            {elim.eliminationReason || elim.eliminationType || "Inter-company"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="text-center py-12 text-gray-500">
                  <ArrowLeftRight className="h-12 w-12 mx-auto mb-3 text-gray-300" />
                  <p className="text-sm">No elimination entries</p>
                  <p className="text-xs mt-1">
                    All companies are reporting independently
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Currency Translations Tab */}
          {activeTab === "currencies" && (
            <div className="space-y-4">
              <div className="bg-purple-50 border border-purple-200 rounded-lg p-4">
                <div className="flex items-start">
                  <Globe className="h-5 w-5 text-purple-600 mt-0.5 mr-3 flex-shrink-0" />
                  <div>
                    <h4 className="text-sm font-medium text-purple-900 mb-1">
                      Foreign Exchange Translations
                    </h4>
                    <p className="text-sm text-purple-800">
                      {translations.length > 0
                        ? `${translations.length} currency ${
                            translations.length === 1
                              ? "translation"
                              : "translations"
                          } applied to consolidate to ${currency}.`
                        : `All companies already report in ${currency}.`}
                    </p>
                  </div>
                </div>
              </div>

              {translations.length > 0 ? (
                <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          From
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          To
                        </th>
                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Exchange Rate
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Period
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Source
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {translations.map((trans: any, index: number) => (
                        <tr key={index} className="hover:bg-gray-50">
                          <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                            {trans.fromCurrency || "-"}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                            {trans.toCurrency || currency}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-right font-mono text-gray-900">
                            {trans.rate?.toFixed(6) || "1.000000"}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                            {trans.period || result.period}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm">
                            <span className="px-2 py-1 text-xs font-medium bg-purple-100 text-purple-800 rounded-full">
                              {trans.source || "System"}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="text-center py-12 text-gray-500">
                  <Globe className="h-12 w-12 mx-auto mb-3 text-gray-300" />
                  <p className="text-sm">No currency translations required</p>
                  <p className="text-xs mt-1">
                    All companies report in {currency}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Warnings and Errors */}
        {(result.warnings?.length > 0 || result.errors?.length > 0) && (
          <div className="border-t border-gray-200 px-6 py-4 bg-gray-50">
            {result.errors?.length > 0 && (
              <div className="mb-3">
                <div className="flex items-start">
                  <XCircle className="h-5 w-5 text-red-600 mt-0.5 mr-2 flex-shrink-0" />
                  <div>
                    <h4 className="text-sm font-medium text-red-900 mb-1">
                      Errors ({result.errors.length})
                    </h4>
                    <ul className="text-sm text-red-800 space-y-1">
                      {result.errors.map((error, index) => (
                        <li key={index}>• {error}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}
            {result.warnings?.length > 0 && (
              <div>
                <div className="flex items-start">
                  <AlertTriangle className="h-5 w-5 text-yellow-600 mt-0.5 mr-2 flex-shrink-0" />
                  <div>
                    <h4 className="text-sm font-medium text-yellow-900 mb-1">
                      Warnings ({result.warnings.length})
                    </h4>
                    <ul className="text-sm text-yellow-800 space-y-1">
                      {result.warnings.map((warning, index) => (
                        <li key={index}>• {warning}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

// Metric Card Component
interface MetricCardProps {
  title: string;
  value: string;
  icon: React.ElementType;
  color: "blue" | "green" | "purple" | "indigo" | "red";
  subtitle?: string;
}

const MetricCard: React.FC<MetricCardProps> = ({
  title,
  value,
  icon: Icon,
  color,
  subtitle,
}) => {
  const colorClasses = {
    blue: "bg-blue-50 border-blue-200 text-blue-600",
    green: "bg-green-50 border-green-200 text-green-600",
    purple: "bg-purple-50 border-purple-200 text-purple-600",
    indigo: "bg-indigo-50 border-indigo-200 text-indigo-600",
    red: "bg-red-50 border-red-200 text-red-600",
  };

  return (
    <div
      className={`${colorClasses[color]} rounded-lg border p-4 shadow-sm`}
    >
      <div className="flex items-center justify-between">
        <div className="flex-1">
          <p className="text-sm font-medium text-gray-700">{title}</p>
          <p className="text-2xl font-bold text-gray-900 mt-1">{value}</p>
          {subtitle && (
            <p className="text-xs text-gray-600 mt-1">{subtitle}</p>
          )}
        </div>
        <Icon className={`h-10 w-10 ${(colorClasses[color] || '').split(" ")[2] || 'text-gray-500'}`} />
      </div>
    </div>
  );
};
