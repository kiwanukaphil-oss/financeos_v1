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
  ArrowUp,
  ArrowDown,
  Plus,
  Minus,
  ChevronDown as ChevronDownIcon,
  ChevronUp,
  Building2,
  X,
} from "lucide-react";
import html2pdf from "html2pdf.js";
import BulkImportPayrollModal from "./modals/BulkImportPayrollModal";
import DeletePeriodConfirmModal from "./modals/DeletePeriodConfirmModal";
import PayslipViewerModal from "./modals/PayslipViewerModal";
import BankFileGenerationModal from "./modals/BankFileGenerationModal";
import { useToast } from "../../ui/toast";
import { useUserId } from "../../../contexts/AuthContext";
import { PayrollTableSkeleton, CompanyLoadingSkeleton, SummaryCardsSkeleton } from "./skeletons/PayrollSkeletons";
import PayrollVirtualizedTable from "./PayrollVirtualizedTable";
import { Pagination } from "../../ui/Pagination";
import { API_URL, getAuthHeaders } from "../../../services/api";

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

interface PayrollComparisonData {
  payIncreased: Array<{
    employee: PayrollRecord['employee'];
    currentGross: number;
    previousGross: number;
    change: number;
  }>;
  payDecreased: Array<{
    employee: PayrollRecord['employee'];
    currentGross: number;
    previousGross: number;
    change: number;
  }>;
  bankChanged: Array<{
    employee: PayrollRecord['employee'];
    details: string;
  }>;
  savingsChanged: Array<{
    employee: PayrollRecord['employee'];
    currentSavings: number;
    previousSavings: number;
    change: number;
  }>;
  advancesChanged: Array<{
    employee: PayrollRecord['employee'];
    currentAdvance: number;
    previousAdvance: number;
    change: number;
  }>;
  otherDeductionsChanged: Array<{
    employee: PayrollRecord['employee'];
    currentDeductions: number;
    previousDeductions: number;
    change: number;
  }>;
  newStaff: Array<{
    employee: PayrollRecord['employee'];
    grossPay: number;
  }>;
  removedStaff: Array<{
    employee: PayrollRecord['employee'];
    previousGross: number;
  }>;
  unchanged: Array<{
    employee: PayrollRecord['employee'];
    grossPay: number;
  }>;
}

interface PayrollProcessingProps {
  selectedCompanyId: string;
  initialPeriod?: string;
  onPayrollChange?: () => void;
}

