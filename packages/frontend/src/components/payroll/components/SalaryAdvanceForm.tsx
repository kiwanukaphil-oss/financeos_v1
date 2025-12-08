// FILE: packages/frontend/src/components/payroll/components/SalaryAdvanceForm.tsx
import React, { useState, useEffect } from "react";
import { X, Calculator, DollarSign, Calendar, AlertCircle, CheckCircle } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../ui/card";
import { Button } from "../../ui/button";
import { Input } from "../../ui/input";
import { Label } from "../../ui/label";
import { Textarea } from "../../ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../ui/select";
import { useToast } from "../../ui/toast";
import { API_URL, getAuthHeaders } from "../../../services/api";

interface Employee {
  id: string;
  employeeId: string;
  firstName: string;
  lastName: string;
  baseSalary?: number;
}

interface SalaryAdvanceFormProps {
  companyId: string;
  onClose: () => void;
  onSuccess: () => void;
  editingAdvance?: {
    id: string;
    advanceAmount: number;
    repaymentMonths: number;
    interestRate: number;
    startRepaymentDate: string;
    advanceDate: string;
    reason?: string;
    approvedBy?: string;
    approvalRef?: string;
    employee: {
      id: string;
      employeeId: string;
      firstName: string;
      lastName: string;
      baseSalary?: number;
    };
  } | null;
}

interface AdvanceCalculation {
  monthlyRepayment: number;
  totalInterest: number;
  totalRepayment: number;
}

