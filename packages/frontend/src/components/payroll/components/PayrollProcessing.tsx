// FILE: packages/frontend/src/components/payroll/components/PayrollProcessing.tsx
import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  Upload,
  Download,
  DollarSign,
  Calendar,
  FileText,
  AlertCircle,
  CheckCircle,
  TrendingUp,
  Trash2,
  Eye,
  Send,
  Check,
  FileCheck,
  Ban,
  History,
  RefreshCw,
} from "lucide-react";
import html2pdf from "html2pdf.js";
import BulkImportPayrollModal from "./modals/BulkImportPayrollModal";
import DeletePeriodConfirmModal from "./modals/DeletePeriodConfirmModal";
import PayslipViewerModal from "./modals/PayslipViewerModal";
import BankFileGenerationModal from "./modals/BankFileGenerationModal";
import { useToast } from "../../ui/toast";
import { useUserId } from "../../../contexts/AuthContext";
import { PayrollTableSkeleton, CompanyLoadingSkeleton, SummaryCardsSkeleton } from "./skeletons/PayrollSkeletons";

interface PayrollRecord {
  id: string;
  employeeId: string;
  employee: {
    employeeId: string;
    firstName: string;
    lastName: string;
    expenseClassification: string;
    employmentType?: string;
  };
  period: string;
  payDate: string;
  grossSalary: number;
  nssf: number;
  paye: number;
  wht: number;
  savings: number;
  advanceRepayment: number;
  otherDeductions: number;
  netPay: number;
  status: string;
  employeeSnapshot?: {
    employeeId: string;
    firstName: string;
    lastName: string;
    jobTitle?: string;
    department?: string;
    employmentType: string;
  };
  taxRatesSnapshot?: {
    jurisdiction: string;
    nssfRate?: number;
    payeTaxConfig?: string;
  };
}

interface Company {
  id: string;
  name: string;
  code?: string;
  address?: string;
  city?: string;
  country?: string;
  phone?: string;
  email?: string;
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
}

interface PayrollProcessingProps {
  selectedCompanyId: string;
  initialPeriod?: string;
}

