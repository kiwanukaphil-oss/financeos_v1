// FILE: packages/frontend/src/components/payroll/components/BankFileGenerationModal.tsx
/**
 * Bank File Generation Modal
 *
 * Complete workflow for generating bank payment files:
 * 1. Validation Screen - Pre-generation checks
 * 2. Generation Screen - Generate dual CSV files
 * 3. Download Screen - Download files and mark as uploaded
 */

import React, { useState, useEffect } from "react";
import { X, AlertCircle, CheckCircle, Download, FileText, AlertTriangle } from "lucide-react";
import { useToast } from "../../../ui/toast";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3001";

interface ValidationError {
  category: string;
  severity: "critical" | "error";
  message: string;
  employeeId?: string;
  employeeName?: string;
}

interface ValidationWarning {
  category: string;
  message: string;
  employeeId?: string;
  employeeName?: string;
}

interface ValidationResult {
  isValid: boolean;
  errors: ValidationError[];
  warnings: ValidationWarning[];
  summary: {
    totalEmployees: number;
    primaryBankEmployees: number;
    otherBankEmployees: number;
    totalSalaryAmount: number;
    totalSavingsAmount: number;
    totalAmount: number;
  };
}

interface BankFile {
  id: string;
  fileName: string;
  fileHash: string;
  recordCount: number;
  salaryRecordCount: number;
  savingsRecordCount?: number;
  totalSalaryAmount: number;
  totalSavingsAmount?: number;
  totalAmount: number;
}

interface BankFileGenerationModalProps {
  isOpen: boolean;
  onClose: () => void;
  companyId: string;
  period: string;
  userId: string;
  onSuccess: () => void;
}

type Step = "validation" | "generation" | "download";

