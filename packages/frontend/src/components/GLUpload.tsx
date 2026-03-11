// FILE: packages/frontend/src/components/GLUpload.tsx
import React, { useState, useEffect } from "react";
import {
  Upload,
  FileText,
  CheckCircle,
  XCircle,
  Clock,
  AlertCircle,
  Download,
  Eye,
  Trash2,
  Loader2,
  RefreshCw,
  BarChart2,
  Undo2,
  Building2,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "./ui/dialog";
import { ScrollArea } from "./ui/scroll-area";
import { Progress } from "./ui/progress";
import { formatDate } from "../utils/dateUtils";
import { API_URL, getAuthHeaders, apiFetch } from "../services/api";

const API_BASE = `${API_URL}/api`;
const POLLING_INTERVAL = 5000; // Poll every 5 seconds

interface Company {
  id: string;
  name: string;
  functionalCurrency: string;
}

interface ValidationError {
  rowNumber: number;
  field: string;
  errorCode: string;
  message: string;
  severity: "critical" | "warning" | "info";
  suggestedAction?: string | null;
}

interface NewAccountInfo {
  accountCode: string;
  accountName: string;
  suggestedType: string;
  suggestedFunction?: string;
  suggestedNormalBalance: string;
  transactionCount: number;
  totalAmount: number;
}

interface UploadBatch {
  id: string;
  fileName: string;
  fileSize: number;
  processingStatus: string;
  validationStatus: string;
  uploadedAt: string;
  totalRecords?: number;
  processedRecords?: number;
  failedRecords?: number;
  newAccountsDetected?: number;
  company: Company;
  validationErrors?: ValidationError[];
  validationWarnings?: ValidationError[];
}

interface NewAccountApprovalModalState {
  isOpen: boolean;
  batchId: string;
  fileName: string;
  newAccounts: NewAccountInfo[];
  warnings: ValidationError[];
}

interface ExpenseSummaryReport {
  expenseFunction: string;
  totalAmount: number;
}

const GLUpload = () => {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [uploads, setUploads] = useState<UploadBatch[]>([]);
  const [selectedCompany, setSelectedCompany] = useState("");
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [processingBatchId, setProcessingBatchId] = useState<string | null>(
    null
  );
  const [newAccountApproval, setNewAccountApproval] =
    useState<NewAccountApprovalModalState | null>(null);
  const [showErrorsModal, setShowErrorsModal] = useState<{
    errors: ValidationError[];
    warnings: ValidationError[];
    fileName: string;
  } | null>(null);
  const [expenseReport, setExpenseReport] = useState<
    ExpenseSummaryReport[] | null
  >(null);
  const [reportPeriod, setReportPeriod] = useState<string>("");
  const [reportLoading, setReportLoading] = useState(false);
  const [rollbackConfirm, setRollbackConfirm] = useState<{
    batchId: string;
    fileName: string;
    companyName: string;
    recordCount: number;
  } | null>(null);

  // Upload confirmation dialog state
  const [uploadConfirmation, setUploadConfirmation] = useState<{
    isOpen: boolean;
    file: File | null;
    companyId: string;
    companyName: string;
    companyCurrency: string;
    fileName: string;
    fileSize: number;
  } | null>(null);

  // Checkbox state for upload confirmation
  const [uploadCompanyConfirmed, setUploadCompanyConfirmed] = useState(false);

  // Error display for upload failures
  const [uploadError, setUploadError] = useState<string | null>(null);

  useEffect(() => {
    fetchCompanies();
    fetchUploads();
  }, []);

  useEffect(() => {
    if (!companies.length) return;
    // Set a default period for reporting, e.g., current month
    const today = new Date();
    const month = (today.getMonth() + 1).toString().padStart(2, "0");
    const year = today.getFullYear();
    setReportPeriod(`${year}-${month}`);
  }, [companies]);

  // Polling effect to update processing files
  useEffect(() => {
    if (!processingBatchId) return;

    const intervalId = setInterval(async () => {
      try {
        const response = await fetch(
          `${API_BASE}/gl-upload/batches/${processingBatchId}/status`,
          { headers: getAuthHeaders() }
        );
        if (!response.ok) throw new Error("Failed to fetch batch status");

        const result = await response.json();
        const batchStatus = result.summary.processingStatus;

        if (
          batchStatus !== "processing" &&
          batchStatus !== "waiting_for_approval"
        ) {
          clearInterval(intervalId);
          setProcessingBatchId(null);
          fetchUploads(); // Refresh history table

          if (batchStatus === "completed") {
            // Check for warnings even on completion
            const latestUpload = result.summary;
            if (
              latestUpload.validationWarnings &&
              latestUpload.validationWarnings.length > 0
            ) {
              setShowErrorsModal({
                errors: [],
                warnings: latestUpload.validationWarnings,
                fileName: latestUpload.fileName,
              });
            } else {
              // Show a success message without a modal for clean completion
              // You might want a toast or other notification here
              console.log("File processed successfully!");
            }
          } else if (batchStatus === "failed") {
            // Show a failure message with errors
            // Handle cases where validationErrors/validationWarnings might be in different formats
            const errors = Array.isArray(result.summary.validationErrors)
              ? result.summary.validationErrors
              : [];
            const warnings = Array.isArray(result.summary.validationWarnings)
              ? result.summary.validationWarnings
              : [];

            // Only show modal if there are actual errors or warnings to display
            if (errors.length > 0 || warnings.length > 0) {
              setShowErrorsModal({
                errors,
                warnings,
                fileName: result.summary.fileName,
              });
            } else {
              // If no errors/warnings are recorded, just log it
              console.error("File processing failed but no error details were recorded. Check backend logs.");
            }
          }
        } else if (batchStatus === "waiting_for_approval") {
          clearInterval(intervalId);
          setProcessingBatchId(null);
          // Fetch the new accounts report and open the modal
          console.log(`🔍 Fetching new accounts for batch: ${processingBatchId}`);
          const newAccountsResponse = await fetch(
            `${API_BASE}/gl-upload/batches/${processingBatchId}/new-accounts`,
            { headers: getAuthHeaders() }
          );
          if (newAccountsResponse.ok) {
            const newAccountsData = await newAccountsResponse.json();
            console.log(`📋 Received new accounts data:`, newAccountsData);
            console.log(`📦 Batch ID from response: ${newAccountsData.uploadBatchId}`);
            console.log(`📝 Number of new accounts: ${newAccountsData.newAccountsReport?.length || 0}`);
            setNewAccountApproval({
              isOpen: true,
              batchId: newAccountsData.uploadBatchId,
              fileName: result.summary.fileName,
              newAccounts:
                newAccountsData.newAccountsReport as NewAccountInfo[],
              warnings: result.summary.validationWarnings || [],
            });
          }
        }
      } catch (error) {
        console.error("Polling failed:", error);
        clearInterval(intervalId);
        setProcessingBatchId(null);
        alert("Failed to track file processing status. Please check history.");
        fetchUploads();
      }
    }, POLLING_INTERVAL);

    return () => clearInterval(intervalId);
  }, [processingBatchId]);

  const fetchCompanies = async () => {
    try {
      const response = await fetch(`${API_BASE}/companies`, { headers: getAuthHeaders() });
      const data = await response.json();
      setCompanies(data.companies || []);
      if (data.companies?.length > 0) {
        setSelectedCompany(data.companies[0].id);
      }
    } catch (error) {
      console.error("Error fetching companies:", error);
    }
  };

  const fetchUploads = async () => {
    try {
      const response = await fetch(`${API_BASE}/gl-upload/upload/history`, { headers: getAuthHeaders() });
      if (response.ok) {
        const data = await response.json();
        setUploads(data.uploads || []);
      }
    } catch (error) {
      console.error("Error fetching uploads:", error);
    }
  };

  const fetchExpenseReport = async () => {
    if (!selectedCompany || !reportPeriod) return;

    setReportLoading(true);
    setExpenseReport(null);
    try {
      const response = await fetch(
        `${API_BASE}/gl-upload/reports/expense-by-function?period=${reportPeriod}&companyId=${selectedCompany}`,
        { headers: getAuthHeaders() }
      );
      if (!response.ok) throw new Error("Failed to fetch report.");
      const data = await response.json();
      setExpenseReport(data.report);
    } catch (error) {
      console.error("Error fetching report:", error);
      alert("Failed to fetch report. Please check the console for details.");
    } finally {
      setReportLoading(false);
    }
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFiles(e.dataTransfer.files);
    }
  };

  const handleFiles = async (files: FileList) => {
    if (!selectedCompany) {
      alert("Please select a company first");
      return;
    }

    const file = files[0];
    const allowedTypes = [".xlsx", ".xls", ".csv"];
    const fileExtension = "." + file.name.split(".").pop()?.toLowerCase();

    if (!allowedTypes.includes(fileExtension)) {
      alert("Please upload only Excel (.xlsx, .xls) or CSV files");
      return;
    }

    // Show confirmation dialog instead of uploading immediately
    const selectedCompanyDetails = companies.find(c => c.id === selectedCompany);

    setUploadConfirmation({
      isOpen: true,
      file: file,
      companyId: selectedCompany,
      companyName: selectedCompanyDetails?.name || 'Unknown Company',
      companyCurrency: selectedCompanyDetails?.functionalCurrency || 'USD',
      fileName: file.name,
      fileSize: file.size,
    });

    // Reset states
    setUploadCompanyConfirmed(false);
    setUploadError(null);
  };

  const executeUpload = async () => {
    if (!uploadConfirmation?.file) return;

    setUploading(true);
    setUploadError(null);

    try {
      const formData = new FormData();
      formData.append("glFile", uploadConfirmation.file);
      formData.append("companyId", uploadConfirmation.companyId);

      const headers = getAuthHeaders();
      delete (headers as any)["Content-Type"];

      const response = await fetch(`${API_BASE}/gl-upload/upload`, {
        method: "POST",
        headers,
        body: formData,
      });

      if (response.status === 202) {
        const result = await response.json();
        setProcessingBatchId(result.uploadBatchId);
        fetchUploads();

        // Close dialog on success
        setUploadConfirmation(null);
        setUploadCompanyConfirmed(false);
      } else if (response.ok) {
        const result = await response.json();
        alert("File processed successfully!");
        fetchUploads();

        setUploadConfirmation(null);
        setUploadCompanyConfirmed(false);
      } else {
        const errorResult = await response.json();
        setUploadError(`Upload failed: ${errorResult.message}`);
        fetchUploads();
      }
    } catch (error) {
      console.error("Error uploading file:", error);
      setUploadError("Network error. Please try again.");
    } finally {
      setUploading(false);
    }
  };

  const handleCancelUpload = () => {
    setUploadConfirmation(null);
    setUploadCompanyConfirmed(false);
    setUploadError(null);

    // Clear file input to allow re-selection
    const fileInputs = document.querySelectorAll('input[type="file"]');
    fileInputs.forEach(input => {
      (input as HTMLInputElement).value = '';
    });
  };

  const handleNewAccountDecision = async (status: "approved" | "rejected") => {
    if (!newAccountApproval) return;

    try {
      const response = await fetch(
        `${API_BASE}/gl-upload/batches/${newAccountApproval.batchId}/approve-accounts`,
        {
          method: "POST",
          headers: getAuthHeaders(),
          body: JSON.stringify({ approvalStatus: status }),
        }
      );

      if (!response.ok)
        throw new Error("Failed to update account approval status.");

      const result = await response.json();
      console.log("Approval decision processed:", result);

      setNewAccountApproval(null);
      fetchUploads();

      if (status === "approved") {
        // Start polling the status of the now-resumed batch
        setProcessingBatchId(newAccountApproval.batchId);
      }
    } catch (error) {
      console.error("Error submitting approval:", error);
      alert("Failed to submit approval. Please try again.");
    }
  };

  const handleDownloadReport = async (uploadBatchId: string, fileName: string) => {
    try {
      const response = await fetch(
        `${API_BASE}/gl-upload/batches/${uploadBatchId}/report`,
        {
          method: "GET",
          headers: getAuthHeaders(),
        }
      );

      if (!response.ok) {
        throw new Error("Failed to download report");
      }

      // Get the blob from response
      const blob = await response.blob();

      // Create a download link
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${fileName.replace(/\.[^/.]+$/, "")}_report.xlsx`;
      document.body.appendChild(a);
      a.click();

      // Cleanup
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (error) {
      console.error("Error downloading report:", error);
      alert("Failed to download report. Please try again.");
    }
  };

  const handleDeleteUpload = async (uploadBatchId: string, fileName: string) => {
    if (!confirm(`Are you sure you want to delete the upload "${fileName}"? This action cannot be undone.`)) {
      return;
    }

    try {
      const response = await fetch(
        `${API_BASE}/gl-upload/batches/${uploadBatchId}`,
        {
          method: "DELETE",
          headers: getAuthHeaders(),
        }
      );

      if (!response.ok) {
        throw new Error("Failed to delete upload");
      }

      // Refresh the upload list
      await fetchUploads();

      alert("Upload deleted successfully.");
    } catch (error) {
      console.error("Error deleting upload:", error);
      alert("Failed to delete upload. Please try again.");
    }
  };

  const handleRollbackUpload = async () => {
    if (!rollbackConfirm) return;

    try {
      const response = await fetch(
        `${API_BASE}/gl-upload/batches/${rollbackConfirm.batchId}`,
        {
          method: "DELETE",
          headers: getAuthHeaders(),
        }
      );

      if (!response.ok) {
        throw new Error("Failed to rollback upload");
      }

      setRollbackConfirm(null);
      await fetchUploads();
      alert("Upload rolled back successfully. All transactions from this batch have been removed.");
    } catch (error) {
      console.error("Error rolling back upload:", error);
      alert("Failed to rollback upload. Please try again.");
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "completed":
        return <CheckCircle className="h-5 w-5 text-green-500" />;
      case "failed":
        return <XCircle className="h-5 w-5 text-red-500" />;
      case "processing":
      case "parsing":
      case "validating":
      case "waiting_for_approval":
      case "queued":
        return <Clock className="h-5 w-5 text-yellow-500 animate-spin" />;
      default:
        return <AlertCircle className="h-5 w-5 text-gray-400" />;
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "completed":
        return "text-green-600 bg-green-100";
      case "failed":
        return "text-red-600 bg-red-100";
      case "waiting_for_approval":
        return "text-yellow-600 bg-yellow-100";
      case "processing":
      case "parsing":
      case "validating":
      case "queued":
        return "text-blue-600 bg-blue-100";
      default:
        return "text-gray-600 bg-gray-100";
    }
  };

  const formatCurrency = (amount: number, currency = "USD") => {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  };

  const NewAccountApprovalModal = () => {
    if (!newAccountApproval) return null;

    const { isOpen, fileName, newAccounts, warnings } = newAccountApproval;

    // State to track editable account details
    const [editableAccounts, setEditableAccounts] = React.useState(
      newAccounts.map(acc => ({
        ...acc,
        selectedType: acc.suggestedType,
        selectedFunction: acc.suggestedFunction || '',
      }))
    );

    // State for company confirmation checkbox
    const [companyConfirmed, setCompanyConfirmed] = React.useState(false);

    // Get the selected company details
    const selectedCompanyDetails = companies.find(c => c.id === selectedCompany);

    // Account type options - use plural forms to match system standard
    const accountTypes = [
      'Assets',
      'Liabilities',
      'Equity',
      'Revenue',
      'Expense',
      'COGS'
    ];

    // Function options (for Revenue and Expense accounts)
    const revenueFunctions = ['Product Sales', 'Service Revenue', 'Other Revenue'];
    const expenseFunctions = ['R&D', 'S&M', 'G&A', 'COGS', 'SBC', 'Impairment', 'Disposal'];

    const updateAccountType = (index: number, type: string) => {
      const updated = [...editableAccounts];
      updated[index].selectedType = type;
      // Reset function if changing to a type that doesn't use functions
      if (!['Revenue', 'Expense', 'COGS'].includes(type)) {
        updated[index].selectedFunction = '';
      }
      setEditableAccounts(updated);
    };

    const updateAccountFunction = (index: number, func: string) => {
      const updated = [...editableAccounts];
      updated[index].selectedFunction = func;
      setEditableAccounts(updated);
    };

    const handleApproveWithEdits = () => {
      // Update newAccountApproval with edited values
      const updatedAccounts = editableAccounts.map(acc => ({
        accountCode: acc.accountCode,
        accountName: acc.accountName,
        suggestedType: acc.selectedType,
        suggestedFunction: acc.selectedFunction || undefined,
        suggestedNormalBalance: acc.suggestedNormalBalance,
        transactionCount: acc.transactionCount,
        totalAmount: acc.totalAmount,
      }));

      // Update the approval state with edited accounts
      setNewAccountApproval({
        ...newAccountApproval,
        newAccounts: updatedAccounts,
      });

      // Proceed with approval
      handleNewAccountDecision("approved");
    };

    const handleModalClose = async () => {
      // Cancel the batch on the backend when the modal is closed without approval
      if (newAccountApproval?.batchId) {
        try {
          await fetch(
            `${API_BASE}/gl-upload/batches/${newAccountApproval.batchId}/cancel`,
            { method: "POST", headers: getAuthHeaders() }
          );
          console.log(`Batch ${newAccountApproval.batchId} cancelled due to modal close`);
        } catch (error) {
          console.error("Failed to cancel batch on modal close:", error);
        }
      }
      setNewAccountApproval(null);
    };

    return (
      <Dialog open={isOpen} onOpenChange={handleModalClose}>
        <DialogContent className="sm:max-w-[1000px] w-full max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>New Accounts Detected</DialogTitle>
            <DialogDescription>
              We found new accounts in <strong>{fileName}</strong>. Review and modify the suggested account types and functions before approving.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 space-y-4">
            {/* Company Confirmation Banner */}
            <div className="bg-gradient-to-r from-orange-50 to-red-50 border-2 border-orange-400 rounded-lg p-4">
              <div className="flex items-start space-x-3">
                <AlertCircle className="h-6 w-6 text-orange-600 flex-shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="text-sm font-semibold text-orange-900 mb-2">
                    Confirm Upload Target Company
                  </p>
                  <div className="bg-white rounded-md p-3 mb-3 border border-orange-200">
                    <div className="flex items-center space-x-2">
                      <Building2 className="h-5 w-5 text-orange-600" />
                      <div>
                        <p className="text-xs text-gray-600">Uploading to:</p>
                        <p className="text-base font-bold text-gray-900">
                          {selectedCompanyDetails?.name || 'Unknown Company'}
                        </p>
                        <p className="text-xs text-gray-600">
                          {selectedCompanyDetails?.functionalCurrency} | {newAccounts.length} new accounts
                        </p>
                      </div>
                    </div>
                  </div>
                  <label className="flex items-start cursor-pointer">
                    <input
                      type="checkbox"
                      checked={companyConfirmed}
                      onChange={(e) => setCompanyConfirmed(e.target.checked)}
                      className="mt-1 h-4 w-4 text-orange-600 border-gray-300 rounded focus:ring-orange-500"
                    />
                    <span className="ml-3 text-sm text-orange-900">
                      <strong>I confirm</strong> that I want to upload this file and create these accounts for <strong>{selectedCompanyDetails?.name}</strong>. I have verified this is the correct company.
                    </span>
                  </label>
                </div>
              </div>
            </div>

            {warnings.length > 0 && (
              <div className="bg-yellow-50 border-l-4 border-yellow-400 p-4">
                <div className="flex items-center">
                  <AlertCircle className="h-5 w-5 text-yellow-400" />
                  <p className="ml-3 text-sm text-yellow-800">
                    This file also has {warnings.length} warnings.
                  </p>
                </div>
              </div>
            )}
            <p className="text-sm font-medium text-gray-700 mb-2">
              The following {newAccounts.length} accounts will be created:
            </p>
            <ScrollArea className="h-[350px] w-full rounded-md border p-4">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50 sticky top-0">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Account Code
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Account Name
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Account Type
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Function/Classification
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {editableAccounts.map((account, index) => (
                    <tr key={index}>
                      <td className="px-4 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                        {account.accountCode}
                      </td>
                      <td className="px-4 py-4 text-sm text-gray-500 max-w-[200px]">
                        {account.accountName}
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap">
                        <select
                          value={account.selectedType}
                          onChange={(e) => updateAccountType(index, e.target.value)}
                          className="text-sm border border-gray-300 rounded-md px-2 py-1 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        >
                          {accountTypes.map((type) => (
                            <option key={type} value={type}>
                              {type}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap">
                        {account.selectedType === 'Revenue' ? (
                          <select
                            value={account.selectedFunction}
                            onChange={(e) => updateAccountFunction(index, e.target.value)}
                            className="text-sm border border-gray-300 rounded-md px-2 py-1 focus:outline-none focus:ring-2 focus:ring-blue-500"
                          >
                            <option value="">Select...</option>
                            {revenueFunctions.map((func) => (
                              <option key={func} value={func}>
                                {func}
                              </option>
                            ))}
                          </select>
                        ) : account.selectedType === 'Expense' || account.selectedType === 'COGS' ? (
                          <select
                            value={account.selectedFunction}
                            onChange={(e) => updateAccountFunction(index, e.target.value)}
                            className="text-sm border border-gray-300 rounded-md px-2 py-1 focus:outline-none focus:ring-2 focus:ring-blue-500"
                          >
                            <option value="">Select...</option>
                            {expenseFunctions.map((func) => (
                              <option key={func} value={func}>
                                {func}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-sm text-gray-400">N/A</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ScrollArea>
          </div>
          <div className="flex justify-between items-center pt-4 border-t">
            <div className="text-sm text-gray-600">
              {!companyConfirmed && (
                <p className="flex items-center text-orange-600">
                  <AlertCircle className="h-4 w-4 mr-1" />
                  Please confirm the company before approving
                </p>
              )}
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => handleNewAccountDecision("rejected")}
                className="px-4 py-2 text-sm font-medium text-red-700 bg-red-100 rounded-lg hover:bg-red-200"
              >
                Reject & Abort
              </button>
              <button
                onClick={handleApproveWithEdits}
                disabled={!companyConfirmed}
                className={`px-4 py-2 text-sm font-medium text-white rounded-lg transition-colors ${
                  companyConfirmed
                    ? 'bg-blue-600 hover:bg-blue-700'
                    : 'bg-gray-400 cursor-not-allowed'
                }`}
                title={!companyConfirmed ? 'Please confirm the company first' : 'Approve and continue'}
              >
                Approve & Continue
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    );
  };

  const ErrorsAndWarningsModal = () => {
    if (!showErrorsModal) return null;

    const { errors, warnings, fileName } = showErrorsModal;

    const hasErrors = errors.length > 0;
    const hasWarnings = warnings.length > 0;

    return (
      <Dialog
        open={!!showErrorsModal}
        onOpenChange={() => setShowErrorsModal(null)}
      >
        <DialogContent className="sm:max-w-[900px] w-full">
          <DialogHeader>
            <DialogTitle>
              {hasErrors
                ? `Processing Failed for ${fileName}`
                : `Processing Completed with Warnings for ${fileName}`}
            </DialogTitle>
            <DialogDescription>
              {hasErrors
                ? "The file could not be processed due to the following critical errors. Please correct the file and re-upload."
                : "The file was processed successfully, but the following warnings were found."}
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 space-y-6">
            {!hasErrors && !hasWarnings && (
              <div className="text-center py-8">
                <AlertCircle className="h-12 w-12 text-gray-400 mx-auto mb-3" />
                <p className="text-gray-600">
                  Processing failed but no specific error details were recorded.
                </p>
                <p className="text-sm text-gray-500 mt-2">
                  Please check the backend logs for more information or try uploading the file again.
                </p>
              </div>
            )}
            {hasErrors && (
              <div>
                <h4 className="text-lg font-semibold text-red-600 mb-2">
                  Critical Errors ({errors.length})
                </h4>
                <ScrollArea className="h-[200px] w-full rounded-md border p-4">
                  {errors.map((error, index) => (
                    <div key={index} className="border-b last:border-b-0 py-2">
                      <p className="text-sm font-medium">
                        Row {error.rowNumber}: {error.message}
                      </p>
                      <p className="text-xs text-gray-500 mt-1">
                        <strong>Field:</strong> {error.field} |{" "}
                        <strong>Code:</strong> {error.errorCode}
                      </p>
                      {error.suggestedAction && (
                        <p className="text-xs text-red-700 mt-1">
                          <strong>Suggested Action:</strong>{" "}
                          {error.suggestedAction}
                        </p>
                      )}
                    </div>
                  ))}
                </ScrollArea>
              </div>
            )}
            {hasWarnings && (
              <div>
                <h4 className="text-lg font-semibold text-yellow-600 mb-2">
                  Warnings ({warnings.length})
                </h4>
                <ScrollArea className="h-[200px] w-full rounded-md border p-4">
                  {warnings.map((warning, index) => (
                    <div key={index} className="border-b last:border-b-0 py-2">
                      <p className="text-sm font-medium">
                        Row {warning.rowNumber}: {warning.message}
                      </p>
                      <p className="text-xs text-gray-500 mt-1">
                        <strong>Field:</strong> {warning.field} |{" "}
                        <strong>Code:</strong> {warning.errorCode}
                      </p>
                      {warning.suggestedAction && (
                        <p className="text-xs text-yellow-700 mt-1">
                          <strong>Suggested Action:</strong>{" "}
                          {warning.suggestedAction}
                        </p>
                      )}
                    </div>
                  ))}
                </ScrollArea>
              </div>
            )}
          </div>
          <div className="flex justify-end pt-4 border-t">
            <button
              onClick={() => setShowErrorsModal(null)}
              className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200"
            >
              Close
            </button>
          </div>
        </DialogContent>
      </Dialog>
    );
  };

  const UploadConfirmationModal = () => {
    if (!uploadConfirmation) return null;

    const { isOpen, companyName, companyCurrency, fileName, fileSize } = uploadConfirmation;

    return (
      <Dialog open={isOpen} onOpenChange={handleCancelUpload}>
        <DialogContent className="sm:max-w-[600px] w-full">
          <DialogHeader>
            <DialogTitle>Confirm GL Upload</DialogTitle>
            <DialogDescription>
              Please verify you are uploading to the correct company before proceeding.
            </DialogDescription>
          </DialogHeader>

          <div className="py-4 space-y-4">
            {/* Orange Warning Banner - matches NewAccountApprovalModal style */}
            <div className="bg-gradient-to-r from-orange-50 to-red-50 border-2 border-orange-400 rounded-lg p-4">
              <div className="flex items-start space-x-3">
                <AlertCircle className="h-6 w-6 text-orange-600 flex-shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="text-sm font-semibold text-orange-900 mb-2">
                    Verify Upload Target Company
                  </p>

                  {/* Company Display - PROMINENT */}
                  <div className="bg-white rounded-md p-4 mb-3 border border-orange-200">
                    <div className="flex items-center space-x-3">
                      <Building2 className="h-6 w-6 text-orange-600" />
                      <div>
                        <p className="text-xs text-gray-600">Uploading to:</p>
                        <p className="text-xl font-bold text-gray-900">
                          {companyName}
                        </p>
                        <p className="text-sm text-gray-600">
                          Currency: {companyCurrency}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* File Details */}
                  <div className="bg-gray-50 rounded-md p-3 mb-3 border border-gray-200">
                    <div className="flex items-center space-x-2">
                      <FileText className="h-5 w-5 text-gray-600" />
                      <div>
                        <p className="text-xs text-gray-600">File:</p>
                        <p className="text-sm font-medium text-gray-900">{fileName}</p>
                        <p className="text-xs text-gray-600">
                          Size: {(fileSize / 1024).toFixed(2)} KB
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Confirmation Checkbox */}
                  <label className="flex items-start cursor-pointer">
                    <input
                      type="checkbox"
                      checked={uploadCompanyConfirmed}
                      onChange={(e) => setUploadCompanyConfirmed(e.target.checked)}
                      className="mt-1 h-4 w-4 text-orange-600 border-gray-300 rounded focus:ring-orange-500"
                    />
                    <span className="ml-3 text-sm text-orange-900">
                      <strong>I confirm</strong> that I am uploading{" "}
                      <strong>{fileName}</strong> to{" "}
                      <strong>{companyName}</strong>. I have verified this is the
                      correct company.
                    </span>
                  </label>
                </div>
              </div>
            </div>

            {/* Error Display */}
            {uploadError && (
              <div className="bg-red-50 border border-red-200 rounded-md p-3">
                <p className="text-sm text-red-800 flex items-center">
                  <XCircle className="h-4 w-4 mr-2" />
                  {uploadError}
                </p>
              </div>
            )}

            {/* Help Text */}
            <div className="bg-blue-50 border border-blue-200 rounded-md p-3">
              <p className="text-xs text-blue-800">
                <strong>Important:</strong> Once confirmed, the file will be uploaded
                and processed. If you need to change the company, cancel and select a
                different one from the dropdown.
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex justify-between items-center pt-4 border-t">
            <div className="text-sm text-gray-600">
              {!uploadCompanyConfirmed && (
                <p className="flex items-center text-orange-600">
                  <AlertCircle className="h-4 w-4 mr-1" />
                  Please confirm before uploading
                </p>
              )}
            </div>
            <div className="flex gap-3">
              <button
                onClick={handleCancelUpload}
                disabled={uploading}
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={executeUpload}
                disabled={!uploadCompanyConfirmed || uploading}
                className={`px-4 py-2 text-sm font-medium text-white rounded-lg transition-colors flex items-center ${
                  uploadCompanyConfirmed && !uploading
                    ? 'bg-orange-600 hover:bg-orange-700'
                    : 'bg-gray-400 cursor-not-allowed'
                }`}
              >
                {uploading ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Uploading...
                  </>
                ) : (
                  <>
                    <Upload className="h-4 w-4 mr-2" />
                    Confirm & Upload
                  </>
                )}
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    );
  };

  const RollbackConfirmModal = () => {
    if (!rollbackConfirm) return null;

    const { fileName, companyName, recordCount } = rollbackConfirm;

    return (
      <Dialog open={!!rollbackConfirm} onOpenChange={() => setRollbackConfirm(null)}>
        <DialogContent className="sm:max-w-[500px] w-full">
          <DialogHeader>
            <DialogTitle className="text-red-600">Rollback Upload?</DialogTitle>
            <DialogDescription>
              This will permanently delete all transactions from this upload batch.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 space-y-3">
            <div className="bg-red-50 border border-red-200 rounded-lg p-4">
              <div className="flex items-start">
                <AlertCircle className="h-5 w-5 text-red-600 mt-0.5 mr-3 flex-shrink-0" />
                <div className="text-sm text-red-800">
                  <p className="font-semibold mb-2">Warning: This action cannot be undone!</p>
                  <p>You are about to delete:</p>
                  <ul className="mt-2 space-y-1 list-disc list-inside">
                    <li><strong>{recordCount || 0}</strong> transaction records</li>
                    <li>From company: <strong>{companyName}</strong></li>
                    <li>File: <strong>{fileName}</strong></li>
                  </ul>
                </div>
              </div>
            </div>
            <p className="text-sm text-gray-600">
              Are you sure you want to proceed with rolling back this upload?
            </p>
          </div>
          <div className="flex justify-end gap-3 pt-4 border-t">
            <button
              onClick={() => setRollbackConfirm(null)}
              className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200"
            >
              Cancel
            </button>
            <button
              onClick={handleRollbackUpload}
              className="px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 flex items-center"
            >
              <Undo2 className="h-4 w-4 mr-2" />
              Yes, Rollback Upload
            </button>
          </div>
        </DialogContent>
      </Dialog>
    );
  };

  if (companies.length === 0) {
    return (
      <div className="p-6 text-center text-gray-500">
        <AlertCircle className="h-12 w-12 text-gray-400 mx-auto mb-4" />
        <p className="text-lg font-medium">No Companies Found</p>
        <p className="text-sm">
          Please add companies in the Company Management section to begin
          uploading GL files.
        </p>
      </div>
    );
  }

  return (
    <div className="p-6">
      {/* Header */}
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-gray-900">
          GL Upload & Processing
        </h2>
        <p className="text-gray-600 mt-1">
          Upload and process General Ledger files from any accounting system
        </p>
      </div>

      {/* Company Confirmation Banner */}
      {selectedCompany && (
        <div className="mb-6 bg-gradient-to-r from-blue-50 to-indigo-50 border-2 border-blue-300 rounded-lg p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="bg-blue-600 rounded-full p-2">
                <Building2 className="h-6 w-6 text-white" />
              </div>
              <div>
                <p className="text-sm font-medium text-gray-600">
                  Currently uploading to:
                </p>
                <p className="text-xl font-bold text-blue-900">
                  {companies.find((c) => c.id === selectedCompany)?.name || "Unknown Company"}
                </p>
                <p className="text-sm text-blue-700">
                  {companies.find((c) => c.id === selectedCompany)?.functionalCurrency} | All uploads will be associated with this company
                </p>
              </div>
            </div>
            <div className="text-right">
              <button
                onClick={() => {
                  const newCompany = window.confirm("Change company?\n\nMake sure you're switching to the correct company before uploading files.");
                  if (newCompany) {
                    // User can change via the dropdown below
                  }
                }}
                className="px-4 py-2 text-sm font-medium text-blue-700 bg-white border border-blue-300 rounded-lg hover:bg-blue-50 transition-colors"
              >
                Change Company
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Upload Section */}
      <div className="bg-white rounded-lg shadow border border-gray-200 p-6 mb-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">
          Upload New File
        </h3>

        {/* Company Selection */}
        <div className="mb-4">
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Select Company *
          </label>
          <select
            value={selectedCompany}
            onChange={(e) => setSelectedCompany(e.target.value)}
            className="w-full max-w-md px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">Choose a company...</option>
            {companies.map((company) => (
              <option key={company.id} value={company.id}>
                {company.name} ({company.functionalCurrency})
              </option>
            ))}
          </select>
        </div>

        {/* Drag & Drop Area */}
        <div
          className={`relative border-2 border-dashed rounded-lg p-6 transition-colors ${
            dragActive
              ? "border-blue-400 bg-blue-50"
              : "border-gray-300 hover:border-gray-400"
          }`}
          onDragEnter={handleDrag}
          onDragLeave={handleDrag}
          onDragOver={handleDrag}
          onDrop={handleDrop}
        >
          <input
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={(e) => e.target.files && handleFiles(e.target.files)}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            disabled={uploading}
          />

          <div className="text-center">
            {uploading ? (
              <div className="flex flex-col items-center">
                <Loader2 className="h-12 w-12 text-blue-500 animate-spin mb-4" />
                <p className="text-lg font-medium text-gray-900">
                  Uploading file...
                </p>
                <p className="text-sm text-gray-500">
                  Please wait while we upload your file
                </p>
              </div>
            ) : processingBatchId ? (
              <div className="flex flex-col items-center">
                <Clock className="h-12 w-12 text-blue-500 animate-spin mb-4" />
                <p className="text-lg font-medium text-gray-900">
                  Processing file in background...
                </p>
                <p className="text-sm text-gray-500">
                  This page will update when processing is complete.
                </p>
                <Progress value={50} className="w-1/2 mt-4" />
              </div>
            ) : (
              <div className="flex flex-col items-center">
                <Upload className="h-12 w-12 text-gray-400 mb-4" />
                <p className="text-lg font-medium text-gray-900">
                  Drop your GL file here, or click to browse
                </p>
                <p className="text-sm text-gray-500 mt-2">
                  Supports Excel (.xlsx, .xls) and CSV files up to 50MB
                </p>
              </div>
            )}
          </div>
        </div>

        {/* File Format Help & Template Download */}
        <div className="mt-4 p-4 bg-blue-50 rounded-lg">
          <div className="flex justify-between items-center mb-2">
            <h4 className="text-sm font-medium text-blue-900">
              Need the correct format?
            </h4>
            <a
              href={`${API_BASE}/gl-upload/templates/download`}
              download="FinanceOS_GL_Template.xlsx"
              className="flex items-center px-3 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors shadow-sm"
            >
              <Download className="h-4 w-4 mr-2" />
              Download Template
            </a>
          </div>
          <p className="text-xs text-blue-800 mb-3">
            Download our standard Excel template to ensure your data is
            processed correctly.
          </p>

          <div className="text-sm text-blue-800 space-y-1">
            <h5 className="text-sm font-medium text-blue-900 mb-2">
              Required File Format:
            </h5>
            <p>
              • <strong>Date:</strong> Transaction date (YYYY-MM-DD or
              MM/DD/YYYY)
            </p>
            <p>
              • <strong>Account:</strong> Account code or name
            </p>
            <p>
              • <strong>Description:</strong> Transaction description
            </p>
            <p>
              • <strong>Debit/Credit:</strong> Amount columns (separate or
              single with +/-)
            </p>
            <p>
              • <strong>Reference:</strong> Transaction reference
            </p>
          </div>
          <div className="text-sm text-blue-800 space-y-1 mt-4">
            <h5 className="text-sm font-medium text-blue-900 mb-2">
              Optional Classification Overrides:
            </h5>
            <p>
              • <strong>Expense Function:</strong> (e.g., R&D, S&M, G&A)
            </p>
            <p>
              • <strong>Revenue Type:</strong> (e.g., Product Sales, Service)
            </p>
            <p>
              • <strong>Business Segment:</strong> (e.g., US, Europe, Asia)
            </p>
            <p>
              • <strong>Cost Center:</strong> (e.g., CC-101)
            </p>
          </div>
        </div>
      </div>

      {/* Upload History */}
      <div className="bg-white rounded-lg shadow border border-gray-200">
        <div className="px-6 py-4 border-b border-gray-200 flex justify-between items-center">
          <h3 className="text-lg font-semibold text-gray-900">
            Upload History
          </h3>
          <button
            onClick={fetchUploads}
            className="p-2 text-gray-400 hover:text-gray-600 rounded hover:bg-gray-100"
            title="Refresh history"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  File
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Company
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Status
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Records
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Uploaded
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {uploads.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-6 py-12 text-center text-gray-500"
                  >
                    <FileText className="h-12 w-12 text-gray-300 mx-auto mb-4" />
                    <p>No files uploaded yet</p>
                    <p className="text-sm">
                      Upload your first GL file to get started
                    </p>
                  </td>
                </tr>
              ) : (
                uploads.map((upload) => (
                  <tr key={upload.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center">
                        <FileText className="h-5 w-5 text-gray-400 mr-3" />
                        <div>
                          <div className="text-sm font-medium text-gray-900">
                            {upload.fileName}
                          </div>
                          <div className="text-sm text-gray-500">
                            {formatFileSize(upload.fileSize)}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm text-gray-900">
                        {upload.company?.name}
                      </div>
                      <div className="text-sm text-gray-500">
                        {upload.company?.functionalCurrency}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center">
                        {getStatusIcon(upload.processingStatus)}
                        <span
                          className={`ml-2 text-sm font-medium capitalize ${getStatusColor(
                            upload.processingStatus
                          )}`}
                        >
                          {upload.processingStatus.replace(/_/g, " ")}
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      {upload.totalRecords !== undefined
                        ? `${upload.processedRecords}/${upload.totalRecords}`
                        : "-"}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {formatDate(upload.uploadedAt)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                      <div className="flex space-x-2">
                        {(upload.processingStatus === "failed" ||
                          (upload.processingStatus === "completed" &&
                            upload.validationWarnings?.length > 0)) && (
                          <button
                            onClick={() =>
                              setShowErrorsModal({
                                errors: upload.validationErrors || [],
                                warnings: upload.validationWarnings || [],
                                fileName: upload.fileName,
                              })
                            }
                            className="text-red-600 hover:text-red-900 p-1 rounded"
                            title="View Errors/Warnings"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                        )}
                        {(upload.processingStatus === "completed" ||
                          upload.processingStatus === "failed") && (
                          <button
                            onClick={() => handleDownloadReport(upload.id, upload.fileName)}
                            className="text-green-600 hover:text-green-900 p-1 rounded"
                            title="Download Report"
                          >
                            <Download className="h-4 w-4" />
                          </button>
                        )}
                        {upload.processingStatus === "completed" && (
                          <button
                            onClick={() =>
                              setRollbackConfirm({
                                batchId: upload.id,
                                fileName: upload.fileName,
                                companyName: upload.company?.name || "Unknown",
                                recordCount: upload.processedRecords || 0,
                              })
                            }
                            className="text-orange-600 hover:text-orange-900 p-1 rounded"
                            title="Rollback Upload (Delete all transactions from this batch)"
                          >
                            <Undo2 className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          onClick={() => handleDeleteUpload(upload.id, upload.fileName)}
                          className="text-red-600 hover:text-red-900 p-1 rounded"
                          title="Delete Upload"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Function-Based Reports Section */}
      <div className="mt-8 bg-white rounded-lg shadow border border-gray-200 p-6">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-lg font-semibold text-gray-900 flex items-center">
            <BarChart2 className="h-5 w-5 mr-2 text-blue-600" />
            Expense Summary by Function
          </h3>
          <div className="flex items-center space-x-2">
            <input
              type="text"
              value={reportPeriod}
              onChange={(e) => setReportPeriod(e.target.value)}
              placeholder="YYYY-MM"
              className="w-32 px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              onClick={fetchExpenseReport}
              disabled={reportLoading || !selectedCompany || !reportPeriod}
              className="flex items-center px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {reportLoading ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <RefreshCw className="h-4 w-4 mr-2" />
              )}
              Generate Report
            </button>
          </div>
        </div>

        {reportLoading ? (
          <div className="flex items-center justify-center min-h-[200px]">
            <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
            <span className="ml-2 text-gray-600">Generating report...</span>
          </div>
        ) : expenseReport && expenseReport.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Expense Function
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Total Amount
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {expenseReport.map((item, index) => (
                  <tr key={index}>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                      {item.expenseFunction}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {formatCurrency(
                        item.totalAmount,
                        companies.find((c) => c.id === selectedCompany)
                          ?.functionalCurrency
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="text-center py-12 text-gray-500">
            <BarChart2 className="h-12 w-12 text-gray-300 mx-auto mb-4" />
            <p>No report data found for this period.</p>
            <p className="text-sm">
              Upload and process a file for the selected period to generate this
              report.
            </p>
          </div>
        )}
      </div>

      <NewAccountApprovalModal />
      <ErrorsAndWarningsModal />
      <RollbackConfirmModal />
      <UploadConfirmationModal />
    </div>
  );
};

export default GLUpload;
