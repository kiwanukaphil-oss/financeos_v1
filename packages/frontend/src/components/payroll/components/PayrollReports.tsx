// FILE: packages/frontend/src/components/payroll/components/PayrollReports.tsx
import React, { useState, useEffect } from "react";
import {
  BarChart3,
  TrendingUp,
  Download,
  Calendar,
  Users,
  DollarSign,
  Wallet,
  PiggyBank,
  RefreshCw,
  AlertCircle,
} from "lucide-react";
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../ui/card";
import { Badge } from "../../ui/badge";
import { Button } from "../../ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../ui/select";

interface PayrollReportsProps {
  companyId: string;
}

interface PayrollSummary {
  period: string;
  employeeCount: number;
  totalGrossSalary: number;
  totalNSSF: number;
  totalPAYE: number;
  totalWHT: number;
  totalOtherDeductions: number;
  totalNetPay: number;
  byFunction: Array<{
    function: string;
    employeeCount: number;
    totalGross: number;
    totalNet: number;
  }>;
  byEmploymentType: Array<{
    type: string;
    employeeCount: number;
    totalGross: number;
  }>;
}

const PayrollReports: React.FC<PayrollReportsProps> = ({ companyId }) => {
  const [selectedPeriod, setSelectedPeriod] = useState<string>("");
  const [periodRange, setPeriodRange] = useState<"6" | "12">("6");
  const [loading, setLoading] = useState(false);
  const [currentSummary, setCurrentSummary] = useState<PayrollSummary | null>(null);
  const [trendData, setTrendData] = useState<PayrollSummary[]>([]);
  const [error, setError] = useState<string>("");

  const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3001";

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

  // Auto-select current month
  useEffect(() => {
    if (!selectedPeriod) {
      const periods = getPeriodOptions();
      if (periods.length > 0) {
        setSelectedPeriod(periods[0]);
      }
    }
  }, []);

  // Load data when period or company changes
  useEffect(() => {
    if (companyId && selectedPeriod) {
      loadPayrollData();
    }
  }, [companyId, selectedPeriod, periodRange]);

  const loadPayrollData = async () => {
    setLoading(true);
    setError("");
    try {
      // Load current period summary
      const currentRes = await fetch(
        `${API_URL}/api/payroll/summary/${selectedPeriod}?companyId=${companyId}`
      );
      const currentData = await currentRes.json();

      if (currentData.success) {
        setCurrentSummary(currentData.summary);
      } else {
        setError(currentData.error || "Failed to load current period data");
      }

      // Load trend data for multiple periods
      const periods = getPeriodOptions().slice(0, parseInt(periodRange));
      const trendPromises = periods.map((period) =>
        fetch(`${API_URL}/api/payroll/summary/${period}?companyId=${companyId}`).then((res) =>
          res.json()
        )
      );

      const trendResults = await Promise.all(trendPromises);
      const validTrends = trendResults
        .filter((r) => r.success)
        .map((r) => r.summary)
        .reverse(); // Oldest first for chart

      setTrendData(validTrends);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load payroll data");
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (amount: number): string => {
    return new Intl.NumberFormat("en-US", {
      style: "decimal",
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);
  };

  const formatPeriod = (period: string): string => {
    const [year, month] = period.split("-");
    const date = new Date(parseInt(year), parseInt(month) - 1);
    return date.toLocaleDateString("en-US", { year: "numeric", month: "short" });
  };

  // Calculate period-over-period changes
  const calculateChange = (current: number, previous: number): { value: number; isPositive: boolean } => {
    if (previous === 0) return { value: 0, isPositive: true };
    const change = ((current - previous) / previous) * 100;
    return { value: Math.abs(change), isPositive: change >= 0 };
  };

  const getPreviousPeriodSummary = (): PayrollSummary | null => {
    if (trendData.length < 2) return null;
    return trendData[trendData.length - 2];
  };

  // Colors for charts
  const COLORS = {
    gross: "#3b82f6", // blue-500
    net: "#10b981", // green-500
    paye: "#f59e0b", // amber-500
    nssf: "#8b5cf6", // violet-500
    wht: "#ef4444", // red-500
    deductions: "#6b7280", // gray-500
  };

  const EMPLOYMENT_TYPE_COLORS = ["#3b82f6", "#10b981", "#f59e0b", "#8b5cf6"];
  const FUNCTION_COLORS = ["#3b82f6", "#10b981", "#f59e0b", "#8b5cf6", "#ec4899", "#06b6d4"];

  if (!companyId) {
    return (
      <div className="bg-amber-50 rounded-lg border border-amber-200 p-6 text-center">
        <AlertCircle className="h-12 w-12 text-amber-600 mx-auto mb-3" />
        <p className="text-amber-800 font-medium">Please select a company to view payroll reports</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Period Selector and Controls */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Report Period
                </label>
                <Select value={selectedPeriod} onValueChange={setSelectedPeriod}>
                  <SelectTrigger className="w-[180px]">
                    <SelectValue placeholder="Select Period" />
                  </SelectTrigger>
                  <SelectContent>
                    {getPeriodOptions().map((period) => (
                      <SelectItem key={period} value={period}>
                        {formatPeriod(period)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Trend Range
                </label>
                <Select value={periodRange} onValueChange={(val) => setPeriodRange(val as "6" | "12")}>
                  <SelectTrigger className="w-[150px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="6">Last 6 months</SelectItem>
                    <SelectItem value="12">Last 12 months</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex gap-2">
              <Button variant="outline" onClick={loadPayrollData} disabled={loading}>
                <RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} />
                Refresh
              </Button>
              <Button disabled={!currentSummary}>
                <Download className="h-4 w-4 mr-2" />
                Export
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Error State */}
      {error && (
        <div className="bg-red-50 rounded-lg border border-red-200 p-4 flex items-start gap-3">
          <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-red-800 font-medium">Error loading payroll data</p>
            <p className="text-red-700 text-sm mt-1">{error}</p>
          </div>
        </div>
      )}

      {/* Loading State */}
      {loading && !currentSummary && (
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-center py-12">
              <RefreshCw className="h-8 w-8 text-blue-600 animate-spin" />
              <span className="ml-3 text-gray-600">Loading payroll data...</span>
            </div>
          </CardContent>
        </Card>
      )}

      {/* KPI Summary Cards */}
      {currentSummary && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Gross Salary Card */}
            <Card>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm font-medium text-gray-600">
                    Gross Salary
                  </CardTitle>
                  <DollarSign className="h-4 w-4 text-blue-600" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-gray-900">
                  {formatCurrency(currentSummary.totalGrossSalary)}
                </div>
                {getPreviousPeriodSummary() && (() => {
                  const prev = getPreviousPeriodSummary()!;
                  const change = calculateChange(currentSummary.totalGrossSalary, prev.totalGrossSalary);
                  return (
                    <div className="flex items-center mt-2">
                      <TrendingUp
                        className={`h-4 w-4 ${change.isPositive ? "text-green-600" : "text-red-600 rotate-180"}`}
                      />
                      <span className={`text-sm ml-1 ${change.isPositive ? "text-green-600" : "text-red-600"}`}>
                        {change.value.toFixed(1)}% vs last month
                      </span>
                    </div>
                  );
                })()}
                <p className="text-xs text-gray-500 mt-1">
                  {currentSummary.employeeCount} employees
                </p>
              </CardContent>
            </Card>

            {/* Net Pay Card */}
            <Card>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm font-medium text-gray-600">
                    Net Pay
                  </CardTitle>
                  <Wallet className="h-4 w-4 text-green-600" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-gray-900">
                  {formatCurrency(currentSummary.totalNetPay)}
                </div>
                {getPreviousPeriodSummary() && (() => {
                  const prev = getPreviousPeriodSummary()!;
                  const change = calculateChange(currentSummary.totalNetPay, prev.totalNetPay);
                  return (
                    <div className="flex items-center mt-2">
                      <TrendingUp
                        className={`h-4 w-4 ${change.isPositive ? "text-green-600" : "text-red-600 rotate-180"}`}
                      />
                      <span className={`text-sm ml-1 ${change.isPositive ? "text-green-600" : "text-red-600"}`}>
                        {change.value.toFixed(1)}% vs last month
                      </span>
                    </div>
                  );
                })()}
                <p className="text-xs text-gray-500 mt-1">
                  {((currentSummary.totalNetPay / currentSummary.totalGrossSalary) * 100).toFixed(1)}% of gross
                </p>
              </CardContent>
            </Card>

            {/* Total Deductions Card */}
            <Card>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm font-medium text-gray-600">
                    Total Deductions
                  </CardTitle>
                  <PiggyBank className="h-4 w-4 text-orange-600" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-gray-900">
                  {formatCurrency(
                    currentSummary.totalPAYE +
                      currentSummary.totalNSSF +
                      currentSummary.totalWHT +
                      currentSummary.totalOtherDeductions
                  )}
                </div>
                <div className="mt-2 space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-gray-600">PAYE:</span>
                    <span className="font-medium">{formatCurrency(currentSummary.totalPAYE)}</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-gray-600">NSSF:</span>
                    <span className="font-medium">{formatCurrency(currentSummary.totalNSSF)}</span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Average Salary Card */}
            <Card>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm font-medium text-gray-600">
                    Avg Gross Salary
                  </CardTitle>
                  <Users className="h-4 w-4 text-violet-600" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-gray-900">
                  {formatCurrency(currentSummary.totalGrossSalary / currentSummary.employeeCount)}
                </div>
                <p className="text-xs text-gray-500 mt-2">
                  Avg Net: {formatCurrency(currentSummary.totalNetPay / currentSummary.employeeCount)}
                </p>
                <p className="text-xs text-gray-500 mt-1">
                  Per employee calculation
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Payroll Trends Chart */}
          {trendData.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Payroll Trends</CardTitle>
                <CardDescription>
                  Gross salary, deductions, and net pay over time
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={trendData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis
                      dataKey="period"
                      tickFormatter={formatPeriod}
                      stroke="#6b7280"
                      fontSize={12}
                    />
                    <YAxis
                      stroke="#6b7280"
                      fontSize={12}
                      tickFormatter={(value) => `${(value / 1000).toFixed(0)}K`}
                    />
                    <Tooltip
                      formatter={(value: number) => formatCurrency(value)}
                      labelFormatter={formatPeriod}
                    />
                    <Legend />
                    <Line
                      type="monotone"
                      dataKey="totalGrossSalary"
                      stroke={COLORS.gross}
                      name="Gross Salary"
                      strokeWidth={2}
                      dot={{ r: 4 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="totalNetPay"
                      stroke={COLORS.net}
                      name="Net Pay"
                      strokeWidth={2}
                      dot={{ r: 4 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="totalPAYE"
                      stroke={COLORS.paye}
                      name="PAYE"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="totalNSSF"
                      stroke={COLORS.nssf}
                      name="NSSF"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          )}

          {/* Function and Employment Type Breakdowns */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* By Function */}
            <Card>
              <CardHeader>
                <CardTitle>Cost by Function</CardTitle>
                <CardDescription>
                  Payroll distribution across expense functions
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {currentSummary.byFunction.length > 0 ? (
                    <>
                      <ResponsiveContainer width="100%" height={200}>
                        <PieChart>
                          <Pie
                            data={currentSummary.byFunction}
                            dataKey="totalGross"
                            nameKey="function"
                            cx="50%"
                            cy="50%"
                            outerRadius={80}
                            label={(entry) => entry.function}
                          >
                            {currentSummary.byFunction.map((_, index) => (
                              <Cell
                                key={`cell-${index}`}
                                fill={FUNCTION_COLORS[index % FUNCTION_COLORS.length]}
                              />
                            ))}
                          </Pie>
                          <Tooltip formatter={(value: number) => formatCurrency(value)} />
                        </PieChart>
                      </ResponsiveContainer>

                      <div className="space-y-2">
                        {currentSummary.byFunction.map((item, index) => (
                          <div key={item.function} className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <div
                                className="w-3 h-3 rounded-sm"
                                style={{
                                  backgroundColor: FUNCTION_COLORS[index % FUNCTION_COLORS.length],
                                }}
                              />
                              <span className="text-sm font-medium">{item.function}</span>
                              <Badge variant="outline" className="text-xs">
                                {item.employeeCount}
                              </Badge>
                            </div>
                            <span className="text-sm font-semibold">
                              {formatCurrency(item.totalGross)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </>
                  ) : (
                    <p className="text-center text-gray-500 py-8">No function data available</p>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* By Employment Type */}
            <Card>
              <CardHeader>
                <CardTitle>By Employment Type</CardTitle>
                <CardDescription>
                  Breakdown by employee classification
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {currentSummary.byEmploymentType.length > 0 ? (
                    <>
                      <ResponsiveContainer width="100%" height={200}>
                        <BarChart data={currentSummary.byEmploymentType}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                          <XAxis dataKey="type" stroke="#6b7280" fontSize={12} />
                          <YAxis
                            stroke="#6b7280"
                            fontSize={12}
                            tickFormatter={(value) => `${(value / 1000).toFixed(0)}K`}
                          />
                          <Tooltip formatter={(value: number) => formatCurrency(value)} />
                          <Bar dataKey="totalGross" name="Gross Salary">
                            {currentSummary.byEmploymentType.map((_, index) => (
                              <Cell
                                key={`cell-${index}`}
                                fill={EMPLOYMENT_TYPE_COLORS[index % EMPLOYMENT_TYPE_COLORS.length]}
                              />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>

                      <div className="space-y-2">
                        {currentSummary.byEmploymentType.map((item, index) => (
                          <div key={item.type} className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <div
                                className="w-3 h-3 rounded-sm"
                                style={{
                                  backgroundColor:
                                    EMPLOYMENT_TYPE_COLORS[index % EMPLOYMENT_TYPE_COLORS.length],
                                }}
                              />
                              <span className="text-sm font-medium">{item.type}</span>
                              <Badge variant="outline" className="text-xs">
                                {item.employeeCount}
                              </Badge>
                            </div>
                            <span className="text-sm font-semibold">
                              {formatCurrency(item.totalGross)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </>
                  ) : (
                    <p className="text-center text-gray-500 py-8">
                      No employment type data available
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Deduction Breakdown */}
          <Card>
            <CardHeader>
              <CardTitle>Deduction Breakdown</CardTitle>
              <CardDescription>
                Detailed view of all deductions for {formatPeriod(selectedPeriod)}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={250}>
                <BarChart
                  data={[
                    {
                      name: "PAYE",
                      amount: currentSummary.totalPAYE,
                      color: COLORS.paye,
                    },
                    {
                      name: "NSSF",
                      amount: currentSummary.totalNSSF,
                      color: COLORS.nssf,
                    },
                    {
                      name: "WHT",
                      amount: currentSummary.totalWHT,
                      color: COLORS.wht,
                    },
                    {
                      name: "Other",
                      amount: currentSummary.totalOtherDeductions,
                      color: COLORS.deductions,
                    },
                  ]}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis dataKey="name" stroke="#6b7280" fontSize={12} />
                  <YAxis
                    stroke="#6b7280"
                    fontSize={12}
                    tickFormatter={(value) => `${(value / 1000).toFixed(0)}K`}
                  />
                  <Tooltip formatter={(value: number) => formatCurrency(value)} />
                  <Bar dataKey="amount" name="Amount">
                    {[
                      { name: "PAYE", amount: currentSummary.totalPAYE },
                      { name: "NSSF", amount: currentSummary.totalNSSF },
                      { name: "WHT", amount: currentSummary.totalWHT },
                      { name: "Other", amount: currentSummary.totalOtherDeductions },
                    ].map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={Object.values(COLORS)[index + 2]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6">
                <div className="text-center p-4 bg-amber-50 rounded-lg">
                  <p className="text-xs text-amber-700 font-medium mb-1">PAYE</p>
                  <p className="text-lg font-bold text-amber-900">
                    {formatCurrency(currentSummary.totalPAYE)}
                  </p>
                  <p className="text-xs text-amber-600 mt-1">
                    {((currentSummary.totalPAYE / currentSummary.totalGrossSalary) * 100).toFixed(1)}%
                  </p>
                </div>
                <div className="text-center p-4 bg-violet-50 rounded-lg">
                  <p className="text-xs text-violet-700 font-medium mb-1">NSSF</p>
                  <p className="text-lg font-bold text-violet-900">
                    {formatCurrency(currentSummary.totalNSSF)}
                  </p>
                  <p className="text-xs text-violet-600 mt-1">
                    {((currentSummary.totalNSSF / currentSummary.totalGrossSalary) * 100).toFixed(1)}%
                  </p>
                </div>
                <div className="text-center p-4 bg-red-50 rounded-lg">
                  <p className="text-xs text-red-700 font-medium mb-1">WHT</p>
                  <p className="text-lg font-bold text-red-900">
                    {formatCurrency(currentSummary.totalWHT)}
                  </p>
                  <p className="text-xs text-red-600 mt-1">
                    {((currentSummary.totalWHT / currentSummary.totalGrossSalary) * 100).toFixed(1)}%
                  </p>
                </div>
                <div className="text-center p-4 bg-gray-50 rounded-lg">
                  <p className="text-xs text-gray-700 font-medium mb-1">Other</p>
                  <p className="text-lg font-bold text-gray-900">
                    {formatCurrency(currentSummary.totalOtherDeductions)}
                  </p>
                  <p className="text-xs text-gray-600 mt-1">
                    {((currentSummary.totalOtherDeductions / currentSummary.totalGrossSalary) * 100).toFixed(1)}%
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
};

export default PayrollReports;
