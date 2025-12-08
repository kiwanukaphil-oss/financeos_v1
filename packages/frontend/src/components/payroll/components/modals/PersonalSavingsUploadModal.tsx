// FILE: packages/frontend/src/components/payroll/components/modals/PersonalSavingsUploadModal.tsx
import React, { useState } from "react";
import { X, Upload, Download, AlertCircle, CheckCircle, FileSpreadsheet } from "lucide-react";
import { useToast } from "../../../ui/toast";
import { API_URL, getAuthHeaders } from "../../../../services/api";

interface PersonalSavingsUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  companyId: string;
  period: string;
  onUploadComplete: () => void;
}

interface UploadResult {
  success: boolean;
  processedCount: number;
  errorCount: number;
  errors: Array<{
    row: number;
    employeeId?: string;
    error: string;
  }>;
}

const PersonalSavingsUploadModal: React.FC<PersonalSavingsUploadModalProps> = ({
  isOpen,
  onClose,
  companyId,
  period,
  onUploadComplete,
}) => {
  const { addToast } = useToast();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadResult, setUploadResult] = useState<UploadResult | null>(null);
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);

  // Format period as full month name (e.g., "December 2025")
  const formatPeriodDisplay = (period: string): string => {
    const [year, month] = period.split('-');
    const date = new Date(parseInt(year), parseInt(month) - 1, 1);
    return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  };

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      setSelectedFile(file);
      setUploadResult(null);
    }
  };

  const handleDownloadTemplate = async () => {
    setDownloadingTemplate(true);
    try {
      const response = await fetch(
        `${API_URL}/api/payroll/personal-savings/template/${companyId}/${period}`,
        { headers: getAuthHeaders() }
      );

      if (!response.ok) {
        throw new Error("Failed to download template");
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `personal-savings-template-${period}.xlsx`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (error) {
      console.error("Failed to download template:", error);
      addToast({
        type: "error",
        title: "Download Failed",
        description: "Failed to download template. Please try again.",
      });
    } finally {
      setDownloadingTemplate(false);
    }
  };

  const handleUpload = async () => {
    if (!selectedFile) {
      addToast({
        type: "warning",
        title: "No File Selected",
        description: "Please select a file to upload",
      });
      return;
    }

    // Confirmation dialog with prominent period display
    const confirmed = confirm(
      `⚠️ CONFIRM UPLOAD PERIOD\n\n` +
      `You are about to upload personal savings deductions for:\n\n` +
      `${formatPeriodDisplay(period).toUpperCase()}\n\n` +
      `This will replace/update existing deductions for this period.\n\n` +
      `Is this the correct period?`
    );

    if (!confirmed) {
      return;
    }

    setUploading(true);
    setUploadResult(null);

    try {
      const formData = new FormData();
      formData.append("file", selectedFile);
      formData.append("companyId", companyId);
      formData.append("period", period);
      formData.append("uploadedBy", "current-user"); // TODO: Get from auth context

      const authHeaders = getAuthHeaders();
      // Remove Content-Type for FormData - browser will set it automatically
      const headers: HeadersInit = {};
      for (const [key, value] of Object.entries(authHeaders)) {
        if (key !== "Content-Type") {
          headers[key] = value;
        }
      }

      const response = await fetch(
        `${API_URL}/api/payroll/personal-savings/bulk-upload`,
        {
          method: "POST",
          headers,
          body: formData,
        }
      );

      const result = await response.json();

      // If response is not ok and we have an error message, format it properly
      if (!response.ok && result.error) {
        setUploadResult({
          success: false,
          processedCount: 0,
          errorCount: 1,
          errors: [
            {
              row: 0,
              error: result.error,
            },
          ],
        });
      } else {
        setUploadResult(result);
      }

      if (result.success) {
        onUploadComplete();
      }
    } catch (error) {
      console.error("Upload failed:", error);
      setUploadResult({
        success: false,
        processedCount: 0,
        errorCount: 1,
        errors: [
          {
            row: 0,
            error: "Failed to upload file. Please try again.",
          },
        ],
      });
    } finally {
      setUploading(false);
    }
  };

  const handleClose = () => {
    setSelectedFile(null);
    setUploadResult(null);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-3xl w-full max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-200">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-lg font-semibold text-gray-900">
              Upload Personal Savings Deductions
            </h3>
            <button
              onClick={handleClose}
              className="text-gray-400 hover:text-gray-600"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          {/* Prominent Period Display */}
          <div className="bg-orange-50 border-2 border-orange-400 rounded-lg p-3">
            <div className="flex items-center justify-center">
              <AlertCircle className="h-5 w-5 text-orange-600 mr-2 flex-shrink-0" />
              <div className="text-center">
                <p className="text-xs font-semibold text-orange-900 uppercase tracking-wide">
                  Upload Period
                </p>
                <p className="text-xl font-bold text-orange-900 mt-0.5">
                  {formatPeriodDisplay(period)}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-6 py-4">
          {/* Info Box */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6">
            <div className="flex items-start">
              <AlertCircle className="h-5 w-5 text-blue-600 mt-0.5 mr-3 flex-shrink-0" />
              <div className="text-sm text-blue-900">
                <p className="font-medium mb-2">About Personal Savings Deductions</p>
                <ul className="list-disc list-inside space-y-1 text-blue-800">
                  <li>Upload monthly savings schedules for SACCO, investment accounts, etc.</li>
                  <li>Each month requires a fresh upload with current amounts</li>
                  <li>Employees not in the file will have 0 personal savings for this period</li>
                  <li>These are separate from template-based deductions</li>
                </ul>
              </div>
            </div>
          </div>

          {/* Download Template */}
          <div className="mb-6">
            <h4 className="text-sm font-medium text-gray-900 mb-3">
              Step 1: Download Template
            </h4>
            <button
              onClick={handleDownloadTemplate}
              disabled={downloadingTemplate}
              className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {downloadingTemplate ? (
                <>
                  <div className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full mr-2"></div>
                  Downloading...
                </>
              ) : (
                <>
                  <Download className="h-4 w-4 mr-2" />
                  Download Template
                </>
              )}
            </button>
          </div>

          {/* Upload File */}
          <div className="mb-6">
            <h4 className="text-sm font-medium text-gray-900 mb-3">
              Step 2: Upload Completed File
            </h4>
            <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center">
              <input
                type="file"
                accept=".xlsx,.xls"
                onChange={handleFileSelect}
                className="hidden"
                id="file-upload"
              />
              <label
                htmlFor="file-upload"
                className="cursor-pointer flex flex-col items-center"
              >
                <FileSpreadsheet className="h-12 w-12 text-gray-400 mb-3" />
                {selectedFile ? (
                  <div className="text-sm">
                    <p className="font-medium text-gray-900">{selectedFile.name}</p>
                    <p className="text-gray-500 mt-1">
                      {(selectedFile.size / 1024).toFixed(2)} KB
                    </p>
                    <p className="text-blue-600 mt-2">Click to change file</p>
                  </div>
                ) : (
                  <div className="text-sm text-gray-600">
                    <p className="font-medium">Click to select file</p>
                    <p className="mt-1">or drag and drop</p>
                    <p className="text-xs text-gray-500 mt-2">XLSX or XLS files only</p>
                  </div>
                )}
              </label>
            </div>
          </div>

          {/* Upload Result */}
          {uploadResult && (
            <div className="mb-6">
              {uploadResult.success ? (
                <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                  <div className="flex items-start">
                    <CheckCircle className="h-5 w-5 text-green-600 mt-0.5 mr-3 flex-shrink-0" />
                    <div className="flex-1">
                      <p className="text-sm font-medium text-green-900">
                        Upload Successful
                      </p>
                      <p className="text-sm text-green-800 mt-1">
                        Processed {uploadResult.processedCount} employee deduction(s) for period {formatPeriodDisplay(period)}
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                  <div className="flex items-start">
                    <AlertCircle className="h-5 w-5 text-red-600 mt-0.5 mr-3 flex-shrink-0" />
                    <div className="flex-1">
                      <p className="text-sm font-medium text-red-900">
                        Upload Failed
                      </p>
                      <p className="text-sm text-red-800 mt-1">
                        {uploadResult.processedCount} successful, {uploadResult.errorCount} failed
                      </p>
                      {uploadResult.errors.length > 0 && (
                        <div className="mt-3 max-h-40 overflow-y-auto">
                          <p className="text-xs font-medium text-red-900 mb-2">
                            Errors:
                          </p>
                          <ul className="text-xs text-red-800 space-y-1">
                            {uploadResult.errors.map((error, index) => (
                              <li key={index} className="border-l-2 border-red-300 pl-2">
                                Row {error.row}
                                {error.employeeId && ` (${error.employeeId})`}: {error.error}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-200 flex justify-end space-x-2">
          <button
            onClick={handleClose}
            className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
            disabled={uploading}
          >
            {uploadResult?.success ? "Close" : "Cancel"}
          </button>
          {!uploadResult?.success && (
            <button
              onClick={handleUpload}
              disabled={!selectedFile || uploading}
              className="flex items-center px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {uploading ? (
                <>
                  <div className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full mr-2"></div>
                  Uploading...
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4 mr-2" />
                  Upload File
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default PersonalSavingsUploadModal;