const BankFileGenerationModal: React.FC<BankFileGenerationModalProps> = ({
  isOpen,
  onClose,
  companyId,
  period,
  userId,
  onSuccess,
}) => {
  const { addToast } = useToast();
  const [step, setStep] = useState<Step>("validation");
  const [validation, setValidation] = useState<ValidationResult | null>(null);
  const [validating, setValidating] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [primaryBankFile, setPrimaryBankFile] = useState<BankFile | null>(null);
  const [otherBanksFile, setOtherBanksFile] = useState<BankFile | null>(null);

  useEffect(() => {
    if (isOpen) {
      setStep("validation");
      setValidation(null);
      setPrimaryBankFile(null);
      setOtherBanksFile(null);
      runValidation();
    }
  }, [isOpen, companyId, period]);

  const runValidation = async () => {
    setValidating(true);
    try {
      const response = await fetch(`${API_URL}/api/payroll/validate-bank-file-generation`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyId, period }),
      });

      if (response.ok) {
        const data = await response.json();
        setValidation(data.validation);
      } else {
        const error = await response.json();
        addToast({
          type: "error",
          title: "Validation Failed",
          description: error.error || "Validation failed",
        });
      }
    } catch (error) {
      console.error("Validation failed:", error);
      addToast({
        type: "error",
        title: "Validation Failed",
        description: "Failed to run validation",
      });
    } finally {
      setValidating(false);
    }
  };

  const handleGenerate = async () => {
    if (!validation?.isValid) {
      addToast({
        type: "warning",
        title: "Validation Errors Exist",
        description: "Cannot generate files. Please fix all validation errors first.",
      });
      return;
    }

    if (!confirm("This will mark payroll records as PAID and LOCK them. Continue?")) {
      return;
    }

    setGenerating(true);
    try {
      const response = await fetch(`${API_URL}/api/payroll/generate-bank-files`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyId, period, userId }),
      });

      if (response.ok) {
        const data = await response.json();
        setPrimaryBankFile(data.primaryBankFile);
        setOtherBanksFile(data.otherBanksFile);
        setStep("download");
      } else {
        const error = await response.json();
        addToast({
          type: "error",
          title: "Generation Failed",
          description: error.error || "Failed to generate bank files",
        });
      }
    } catch (error) {
      console.error("Failed to generate files:", error);
      addToast({
        type: "error",
        title: "Generation Failed",
        description: "An unexpected error occurred",
      });
    } finally {
      setGenerating(false);
    }
  };

  const handleDownload = async (fileId: string, fileName: string) => {
    try {
      const response = await fetch(`${API_URL}/api/payroll/download-bank-file/${fileId}`);

      if (response.ok) {
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
      } else {
        addToast({
          type: "error",
          title: "Download Failed",
          description: "Failed to download file",
        });
      }
    } catch (error) {
      console.error("Failed to download file:", error);
      addToast({
        type: "error",
        title: "Download Failed",
        description: "An unexpected error occurred",
      });
    }
  };

  const handleMarkAsUploaded = async (fileId: string) => {
    if (!confirm("Mark this file as uploaded to bank? This action cannot be undone.")) {
      return;
    }

    try {
      const response = await fetch(`${API_URL}/api/payroll/mark-bank-file-uploaded/${fileId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
      });

      if (response.ok) {
        addToast({
          type: "success",
          title: "File Uploaded",
          description: "File marked as uploaded successfully",
        });
      } else {
        addToast({
          type: "error",
          title: "Update Failed",
          description: "Failed to mark file as uploaded",
        });
      }
    } catch (error) {
      console.error("Failed to mark as uploaded:", error);
      addToast({
        type: "error",
        title: "Update Failed",
        description: "An unexpected error occurred",
      });
    }
  };

  const handleClose = () => {
    if (step === "download") {
      onSuccess();
    }
    onClose();
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-UG", {
      style: "currency",
      currency: "UGX",
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between sticky top-0 bg-white z-10">
          <div>
            <h3 className="text-lg font-semibold text-gray-900">Bank File Generation</h3>
            <p className="text-sm text-gray-600">Period: {period}</p>
          </div>
          <button onClick={handleClose} className="text-gray-400 hover:text-gray-600">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Progress Steps */}
        <div className="px-6 py-4 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <div className={`flex-1 flex flex-col items-center ${step === "validation" ? "opacity-100" : "opacity-50"}`}>
              <div className={`w-8 h-8 rounded-full flex items-center justify-center ${step === "validation" ? "bg-blue-600" : validation?.isValid ? "bg-green-600" : "bg-gray-300"}`}>
                {validation?.isValid && step !== "validation" ? (
                  <CheckCircle className="h-5 w-5 text-white" />
                ) : (
                  <span className="text-white text-sm">1</span>
                )}
              </div>
              <span className="text-xs mt-1">Validation</span>
            </div>
            <div className="flex-1 h-1 bg-gray-300"></div>
            <div className={`flex-1 flex flex-col items-center ${step === "generation" || step === "download" ? "opacity-100" : "opacity-50"}`}>
              <div className={`w-8 h-8 rounded-full flex items-center justify-center ${step === "generation" ? "bg-blue-600" : step === "download" ? "bg-green-600" : "bg-gray-300"}`}>
                {step === "download" ? (
                  <CheckCircle className="h-5 w-5 text-white" />
                ) : (
                  <span className="text-white text-sm">2</span>
                )}
              </div>
              <span className="text-xs mt-1">Generate</span>
            </div>
            <div className="flex-1 h-1 bg-gray-300"></div>
            <div className={`flex-1 flex flex-col items-center ${step === "download" ? "opacity-100" : "opacity-50"}`}>
              <div className={`w-8 h-8 rounded-full flex items-center justify-center ${step === "download" ? "bg-blue-600" : "bg-gray-300"}`}>
                <span className="text-white text-sm">3</span>
              </div>
              <span className="text-xs mt-1">Download</span>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="px-6 py-4">
          {/* STEP 1: Validation */}
          {step === "validation" && (
            <div className="space-y-4">
              {validating ? (
                <div className="text-center py-12">
                  <div className="text-gray-500">Running validation checks...</div>
                </div>
              ) : validation ? (
                <>
                  {/* Summary */}
                  <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
                    <h4 className="text-sm font-semibold text-gray-900 mb-3">Summary</h4>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
                      <div>
                        <span className="text-gray-600">Total Employees:</span>{" "}
                        <span className="font-medium">{validation.summary.totalEmployees}</span>
                      </div>
                      <div>
                        <span className="text-gray-600">Primary Bank:</span>{" "}
                        <span className="font-medium">{validation.summary.primaryBankEmployees}</span>
                      </div>
                      <div>
                        <span className="text-gray-600">Other Banks:</span>{" "}
                        <span className="font-medium">{validation.summary.otherBankEmployees}</span>
                      </div>
                      <div>
                        <span className="text-gray-600">Total Salaries:</span>{" "}
                        <span className="font-medium">{formatCurrency(validation.summary.totalSalaryAmount)}</span>
                      </div>
                      <div>
                        <span className="text-gray-600">Total Savings:</span>{" "}
                        <span className="font-medium">{formatCurrency(validation.summary.totalSavingsAmount)}</span>
                      </div>
                      <div>
                        <span className="text-gray-600">Grand Total:</span>{" "}
                        <span className="font-medium text-blue-600">{formatCurrency(validation.summary.totalAmount)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Validation Result */}
                  {validation.isValid ? (
                    <div className="bg-green-50 border border-green-200 rounded-lg p-4 flex items-start">
                      <CheckCircle className="h-5 w-5 text-green-600 mr-3 mt-0.5 flex-shrink-0" />
                      <div>
                        <p className="font-semibold text-green-900">Validation Passed</p>
                        <p className="text-sm text-green-800 mt-1">
                          All checks passed. Ready to generate bank files.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start">
                      <AlertCircle className="h-5 w-5 text-red-600 mr-3 mt-0.5 flex-shrink-0" />
                      <div className="flex-1">
                        <p className="font-semibold text-red-900">Validation Failed</p>
                        <p className="text-sm text-red-800 mt-1">
                          {validation.errors.length} error(s) found. Please fix before generating files.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Errors */}
                  {validation.errors.length > 0 && (
                    <div className="border border-red-200 rounded-lg overflow-hidden">
                      <div className="bg-red-50 px-4 py-2 border-b border-red-200">
                        <h4 className="text-sm font-semibold text-red-900">
                          Errors ({validation.errors.length})
                        </h4>
                      </div>
                      <div className="max-h-64 overflow-y-auto">
                        {validation.errors.map((error, index) => (
                          <div key={index} className="px-4 py-3 border-b border-gray-100 last:border-b-0">
                            <div className="flex items-start">
                              <AlertCircle className="h-4 w-4 text-red-500 mr-2 mt-0.5 flex-shrink-0" />
                              <div className="text-sm">
                                <span className="font-medium text-gray-900">[{error.category}]</span>{" "}
                                {error.employeeName && (
                                  <span className="text-blue-600">{error.employeeName} ({error.employeeId}): </span>
                                )}
                                <span className="text-gray-700">{error.message}</span>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Warnings */}
                  {validation.warnings.length > 0 && (
                    <div className="border border-yellow-200 rounded-lg overflow-hidden">
                      <div className="bg-yellow-50 px-4 py-2 border-b border-yellow-200">
                        <h4 className="text-sm font-semibold text-yellow-900">
                          Warnings ({validation.warnings.length})
                        </h4>
                      </div>
                      <div className="max-h-48 overflow-y-auto">
                        {validation.warnings.map((warning, index) => (
                          <div key={index} className="px-4 py-3 border-b border-gray-100 last:border-b-0">
                            <div className="flex items-start">
                              <AlertTriangle className="h-4 w-4 text-yellow-500 mr-2 mt-0.5 flex-shrink-0" />
                              <div className="text-sm">
                                <span className="font-medium text-gray-900">[{warning.category}]</span>{" "}
                                {warning.employeeName && (
                                  <span className="text-blue-600">{warning.employeeName} ({warning.employeeId}): </span>
                                )}
                                <span className="text-gray-700">{warning.message}</span>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              ) : null}
            </div>
          )}

          {/* STEP 2: Generation (shown inline) */}
          {/* STEP 3: Download */}
          {step === "download" && (
            <div className="space-y-4">
              <div className="bg-green-50 border border-green-200 rounded-lg p-4 flex items-start">
                <CheckCircle className="h-5 w-5 text-green-600 mr-3 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="font-semibold text-green-900">Files Generated Successfully</p>
                  <p className="text-sm text-green-800 mt-1">
                    Payroll records have been marked as PAID and LOCKED.
                  </p>
                </div>
              </div>

              {/* Primary Bank File */}
              {primaryBankFile && (
                <div className="border border-blue-200 rounded-lg p-4 bg-blue-50">
                  <div className="flex items-start justify-between">
                    <div className="flex items-start flex-1">
                      <FileText className="h-5 w-5 text-blue-600 mr-3 mt-0.5 flex-shrink-0" />
                      <div className="flex-1">
                        <h4 className="font-semibold text-blue-900">{primaryBankFile.fileName}</h4>
                        <div className="text-sm text-blue-800 mt-2 space-y-1">
                          <p>Records: {primaryBankFile.recordCount} ({primaryBankFile.salaryRecordCount} salaries + {primaryBankFile.savingsRecordCount || 0} savings)</p>
                          <p>Total: {formatCurrency(primaryBankFile.totalAmount)}</p>
                          <p className="text-xs text-blue-700 mt-1">Hash: {primaryBankFile.fileHash.substring(0, 16)}...</p>
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-col gap-2 ml-4">
                      <button
                        onClick={() => handleDownload(primaryBankFile.id, primaryBankFile.fileName)}
                        className="flex items-center px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm"
                      >
                        <Download className="h-4 w-4 mr-2" />
                        Download
                      </button>
                      <button
                        onClick={() => handleMarkAsUploaded(primaryBankFile.id)}
                        className="px-3 py-2 bg-white text-blue-600 border border-blue-600 rounded-lg hover:bg-blue-50 text-sm"
                      >
                        Mark Uploaded
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Other Banks File */}
              {otherBanksFile && (
                <div className="border border-purple-200 rounded-lg p-4 bg-purple-50">
                  <div className="flex items-start justify-between">
                    <div className="flex items-start flex-1">
                      <FileText className="h-5 w-5 text-purple-600 mr-3 mt-0.5 flex-shrink-0" />
                      <div className="flex-1">
                        <h4 className="font-semibold text-purple-900">{otherBanksFile.fileName}</h4>
                        <div className="text-sm text-purple-800 mt-2 space-y-1">
                          <p>Records: {otherBanksFile.recordCount} (salaries only)</p>
                          <p>Total: {formatCurrency(otherBanksFile.totalAmount)}</p>
                          <p className="text-xs text-purple-700 mt-1">Hash: {otherBanksFile.fileHash.substring(0, 16)}...</p>
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-col gap-2 ml-4">
                      <button
                        onClick={() => handleDownload(otherBanksFile.id, otherBanksFile.fileName)}
                        className="flex items-center px-3 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 text-sm"
                      >
                        <Download className="h-4 w-4 mr-2" />
                        Download
                      </button>
                      <button
                        onClick={() => handleMarkAsUploaded(otherBanksFile.id)}
                        className="px-3 py-2 bg-white text-purple-600 border border-purple-600 rounded-lg hover:bg-purple-50 text-sm"
                      >
                        Mark Uploaded
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-200 flex justify-between">
          <button
            onClick={handleClose}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50"
          >
            {step === "download" ? "Close" : "Cancel"}
          </button>
          {step === "validation" && validation?.isValid && (
            <button
              onClick={handleGenerate}
              disabled={generating}
              className="px-6 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {generating ? "Generating..." : "Generate Bank Files"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default BankFileGenerationModal;
