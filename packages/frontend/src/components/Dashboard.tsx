// FILE: packages/frontend/src/components/Dashboard.tsx
import React, { useState, useEffect } from "react";
import {
  Building2,
  TrendingUp,
  DollarSign,
  Globe,
  ArrowRight,
  Loader2,
  RefreshCw,
  AlertCircle,
} from "lucide-react";
import { API_URL, getAuthHeaders } from "../services/api";

const API_BASE = `${API_URL}/api`;

interface Company {
  id: string;
  name: string;
  companyType: string;
  functionalCurrency: string;
  consolidationStatus: string;
  subsidiaries?: any[];
}

interface ConsolidationGroup {
  id: string;
  groupName: string;
  groupCode: string;
  consolidationCurrency: string;
  memberCount?: number;
}

interface ExchangeRate {
  id: string;
  fromCurrency: string;
  toCurrency: string;
  period: string;
  exchangeRate: string;
  rateSource: string;
}

interface ConsolidationResult {
  consolidationGroupId: string;
  period: string;
  consolidatedFinancials: {
    totalRevenue: number;
    totalExpenses: number;
    netIncome: number;
    totalAssets: number;
    totalLiabilities: number;
    totalEquity: number;
  };
  companyBreakdown?: any[];
  summary: {
    companiesConsolidated: number;
    processingTime: number;
    consolidationCurrency: string;
  };
}