const PayrollProcessing: React.FC<PayrollProcessingProps> = ({ selectedCompanyId, initialPeriod }) => {
  const { addToast } = useToast();
  const userId = useUserId();
  const [records, setRecords] = useState<PayrollRecord[]>([]);
  const [summary, setSummary] = useState<PayrollSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedPeriod, setSelectedPeriod] = useState<string>(initialPeriod || "");
  const [bulkImportFile, setBulkImportFile] = useState<File | null>(null);
  const [showBulkImport, setShowBulkImport] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [selectedPayslip, setSelectedPayslip] = useState<PayrollRecord | null>(null);
  const [company, setCompany] = useState<Company | null>(null);
  const [loadingCompany, setLoadingCompany] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  // Status workflow state
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [processingBulk, setProcessingBulk] = useState(false);
  const [approvingBulk, setApprovingBulk] = useState(false);
  const [showBankFileModal, setShowBankFileModal] = useState(false);
  const [showReverseModal, setShowReverseModal] = useState(false);
  const [selectedRecordForReverse, setSelectedRecordForReverse] = useState<PayrollRecord | null>(null);
  const [reverseReason, setReverseReason] = useState("");
  const [periodStatusSummary, setPeriodStatusSummary] = useState<any>(null);

  const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3001";

  // Update selected period when initialPeriod changes (from parent)
  useEffect(() => {
    if (initialPeriod && initialPeriod !== selectedPeriod) {
      setSelectedPeriod(initialPeriod);
    }
  }, [initialPeriod]);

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

  // Load payroll records
  const loadPayroll = async () => {
    if (!selectedCompanyId || !selectedPeriod) return;

    setLoading(true);
    try {
      const response = await fetch(
        `${API_URL}/api/payroll/records/${selectedPeriod}?companyId=${selectedCompanyId}`
      );
      const data = await response.json();

      if (data.success) {
        setRecords(data.records);
      }
    } catch (error) {
      console.error("Failed to load payroll:", error);
    } finally {
      setLoading(false);
    }
  };

  // Load payroll summary
  const loadSummary = async () => {
    if (!selectedCompanyId || !selectedPeriod) return;

    try {
      const response = await fetch(
        `${API_URL}/api/payroll/summary/${selectedPeriod}?companyId=${selectedCompanyId}`
      );
      const data = await response.json();

      if (data.success) {
        setSummary(data.summary);
      }
    } catch (error) {
      console.error("Failed to load summary:", error);
    }
  };

  // Load company information
  const loadCompany = async () => {
    if (!selectedCompanyId) return;

    setLoadingCompany(true);
    try {
      const response = await fetch(`${API_URL}/api/companies/${selectedCompanyId}`);
      const data = await response.json();

      if (data.success) {
        setCompany(data.company);
      }
    } catch (error) {
      console.error("Failed to load company:", error);
    } finally {
      setLoadingCompany(false);
    }
  };

  useEffect(() => {
    loadPayroll();
    loadSummary();
  }, [selectedCompanyId, selectedPeriod]);

  useEffect(() => {
    loadCompany();
  }, [selectedCompanyId]);

  const handleBulkImport = async () => {
    if (!bulkImportFile || !selectedCompanyId || !selectedPeriod) {
      addToast({
        type: "warning",
        title: "Missing Information",
        description: "Please select a file, company, and period",
      });
      return;
    }

    const formData = new FormData();
    formData.append("file", bulkImportFile);
    formData.append("companyId", selectedCompanyId);
    formData.append("period", selectedPeriod);
    formData.append("payDate", new Date().toISOString());

    try {
      const response = await fetch(`${API_URL}/api/payroll/bulk-import`, {
        method: "POST",
        body: formData,
      });

      const data = await response.json();

      if (data.success) {
        addToast({
          type: data.data.failed > 0 ? "warning" : "success",
          title: "Import Complete",
          description: `${data.data.success} succeeded, ${data.data.failed} failed`,
          duration: 7000,
        });
        if (data.data.errors.length > 0) {
          console.error("Import errors:", data.data.errors);
        }
        loadPayroll();
        loadSummary();
        setShowBulkImport(false);
        setBulkImportFile(null);
      } else {
        addToast({
          type: "error",
          title: "Import Failed",
          description: data.error || "Failed to import payroll data",
        });
      }
    } catch (error) {
      console.error("Failed to import payroll:", error);
      addToast({
        type: "error",
        title: "Import Failed",
        description: "An unexpected error occurred during import",
      });
    }
  };

  const handleDeleteRecord = async (record: PayrollRecord) => {
    if (!confirm(`Delete payroll record for ${record.employee.firstName} ${record.employee.lastName} (${selectedPeriod})?`)) {
      return;
    }

    try {
      const response = await fetch(
        `${API_URL}/api/payroll/records/${record.employeeId}/${selectedPeriod}`,
        {
          method: "DELETE",
        }
      );

      const data = await response.json();

      if (data.success) {
        addToast({
          type: "success",
          title: "Record Deleted",
          description: `Payroll record for ${record.employee.firstName} ${record.employee.lastName} deleted successfully`,
        });
        loadPayroll();
        loadSummary();
      } else {
        addToast({
          type: "error",
          title: "Delete Failed",
          description: data.error || "Failed to delete record",
        });
      }
    } catch (error) {
      console.error("Failed to delete record:", error);
      addToast({
        type: "error",
        title: "Delete Failed",
        description: "An unexpected error occurred",
      });
    }
  };

  const handleDeletePeriodPayroll = async () => {
    if (!selectedCompanyId || !selectedPeriod) {
      addToast({
        type: "warning",
        title: "Missing Information",
        description: "Please select a period",
      });
      return;
    }

    setDeleting(true);
    let successCount = 0;
    let failCount = 0;

    try {
      // Delete each record in the period
      for (const record of records) {
        try {
          const response = await fetch(
            `${API_URL}/api/payroll/records/${record.employeeId}/${selectedPeriod}`,
            {
              method: "DELETE",
            }
          );

          const data = await response.json();
          if (data.success) {
            successCount++;
          } else {
            failCount++;
          }
        } catch (error) {
          failCount++;
        }
      }

      if (failCount === 0) {
        addToast({
          type: "success",
          title: "All Records Deleted",
          description: `Successfully deleted all ${successCount} payroll records for period ${selectedPeriod}`,
          duration: 7000,
        });
      } else {
        addToast({
          type: "warning",
          title: "Partial Deletion",
          description: `Deleted ${successCount} records, ${failCount} failed. Check console for details.`,
          duration: 7000,
        });
      }

      setShowDeleteConfirm(false);
      loadPayroll();
      loadSummary();
    } catch (error) {
      console.error("Failed to delete payroll records:", error);
      addToast({
        type: "error",
        title: "Delete Failed",
        description: "Failed to delete payroll records",
      });
    } finally {
      setDeleting(false);
    }
  };

  const formatCurrency = (amount: number) => {
    return `UGX ${amount.toLocaleString()}`;
  };

  // Status workflow helper functions
  const getStatusBadge = (status: string) => {
    const badges: Record<string, {color: string; icon: any; label: string}> = {
      draft: { color: "bg-gray-100 text-gray-800 border-gray-300", icon: FileText, label: "Draft" },
      processed: { color: "bg-blue-100 text-blue-800 border-blue-300", icon: Send, label: "Processed" },
      approved: { color: "bg-green-100 text-green-800 border-green-300", icon: CheckCircle, label: "Approved" },
      paid: { color: "bg-purple-100 text-purple-800 border-purple-300", icon: Check, label: "Paid" },
      reversed: { color: "bg-red-100 text-red-800 border-red-300", icon: Ban, label: "Reversed" },
    };
    const badge = badges[status] || badges.draft;
    const Icon = badge.icon;
    return (
      <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium border ${badge.color}`}>
        <Icon className="h-3 w-3 mr-1" />
        {badge.label}
      </span>
    );
  };

  // Filter records - MEMOIZED to prevent re-filtering on every render
  // Only recalculates when records or statusFilter changes
  const filteredRecords = useMemo(() => {
    return statusFilter === "all"
      ? records
      : records.filter(r => r.status === statusFilter);
  }, [records, statusFilter]);

  // Status counts - MEMOIZED expensive reduce operation
  // Only recalculates when records array changes
  const statusCounts = useMemo(() => {
    return records.reduce((acc: Record<string, number>, r) => {
      acc[r.status] = (acc[r.status] || 0) + 1;
      return acc;
    }, {});
  }, [records]);

  // Bulk Process: draft → processed
  const handleBulkProcess = async () => {
    if (!confirm(`Process all draft records for period ${selectedPeriod}? This will submit them for review.`)) {
      return;
    }

    setProcessingBulk(true);
    try {
      const response = await fetch(`${API_URL}/api/payroll/bulk/process`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId: selectedCompanyId,
          period: selectedPeriod,
          userId: userId || "system",
        }),
      });

      const data = await response.json();

      if (data.success) {
        addToast({
          type: "success",
          title: "Records Processed",
          description: `Successfully processed ${data.count} payroll records`,
        });
        loadPayroll();
        loadSummary();
      } else {
        addToast({
          type: "error",
          title: "Processing Failed",
          description: data.error || "Failed to process records",
        });
      }
    } catch (error) {
      console.error("Failed to bulk process:", error);
      addToast({
        type: "error",
        title: "Processing Failed",
        description: "An unexpected error occurred",
      });
    } finally {
      setProcessingBulk(false);
    }
  };

  // Bulk Approve: processed → approved
  const handleBulkApprove = async () => {
    if (!confirm(`Approve all processed records for period ${selectedPeriod}? This will mark them as ready for payment.`)) {
      return;
    }

    setApprovingBulk(true);
    try {
      const response = await fetch(`${API_URL}/api/payroll/bulk/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId: selectedCompanyId,
          period: selectedPeriod,
          userId: userId || "system",
        }),
      });

      const data = await response.json();

      if (data.success) {
        addToast({
          type: "success",
          title: "Records Approved",
          description: `Successfully approved ${data.count} payroll records`,
        });
        loadPayroll();
        loadSummary();
      } else {
        addToast({
          type: "error",
          title: "Approval Failed",
          description: data.error || "Failed to approve records",
        });
      }
    } catch (error) {
      console.error("Failed to bulk approve:", error);
      addToast({
        type: "error",
        title: "Approval Failed",
        description: "An unexpected error occurred",
      });
    } finally {
      setApprovingBulk(false);
    }
  };

  // Generate Bank File: approved → paid (THE LOCK POINT)
  const handleGenerateBankFile = async (paymentMethod: string) => {
    if (!confirm(`Generate bank file for ${paymentMethod}? This will LOCK all approved records as PAID and make them IMMUTABLE.`)) {
      return;
    }

    try {
      const response = await fetch(`${API_URL}/api/payroll/bank-file/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId: selectedCompanyId,
          period: selectedPeriod,
          paymentMethod,
          userId: userId || "system",
          payDate: new Date().toISOString(),
        }),
      });

      const data = await response.json();

      if (data.success) {
        addToast({
          type: "success",
          title: "Bank File Generated",
          description: `${data.recordCount} records locked | Total: ${formatCurrency(Number(data.totalAmount))} | File: ${data.bankFile.fileName}`,
          duration: 10000,
        });
        setShowBankFileModal(false);
        loadPayroll();
        loadSummary();
      } else {
        addToast({
          type: "error",
          title: "Generation Failed",
          description: data.error || "Failed to generate bank file",
        });
      }
    } catch (error) {
      console.error("Failed to generate bank file:", error);
      addToast({
        type: "error",
        title: "Generation Failed",
        description: "An unexpected error occurred",
      });
    }
  };

  const handleViewPayslip = (record: PayrollRecord) => {
    setSelectedPayslip(record);
  };

  const handlePrintPayslip = () => {
    const printContent = document.getElementById("payslip-content");
    if (!printContent) return;

    const printWindow = window.open("", "_blank");
    if (!printWindow) return;

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Payslip - ${selectedPayslip?.employee.firstName} ${selectedPayslip?.employee.lastName}</title>
          <style>
            body {
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
              margin: 0;
              padding: 20px;
            }
            @media print {
              body { margin: 0; }
              @page { margin: 1cm; }
            }
          </style>
        </head>
        <body>
          ${printContent.outerHTML}
        </body>
      </html>
    `);

    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
      printWindow.close();
    }, 250);
  };

  const handleExportPdf = async () => {
    if (!selectedPayslip) return;

    setExportingPdf(true);
    try {
      const element = document.getElementById("payslip-content");
      if (!element) {
        console.error("Payslip content not found");
        return;
      }

      const opt = {
        margin: [10, 10, 10, 10] as [number, number, number, number],
        filename: `Payslip_${selectedPayslip.employee.firstName}_${selectedPayslip.employee.lastName}_${selectedPayslip.period}.pdf`,
        image: { type: "jpeg" as const, quality: 0.98 },
        html2canvas: {
          scale: 2,
          useCORS: true,
          letterRendering: true
        },
        jsPDF: {
          unit: "mm" as const,
          format: "a4" as const,
          orientation: "portrait" as const
        },
      };

      await html2pdf().set(opt).from(element).save();
    } catch (error) {
      console.error("Failed to export PDF:", error);
      addToast({
        type: "error",
        title: "Export Failed",
        description: "Failed to export PDF. Please try again.",
      });
    } finally {
      setExportingPdf(false);
    }
  };

  const handleExportPayroll = async () => {
    if (!selectedCompanyId || !selectedPeriod || filteredRecords.length === 0) {
      addToast({
        type: "warning",
        title: "No Data to Export",
        description: "No payroll records found for export",
      });
      return;
    }

    try {
      const response = await fetch(
        `${API_URL}/api/payroll/export/${selectedPeriod}?companyId=${selectedCompanyId}`,
        {
          method: "GET",
        }
      );

      if (!response.ok) {
        // Try to parse error message from response
        const contentType = response.headers.get("content-type");
        if (contentType && contentType.includes("application/json")) {
          const errorData = await response.json();
          addToast({
            type: "error",
            title: "Export Failed",
            description: errorData.error || "Failed to export payroll",
          });
        } else {
          addToast({
            type: "error",
            title: "Export Failed",
            description: "Failed to export payroll. Please try again.",
          });
        }
        return;
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Payroll_${selectedPeriod}_${new Date().toISOString().split('T')[0]}.xlsx`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      addToast({
        type: "success",
        title: "Export Complete",
        description: "Payroll data exported to Excel successfully",
      });
    } catch (error) {
      console.error("Failed to export payroll:", error);
      addToast({
        type: "error",
        title: "Export Failed",
        description: "An unexpected error occurred during export",
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Period Selector */}
      <div className="bg-white rounded-lg shadow p-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between space-y-4 lg:space-y-0">
          <div className="flex items-center space-x-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Period</label>
              <select
                value={selectedPeriod}
                onChange={(e) => setSelectedPeriod(e.target.value)}
                className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Select Period</option>
                {getPeriodOptions().map((period) => (
                  <option key={period} value={period}>
                    {period}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setShowBulkImport(true)}
              className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              <Upload className="h-4 w-4 mr-2" />
              Bulk Import
            </button>
            <button
              onClick={handleExportPayroll}
              disabled={!selectedPeriod || filteredRecords.length === 0}
              className="flex items-center px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Download className="h-4 w-4 mr-2" />
              Export to Excel
            </button>
            {records.length > 0 && selectedPeriod && (
              <button
                onClick={() => setShowDeleteConfirm(true)}
                className="flex items-center px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
              >
                <Trash2 className="h-4 w-4 mr-2" />
                Delete Period
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Status Workflow Actions */}
      {records.length > 0 && selectedPeriod && (
        <div className="bg-gradient-to-r from-blue-50 to-purple-50 rounded-lg shadow-md p-6 border border-blue-200">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-lg font-semibold text-gray-900 flex items-center">
                <FileCheck className="h-5 w-5 mr-2 text-blue-600" />
                Payroll Status Workflow
              </h3>
              <p className="text-sm text-gray-600 mt-1">
                Draft → Processed → Approved → Paid (Locked)
              </p>
            </div>
          </div>

          {/* Visual Progress Indicator */}
          <div className="mb-6">
            <div className="flex items-center justify-between">
              {/* Draft */}
              <div className="flex-1 flex flex-col items-center">
                <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                  statusCounts.draft > 0 ? 'bg-gray-600 ring-4 ring-gray-200' : 'bg-gray-300'
                }`}>
                  <FileText className="h-5 w-5 text-white" />
                </div>
                <div className="text-xs font-medium text-gray-700 mt-2">Draft</div>
                {statusCounts.draft > 0 && (
                  <div className="text-xs text-gray-600 mt-1 bg-white px-2 py-1 rounded-full shadow-sm">
                    {statusCounts.draft} records
                  </div>
                )}
              </div>

              {/* Arrow */}
              <div className={`flex-1 h-1 ${statusCounts.processed > 0 || statusCounts.approved > 0 || statusCounts.paid > 0 ? 'bg-blue-400' : 'bg-gray-300'}`}></div>

              {/* Processed */}
              <div className="flex-1 flex flex-col items-center">
                <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                  statusCounts.processed > 0 ? 'bg-blue-600 ring-4 ring-blue-200' : 'bg-gray-300'
                }`}>
                  <Send className="h-5 w-5 text-white" />
                </div>
                <div className="text-xs font-medium text-gray-700 mt-2">Processed</div>
                {statusCounts.processed > 0 && (
                  <div className="text-xs text-gray-600 mt-1 bg-white px-2 py-1 rounded-full shadow-sm">
                    {statusCounts.processed} records
                  </div>
                )}
              </div>

              {/* Arrow */}
              <div className={`flex-1 h-1 ${statusCounts.approved > 0 || statusCounts.paid > 0 ? 'bg-green-400' : 'bg-gray-300'}`}></div>

              {/* Approved */}
              <div className="flex-1 flex flex-col items-center">
                <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                  statusCounts.approved > 0 ? 'bg-green-600 ring-4 ring-green-200' : 'bg-gray-300'
                }`}>
                  <CheckCircle className="h-5 w-5 text-white" />
                </div>
                <div className="text-xs font-medium text-gray-700 mt-2">Approved</div>
                {statusCounts.approved > 0 && (
                  <div className="text-xs text-gray-600 mt-1 bg-white px-2 py-1 rounded-full shadow-sm">
                    {statusCounts.approved} records
                  </div>
                )}
              </div>

              {/* Arrow */}
              <div className={`flex-1 h-1 ${statusCounts.paid > 0 ? 'bg-purple-400' : 'bg-gray-300'}`}></div>

              {/* Paid */}
              <div className="flex-1 flex flex-col items-center">
                <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                  statusCounts.paid > 0 ? 'bg-purple-600 ring-4 ring-purple-200' : 'bg-gray-300'
                }`}>
                  <Check className="h-5 w-5 text-white" />
                </div>
                <div className="text-xs font-medium text-gray-700 mt-2">Paid</div>
                {statusCounts.paid > 0 && (
                  <div className="text-xs text-gray-600 mt-1 bg-white px-2 py-1 rounded-full shadow-sm">
                    {statusCounts.paid} records
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Status counts */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-4">
            <div className="bg-white rounded-lg p-3 border border-gray-200">
              <div className="text-xs text-gray-600 mb-1">Draft</div>
              <div className="text-2xl font-bold text-gray-900">{statusCounts.draft || 0}</div>
            </div>
            <div className="bg-white rounded-lg p-3 border border-blue-200">
              <div className="text-xs text-blue-600 mb-1">Processed</div>
              <div className="text-2xl font-bold text-blue-900">{statusCounts.processed || 0}</div>
            </div>
            <div className="bg-white rounded-lg p-3 border border-green-200">
              <div className="text-xs text-green-600 mb-1">Approved</div>
              <div className="text-2xl font-bold text-green-900">{statusCounts.approved || 0}</div>
            </div>
            <div className="bg-white rounded-lg p-3 border border-purple-200">
              <div className="text-xs text-purple-600 mb-1">Paid</div>
              <div className="text-2xl font-bold text-purple-900">{statusCounts.paid || 0}</div>
            </div>
            <div className="bg-white rounded-lg p-3 border border-red-200">
              <div className="text-xs text-red-600 mb-1">Reversed</div>
              <div className="text-2xl font-bold text-red-900">{statusCounts.reversed || 0}</div>
            </div>
          </div>

          {/* Workflow action buttons */}
          <div className="flex flex-wrap gap-3">
            {statusCounts.draft > 0 && (
              <button
                onClick={handleBulkProcess}
                disabled={processingBulk}
                className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {processingBulk ? (
                  <>
                    <div className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full mr-2"></div>
                    Processing...
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4 mr-2" />
                    Process All Drafts ({statusCounts.draft})
                  </>
                )}
              </button>
            )}

            {statusCounts.processed > 0 && (
              <button
                onClick={handleBulkApprove}
                disabled={approvingBulk}
                className="flex items-center px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {approvingBulk ? (
                  <>
                    <div className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full mr-2"></div>
                    Approving...
                  </>
                ) : (
                  <>
                    <CheckCircle className="h-4 w-4 mr-2" />
                    Approve All Processed ({statusCounts.processed})
                  </>
                )}
              </button>
            )}

            {statusCounts.approved > 0 && (
              <button
                onClick={() => setShowBankFileModal(true)}
                className="flex items-center px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors"
              >
                <FileCheck className="h-4 w-4 mr-2" />
                Generate Bank File ({statusCounts.approved})
              </button>
            )}

            {/* Status filter */}
            <div className="ml-auto">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="all">All Status ({records.length})</option>
                <option value="draft">Draft ({statusCounts.draft || 0})</option>
                <option value="processed">Processed ({statusCounts.processed || 0})</option>
                <option value="approved">Approved ({statusCounts.approved || 0})</option>
                <option value="paid">Paid ({statusCounts.paid || 0})</option>
                <option value="reversed">Reversed ({statusCounts.reversed || 0})</option>
              </select>
            </div>
          </div>

          {/* Warning for paid records */}
          {statusCounts.paid > 0 && (
            <div className="mt-4 bg-purple-50 border border-purple-200 rounded-lg p-3">
              <div className="flex items-start">
                <AlertCircle className="h-5 w-5 text-purple-600 mt-0.5 mr-2 flex-shrink-0" />
                <div className="text-sm text-purple-800">
                  <strong>IMMUTABLE RECORDS:</strong> {statusCounts.paid} record(s) are PAID and LOCKED. These cannot be modified or deleted. Contact admin for emergency corrections.
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Summary Cards */}
      {summary && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-white rounded-lg p-4 border border-gray-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-600 font-medium">Employees</p>
                  <p className="text-2xl font-bold text-gray-900 mt-1">
                    {summary.employeeCount}
                  </p>
                </div>
                <DollarSign className="h-8 w-8 text-gray-400" />
              </div>
            </div>

            <div className="bg-green-50 rounded-lg p-4 border border-green-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-green-600 font-medium">Gross Salary</p>
                  <p className="text-2xl font-bold text-green-900 mt-1">
                    {formatCurrency(summary.totalGrossSalary)}
                  </p>
                </div>
                <TrendingUp className="h-8 w-8 text-green-600" />
              </div>
            </div>

            <div className="bg-red-50 rounded-lg p-4 border border-red-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-red-600 font-medium">Total Deductions</p>
                  <p className="text-2xl font-bold text-red-900 mt-1">
                    {formatCurrency(
                      summary.totalNSSF +
                        summary.totalPAYE +
                        summary.totalWHT +
                        summary.totalOtherDeductions
                    )}
                  </p>
                </div>
                <FileText className="h-8 w-8 text-red-600" />
              </div>
            </div>

            <div className="bg-blue-50 rounded-lg p-4 border border-blue-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-blue-600 font-medium">Net Pay</p>
                  <p className="text-2xl font-bold text-blue-900 mt-1">
                    {formatCurrency(summary.totalNetPay)}
                  </p>
                </div>
                <CheckCircle className="h-8 w-8 text-blue-600" />
              </div>
            </div>
          </div>

          {/* Function Breakdown */}
          <div className="bg-white rounded-lg shadow p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">
              Expense Function Allocation
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {summary.byFunction.map((item) => (
                <div key={item.function} className="border border-gray-200 rounded-lg p-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium text-gray-600">{item.function}</span>
                    <span className="text-xs text-gray-500">{item.employeeCount} employees</span>
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-600">Gross:</span>
                      <span className="font-semibold text-gray-900">
                        {formatCurrency(item.totalGross)}
                      </span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-600">Net:</span>
                      <span className="font-semibold text-blue-600">
                        {formatCurrency(item.totalNet)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Payroll Records Table */}
      {!selectedPeriod || !selectedCompanyId ? (
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 flex items-start space-x-3">
          <AlertCircle className="h-5 w-5 text-yellow-600 mt-0.5 flex-shrink-0" />
          <div>
            <h3 className="text-sm font-semibold text-yellow-900">Select Period and Company</h3>
            <p className="text-sm text-yellow-800 mt-1">
              Please select a period and company to view payroll records.
            </p>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200">
            <h3 className="text-lg font-semibold text-gray-900">
              Payroll Records - {selectedPeriod}
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Employee
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Function
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Gross
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                    PAYE
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                    NSSF
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                    WHT
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Personal Savings
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Advance
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Other
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Net Pay
                  </th>
                  <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {loading ? (
                  <PayrollTableSkeleton />
                ) : filteredRecords.length === 0 ? (
                  <tr>
                    <td colSpan={12} className="px-6 py-12 text-center text-gray-500">
                      No payroll records found for this period{statusFilter !== "all" ? ` with status: ${statusFilter}` : ""}.
                    </td>
                  </tr>
                ) : (
                  <>
                    {filteredRecords.map((record) => (
                      <tr key={record.id} className="hover:bg-gray-50">
                        <td className="px-4 py-4 whitespace-nowrap">
                          <div className="text-sm font-medium text-gray-900">
                            {record.employee.firstName} {record.employee.lastName}
                          </div>
                          <div className="text-xs text-gray-500">{record.employee.employeeId}</div>
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          {getStatusBadge(record.status || "draft")}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-900">
                          {record.employee.expenseClassification}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-right font-medium text-gray-900">
                          {formatCurrency(Number(record.grossSalary))}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-right text-red-600">
                          {Number(record.paye) > 0 ? `-${formatCurrency(Number(record.paye))}` : "-"}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-right text-red-600">
                          {Number(record.nssf) > 0 ? `-${formatCurrency(Number(record.nssf))}` : "-"}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-right text-red-600">
                          {Number(record.wht) > 0 ? `-${formatCurrency(Number(record.wht))}` : "-"}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-right text-red-600">
                          {Number(record.savings) > 0 ? `-${formatCurrency(Number(record.savings))}` : "-"}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-right text-orange-600">
                          {Number(record.advanceRepayment) > 0 ? `-${formatCurrency(Number(record.advanceRepayment))}` : "-"}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-right text-red-600">
                          {Number(record.otherDeductions) > 0 ? `-${formatCurrency(Number(record.otherDeductions))}` : "-"}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-right font-semibold text-blue-600">
                          {formatCurrency(Number(record.netPay))}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-center">
                          <div className="flex items-center justify-center gap-2">
                            <button
                              onClick={() => handleViewPayslip(record)}
                              className="text-blue-600 hover:text-blue-900"
                              title="View payslip"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => handleDeleteRecord(record)}
                              className="text-red-600 hover:text-red-900"
                              title="Delete this record"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {/* Totals Row */}
                    <tr className="bg-gray-100 font-bold border-t-2 border-gray-400">
                      <td className="px-4 py-4 text-sm text-gray-900" colSpan={3}>
                        TOTALS ({filteredRecords.length} employees)
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap text-sm text-right text-gray-900">
                        {formatCurrency(filteredRecords.reduce((sum, r) => sum + Number(r.grossSalary), 0))}
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap text-sm text-right text-red-700">
                        -{formatCurrency(filteredRecords.reduce((sum, r) => sum + Number(r.paye), 0))}
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap text-sm text-right text-red-700">
                        -{formatCurrency(filteredRecords.reduce((sum, r) => sum + Number(r.nssf), 0))}
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap text-sm text-right text-red-700">
                        -{formatCurrency(filteredRecords.reduce((sum, r) => sum + Number(r.wht), 0))}
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap text-sm text-right text-red-700">
                        -{formatCurrency(filteredRecords.reduce((sum, r) => sum + Number(r.savings), 0))}
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap text-sm text-right text-orange-700">
                        -{formatCurrency(filteredRecords.reduce((sum, r) => sum + Number(r.advanceRepayment), 0))}
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap text-sm text-right text-red-700">
                        -{formatCurrency(filteredRecords.reduce((sum, r) => sum + Number(r.otherDeductions), 0))}
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap text-sm text-right text-blue-700">
                        {formatCurrency(filteredRecords.reduce((sum, r) => sum + Number(r.netPay), 0))}
                      </td>
                      <td className="px-4 py-4"></td>
                    </tr>
                  </>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Bulk Import Modal */}
      <BulkImportPayrollModal
        isOpen={showBulkImport}
        onClose={() => {
          setShowBulkImport(false);
          setBulkImportFile(null);
        }}
        onImport={handleBulkImport}
        file={bulkImportFile}
        setFile={setBulkImportFile}
      />

      {/* Delete Period Payroll Confirmation Modal */}
      <DeletePeriodConfirmModal
        isOpen={showDeleteConfirm}
        onClose={() => setShowDeleteConfirm(false)}
        onDelete={handleDeletePeriodPayroll}
        period={selectedPeriod}
        recordCount={records.length}
        summary={summary}
        isDeleting={deleting}
        formatCurrency={formatCurrency}
      />

      {/* Payslip Modal */}
      <PayslipViewerModal
        isOpen={!!(selectedPayslip && company)}
        onClose={() => setSelectedPayslip(null)}
        payrollRecord={selectedPayslip}
        company={company}
        onExportPdf={handleExportPdf}
        onPrint={handlePrintPayslip}
        isExporting={exportingPdf}
      />

      {/* Bank File Generation Modal */}
      <BankFileGenerationModal
        isOpen={showBankFileModal}
        onClose={() => setShowBankFileModal(false)}
        companyId={selectedCompanyId}
        period={selectedPeriod}
        userId={userId || "system"}
        onSuccess={() => {
          loadPayroll();
          loadSummary();
        }}
      />
    </div>
  );
};

export default PayrollProcessing;
