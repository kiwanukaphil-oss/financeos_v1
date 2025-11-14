// FILE: packages/frontend/src/components/payroll/components/SalaryAdvanceDetail.tsx
import React, { useState, useEffect } from "react";
import {
  X,
  Calendar,
  DollarSign,
  User,
  Clock,
  CheckCircle,
  AlertCircle,
  FileText,
  TrendingDown,
  Edit2,
  Trash2,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../ui/card";
import { Button } from "../../ui/button";
import { Badge } from "../../ui/badge";
import { useToast } from "../../ui/toast";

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

interface RepaymentScheduleItem {
  month: number;
  date: string;
  repaymentAmount: number;
  principalAmount: number;
  interestAmount: number;
  balanceAfter: number;
}

interface SalaryAdvanceDetailProps {
  advance: SalaryAdvance;
  onClose: () => void;
  onUpdate: () => void;
  onEdit?: () => void;
}

const SalaryAdvanceDetail: React.FC<SalaryAdvanceDetailProps> = ({
  advance,
  onClose,
  onUpdate,
  onEdit,
}) => {
  const { addToast } = useToast();
  const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3001";

  const [schedule, setSchedule] = useState<RepaymentScheduleItem[]>([]);
  const [loadingSchedule, setLoadingSchedule] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    loadRepaymentSchedule();
  }, [advance.id]);

  const loadRepaymentSchedule = async () => {
    setLoadingSchedule(true);
    try {
      const response = await fetch(
        `${API_URL}/api/payroll/advances/${advance.id}/schedule`
      );
      const data = await response.json();

      if (data.success) {
        setSchedule(data.schedule || []);
      }
    } catch (error) {
      console.error("Failed to load schedule:", error);
      addToast({
        type: "error",
        title: "Load Failed",
        description: "Failed to load repayment schedule",
      });
    } finally {
      setLoadingSchedule(false);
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

  const getProgressPercentage = (): number => {
    return (Number(advance.amountRepaid) / Number(advance.advanceAmount)) * 100;
  };

  const getMonthsPaid = (): number => {
    const percentage = getProgressPercentage();
    return Math.floor((percentage / 100) * advance.repaymentMonths);
  };

  const getStatusBadge = () => {
    switch (advance.status) {
      case "active":
        return <Badge className="bg-blue-600">Active</Badge>;
      case "completed":
        return <Badge variant="success">Completed</Badge>;
      case "written_off":
        return <Badge variant="destructive">Written Off</Badge>;
      default:
        return <Badge variant="outline">{advance.status}</Badge>;
    }
  };

  const canEdit = () => {
    return advance.status === "active" && Number(advance.amountRepaid) === 0;
  };

  const canDelete = () => {
    return Number(advance.amountRepaid) === 0;
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      const response = await fetch(`${API_URL}/api/payroll/advances/${advance.id}`, {
        method: "DELETE",
      });

      const data = await response.json();

      if (data.success) {
        addToast({
          type: "success",
          title: "Advance Deleted",
          description: "Salary advance has been deleted successfully",
        });
        onUpdate();
        onClose();
      } else {
        addToast({
          type: "error",
          title: "Delete Failed",
          description: data.error || "Failed to delete salary advance",
        });
      }
    } catch (error) {
      console.error("Failed to delete advance:", error);
      addToast({
        type: "error",
        title: "Delete Failed",
        description: "An unexpected error occurred",
      });
    } finally {
      setDeleting(false);
      setShowDeleteConfirm(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4 overflow-y-auto">
      <Card className="max-w-5xl w-full my-8">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center gap-3 mb-2">
                <CardTitle>Salary Advance Details</CardTitle>
                {getStatusBadge()}
              </div>
              <CardDescription>
                {advance.employee.firstName} {advance.employee.lastName} (
                {advance.employee.employeeId})
                {advance.employee.department && ` • ${advance.employee.department}`}
              </CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={onClose}>
              <X className="h-4 w-4" />
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-6">
          {/* Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <Card className="bg-blue-50 border-blue-200">
              <CardContent className="pt-6">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm text-blue-700">Advance Amount</span>
                  <DollarSign className="h-4 w-4 text-blue-600" />
                </div>
                <p className="text-2xl font-bold text-blue-900">
                  {formatCurrency(Number(advance.advanceAmount))}
                </p>
              </CardContent>
            </Card>

            <Card className="bg-green-50 border-green-200">
              <CardContent className="pt-6">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm text-green-700">Amount Repaid</span>
                  <CheckCircle className="h-4 w-4 text-green-600" />
                </div>
                <p className="text-2xl font-bold text-green-900">
                  {formatCurrency(Number(advance.amountRepaid))}
                </p>
              </CardContent>
            </Card>

            <Card className="bg-orange-50 border-orange-200">
              <CardContent className="pt-6">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm text-orange-700">Balance Remaining</span>
                  <TrendingDown className="h-4 w-4 text-orange-600" />
                </div>
                <p className="text-2xl font-bold text-orange-900">
                  {formatCurrency(Number(advance.balanceRemaining))}
                </p>
              </CardContent>
            </Card>

            <Card className="bg-violet-50 border-violet-200">
              <CardContent className="pt-6">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm text-violet-700">Monthly Payment</span>
                  <Calendar className="h-4 w-4 text-violet-600" />
                </div>
                <p className="text-2xl font-bold text-violet-900">
                  {formatCurrency(Number(advance.monthlyRepayment))}
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Progress Bar */}
          {advance.status === "active" && (
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-sm font-medium text-gray-700">
                    Repayment Progress
                  </span>
                  <div className="text-sm text-gray-600">
                    {getMonthsPaid()} of {advance.repaymentMonths} months completed
                  </div>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-3">
                  <div
                    className="bg-gradient-to-r from-blue-600 to-green-600 h-3 rounded-full transition-all"
                    style={{ width: `${getProgressPercentage()}%` }}
                  />
                </div>
                <div className="flex items-center justify-between mt-2 text-xs text-gray-500">
                  <span>{getProgressPercentage().toFixed(1)}% complete</span>
                  <span>
                    {advance.repaymentMonths - getMonthsPaid()} months remaining
                  </span>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Advance Information */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Advance Information</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex justify-between py-2 border-b">
                  <span className="text-sm text-gray-600">Advance Date</span>
                  <span className="text-sm font-medium">
                    {formatDate(advance.advanceDate)}
                  </span>
                </div>
                <div className="flex justify-between py-2 border-b">
                  <span className="text-sm text-gray-600">Repayment Start</span>
                  <span className="text-sm font-medium">
                    {formatDate(advance.startRepaymentDate)}
                  </span>
                </div>
                <div className="flex justify-between py-2 border-b">
                  <span className="text-sm text-gray-600">Repayment Period</span>
                  <span className="text-sm font-medium">
                    {advance.repaymentMonths} months
                  </span>
                </div>
                <div className="flex justify-between py-2 border-b">
                  <span className="text-sm text-gray-600">Interest Rate</span>
                  <span className="text-sm font-medium">
                    {Number(advance.interestRate)}% per annum
                  </span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-sm text-gray-600">Status</span>
                  <span className="text-sm font-medium">{getStatusBadge()}</span>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Additional Details</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {advance.reason && (
                  <div className="py-2 border-b">
                    <span className="text-sm text-gray-600 block mb-1">Reason</span>
                    <span className="text-sm font-medium">{advance.reason}</span>
                  </div>
                )}
                {advance.approvedBy && (
                  <div className="py-2 border-b">
                    <span className="text-sm text-gray-600 block mb-1">Approved By</span>
                    <span className="text-sm font-medium">{advance.approvedBy}</span>
                  </div>
                )}
                {advance.approvalRef && (
                  <div className="py-2">
                    <span className="text-sm text-gray-600 block mb-1">
                      Approval Reference
                    </span>
                    <span className="text-sm font-medium">{advance.approvalRef}</span>
                  </div>
                )}
                {!advance.reason && !advance.approvedBy && !advance.approvalRef && (
                  <div className="text-center py-8 text-gray-400">
                    <FileText className="h-12 w-12 mx-auto mb-2" />
                    <p className="text-sm">No additional details provided</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Repayment Schedule */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Repayment Schedule</CardTitle>
              <CardDescription>
                Monthly breakdown of principal and interest payments
              </CardDescription>
            </CardHeader>
            <CardContent>
              {loadingSchedule ? (
                <div className="text-center py-8 text-gray-500">
                  <Clock className="h-8 w-8 mx-auto mb-2 animate-spin" />
                  <p className="text-sm">Loading schedule...</p>
                </div>
              ) : schedule.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 border-b-2 border-gray-200">
                      <tr>
                        <th className="px-4 py-3 text-left font-semibold text-gray-700">
                          Month
                        </th>
                        <th className="px-4 py-3 text-left font-semibold text-gray-700">
                          Date
                        </th>
                        <th className="px-4 py-3 text-right font-semibold text-gray-700">
                          Payment
                        </th>
                        <th className="px-4 py-3 text-right font-semibold text-gray-700">
                          Principal
                        </th>
                        <th className="px-4 py-3 text-right font-semibold text-gray-700">
                          Interest
                        </th>
                        <th className="px-4 py-3 text-right font-semibold text-gray-700">
                          Balance
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {schedule.map((item, index) => {
                        const isPaid = index < getMonthsPaid();
                        return (
                          <tr
                            key={item.month}
                            className={
                              isPaid
                                ? "bg-green-50"
                                : index === getMonthsPaid()
                                ? "bg-blue-50"
                                : ""
                            }
                          >
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                {isPaid && (
                                  <CheckCircle className="h-4 w-4 text-green-600" />
                                )}
                                Month {item.month}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-gray-600">
                              {formatDate(item.date)}
                            </td>
                            <td className="px-4 py-3 text-right font-medium">
                              {formatCurrency(item.repaymentAmount)}
                            </td>
                            <td className="px-4 py-3 text-right text-gray-600">
                              {formatCurrency(item.principalAmount)}
                            </td>
                            <td className="px-4 py-3 text-right text-orange-600">
                              {formatCurrency(item.interestAmount)}
                            </td>
                            <td className="px-4 py-3 text-right font-medium text-gray-900">
                              {formatCurrency(item.balanceAfter)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="text-center py-8 text-gray-400">
                  <AlertCircle className="h-12 w-12 mx-auto mb-2" />
                  <p className="text-sm">No repayment schedule available</p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Action Buttons */}
          <div className="flex items-center justify-between pt-4 border-t">
            <div className="flex gap-2">
              {canDelete() && (
                <Button
                  variant="destructive"
                  onClick={() => setShowDeleteConfirm(true)}
                  disabled={deleting}
                >
                  <Trash2 className="h-4 w-4 mr-2" />
                  Delete Advance
                </Button>
              )}
              {!canDelete() && Number(advance.amountRepaid) > 0 && (
                <p className="text-sm text-gray-500 italic">
                  Cannot delete or edit: Repayment has started (amount repaid: {Number(advance.amountRepaid).toLocaleString()})
                </p>
              )}
              {canDelete() && (
                <p className="text-xs text-gray-400 italic">
                  Note: Deletion not allowed if payroll records exist with this advance
                </p>
              )}
            </div>
            <div className="flex gap-2">
              {canEdit() && onEdit && (
                <Button variant="default" onClick={onEdit}>
                  <Edit2 className="h-4 w-4 mr-2" />
                  Edit
                </Button>
              )}
              <Button variant="outline" onClick={onClose}>
                Close
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Delete Confirmation Modal */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-[60]">
          <Card className="max-w-md w-full mx-4">
            <CardHeader>
              <div className="flex items-center gap-3">
                <AlertCircle className="h-6 w-6 text-red-600" />
                <CardTitle>Delete Salary Advance?</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-gray-700">
                Are you sure you want to delete this salary advance for{" "}
                <strong>
                  {advance.employee.firstName} {advance.employee.lastName}
                </strong>
                ?
              </p>
              <div className="bg-red-50 border border-red-200 rounded-lg p-3 space-y-2">
                <p className="text-sm text-red-800">
                  This action cannot be undone. The advance record and repayment schedule
                  will be permanently removed.
                </p>
                <p className="text-xs text-red-700">
                  Note: Deletion will fail if any payroll records (including drafts) exist
                  with deductions for this advance. Delete those payroll records first.
                </p>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  variant="outline"
                  onClick={() => setShowDeleteConfirm(false)}
                  disabled={deleting}
                >
                  Cancel
                </Button>
                <Button
                  variant="destructive"
                  onClick={handleDelete}
                  disabled={deleting}
                >
                  {deleting ? (
                    <>
                      <div className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full mr-2"></div>
                      Deleting...
                    </>
                  ) : (
                    <>
                      <Trash2 className="h-4 w-4 mr-2" />
                      Delete Advance
                    </>
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
};

export default SalaryAdvanceDetail;