const SalaryAdvanceForm: React.FC<SalaryAdvanceFormProps> = ({
  companyId,
  onClose,
  onSuccess,
  editingAdvance,
}) => {
  const { addToast } = useToast();
  const isEditMode = !!editingAdvance;

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loadingEmployees, setLoadingEmployees] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Form fields
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(
    editingAdvance?.employee || null
  );
  const [advanceAmount, setAdvanceAmount] = useState(
    editingAdvance?.advanceAmount?.toString() || ""
  );
  const [repaymentMonths, setRepaymentMonths] = useState(
    editingAdvance?.repaymentMonths?.toString() || "6"
  );
  const [interestRate, setInterestRate] = useState(
    editingAdvance?.interestRate?.toString() || "0"
  );
  const [startRepaymentDate, setStartRepaymentDate] = useState(
    editingAdvance?.startRepaymentDate
      ? new Date(editingAdvance.startRepaymentDate).toISOString().split("T")[0]
      : ""
  );
  const [advanceDate, setAdvanceDate] = useState(
    editingAdvance?.advanceDate
      ? new Date(editingAdvance.advanceDate).toISOString().split("T")[0]
      : new Date().toISOString().split("T")[0]
  );
  const [reason, setReason] = useState(editingAdvance?.reason || "");
  const [approvedBy, setApprovedBy] = useState(editingAdvance?.approvedBy || "");
  const [approvalRef, setApprovalRef] = useState(editingAdvance?.approvalRef || "");

  // Calculated values
  const [calculation, setCalculation] = useState<AdvanceCalculation | null>(null);

  useEffect(() => {
    if (!isEditMode) {
      loadEmployees();
    }
    // Set default repayment start date to next month if not editing
    if (!editingAdvance && !startRepaymentDate) {
      const nextMonth = new Date();
      nextMonth.setMonth(nextMonth.getMonth() + 1);
      nextMonth.setDate(1);
      setStartRepaymentDate(nextMonth.toISOString().split("T")[0]);
    }
  }, []);

  useEffect(() => {
    if (advanceAmount && repaymentMonths) {
      calculateRepayment();
    }
  }, [advanceAmount, repaymentMonths, interestRate]);

  const loadEmployees = async () => {
    setLoadingEmployees(true);
    try {
      const response = await fetch(
        `${API_URL}/api/payroll/employees?companyId=${companyId}&status=active&pageSize=1000`,
        { headers: getAuthHeaders() }
      );
      const data = await response.json();
      if (data.success) {
        setEmployees(data.employees || []);
      }
    } catch (error) {
      console.error("Failed to load employees:", error);
      addToast({
        type: "error",
        title: "Load Failed",
        description: "Failed to load employees",
      });
    } finally {
      setLoadingEmployees(false);
    }
  };

  const calculateRepayment = () => {
    const principal = parseFloat(advanceAmount) || 0;
    const months = parseInt(repaymentMonths) || 1;
    const annualRate = parseFloat(interestRate) || 0;

    // Simple interest calculation
    const totalInterest = principal * (annualRate / 100) * (months / 12);
    const totalRepayment = principal + totalInterest;
    const monthlyRepayment = totalRepayment / months;

    setCalculation({
      monthlyRepayment: Math.round(monthlyRepayment),
      totalInterest: Math.round(totalInterest),
      totalRepayment: Math.round(totalRepayment),
    });
  };

  const validateForm = (): string | null => {
    if (!selectedEmployee) return "Please select an employee";
    if (!advanceAmount || parseFloat(advanceAmount) <= 0) {
      return "Please enter a valid advance amount";
    }
    if (!repaymentMonths || parseInt(repaymentMonths) <= 0) {
      return "Please enter valid repayment months";
    }
    if (!startRepaymentDate) return "Please select a repayment start date";

    const amount = parseFloat(advanceAmount);
    const maxAdvance = selectedEmployee.baseSalary
      ? selectedEmployee.baseSalary * 3
      : 10000000;

    if (amount > maxAdvance) {
      return `Advance amount exceeds maximum allowed (3x base salary: ${maxAdvance.toLocaleString()})`;
    }

    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const validationError = validateForm();
    if (validationError) {
      addToast({
        type: "warning",
        title: "Validation Error",
        description: validationError,
      });
      return;
    }

    setSubmitting(true);
    try {
      const url = isEditMode
        ? `${API_URL}/api/payroll/advances/${editingAdvance!.id}`
        : `${API_URL}/api/payroll/advances`;

      const method = isEditMode ? "PUT" : "POST";

      const requestBody: any = {
        advanceAmount: parseFloat(advanceAmount),
        repaymentMonths: parseInt(repaymentMonths),
        interestRate: parseFloat(interestRate),
        startRepaymentDate,
        advanceDate,
        reason: reason || undefined,
        approvedBy: approvedBy || undefined,
        approvalRef: approvalRef || undefined,
      };

      // Only include employeeId and companyId for create
      if (!isEditMode) {
        requestBody.employeeId = selectedEmployee!.id;
        requestBody.companyId = companyId;
      }

      const response = await fetch(url, {
        method,
        headers: getAuthHeaders(),
        body: JSON.stringify(requestBody),
      });

      const data = await response.json();

      if (data.success) {
        addToast({
          type: "success",
          title: isEditMode ? "Advance Updated" : "Advance Created",
          description: isEditMode
            ? "Salary advance has been updated successfully"
            : `Salary advance of ${parseFloat(advanceAmount).toLocaleString()} created successfully`,
          duration: 5000,
        });
        onSuccess();
      } else {
        addToast({
          type: "error",
          title: isEditMode ? "Update Failed" : "Creation Failed",
          description: data.error || `Failed to ${isEditMode ? "update" : "create"} salary advance`,
        });
      }
    } catch (error) {
      console.error(`Failed to ${isEditMode ? "update" : "create"} advance:`, error);
      addToast({
        type: "error",
        title: isEditMode ? "Update Failed" : "Creation Failed",
        description: "An unexpected error occurred",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const formatCurrency = (amount: number): string => {
    return new Intl.NumberFormat("en-US", {
      style: "decimal",
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4 overflow-y-auto">
      <Card className="max-w-4xl w-full my-8">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>{isEditMode ? "Edit Salary Advance" : "Create Salary Advance"}</CardTitle>
              <CardDescription>
                {isEditMode
                  ? "Update salary advance details (only before repayment starts)"
                  : "Provide an advance payment to an employee with automatic repayment tracking"}
              </CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={onClose}>
              <X className="h-4 w-4" />
            </Button>
          </div>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Left Column - Main Form */}
              <div className="lg:col-span-2 space-y-4">
                {/* Employee Selection */}
                <div>
                  <Label htmlFor="employee">Employee *</Label>
                  {isEditMode ? (
                    <div className="mt-1 p-3 border border-gray-300 rounded-md bg-gray-50">
                      <p className="text-sm font-medium text-gray-900">
                        {selectedEmployee?.employeeId} - {selectedEmployee?.firstName}{" "}
                        {selectedEmployee?.lastName}
                      </p>
                      {selectedEmployee?.baseSalary && (
                        <p className="text-xs text-gray-500 mt-1">
                          Salary: {formatCurrency(selectedEmployee.baseSalary)}
                        </p>
                      )}
                    </div>
                  ) : (
                    <Select
                      value={selectedEmployee?.id || ""}
                      onValueChange={(value) => {
                        const emp = employees.find((e) => e.id === value);
                        setSelectedEmployee(emp || null);
                      }}
                    >
                      <SelectTrigger className="mt-1">
                        <SelectValue placeholder="Select employee" />
                      </SelectTrigger>
                      <SelectContent>
                        {loadingEmployees ? (
                          <SelectItem value="loading" disabled>
                            Loading employees...
                          </SelectItem>
                        ) : employees.length === 0 ? (
                          <SelectItem value="none" disabled>
                            No active employees found
                          </SelectItem>
                        ) : (
                          employees.map((emp) => (
                            <SelectItem key={emp.id} value={emp.id}>
                              {emp.employeeId} - {emp.firstName} {emp.lastName}
                              {emp.baseSalary && ` (Salary: ${formatCurrency(emp.baseSalary)})`}
                            </SelectItem>
                          ))
                        )}
                      </SelectContent>
                    </Select>
                  )}
                  {!isEditMode && selectedEmployee?.baseSalary && (
                    <p className="text-xs text-gray-500 mt-1">
                      Base Salary: {formatCurrency(selectedEmployee.baseSalary)} | Max
                      Advance: {formatCurrency(selectedEmployee.baseSalary * 3)}
                    </p>
                  )}
                </div>

                {/* Advance Amount */}
                <div>
                  <Label htmlFor="amount">Advance Amount *</Label>
                  <div className="relative mt-1">
                    <DollarSign className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <Input
                      id="amount"
                      type="number"
                      value={advanceAmount}
                      onChange={(e) => setAdvanceAmount(e.target.value)}
                      placeholder="Enter amount"
                      className="pl-10"
                      min="0"
                      step="1000"
                    />
                  </div>
                </div>

                {/* Repayment Terms */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="months">Repayment Period *</Label>
                    <Select value={repaymentMonths} onValueChange={setRepaymentMonths}>
                      <SelectTrigger className="mt-1">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="1">1 month</SelectItem>
                        <SelectItem value="2">2 months</SelectItem>
                        <SelectItem value="3">3 months</SelectItem>
                        <SelectItem value="4">4 months</SelectItem>
                        <SelectItem value="6">6 months</SelectItem>
                        <SelectItem value="12">12 months</SelectItem>
                        <SelectItem value="18">18 months</SelectItem>
                        <SelectItem value="24">24 months</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Label htmlFor="interest">Interest Rate (% p.a.)</Label>
                    <Input
                      id="interest"
                      type="number"
                      value={interestRate}
                      onChange={(e) => setInterestRate(e.target.value)}
                      placeholder="0"
                      className="mt-1"
                      min="0"
                      max="100"
                      step="0.1"
                    />
                  </div>
                </div>

                {/* Dates */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="advanceDate">Advance Date</Label>
                    <Input
                      id="advanceDate"
                      type="date"
                      value={advanceDate}
                      onChange={(e) => setAdvanceDate(e.target.value)}
                      className="mt-1"
                    />
                  </div>

                  <div>
                    <Label htmlFor="startDate">Repayment Start Date *</Label>
                    <Input
                      id="startDate"
                      type="date"
                      value={startRepaymentDate}
                      onChange={(e) => setStartRepaymentDate(e.target.value)}
                      className="mt-1"
                    />
                  </div>
                </div>

                {/* Reason */}
                <div>
                  <Label htmlFor="reason">Reason</Label>
                  <Textarea
                    id="reason"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Enter reason for advance (optional)"
                    className="mt-1"
                    rows={2}
                  />
                </div>

                {/* Approval Details */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="approvedBy">Approved By</Label>
                    <Input
                      id="approvedBy"
                      type="text"
                      value={approvedBy}
                      onChange={(e) => setApprovedBy(e.target.value)}
                      placeholder="Approver name (optional)"
                      className="mt-1"
                    />
                  </div>

                  <div>
                    <Label htmlFor="approvalRef">Approval Reference</Label>
                    <Input
                      id="approvalRef"
                      type="text"
                      value={approvalRef}
                      onChange={(e) => setApprovalRef(e.target.value)}
                      placeholder="Reference number (optional)"
                      className="mt-1"
                    />
                  </div>
                </div>
              </div>

              {/* Right Column - Calculation Preview */}
              <div className="lg:col-span-1">
                <Card className="bg-gradient-to-br from-blue-50 to-indigo-50 border-blue-200 sticky top-4">
                  <CardHeader className="pb-3">
                    <div className="flex items-center gap-2">
                      <Calculator className="h-5 w-5 text-blue-600" />
                      <CardTitle className="text-base">Repayment Preview</CardTitle>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {calculation ? (
                      <>
                        <div className="space-y-3">
                          <div className="bg-white rounded-lg p-3 border border-blue-200">
                            <p className="text-xs text-gray-600 mb-1">Monthly Payment</p>
                            <p className="text-2xl font-bold text-blue-600">
                              {formatCurrency(calculation.monthlyRepayment)}
                            </p>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div className="bg-white rounded-lg p-3 border border-blue-200">
                              <p className="text-xs text-gray-600 mb-1">Principal</p>
                              <p className="text-sm font-bold text-gray-900">
                                {formatCurrency(parseFloat(advanceAmount) || 0)}
                              </p>
                            </div>

                            <div className="bg-white rounded-lg p-3 border border-blue-200">
                              <p className="text-xs text-gray-600 mb-1">Interest</p>
                              <p className="text-sm font-bold text-orange-600">
                                {formatCurrency(calculation.totalInterest)}
                              </p>
                            </div>
                          </div>

                          <div className="bg-white rounded-lg p-3 border border-blue-200">
                            <p className="text-xs text-gray-600 mb-1">Total Repayment</p>
                            <p className="text-lg font-bold text-gray-900">
                              {formatCurrency(calculation.totalRepayment)}
                            </p>
                            <p className="text-xs text-gray-500 mt-1">
                              over {repaymentMonths} months
                            </p>
                          </div>
                        </div>

                        <div className="bg-blue-100 rounded-lg p-3 border border-blue-300">
                          <div className="flex items-start gap-2">
                            <CheckCircle className="h-4 w-4 text-blue-600 flex-shrink-0 mt-0.5" />
                            <div className="text-xs text-blue-800">
                              <p className="font-semibold mb-1">Automatic Deduction</p>
                              <p>
                                {formatCurrency(calculation.monthlyRepayment)} will be
                                automatically deducted from payroll each month
                              </p>
                            </div>
                          </div>
                        </div>
                      </>
                    ) : (
                      <div className="text-center py-8 text-gray-500">
                        <Calculator className="h-12 w-12 mx-auto mb-2 text-gray-400" />
                        <p className="text-sm">Enter advance amount to see calculation</p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center justify-between pt-4 border-t">
              <div className="text-sm text-gray-600">
                <AlertCircle className="h-4 w-4 inline mr-1" />
                Fields marked with * are required
              </div>
              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
                  Cancel
                </Button>
                <Button type="submit" disabled={submitting || !calculation}>
                  {submitting
                    ? isEditMode
                      ? "Updating..."
                      : "Creating..."
                    : isEditMode
                    ? "Update Advance"
                    : "Create Advance"}
                </Button>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
};

export default SalaryAdvanceForm;