const Dashboard = () => {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [consolidationGroups, setConsolidationGroups] = useState<
    ConsolidationGroup[]
  >([]);
  const [exchangeRates, setExchangeRates] = useState<ExchangeRate[]>([]);
  const [consolidationResult, setConsolidationResult] =
    useState<ConsolidationResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [consolidating, setConsolidating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Fetch initial data
  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    setLoading(true);
    setError(null);

    try {
      console.log("🔄 Fetching dashboard data...");

      const headers = getAuthHeaders();
      const [companiesRes, groupsRes, ratesRes] = await Promise.all([
        fetch(`${API_BASE}/companies`, { headers }),
        fetch(`${API_BASE}/companies/consolidation-groups`, { headers }),
        fetch(`${API_BASE}/companies/exchange-rates`, { headers }),
      ]);

      // Handle companies
      if (companiesRes.ok) {
        const companiesData = await companiesRes.json();
        console.log(
          "✅ Companies loaded:",
          companiesData.companies?.length || 0
        );
        setCompanies(companiesData.companies || []);
      } else {
        console.error("❌ Failed to load companies");
      }

      // Handle consolidation groups
      if (groupsRes.ok) {
        const groupsData = await groupsRes.json();
        console.log(
          "✅ Consolidation groups loaded:",
          groupsData.consolidationGroups?.length || 0
        );
        setConsolidationGroups(groupsData.consolidationGroups || []);
      } else {
        console.error("❌ Failed to load consolidation groups");
      }

      // Handle exchange rates
      if (ratesRes.ok) {
        const ratesData = await ratesRes.json();
        console.log(
          "✅ Exchange rates loaded:",
          ratesData.exchangeRates?.length || 0
        );
        setExchangeRates(ratesData.exchangeRates || []);
      } else {
        console.error("❌ Failed to load exchange rates");
      }
    } catch (error) {
      console.error("❌ Error fetching dashboard data:", error);
      setError(
        "Failed to load dashboard data. Please check if the backend is running on http://localhost:3001"
      );
    } finally {
      setLoading(false);
    }
  };

  const runConsolidation = async (groupId: string) => {
    setConsolidating(true);
    setError(null);

    try {
      console.log("🔄 Running consolidation for group:", groupId);

      const response = await fetch(
        `${API_BASE}/companies/consolidation-groups/${groupId}/consolidate`,
        {
          method: "POST",
          headers: getAuthHeaders(),
          body: JSON.stringify({ period: "2024-08" }), // Current period
        }
      );

      if (response.ok) {
        const result = await response.json();
        console.log("✅ Consolidation completed:", result.consolidation);
        setConsolidationResult(result.consolidation);
      } else {
        const errorData = await response.json();
        throw new Error(errorData.error || "Consolidation failed");
      }
    } catch (error) {
      console.error("❌ Consolidation error:", error);
      setError(
        `Consolidation failed: ${
          error instanceof Error ? error.message : "Unknown error"
        }`
      );
    } finally {
      setConsolidating(false);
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

  const formatExchangeRate = (rate: string) => {
    return parseFloat(rate).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 4,
    });
  };

  if (loading) {
    return (
      <div className="p-6">
        <div className="flex items-center justify-center min-h-96">
          <div className="text-center">
            <Loader2 className="h-12 w-12 animate-spin text-blue-600 mx-auto mb-4" />
            <p className="text-gray-600">Loading Dashboard...</p>
            <p className="text-sm text-gray-500 mt-2">
              Connecting to FinanceOS backend...
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6">
      {/* Error Alert */}
      {error && (
        <div className="mb-6 bg-red-50 border border-red-200 rounded-lg p-4">
          <div className="flex items-center">
            <AlertCircle className="h-5 w-5 text-red-400 mr-3" />
            <div>
              <p className="text-red-800 font-medium">Error</p>
              <p className="text-red-700 text-sm">{error}</p>
            </div>
            <button
              onClick={fetchDashboardData}
              className="ml-auto bg-red-100 hover:bg-red-200 text-red-800 px-3 py-1 rounded text-sm"
            >
              Retry
            </button>
          </div>
        </div>
      )}

      {/* Welcome Section */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">
          Welcome to FinanceOS
        </h1>
        <p className="text-gray-600">
          Your comprehensive multi-company financial consolidation platform
        </p>
        <div className="mt-2 flex items-center space-x-4 text-sm text-gray-500">
          <span>🟢 Backend Connected</span>
          <span>📊 Real-time Data</span>
          <span>⚡ Live Consolidation</span>
        </div>
      </div>

      {/* Stats Overview */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
        <div className="bg-white rounded-lg shadow p-6 border-l-4 border-blue-500">
          <div className="flex items-center">
            <Building2 className="h-8 w-8 text-blue-600" />
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">
                Total Companies
              </p>
              <p className="text-2xl font-bold text-gray-900">
                {companies.length}
              </p>
              <p className="text-xs text-gray-500 mt-1">
                {companies.filter((c) => c.companyType === "parent").length}{" "}
                parent,{" "}
                {companies.filter((c) => c.companyType === "subsidiary").length}{" "}
                subsidiaries
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow p-6 border-l-4 border-green-500">
          <div className="flex items-center">
            <Globe className="h-8 w-8 text-green-600" />
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">
                Consolidation Groups
              </p>
              <p className="text-2xl font-bold text-gray-900">
                {consolidationGroups.length}
              </p>
              <p className="text-xs text-gray-500 mt-1">
                Ready for consolidation
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow p-6 border-l-4 border-yellow-500">
          <div className="flex items-center">
            <DollarSign className="h-8 w-8 text-yellow-600" />
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">
                Exchange Rates
              </p>
              <p className="text-2xl font-bold text-gray-900">
                {exchangeRates.length}
              </p>
              <p className="text-xs text-gray-500 mt-1">
                {new Set(exchangeRates.map((r) => r.fromCurrency)).size}{" "}
                currencies
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow p-6 border-l-4 border-purple-500">
          <div className="flex items-center">
            <TrendingUp className="h-8 w-8 text-purple-600" />
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">System Status</p>
              <p className="text-sm font-bold text-green-600">
                All Systems Online
              </p>
              <p className="text-xs text-gray-500 mt-1">
                {consolidationResult
                  ? "Last consolidation successful"
                  : "Ready to consolidate"}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Company Hierarchy */}
        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-bold text-gray-900">
              Company Hierarchy
            </h2>
            <button
              onClick={fetchDashboardData}
              className="p-2 text-gray-400 hover:text-gray-600 rounded hover:bg-gray-100"
              title="Refresh data"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
          <div className="space-y-4">
            {companies.slice(0, 6).map((company) => (
              <div
                key={company.id}
                className="border border-gray-200 rounded-lg p-4 hover:bg-gray-50 transition-colors"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-semibold text-gray-900">
                      {company.name}
                    </h3>
                    <div className="flex items-center mt-1 space-x-4">
                      <span className="text-sm text-gray-600 capitalize">
                        {company.companyType}
                      </span>
                      <span className="text-sm font-medium text-blue-600">
                        {company.functionalCurrency}
                      </span>
                      <span
                        className={`text-xs px-2 py-1 rounded-full ${
                          company.consolidationStatus === "active"
                            ? "bg-green-100 text-green-800"
                            : "bg-gray-100 text-gray-800"
                        }`}
                      >
                        {company.consolidationStatus}
                      </span>
                    </div>
                  </div>
                  {company.subsidiaries && company.subsidiaries.length > 0 && (
                    <div className="text-sm text-gray-500">
                      {company.subsidiaries.length} subsidiaries
                    </div>
                  )}
                </div>
              </div>
            ))}
            {companies.length > 6 && (
              <div className="text-center py-2">
                <span className="text-sm text-gray-500">
                  +{companies.length - 6} more companies
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Exchange Rates */}
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-xl font-bold text-gray-900 mb-4">
            Current Exchange Rates
          </h2>
          <div className="space-y-3">
            {exchangeRates.slice(0, 6).map((rate) => (
              <div
                key={rate.id}
                className="flex items-center justify-between py-2 border-b border-gray-100"
              >
                <div className="flex items-center">
                  <span className="font-medium text-gray-900">
                    {rate.fromCurrency} → {rate.toCurrency}
                  </span>
                  <span className="ml-2 text-xs text-gray-500">
                    ({rate.period})
                  </span>
                </div>
                <div className="text-right">
                  <span className="font-semibold text-gray-900">
                    {formatExchangeRate(rate.exchangeRate)}
                  </span>
                  <div className="text-xs text-gray-500">{rate.rateSource}</div>
                </div>
              </div>
            ))}
            {exchangeRates.length === 0 && (
              <div className="text-center py-6 text-gray-500">
                <DollarSign className="h-12 w-12 text-gray-300 mx-auto mb-2" />
                <p>No exchange rates available</p>
                <p className="text-xs">
                  Add exchange rates to enable multi-currency consolidation
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Consolidation Groups */}
      <div className="mt-8 bg-white rounded-lg shadow p-6">
        <h2 className="text-xl font-bold text-gray-900 mb-4">
          Consolidation Groups
        </h2>
        {consolidationGroups.length > 0 ? (
          <div className="space-y-4">
            {consolidationGroups.map((group) => (
              <div
                key={group.id}
                className="border border-gray-200 rounded-lg p-4"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-semibold text-gray-900">
                      {group.groupName}
                    </h3>
                    <div className="flex items-center mt-1 space-x-4">
                      <span className="text-sm text-gray-600">
                        Code: {group.groupCode}
                      </span>
                      <span className="text-sm font-medium text-blue-600">
                        Base: {group.consolidationCurrency}
                      </span>
                      {group.memberCount && (
                        <span className="text-sm text-gray-600">
                          {group.memberCount} companies
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={() => runConsolidation(group.id)}
                    disabled={consolidating}
                    className="flex items-center px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    {consolidating ? (
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                    ) : (
                      <TrendingUp className="h-4 w-4 mr-2" />
                    )}
                    Consolidate
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-12 text-gray-500">
            <Globe className="h-16 w-16 text-gray-300 mx-auto mb-4" />
            <p className="text-lg font-medium">No consolidation groups found</p>
            <p className="text-sm">
              Create consolidation groups to enable multi-company reporting
            </p>
          </div>
        )}
      </div>

      {/* Consolidation Results */}
      {consolidationResult && (
        <div className="mt-8 bg-white rounded-lg shadow p-6">
          <h2 className="text-xl font-bold text-gray-900 mb-4">
            Latest Consolidation Results
            <span className="ml-2 text-sm font-normal text-gray-600">
              ({consolidationResult.period})
            </span>
          </h2>

          {/* Financial Summary */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
            <div className="bg-blue-50 rounded-lg p-4">
              <p className="text-sm font-medium text-blue-600">Total Revenue</p>
              <p className="text-2xl font-bold text-blue-900">
                {formatCurrency(
                  consolidationResult.consolidatedFinancials.totalRevenue
                )}
              </p>
            </div>
            <div className="bg-red-50 rounded-lg p-4">
              <p className="text-sm font-medium text-red-600">Total Expenses</p>
              <p className="text-2xl font-bold text-red-900">
                {formatCurrency(
                  consolidationResult.consolidatedFinancials.totalExpenses
                )}
              </p>
            </div>
            <div className="bg-green-50 rounded-lg p-4">
              <p className="text-sm font-medium text-green-600">Net Income</p>
              <p className="text-2xl font-bold text-green-900">
                {formatCurrency(
                  consolidationResult.consolidatedFinancials.netIncome
                )}
              </p>
            </div>
            <div className="bg-purple-50 rounded-lg p-4">
              <p className="text-sm font-medium text-purple-600">
                Total Assets
              </p>
              <p className="text-2xl font-bold text-purple-900">
                {formatCurrency(
                  consolidationResult.consolidatedFinancials.totalAssets
                )}
              </p>
            </div>
          </div>

          {/* Processing Summary */}
          <div className="p-4 bg-gray-50 rounded-lg">
            <div className="flex items-center justify-between text-sm">
              <span className="text-gray-600">
                ✅ Processed {consolidationResult.summary.companiesConsolidated}{" "}
                companies in {consolidationResult.summary.processingTime}ms
              </span>
              <span className="text-gray-600">
                Base Currency:{" "}
                {consolidationResult.summary.consolidationCurrency}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Dashboard;
