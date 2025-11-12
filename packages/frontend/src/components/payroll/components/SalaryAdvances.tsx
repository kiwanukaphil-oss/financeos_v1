// FILE: packages/frontend/src/components/payroll/components/SalaryAdvances.tsx
import React, { useState, useEffect } from "react";
import {
  DollarSign,
  Plus,
  Search,
  Calendar,
  User,
  AlertCircle,
  CheckCircle,
  XCircle,
  TrendingUp,
  RefreshCw,
  Eye,
  FileText,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../ui/card";
import { Button } from "../../ui/button";
import { Badge } from "../../ui/badge";
import { Input } from "../../ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../ui/select";

interface SalaryAdvancesProps {
  companyId: string;
}

interface SalaryAdvance {
  id: string;
  advanceAmount: number;
  amountRepaid: number;
  balanceRemaining: number;
  repaymentMonths: number;
  monthlyRepayment: number;
  interestRate: number;
  startRepaymentDate: string;
  advanceDate: string;
  status: "active" | "completed" | "written_off";
  reason?: string;
  approvedBy?: string;
  approvalRef?: string;
  employee: {
    employeeId: string;
    firstName: string;
    lastName: string;
    department?: string;
  };
}

interface CompanyStats {
  totalActive: number;
  totalAdvancedAmount: number;
  totalOutstanding: number;
  totalRepaid: number;
  employeesWithAdvances: number;
}

const SalaryAdvances: React.FC<SalaryAdvancesProps> = ({ companyId }) => {
  const [advances, setAdvances] = useState<SalaryAdvance[]>([]);
  const [stats, setStats] = useState<CompanyStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedAdvance, setSelectedAdvance] = useState<SalaryAdvance | null>(null);

  const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3001";

  useEffect(() => {
    if (companyId) {
      loadAdvances();
      loadStats();
    }
  }, [companyId, statusFilter]);

  const loadAdvances = async () => {
    setLoading(true);
    setError("");
    try {
      const url = statusFilter === "all"
        ? `${API_URL}/api/payroll/advances/company/${companyId}`
        : `${API_URL}/api/payroll/advances/company/${companyId}?status=${statusFilter}`;

      const response = await fetch(url);
      const data = await response.json();

      if (data.success) {
        setAdvances(data.advances || []);
      } else {
        setError(data.error || "Failed to load advances");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load advances");
    } finally {
      setLoading(false);
    }
  };

  const loadStats = async () => {
    try {
      const response = await fetch(`${API_URL}/api/payroll/advances/stats/${companyId}`);
      const data = await response.json();

      if (data.success) {
        setStats(data.stats);
      }
    } catch (err) {
      console.error("Failed to load stats:", err);
    }
  };

  const formatCurrency = (amount: number): string => {
    return new Intl.NumberFormat("en-US", {
      style: "decimal",
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);
  };

  const formatDate = (dateString: string): string => {
    return new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "active":
        return <Badge variant="default" className="bg-blue-600">Active</Badge>;
      case "completed":
        return <Badge variant="success">Completed</Badge>;
      case "written_off":
        return <Badge variant="destructive">Written Off</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const getProgressPercentage = (advance: SalaryAdvance): number => {
    return (Number(advance.amountRepaid) / Number(advance.advanceAmount)) * 100;
  };

  const filteredAdvances = advances.filter((adv) => {
    const fullName = `${adv.employee.firstName} ${adv.employee.lastName}`.toLowerCase();
    const employeeId = adv.employee.employeeId.toLowerCase();
    const search = searchTerm.toLowerCase();
    return fullName.includes(search) || employeeId.includes(search);
  });

  if (!companyId) {
    return (
      <div className="bg-amber-50 rounded-lg border border-amber-200 p-6 text-center">
        <AlertCircle className="h-12 w-12 text-amber-600 mx-auto mb-3" />
        <p className="text-amber-800 font-medium">
          Please select a company to view salary advances
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Stats Summary Cards */}
      {stats && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-gray-600">
                Active Advances
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-blue-600">{stats.totalActive}</div>
              <p className="text-xs text-gray-500 mt-1">
                {stats.employeesWithAdvances} employees
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-gray-600">
                Total Advanced
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-gray-900">
                {formatCurrency(stats.totalAdvancedAmount)}
              </div>
              <p className="text-xs text-gray-500 mt-1">All active advances</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-gray-600">
                Outstanding Balance
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-orange-600">
                {formatCurrency(stats.totalOutstanding)}
              </div>
              <p className="text-xs text-gray-500 mt-1">Yet to be collected</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-gray-600">
                Total Repaid
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-green-600">
                {formatCurrency(stats.totalRepaid)}
              </div>
              <p className="text-xs text-gray-500 mt-1">Successfully collected</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-gray-600">
                Collection Rate
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-gray-900">
                {stats.totalAdvancedAmount > 0
                  ? ((stats.totalRepaid / stats.totalAdvancedAmount) * 100).toFixed(1)
                  : "0"}
                %
              </div>
              <p className="text-xs text-gray-500 mt-1">Overall performance</p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Controls Bar */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 flex-1">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                <Input
                  type="text"
                  placeholder="Search by employee name or ID..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                />
              </div>

              <div>
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="w-[150px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Status</SelectItem>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="completed">Completed</SelectItem>
                    <SelectItem value="written_off">Written Off</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex gap-2">
              <Button variant="outline" onClick={loadAdvances} disabled={loading}>
                <RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} />
                Refresh
              </Button>
              <Button onClick={() => setShowCreateModal(true)}>
                <Plus className="h-4 w-4 mr-2" />
                New Advance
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
            <p className="text-red-800 font-medium">Error loading salary advances</p>
            <p className="text-red-700 text-sm mt-1">{error}</p>
          </div>
        </div>
      )}

      {/* Loading State */}
      {loading && advances.length === 0 && (
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-center py-12">
              <RefreshCw className="h-8 w-8 text-blue-600 animate-spin" />
              <span className="ml-3 text-gray-600">Loading salary advances...</span>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Empty State */}
      {!loading && filteredAdvances.length === 0 && (
        <Card>
          <CardContent className="pt-6">
            <div className="text-center py-12">
              <DollarSign className="h-16 w-16 text-gray-300 mx-auto mb-4" />
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                {searchTerm ? "No matching advances found" : "No salary advances"}
              </h3>
              <p className="text-sm text-gray-600 mb-6">
                {searchTerm
                  ? "Try adjusting your search or filters"
                  : "Get started by creating a new salary advance"}
              </p>
              {!searchTerm && (
                <Button onClick={() => setShowCreateModal(true)}>
                  <Plus className="h-4 w-4 mr-2" />
                  Create First Advance
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Advances List */}
      {!loading && filteredAdvances.length > 0 && (
        <div className="grid grid-cols-1 gap-4">
          {filteredAdvances.map((advance) => (
            <Card key={advance.id} className="hover:shadow-md transition-shadow">
              <CardContent className="pt-6">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  {/* Employee Info */}
                  <div className="flex items-start gap-4">
                    <div className="flex-shrink-0">
                      <div className="w-12 h-12 rounded-full bg-blue-100 flex items-center justify-center">
                        <User className="h-6 w-6 text-blue-600" />
                      </div>
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <h3 className="font-semibold text-gray-900">
                          {advance.employee.firstName} {advance.employee.lastName}
                        </h3>
                        {getStatusBadge(advance.status)}
                      </div>
                      <p className="text-sm text-gray-600">
                        ID: {advance.employee.employeeId}
                        {advance.employee.department && (
                          <> • Department: {advance.employee.department}</>
                        )}
                      </p>
                      {advance.reason && (
                        <p className="text-xs text-gray-500 mt-1 italic">
                          Reason: {advance.reason}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Advance Details */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 lg:gap-6">
                    <div>
                      <p className="text-xs text-gray-500 mb-1">Advance Amount</p>
                      <p className="text-sm font-bold text-gray-900">
                        {formatCurrency(Number(advance.advanceAmount))}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 mb-1">Amount Repaid</p>
                      <p className="text-sm font-bold text-green-600">
                        {formatCurrency(Number(advance.amountRepaid))}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 mb-1">Balance</p>
                      <p className="text-sm font-bold text-orange-600">
                        {formatCurrency(Number(advance.balanceRemaining))}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 mb-1">Monthly Payment</p>
                      <p className="text-sm font-bold text-gray-900">
                        {formatCurrency(Number(advance.monthlyRepayment))}
                      </p>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setSelectedAdvance(advance)}
                    >
                      <Eye className="h-4 w-4 mr-1" />
                      View Details
                    </Button>
                  </div>
                </div>

                {/* Progress Bar */}
                {advance.status === "active" && (
                  <div className="mt-4">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs text-gray-600">Repayment Progress</span>
                      <span className="text-xs font-medium text-gray-900">
                        {getProgressPercentage(advance).toFixed(1)}%
                      </span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div
                        className="bg-gradient-to-r from-blue-600 to-green-600 h-2 rounded-full transition-all"
                        style={{ width: `${getProgressPercentage(advance)}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between mt-2">
                      <span className="text-xs text-gray-500">
                        Started: {formatDate(advance.startRepaymentDate)}
                      </span>
                      <span className="text-xs text-gray-500">
                        {advance.repaymentMonths} months • {Number(advance.interestRate)}% interest
                      </span>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Create Modal Placeholder */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <Card className="max-w-2xl w-full">
            <CardHeader>
              <CardTitle>Create New Salary Advance</CardTitle>
              <CardDescription>
                This form will be implemented in the next step
              </CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-gray-600 mb-4">
                The salary advance creation form is being built and will be available shortly.
              </p>
              <Button onClick={() => setShowCreateModal(false)}>Close</Button>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Detail Modal Placeholder */}
      {selectedAdvance && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <Card className="max-w-4xl w-full max-h-[90vh] overflow-y-auto">
            <CardHeader>
              <CardTitle>
                Advance Details - {selectedAdvance.employee.firstName}{" "}
                {selectedAdvance.employee.lastName}
              </CardTitle>
              <CardDescription>
                View repayment schedule and advance information
              </CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-gray-600 mb-4">
                The detailed view with repayment schedule will be implemented in the next step.
              </p>
              <Button onClick={() => setSelectedAdvance(null)}>Close</Button>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
};

export default SalaryAdvances;
