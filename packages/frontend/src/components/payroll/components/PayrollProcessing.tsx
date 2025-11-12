// FILE: packages/frontend/src/components/payroll/components/PayrollProcessing.tsx
import React, { useState, useEffect } from "react";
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
  X,
  Eye,
  Printer,
} from "lucide-react";
import html2pdf from "html2pdf.js";
import Payslip from "./Payslip";

interface PayrollRecord {
  id: string;
  employeeId: string;
  employee: {
    employeeId: string;
    firstName: string;
    lastName: string;
    expenseClassification: string;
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
}

const PayrollProcessing: React.FC<PayrollProcessingProps> = ({ selectedCompanyId }) => {
  const [records, setRecords] = useState<PayrollRecord[]>([]);
  const [summary, setSummary] = useState<PayrollSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedPeriod, setSelectedPeriod] = useState<string>("");
  const [bulkImportFile, setBulkImportFile] = useState<File | null>(null);
  const [showBulkImport, setShowBulkImport] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [selectedPayslip, setSelectedPayslip] = useState<PayrollRecord | null>(null);
  const [company, setCompany] = useState<Company | null>(null);
  const [loadingCompany, setLoadingCompany] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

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
      alert("Please select a file, company, and period");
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
        alert(
          `Import complete: ${data.data.success} succeeded, ${data.data.failed} failed`
        );
        if (data.data.errors.length > 0) {
          console.error("Import errors:", data.data.errors);
        }
        loadPayroll();
        loadSummary();
        setShowBulkImport(false);
        setBulkImportFile(null);
      } else {
        alert(data.error || "Import failed");
      }
    } catch (error) {
      console.error("Failed to import payroll:", error);
      alert("Import failed");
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
        alert(`Payroll record deleted successfully.\n\nYou can now reprocess payroll for ${record.employee.firstName} ${record.employee.lastName}.`);
        loadPayroll();
        loadSummary();
      } else {
        alert(data.error || "Failed to delete record");
      }
    } catch (error) {
      console.error("Failed to delete record:", error);
      alert("Failed to delete record");
    }
  };

  const handleDeletePeriodPayroll = async () => {
    if (!selectedCompanyId || !selectedPeriod) {
      alert("Please select a period");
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
        alert(
          `Successfully deleted all ${successCount} payroll records for period ${selectedPeriod}.\n\nYou can now correct any errors and reprocess payroll for this period.`
        );
      } else {
        alert(
          `Deleted ${successCount} records, ${failCount} failed.\n\nPlease check the console for details.`
        );
      }

      setShowDeleteConfirm(false);
      loadPayroll();
      loadSummary();
    } catch (error) {
      console.error("Failed to delete payroll records:", error);
      alert("Failed to delete payroll records");
    } finally {
      setDeleting(false);
    }
  };

  const formatCurrency = (amount: number) => {
    return `UGX ${amount.toLocaleString()}`;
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
        margin: [10, 10, 10, 10],
        filename: `Payslip_${selectedPayslip.employee.firstName}_${selectedPayslip.employee.lastName}_${selectedPayslip.period}.pdf`,
        image: { type: "jpeg", quality: 0.98 },
        html2canvas: {
          scale: 2,
          useCORS: true,
          letterRendering: true
        },
        jsPDF: {
          unit: "mm",
          format: "a4",
          orientation: "portrait"
        },
      };

      await html2pdf().set(opt).from(element).save();
    } catch (error) {
      console.error("Failed to export PDF:", error);
      alert("Failed to export PDF. Please try again.");
    } finally {
      setExportingPdf(false);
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

          <div className="flex space-x-2">
            {records.length > 0 && selectedPeriod && (
              <button
                onClick={() => setShowDeleteConfirm(true)}
                className="flex items-center px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
              >
                <Trash2 className="h-4 w-4 mr-2" />
                Delete Period Payroll
              </button>
            )}
            <button
              onClick={() => setShowBulkImport(true)}
              className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              <Upload className="h-4 w-4 mr-2" />
              Bulk Import
            </button>
            <button
              onClick={() => {
                /* Export logic */
              }}
              className="flex items-center px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition-colors"
            >
              <Download className="h-4 w-4 mr-2" />
              Export
            </button>
          </div>
        </div>
      </div>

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
                    Savings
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
                  <tr>
                    <td colSpan={11} className="px-6 py-12 text-center text-gray-500">
                      Loading payroll records...
                    </td>
                  </tr>
                ) : records.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="px-6 py-12 text-center text-gray-500">
                      No payroll records found for this period.
                    </td>
                  </tr>
                ) : (
                  records.map((record) => (
                    <tr key={record.id} className="hover:bg-gray-50">
                      <td className="px-4 py-4 whitespace-nowrap">
                        <div className="text-sm font-medium text-gray-900">
                          {record.employee.firstName} {record.employee.lastName}
                        </div>
                        <div className="text-xs text-gray-500">{record.employee.employeeId}</div>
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
                      <td className="px-4 py-4 whitespace-nowrap text-sm text-right text-red-600">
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
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Bulk Import Modal */}
      {showBulkImport && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full mx-4">
            <div className="px-6 py-4 border-b border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900">Bulk Import Payroll</h3>
            </div>
            <div className="px-6 py-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Select CSV File
                </label>
                <input
                  type="file"
                  accept=".csv"
                  onChange={(e) => setBulkImportFile(e.target.files?.[0] || null)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                <p className="text-sm text-blue-800">
                  CSV format: employeeId, grossSalary, nssf (optional), paye (optional), wht
                  (optional)
                </p>
              </div>
            </div>
            <div className="px-6 py-4 border-t border-gray-200 flex justify-end space-x-2">
              <button
                onClick={() => {
                  setShowBulkImport(false);
                  setBulkImportFile(null);
                }}
                className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleBulkImport}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
              >
                Import
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Period Payroll Confirmation Modal */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-900">Delete Period Payroll</h3>
              <button
                onClick={() => setShowDeleteConfirm(false)}
                className="text-gray-400 hover:text-gray-600"
                disabled={deleting}
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="px-6 py-4 space-y-4">
              {/* Warning Info */}
              <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                <div className="flex items-start">
                  <AlertCircle className="h-5 w-5 text-red-600 mt-0.5 mr-3 flex-shrink-0" />
                  <div>
                    <p className="text-sm font-medium text-red-900">
                      Delete all payroll records for {selectedPeriod}?
                    </p>
                    <p className="text-sm text-red-700 mt-2">
                      This will delete {records.length} payroll record{records.length !== 1 ? 's' : ''} for this period.
                    </p>
                  </div>
                </div>
              </div>

              {/* Info Box */}
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                <p className="text-sm text-blue-800">
                  After deletion, you can correct any errors and reprocess payroll for this period.
                  This action cannot be undone.
                </p>
              </div>

              {/* Summary of what will be deleted */}
              {summary && (
                <div className="border border-gray-200 rounded-lg p-3 space-y-2">
                  <p className="text-xs font-medium text-gray-700 uppercase">Records to Delete:</p>
                  <div className="grid grid-cols-2 gap-2 text-sm">
                    <div>
                      <span className="text-gray-600">Employees:</span>
                      <span className="font-medium text-gray-900 ml-2">{summary.employeeCount}</span>
                    </div>
                    <div>
                      <span className="text-gray-600">Total Gross:</span>
                      <span className="font-medium text-gray-900 ml-2">
                        {formatCurrency(summary.totalGrossSalary)}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
            <div className="px-6 py-4 border-t border-gray-200 flex justify-end space-x-2">
              <button
                onClick={() => setShowDeleteConfirm(false)}
                className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
                disabled={deleting}
              >
                Cancel
              </button>
              <button
                onClick={handleDeletePeriodPayroll}
                disabled={deleting}
                className="flex items-center px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {deleting ? (
                  <>
                    <div className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full mr-2"></div>
                    Deleting...
                  </>
                ) : (
                  <>
                    <Trash2 className="h-4 w-4 mr-2" />
                    Delete All Records
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Payslip Modal */}
      {selectedPayslip && company && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-white rounded-lg shadow-xl max-w-5xl w-full my-8">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-900">Employee Payslip</h3>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleExportPdf}
                  disabled={exportingPdf}
                  className="flex items-center px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {exportingPdf ? (
                    <>
                      <div className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full mr-2"></div>
                      Exporting...
                    </>
                  ) : (
                    <>
                      <Download className="h-4 w-4 mr-2" />
                      Download PDF
                    </>
                  )}
                </button>
                <button
                  onClick={handlePrintPayslip}
                  disabled={exportingPdf}
                  className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
                >
                  <Printer className="h-4 w-4 mr-2" />
                  Print
                </button>
                <button
                  onClick={() => setSelectedPayslip(null)}
                  className="text-gray-400 hover:text-gray-600"
                  disabled={exportingPdf}
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
            <div className="overflow-y-auto" style={{ maxHeight: "calc(100vh - 200px)" }}>
              <Payslip payrollRecord={selectedPayslip} company={company} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PayrollProcessing;