const PayrollProcessing: React.FC<PayrollProcessingProps> = ({ selectedCompanyId, initialPeriod, onPayrollChange }) => {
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

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [totalRecords, setTotalRecords] = useState(0);

  // Comparison state
  const [previousRecords, setPreviousRecords] = useState<PayrollRecord[]>([]);
  const [comparisonData, setComparisonData] = useState<PayrollComparisonData | null>(null);
  const [showComparison, setShowComparison] = useState(false);

  // Review tracking state
  const [reviewedChanges, setReviewedChanges] = useState<Set<string>>(new Set());
  const [showReviewAlert, setShowReviewAlert] = useState(false);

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

  // Load payroll records with pagination
  const loadPayroll = async () => {
    if (!selectedCompanyId || !selectedPeriod) return;

    setLoading(true);
    try {
      const params = new URLSearchParams({
        companyId: selectedCompanyId,
        page: currentPage.toString(),
        pageSize: pageSize.toString(),
        status: statusFilter,
      });

      const response = await fetch(
        `${API_URL}/api/payroll/records/${selectedPeriod}?${params}`,
        {
          headers: getAuthHeaders(),
        }
      );
      const data = await response.json();

      if (data.success) {
        setRecords(data.records);
        setTotalRecords(data.pagination?.total || data.records.length);
      }
    } catch (error) {
      console.error("Failed to load payroll:", error);
    } finally {
      setLoading(false);
    }
  };

  // Page size used when loading "all" records for comparison
  const PAGE_SIZE_FOR_COMPARISON = 500;

  // Helper: load ALL records for a given period (paginates under the hood)
  const loadAllRecordsForPeriod = async (period: string) => {
    if (!selectedCompanyId) return [];

    const pageSize = PAGE_SIZE_FOR_COMPARISON;
    let page = 1;
    let allRecords: PayrollRecord[] = [];
    let hasMore = true;

    while (hasMore) {
      try {
        const params = new URLSearchParams({
          companyId: selectedCompanyId,
          page: page.toString(),
          pageSize: pageSize.toString(),
        });

        const response = await fetch(
          `${API_URL}/api/payroll/records/${period}?${params}`,
          {
            headers: getAuthHeaders(),
          }
        );
        const data = await response.json();

        if (!data.success || !data.records) {
          break;
        }

        allRecords = allRecords.concat(data.records);

        const total = data.pagination?.total ?? data.records.length;
        const fetchedSoFar = page * pageSize;
        hasMore = fetchedSoFar < total && data.records.length > 0;
        page += 1;
      } catch (error) {
        console.error("Failed to load records for comparison:", error);
        break;
      }
    }

    return allRecords;
  };

  // Load ALL current period records for comparison (not paginated)
  const loadCurrentPeriodForComparison = async () => {
    if (!selectedCompanyId || !selectedPeriod) return [];
    return await loadAllRecordsForPeriod(selectedPeriod);
  };

  // Load payroll summary
  const loadSummary = async () => {
    if (!selectedCompanyId || !selectedPeriod) return;

    try {
      const response = await fetch(
        `${API_URL}/api/payroll/summary/${selectedPeriod}?companyId=${selectedCompanyId}`,
        {
          headers: getAuthHeaders(),
        }
      );
      const data = await response.json();

      if (data.success) {
        setSummary(data.summary);
      }
    } catch (error) {
      console.error("Failed to load summary:", error);
    }
  };

  // Helper: Get previous period
  const getPreviousPeriod = (currentPeriod: string): string | null => {
    const [year, month] = currentPeriod.split('-').map(Number);
    const date = new Date(year, month - 2, 1); // Go back 1 month
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
  };

  // Load previous period data and generate comparison
  const loadPreviousPeriodData = async () => {
    if (!selectedCompanyId || !selectedPeriod) return;

    const previousPeriod = getPreviousPeriod(selectedPeriod);
    if (!previousPeriod) {
      setComparisonData(null);
      return;
    }

    try {
      // Fetch ALL records from BOTH periods (no pagination for accurate comparison)
      const [currentAllRecords, previousAllRecords] = await Promise.all([
        loadCurrentPeriodForComparison(),
        loadAllRecordsForPeriod(previousPeriod),
      ]);

      if (currentAllRecords.length > 0 && previousAllRecords.length > 0) {
        setPreviousRecords(previousAllRecords);
        // Generate comparison immediately with all records
        const comparison = generateComparison(currentAllRecords, previousAllRecords);
        setComparisonData(comparison);
      } else {
        setPreviousRecords([]);
        setComparisonData(null);
      }
    } catch (error) {
      console.error("Failed to load previous period data:", error);
      setPreviousRecords([]);
      setComparisonData(null);
    }
  };

  // Generate comparison between current and previous period
  const generateComparison = (current: PayrollRecord[], previous: PayrollRecord[]): PayrollComparisonData => {
    const comparison: PayrollComparisonData = {
      payIncreased: [],
      payDecreased: [],
      bankChanged: [],
      savingsChanged: [],
      advancesChanged: [],
      otherDeductionsChanged: [],
      newStaff: [],
      removedStaff: [],
      unchanged: [],
    };

    // Create maps for easy lookup by employeeId
    const currentMap = new Map(current.map(r => [r.employee.employeeId, r]));
    const previousMap = new Map(previous.map(r => [r.employee.employeeId, r]));

    // Check current records
    current.forEach(curr => {
      const prev = previousMap.get(curr.employee.employeeId);

      if (prev) {
        // Employee exists in both periods
        const payChange = Number(curr.grossSalary) - Number(prev.grossSalary);
        const savingsChange = Number(curr.savings) - Number(prev.savings);
        const advanceChange = Number(curr.advanceRepayment) - Number(prev.advanceRepayment);
        const otherDeductionsChange = Number(curr.otherDeductions) - Number(prev.otherDeductions);

        // Check for gross pay changes
        if (Math.abs(payChange) > 0.01) {
          if (payChange > 0) {
            comparison.payIncreased.push({
              employee: curr.employee,
              currentGross: Number(curr.grossSalary),
              previousGross: Number(prev.grossSalary),
              change: payChange,
            });
          } else {
            comparison.payDecreased.push({
              employee: curr.employee,
              currentGross: Number(curr.grossSalary),
              previousGross: Number(prev.grossSalary),
              change: Math.abs(payChange),
            });
          }
        } else {
          comparison.unchanged.push({
            employee: curr.employee,
            grossPay: Number(curr.grossSalary),
          });
        }

        // Check for savings changes
        if (Math.abs(savingsChange) > 0.01) {
          comparison.savingsChanged.push({
            employee: curr.employee,
            currentSavings: Number(curr.savings),
            previousSavings: Number(prev.savings),
            change: savingsChange,
          });
        }

        // Check for advance repayment changes
        if (Math.abs(advanceChange) > 0.01) {
          comparison.advancesChanged.push({
            employee: curr.employee,
            currentAdvance: Number(curr.advanceRepayment),
            previousAdvance: Number(prev.advanceRepayment),
            change: advanceChange,
          });
        }

        // Check for other deductions changes
        if (Math.abs(otherDeductionsChange) > 0.01) {
          comparison.otherDeductionsChanged.push({
            employee: curr.employee,
            currentDeductions: Number(curr.otherDeductions),
            previousDeductions: Number(prev.otherDeductions),
            change: otherDeductionsChange,
          });
        }

        // Note: Bank details comparison would require fetching full employee records
        // For now, we'll skip this as it's not in the PayrollRecord snapshot
      } else {
        // New employee in current period
        comparison.newStaff.push({
          employee: curr.employee,
          grossPay: Number(curr.grossSalary),
        });
      }
    });

    // Check for removed staff
    previous.forEach(prev => {
      if (!currentMap.has(prev.employee.employeeId)) {
        comparison.removedStaff.push({
          employee: prev.employee,
          previousGross: Number(prev.grossSalary),
        });
      }
    });

    return comparison;
  };

  // Helper: Get all change categories that have items
  const getChangeCategoriesWithItems = () => {
    if (!comparisonData) return [];
    const categories = [];
    if (comparisonData.payIncreased.length > 0) categories.push('payIncreased');
    if (comparisonData.payDecreased.length > 0) categories.push('payDecreased');
    if (comparisonData.savingsChanged.length > 0) categories.push('savingsChanged');
    if (comparisonData.advancesChanged.length > 0) categories.push('advancesChanged');
    if (comparisonData.otherDeductionsChanged.length > 0) categories.push('otherDeductionsChanged');
    if (comparisonData.newStaff.length > 0) categories.push('newStaff');
    if (comparisonData.removedStaff.length > 0) categories.push('removedStaff');
    return categories;
  };

  // Helper: Check if period has processed records (review is only available for processed records)
  const hasProcessedRecords = () => {
    return records.some(r => r.status === 'processed');
  };

  // Helper: Check if all changes have been reviewed
  const allChangesReviewed = () => {
    // If no processed records, review is not required
    if (!hasProcessedRecords()) return true;

    const categories = getChangeCategoriesWithItems();
    return categories.every(cat => reviewedChanges.has(cat));
  };

  // Helper: Get unreviewd change count
  const getUnreviewedChangeCount = () => {
    // If no processed records, return 0
    if (!hasProcessedRecords()) return 0;

    const categories = getChangeCategoriesWithItems();
    return categories.filter(cat => !reviewedChanges.has(cat)).length;
  };

  // Handler: Mark a category as reviewed (only allowed for processed records)
  const handleReviewCategory = (category: string) => {
    if (!hasProcessedRecords()) return;
    setReviewedChanges(prev => new Set([...prev, category]));
  };

  // Handler: Mark all categories as reviewed (only allowed for processed records)
  const handleReviewAll = () => {
    if (!hasProcessedRecords()) return;
    const categories = getChangeCategoriesWithItems();
    setReviewedChanges(new Set(categories));
    setShowReviewAlert(false);
  };

  // Reset review state when period changes or comparison data changes
  useEffect(() => {
    setReviewedChanges(new Set());
    setShowReviewAlert(false);
  }, [selectedPeriod]);

  // Show review alert when changes are detected (don't auto-expand comparison)
  useEffect(() => {
    if (comparisonData) {
      const categories = getChangeCategoriesWithItems();
      if (categories.length > 0) {
        // Only show review alert for processed records
        if (hasProcessedRecords() && !allChangesReviewed()) {
          setShowReviewAlert(true);
        }
      }
    }
  }, [comparisonData, records]);

  // Load company information
  const loadCompany = async () => {
    if (!selectedCompanyId) return;

    setLoadingCompany(true);
    try {
      const response = await fetch(`${API_URL}/api/companies/${selectedCompanyId}`, {
        headers: getAuthHeaders(),
      });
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
    const loadData = async () => {
      await loadPayroll();
      await loadSummary();
      // Load previous period data and generate comparison
      // This loads ALL records (not paginated) for accurate comparison
      await loadPreviousPeriodData();
    };
    loadData();
  }, [selectedCompanyId, selectedPeriod, currentPage, pageSize, statusFilter]);

  // Reset to page 1 when period, company, or status filter changes
  useEffect(() => {
    setCurrentPage(1);
  }, [selectedCompanyId, selectedPeriod, statusFilter]);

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
      const headers = getAuthHeaders();
      delete (headers as any)["Content-Type"];

      const response = await fetch(`${API_URL}/api/payroll/bulk-import`, {
        method: "POST",
        headers,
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
        await loadPayroll();
        await loadSummary();
        await loadPreviousPeriodData();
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
          headers: getAuthHeaders(),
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
        onPayrollChange?.(); // Refresh badge count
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

  // Pagination handlers
  const handlePageChange = (page: number) => {
    setCurrentPage(page);
  };

  const handlePageSizeChange = (newPageSize: number) => {
    setPageSize(newPageSize);
    setCurrentPage(1); // Reset to first page when changing page size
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
              headers: getAuthHeaders(),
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
      onPayrollChange?.(); // Refresh badge count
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

  // Filtered records (server-side filtering via API)
  // Since filtering is now done server-side in loadPayroll, we just use records directly
  const filteredRecords = useMemo(() => {
    return records;
  }, [records]);

  // Status counts - MEMOIZED expensive reduce operation
  // Only recalculates when records array changes
  const statusCounts = useMemo(() => {
    return records.reduce((acc: Record<string, number>, r) => {
      acc[r.status] = (acc[r.status] || 0) + 1;
      return acc;
    }, {});
  }, [records]);

  // Summary totals - MEMOIZED to prevent recalculation on every render
  // These are expensive reduce operations across all filtered records
  const summaryTotals = useMemo(() => {
    return {
      gross: filteredRecords.reduce((sum, r) => sum + Number(r.grossSalary), 0),
      paye: filteredRecords.reduce((sum, r) => sum + Number(r.paye), 0),
      nssf: filteredRecords.reduce((sum, r) => sum + Number(r.nssf), 0),
      wht: filteredRecords.reduce((sum, r) => sum + Number(r.wht), 0),
      savings: filteredRecords.reduce((sum, r) => sum + Number(r.savings), 0),
      advance: filteredRecords.reduce((sum, r) => sum + Number(r.advanceRepayment), 0),
      other: filteredRecords.reduce((sum, r) => sum + Number(r.otherDeductions), 0),
      net: filteredRecords.reduce((sum, r) => sum + Number(r.netPay), 0),
    };
  }, [filteredRecords]);

  // Bulk Process: draft → processed
  const handleBulkProcess = async () => {
    if (!confirm(`Process all draft records for period ${selectedPeriod}? This will submit them for review.`)) {
      return;
    }

    setProcessingBulk(true);
    try {
      const response = await fetch(`${API_URL}/api/payroll/bulk/process`, {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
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
        await loadPayroll();
        await loadSummary();
        await loadPreviousPeriodData();
        onPayrollChange?.(); // Refresh badge count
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
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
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
        await loadPayroll();
        await loadSummary();
        await loadPreviousPeriodData();
        onPayrollChange?.(); // Refresh badge count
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

  // Download Transactions Report for approved payroll
  const handleDownloadTransactionsReport = async () => {
    try {
      const response = await fetch(
        `${API_URL}/api/payroll/transactions-report/${selectedPeriod}?companyId=${selectedCompanyId}`,
        {
          headers: getAuthHeaders(),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to generate transaction report');
      }

      // Get the blob
      const blob = await response.blob();

      // Create download link
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Payroll_Transactions_${selectedPeriod}.xlsx`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      addToast({
        type: "success",
        title: "Report Downloaded",
        description: "Transaction report has been downloaded successfully",
      });
    } catch (error) {
      console.error("Failed to download transaction report:", error);
      addToast({
        type: "error",
        title: "Download Failed",
        description: error instanceof Error ? error.message : "Failed to generate transaction report",
      });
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
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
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
        await loadPayroll();
        await loadSummary();
        await loadPreviousPeriodData();
        onPayrollChange?.(); // Refresh badge count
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
          headers: getAuthHeaders(),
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
              <div className="relative">
                <button
                  onClick={handleBulkApprove}
                  disabled={approvingBulk || !allChangesReviewed()}
                  className="flex items-center px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  title={!allChangesReviewed() ? "Please review all period changes before approving" : ""}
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
                {!allChangesReviewed() && comparisonData && getChangeCategoriesWithItems().length > 0 && (
                  <div className="absolute -top-2 -right-2 h-5 w-5 bg-orange-500 rounded-full flex items-center justify-center">
                    <span className="text-white text-xs font-bold">{getUnreviewedChangeCount()}</span>
                  </div>
                )}
              </div>
            )}

            {statusCounts.approved > 0 && (
              <>
                <button
                  onClick={handleDownloadTransactionsReport}
                  className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                >
                  <FileText className="h-4 w-4 mr-2" />
                  Transactions Report
                </button>
                <button
                  onClick={() => setShowBankFileModal(true)}
                  className="flex items-center px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors"
                >
                  <FileCheck className="h-4 w-4 mr-2" />
                  Generate Bank File ({statusCounts.approved})
                </button>
              </>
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

      {/* Draft Stage Alert - Info banner for preparer */}
      {!hasProcessedRecords() && comparisonData && getChangeCategoriesWithItems().length > 0 && (
        <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border-2 border-blue-300 rounded-lg shadow-md p-5">
          <div className="flex items-start gap-4">
            <div className="flex-shrink-0">
              <AlertCircle className="h-7 w-7 text-blue-600" />
            </div>
            <div className="flex-1">
              <h3 className="text-base font-bold text-blue-900 mb-1">
                📊 Period Changes Detected
              </h3>
              <p className="text-sm text-blue-800">
                <strong>{getChangeCategoriesWithItems().length}</strong> change categor{getChangeCategoriesWithItems().length === 1 ? 'y' : 'ies'} detected from previous period.
                Please review the comparison below to verify all changes are expected (e.g., savings uploads, salary adjustments, new staff).
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Processed Stage Alert - Review banner for approver */}
      {hasProcessedRecords() && showReviewAlert && comparisonData && getChangeCategoriesWithItems().length > 0 && !allChangesReviewed() && (
        <div className="bg-gradient-to-r from-orange-50 to-red-50 border-2 border-orange-400 rounded-lg shadow-lg p-6 animate-pulse">
          <div className="flex items-start justify-between">
            <div className="flex items-start gap-4">
              <div className="flex-shrink-0">
                <AlertCircle className="h-8 w-8 text-orange-600" />
              </div>
              <div className="flex-1">
                <h3 className="text-lg font-bold text-orange-900 mb-2">
                  ⚠️ Period Changes Require Review
                </h3>
                <p className="text-sm text-orange-800 mb-3">
                  <strong>{getUnreviewedChangeCount()}</strong> change categor{getUnreviewedChangeCount() === 1 ? 'y' : 'ies'} detected from previous period.
                  Please review all changes below before approving this payroll.
                </p>
                <div className="flex gap-3">
                  <button
                    onClick={() => setShowComparison(true)}
                    className="px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors font-medium text-sm flex items-center gap-2"
                  >
                    <Eye className="h-4 w-4" />
                    Review Changes
                  </button>
                  <button
                    onClick={handleReviewAll}
                    className="px-4 py-2 bg-white text-orange-900 border-2 border-orange-400 rounded-lg hover:bg-orange-50 transition-colors font-medium text-sm flex items-center gap-2"
                  >
                    <CheckCircle className="h-4 w-4" />
                    Mark All as Reviewed
                  </button>
                </div>
              </div>
            </div>
            <button
              onClick={() => setShowReviewAlert(false)}
              className="text-orange-600 hover:text-orange-800 transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}

      {/* Period Comparison */}
      {comparisonData && (
        <div className={`rounded-lg shadow ${
          hasProcessedRecords() && !allChangesReviewed() && getChangeCategoriesWithItems().length > 0
            ? 'bg-orange-50 border-2 border-orange-300'
            : getChangeCategoriesWithItems().length > 0
              ? 'bg-blue-50 border-2 border-blue-300'
              : 'bg-white'
        }`}>
          <button
            onClick={() => setShowComparison(!showComparison)}
            className="w-full px-6 py-4 flex items-center justify-between hover:bg-gray-50 transition-colors"
          >
            <div className="flex items-center gap-3">
              <History className={`h-6 w-6 ${
                hasProcessedRecords() && !allChangesReviewed() && getChangeCategoriesWithItems().length > 0
                  ? 'text-orange-600'
                  : getChangeCategoriesWithItems().length > 0
                    ? 'text-blue-600'
                    : 'text-gray-600'
              }`} />
              <div className="text-left">
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-semibold text-gray-900">
                    Period Comparison Summary
                  </h3>
                  {hasProcessedRecords() && !allChangesReviewed() && getChangeCategoriesWithItems().length > 0 && (
                    <span className="px-2 py-1 bg-orange-600 text-white text-xs font-bold rounded-full animate-pulse">
                      NEEDS REVIEW
                    </span>
                  )}
                  {!hasProcessedRecords() && getChangeCategoriesWithItems().length > 0 && (
                    <span className="px-2 py-1 bg-blue-600 text-white text-xs font-bold rounded-full">
                      CHANGES DETECTED
                    </span>
                  )}
                </div>
                <p className="text-sm text-gray-600">
                  Comparing {selectedPeriod} with {getPreviousPeriod(selectedPeriod)}
                </p>
              </div>
              <span className={`ml-4 px-3 py-1 text-xs font-semibold rounded-full ${
                hasProcessedRecords() && !allChangesReviewed() && getChangeCategoriesWithItems().length > 0
                  ? 'bg-orange-200 text-orange-900'
                  : getChangeCategoriesWithItems().length > 0
                    ? 'bg-blue-200 text-blue-900'
                    : 'bg-gray-100 text-gray-800'
              }`}>
                ({comparisonData.payIncreased.length + comparisonData.payDecreased.length + comparisonData.newStaff.length + comparisonData.removedStaff.length + comparisonData.savingsChanged.length + comparisonData.advancesChanged.length + comparisonData.otherDeductionsChanged.length} changes)
              </span>
            </div>
            {showComparison ? (
              <ChevronUp className="h-5 w-5 text-gray-400" />
            ) : (
              <ChevronDownIcon className="h-5 w-5 text-gray-400" />
            )}
          </button>

          {showComparison && (
            <div className="px-6 pb-6 space-y-6 border-t border-gray-200 pt-6">
              {/* Pay Increased */}
              {comparisonData.payIncreased.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <ArrowUp className="h-5 w-5 text-green-600" />
                      <h4 className="font-semibold text-gray-900">
                        Salary Increased ({comparisonData.payIncreased.length})
                      </h4>
                      {hasProcessedRecords() && reviewedChanges.has('payIncreased') && (
                        <span className="ml-2 px-2 py-0.5 bg-green-100 text-green-800 text-xs rounded-full flex items-center gap-1">
                          <Check className="h-3 w-3" /> Reviewed
                        </span>
                      )}
                    </div>
                    {hasProcessedRecords() && !reviewedChanges.has('payIncreased') && (
                      <button
                        onClick={() => handleReviewCategory('payIncreased')}
                        className="px-3 py-1 text-xs bg-orange-100 text-orange-700 hover:bg-orange-200 rounded-md transition-colors flex items-center gap-1"
                      >
                        <Check className="h-3 w-3" /> Mark as Reviewed
                      </button>
                    )}
                  </div>
                  <div className="space-y-2">
                    {comparisonData.payIncreased.map((item, idx) => (
                      <div key={idx} className="flex items-center justify-between p-3 bg-green-50 rounded-lg">
                        <div>
                          <span className="font-medium text-gray-900">
                            {item.employee.employeeId} - {item.employee.firstName} {item.employee.lastName}
                          </span>
                          <span className="ml-2 px-2 py-0.5 bg-blue-100 text-blue-800 text-xs rounded">
                            {item.employee.expenseClassification}
                          </span>
                        </div>
                        <div className="text-right">
                          <div className="text-sm text-gray-600">
                            {formatCurrency(item.previousGross)} → {formatCurrency(item.currentGross)}
                          </div>
                          <div className="text-xs font-semibold text-green-600">
                            +{formatCurrency(item.change)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Pay Decreased */}
              {comparisonData.payDecreased.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <ArrowDown className="h-5 w-5 text-red-600" />
                      <h4 className="font-semibold text-gray-900">
                        Salary Decreased ({comparisonData.payDecreased.length})
                      </h4>
                      {hasProcessedRecords() && reviewedChanges.has('payDecreased') && (
                        <span className="ml-2 px-2 py-0.5 bg-green-100 text-green-800 text-xs rounded-full flex items-center gap-1">
                          <Check className="h-3 w-3" /> Reviewed
                        </span>
                      )}
                    </div>
                    {hasProcessedRecords() && !reviewedChanges.has('payDecreased') && (
                      <button
                        onClick={() => handleReviewCategory('payDecreased')}
                        className="px-3 py-1 text-xs bg-orange-100 text-orange-700 hover:bg-orange-200 rounded-md transition-colors flex items-center gap-1"
                      >
                        <Check className="h-3 w-3" /> Mark as Reviewed
                      </button>
                    )}
                  </div>
                  <div className="space-y-2">
                    {comparisonData.payDecreased.map((item, idx) => (
                      <div key={idx} className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                        <div>
                          <span className="font-medium text-gray-900">
                            {item.employee.employeeId} - {item.employee.firstName} {item.employee.lastName}
                          </span>
                          <span className="ml-2 px-2 py-0.5 bg-blue-100 text-blue-800 text-xs rounded">
                            {item.employee.expenseClassification}
                          </span>
                        </div>
                        <div className="text-right">
                          <div className="text-sm text-gray-600">
                            {formatCurrency(item.previousGross)} → {formatCurrency(item.currentGross)}
                          </div>
                          <div className="text-xs font-semibold text-red-600">
                            -{formatCurrency(item.change)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Savings Changed */}
              {comparisonData.savingsChanged.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <TrendingUp className="h-5 w-5 text-purple-600" />
                      <h4 className="font-semibold text-gray-900">
                        Personal Savings Changed ({comparisonData.savingsChanged.length})
                      </h4>
                      {hasProcessedRecords() && reviewedChanges.has('savingsChanged') && (
                        <span className="ml-2 px-2 py-0.5 bg-green-100 text-green-800 text-xs rounded-full flex items-center gap-1">
                          <Check className="h-3 w-3" /> Reviewed
                        </span>
                      )}
                    </div>
                    {hasProcessedRecords() && !reviewedChanges.has('savingsChanged') && (
                      <button
                        onClick={() => handleReviewCategory('savingsChanged')}
                        className="px-3 py-1 text-xs bg-orange-100 text-orange-700 hover:bg-orange-200 rounded-md transition-colors flex items-center gap-1"
                      >
                        <Check className="h-3 w-3" /> Mark as Reviewed
                      </button>
                    )}
                  </div>
                  <div className="space-y-2">
                    {comparisonData.savingsChanged.map((item, idx) => (
                      <div key={idx} className="flex items-center justify-between p-3 bg-purple-50 rounded-lg">
                        <div>
                          <span className="font-medium text-gray-900">
                            {item.employee.employeeId} - {item.employee.firstName} {item.employee.lastName}
                          </span>
                        </div>
                        <div className="text-right">
                          <div className="text-sm text-gray-600">
                            {formatCurrency(item.previousSavings)} → {formatCurrency(item.currentSavings)}
                          </div>
                          <div className={`text-xs font-semibold ${item.change > 0 ? 'text-purple-600' : 'text-orange-600'}`}>
                            {item.change > 0 ? '+' : ''}{formatCurrency(item.change)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Advance Repayments Changed */}
              {comparisonData.advancesChanged.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <DollarSign className="h-5 w-5 text-orange-600" />
                      <h4 className="font-semibold text-gray-900">
                        Advance Repayments Changed ({comparisonData.advancesChanged.length})
                      </h4>
                      {hasProcessedRecords() && reviewedChanges.has('advancesChanged') && (
                        <span className="ml-2 px-2 py-0.5 bg-green-100 text-green-800 text-xs rounded-full flex items-center gap-1">
                          <Check className="h-3 w-3" /> Reviewed
                        </span>
                      )}
                    </div>
                    {hasProcessedRecords() && !reviewedChanges.has('advancesChanged') && (
                      <button
                        onClick={() => handleReviewCategory('advancesChanged')}
                        className="px-3 py-1 text-xs bg-orange-100 text-orange-700 hover:bg-orange-200 rounded-md transition-colors flex items-center gap-1"
                      >
                        <Check className="h-3 w-3" /> Mark as Reviewed
                      </button>
                    )}
                  </div>
                  <div className="space-y-2">
                    {comparisonData.advancesChanged.map((item, idx) => (
                      <div key={idx} className="flex items-center justify-between p-3 bg-orange-50 rounded-lg">
                        <div>
                          <span className="font-medium text-gray-900">
                            {item.employee.employeeId} - {item.employee.firstName} {item.employee.lastName}
                          </span>
                        </div>
                        <div className="text-right">
                          <div className="text-sm text-gray-600">
                            {formatCurrency(item.previousAdvance)} → {formatCurrency(item.currentAdvance)}
                          </div>
                          <div className={`text-xs font-semibold ${item.change > 0 ? 'text-orange-600' : 'text-green-600'}`}>
                            {item.change > 0 ? '+' : ''}{formatCurrency(item.change)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Other Deductions Changed */}
              {comparisonData.otherDeductionsChanged.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <Minus className="h-5 w-5 text-amber-600" />
                      <h4 className="font-semibold text-gray-900">
                        Other Deductions Changed ({comparisonData.otherDeductionsChanged.length})
                      </h4>
                      {hasProcessedRecords() && reviewedChanges.has('otherDeductionsChanged') && (
                        <span className="ml-2 px-2 py-0.5 bg-green-100 text-green-800 text-xs rounded-full flex items-center gap-1">
                          <Check className="h-3 w-3" /> Reviewed
                        </span>
                      )}
                    </div>
                    {hasProcessedRecords() && !reviewedChanges.has('otherDeductionsChanged') && (
                      <button
                        onClick={() => handleReviewCategory('otherDeductionsChanged')}
                        className="px-3 py-1 text-xs bg-orange-100 text-orange-700 hover:bg-orange-200 rounded-md transition-colors flex items-center gap-1"
                      >
                        <Check className="h-3 w-3" /> Mark as Reviewed
                      </button>
                    )}
                  </div>
                  <div className="space-y-2">
                    {comparisonData.otherDeductionsChanged.map((item, idx) => (
                      <div key={idx} className="flex items-center justify-between p-3 bg-amber-50 rounded-lg">
                        <div>
                          <span className="font-medium text-gray-900">
                            {item.employee.employeeId} - {item.employee.firstName} {item.employee.lastName}
                          </span>
                        </div>
                        <div className="text-right">
                          <div className="text-sm text-gray-600">
                            {formatCurrency(item.previousDeductions)} → {formatCurrency(item.currentDeductions)}
                          </div>
                          <div className={`text-xs font-semibold ${item.change > 0 ? 'text-amber-600' : 'text-green-600'}`}>
                            {item.change > 0 ? '+' : ''}{formatCurrency(item.change)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* New Staff */}
              {comparisonData.newStaff.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <Plus className="h-5 w-5 text-blue-600" />
                      <h4 className="font-semibold text-gray-900">
                        New Staff in Payroll ({comparisonData.newStaff.length})
                      </h4>
                      {hasProcessedRecords() && reviewedChanges.has('newStaff') && (
                        <span className="ml-2 px-2 py-0.5 bg-green-100 text-green-800 text-xs rounded-full flex items-center gap-1">
                          <Check className="h-3 w-3" /> Reviewed
                        </span>
                      )}
                    </div>
                    {hasProcessedRecords() && !reviewedChanges.has('newStaff') && (
                      <button
                        onClick={() => handleReviewCategory('newStaff')}
                        className="px-3 py-1 text-xs bg-orange-100 text-orange-700 hover:bg-orange-200 rounded-md transition-colors flex items-center gap-1"
                      >
                        <Check className="h-3 w-3" /> Mark as Reviewed
                      </button>
                    )}
                  </div>
                  <div className="space-y-2">
                    {comparisonData.newStaff.map((item, idx) => (
                      <div key={idx} className="flex items-center justify-between p-3 bg-blue-50 rounded-lg">
                        <div>
                          <span className="font-medium text-gray-900">
                            {item.employee.employeeId} - {item.employee.firstName} {item.employee.lastName}
                          </span>
                          <span className="ml-2 px-2 py-0.5 bg-blue-100 text-blue-800 text-xs rounded">
                            {item.employee.expenseClassification}
                          </span>
                          <span className="ml-2 px-2 py-0.5 bg-green-100 text-green-800 text-xs rounded font-semibold">
                            NEW
                          </span>
                        </div>
                        <div className="text-sm font-medium text-gray-900">
                          {formatCurrency(item.grossPay)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Removed Staff */}
              {comparisonData.removedStaff.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <Minus className="h-5 w-5 text-gray-600" />
                      <h4 className="font-semibold text-gray-900">
                        Removed from Payroll ({comparisonData.removedStaff.length})
                      </h4>
                      {hasProcessedRecords() && reviewedChanges.has('removedStaff') && (
                        <span className="ml-2 px-2 py-0.5 bg-green-100 text-green-800 text-xs rounded-full flex items-center gap-1">
                          <Check className="h-3 w-3" /> Reviewed
                        </span>
                      )}
                    </div>
                    {hasProcessedRecords() && !reviewedChanges.has('removedStaff') && (
                      <button
                        onClick={() => handleReviewCategory('removedStaff')}
                        className="px-3 py-1 text-xs bg-orange-100 text-orange-700 hover:bg-orange-200 rounded-md transition-colors flex items-center gap-1"
                      >
                        <Check className="h-3 w-3" /> Mark as Reviewed
                      </button>
                    )}
                  </div>
                  <div className="space-y-2">
                    {comparisonData.removedStaff.map((item, idx) => (
                      <div key={idx} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                        <div>
                          <span className="font-medium text-gray-900">
                            {item.employee.employeeId} - {item.employee.firstName} {item.employee.lastName}
                          </span>
                          <span className="ml-2 px-2 py-0.5 bg-red-100 text-red-800 text-xs rounded font-semibold">
                            REMOVED
                          </span>
                        </div>
                        <div className="text-sm text-gray-600">
                          Previous: {formatCurrency(item.previousGross)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Unchanged Summary */}
              {comparisonData.unchanged.length > 0 && (
                <div className="text-sm text-gray-600 border-t pt-4">
                  <span className="flex items-center gap-2">
                    <CheckCircle className="h-4 w-4" />
                    {comparisonData.unchanged.length} staff with unchanged gross salary
                  </span>
                </div>
              )}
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
        <div>
          <div className="bg-white rounded-lg shadow px-6 py-4 mb-4">
            <h3 className="text-lg font-semibold text-gray-900">
              Payroll Records - {selectedPeriod}
            </h3>
          </div>

          {/* Virtualized Table - automatically uses virtualization for 100+ records */}
          <PayrollVirtualizedTable
            records={filteredRecords}
            onViewPayslip={handleViewPayslip}
            onDelete={(id) => handleDeleteRecord(filteredRecords.find(r => r.id === id)!)}
            formatCurrency={formatCurrency}
            getStatusBadge={getStatusBadge}
            loading={loading}
          />

          {/* Pagination Controls */}
          {!loading && totalRecords > 0 && (
            <Pagination
              currentPage={currentPage}
              totalPages={Math.ceil(totalRecords / pageSize)}
              pageSize={pageSize}
              totalItems={totalRecords}
              onPageChange={handlePageChange}
              onPageSizeChange={handlePageSizeChange}
              pageSizeOptions={[25, 50, 100, 200]}
            />
          )}

          {/* Totals Summary - displayed below table */}
          {filteredRecords.length > 0 && (
            <div className="mt-4 bg-gradient-to-r from-gray-100 to-gray-50 rounded-lg p-6 border-2 border-gray-300">
              <h4 className="text-lg font-bold text-gray-900 mb-4">
                Summary Totals ({filteredRecords.length} employees)
              </h4>
              <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-4">
                <div className="text-center">
                  <p className="text-xs text-gray-600 uppercase mb-1">Gross Salary</p>
                  <p className="text-lg font-bold text-gray-900">
                    {formatCurrency(summaryTotals.gross)}
                  </p>
                </div>
                <div className="text-center">
                  <p className="text-xs text-red-600 uppercase mb-1">PAYE</p>
                  <p className="text-lg font-bold text-red-700">
                    -{formatCurrency(summaryTotals.paye)}
                  </p>
                </div>
                <div className="text-center">
                  <p className="text-xs text-red-600 uppercase mb-1">NSSF</p>
                  <p className="text-lg font-bold text-red-700">
                    -{formatCurrency(summaryTotals.nssf)}
                  </p>
                </div>
                <div className="text-center">
                  <p className="text-xs text-red-600 uppercase mb-1">WHT</p>
                  <p className="text-lg font-bold text-red-700">
                    -{formatCurrency(summaryTotals.wht)}
                  </p>
                </div>
                <div className="text-center">
                  <p className="text-xs text-red-600 uppercase mb-1">Savings</p>
                  <p className="text-lg font-bold text-red-700">
                    -{formatCurrency(summaryTotals.savings)}
                  </p>
                </div>
                <div className="text-center">
                  <p className="text-xs text-orange-600 uppercase mb-1">Advance</p>
                  <p className="text-lg font-bold text-orange-700">
                    -{formatCurrency(summaryTotals.advance)}
                  </p>
                </div>
                <div className="text-center">
                  <p className="text-xs text-red-600 uppercase mb-1">Other</p>
                  <p className="text-lg font-bold text-red-700">
                    -{formatCurrency(summaryTotals.other)}
                  </p>
                </div>
                <div className="text-center">
                  <p className="text-xs text-blue-600 uppercase font-semibold mb-1">Net Pay</p>
                  <p className="text-xl font-bold text-blue-700">
                    {formatCurrency(summaryTotals.net)}
                  </p>
                </div>
              </div>
            </div>
          )}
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
