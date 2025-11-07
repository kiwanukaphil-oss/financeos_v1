// ADD THIS TO A NEW FILE: GroupFinancialSummary.tsx
// File location: packages/frontend/src/components/groups/components/GroupFinancialSummary.tsx

import React from "react";
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  PieChart,
  Building2,
  Users,
  Calendar,
  AlertCircle,
  Loader2,
} from "lucide-react";
import { ConsolidationGroup, ConsolidationResult } from "../types/group.types";

interface GroupFinancialSummaryProps {
  group: ConsolidationGroup;
  consolidationResult?: ConsolidationResult | null;
  memberCount: number;
  isLoading?: boolean;
}

export const GroupFinancialSummary: React.FC<GroupFinancialSummaryProps> = ({
  group,
  consolidationResult,
  memberCount,
  isLoading = false,
}) => {
  // Mock financial data for demonstration (replace with real data)
  const mockFinancials = {
    totalAssets: 2850000,
    totalLiabilities: 1200000,
    totalEquity: 1650000,
    revenue: 5400000,
    netIncome: 680000,
  };

  const financials =
    consolidationResult?.consolidatedFinancials || mockFinancials;
  const currency = group.consolidationCurrency;

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);
  };

  const formatPercentage = (value: number, total: number) => {
    return ((value / total) * 100).toFixed(1);
  };

  if (isLoading) {
    return (
      <div className="bg-gradient-to-br from-blue-50 to-indigo-50 rounded-lg p-6 border border-blue-200">
        <div className="flex items-center justify-center py-8">
          <Loader2 className="h-6 w-6 text-blue-600 animate-spin mr-2" />
          <span className="text-blue-800">Loading financial summary...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-gradient-to-br from-blue-50 to-indigo-50 rounded-lg p-6 border border-blue-200">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center">
          <PieChart className="h-6 w-6 text-blue-600 mr-3" />
          <h4 className="text-lg font-semibold text-gray-900">
            Financial Overview
          </h4>
        </div>
        <div className="text-sm text-gray-600">
          {consolidationResult ? (
            <span className="bg-green-100 text-green-800 px-2 py-1 rounded-full text-xs font-medium">
              Last updated:{" "}
              {new Date(consolidationResult.timestamp).toLocaleDateString()}
            </span>
          ) : (
            <span className="bg-yellow-100 text-yellow-800 px-2 py-1 rounded-full text-xs font-medium">
              Estimated figures
            </span>
          )}
        </div>
      </div>

      {/* Key Metrics Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {/* Total Assets */}
        <div className="bg-white rounded-lg p-4 shadow-sm border border-blue-100">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Assets</p>
              <p className="text-lg font-bold text-gray-900">
                {formatCurrency(financials.totalAssets || 0)}
              </p>
            </div>
            <Building2 className="h-8 w-8 text-blue-500" />
          </div>
        </div>

        {/* Total Revenue */}
        <div className="bg-white rounded-lg p-4 shadow-sm border border-green-100">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Revenue</p>
              <p className="text-lg font-bold text-gray-900">
                {formatCurrency(financials.revenue || 0)}
              </p>
            </div>
            <TrendingUp className="h-8 w-8 text-green-500" />
          </div>
        </div>

        {/* Net Income */}
        <div className="bg-white rounded-lg p-4 shadow-sm border border-purple-100">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Net Income</p>
              <p className="text-lg font-bold text-gray-900">
                {formatCurrency(financials.netIncome || 0)}
              </p>
              <p className="text-xs text-gray-500">
                {financials.revenue && financials.netIncome
                  ? `${formatPercentage(
                      financials.netIncome,
                      financials.revenue
                    )}% margin`
                  : ""}
              </p>
            </div>
            <DollarSign className="h-8 w-8 text-purple-500" />
          </div>
        </div>

        {/* Group Size */}
        <div className="bg-white rounded-lg p-4 shadow-sm border border-orange-100">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Companies</p>
              <p className="text-lg font-bold text-gray-900">{memberCount}</p>
              <p className="text-xs text-gray-500">Active members</p>
            </div>
            <Users className="h-8 w-8 text-orange-500" />
          </div>
        </div>
      </div>

      {/* Financial Health Indicators */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Balance Sheet Health */}
        <div className="bg-white rounded-lg p-4 shadow-sm">
          <h5 className="text-sm font-semibold text-gray-700 mb-3">
            Balance Sheet
          </h5>
          <div className="space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-600">Assets</span>
              <span className="text-sm font-medium">
                {formatCurrency(financials.totalAssets || 0)}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-600">Liabilities</span>
              <span className="text-sm font-medium">
                {formatCurrency(financials.totalLiabilities || 0)}
              </span>
            </div>
            <div className="flex justify-between items-center border-t pt-2">
              <span className="text-sm font-medium text-gray-700">Equity</span>
              <span className="text-sm font-bold text-green-600">
                {formatCurrency(financials.totalEquity || 0)}
              </span>
            </div>
            {financials.totalAssets && financials.totalLiabilities && (
              <div className="mt-2">
                <div className="text-xs text-gray-500 mb-1">
                  Debt-to-Assets Ratio
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div
                    className="bg-blue-600 h-2 rounded-full"
                    style={{
                      width: `${Math.min(
                        100,
                        (financials.totalLiabilities / financials.totalAssets) *
                          100
                      )}%`,
                    }}
                  ></div>
                </div>
                <div className="text-xs text-gray-500 mt-1">
                  {formatPercentage(
                    financials.totalLiabilities,
                    financials.totalAssets
                  )}
                  %
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Performance Metrics */}
        <div className="bg-white rounded-lg p-4 shadow-sm">
          <h5 className="text-sm font-semibold text-gray-700 mb-3">
            Performance
          </h5>
          <div className="space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-600">Revenue</span>
              <span className="text-sm font-medium">
                {formatCurrency(financials.revenue || 0)}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-600">Net Income</span>
              <span className="text-sm font-medium">
                {formatCurrency(financials.netIncome || 0)}
              </span>
            </div>
            {financials.revenue && financials.netIncome && (
              <>
                <div className="flex justify-between items-center border-t pt-2">
                  <span className="text-sm font-medium text-gray-700">
                    Profit Margin
                  </span>
                  <span className="text-sm font-bold text-green-600">
                    {formatPercentage(financials.netIncome, financials.revenue)}
                    %
                  </span>
                </div>
                <div className="mt-2">
                  <div className="text-xs text-gray-500 mb-1">
                    Profitability
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div
                      className="bg-green-500 h-2 rounded-full"
                      style={{
                        width: `${Math.min(
                          100,
                          (financials.netIncome / financials.revenue) * 100 * 4
                        )}%`,
                      }}
                    ></div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Consolidation Status */}
      {consolidationResult && (
        <div className="mt-4 p-3 bg-blue-100 rounded-lg">
          <div className="flex items-center text-sm">
            <Calendar className="h-4 w-4 text-blue-600 mr-2" />
            <span className="text-blue-800">
              Last consolidation: {consolidationResult.period} | Status:{" "}
              <span className="font-medium capitalize">
                {consolidationResult.status}
              </span>
            </span>
          </div>
        </div>
      )}

      {!consolidationResult && (
        <div className="mt-4 p-3 bg-yellow-100 rounded-lg">
          <div className="flex items-center text-sm">
            <AlertCircle className="h-4 w-4 text-yellow-600 mr-2" />
            <span className="text-yellow-800">
              Run consolidation to get real-time financial data for this group
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
