// FILE: packages/frontend/src/components/payroll/components/modals/MonthlyPayrollReportModal.tsx
/**
 * Monthly Payroll Report Modal
 *
 * Displays a comprehensive, well-designed payroll report for a specific period
 * that can be shared with stakeholders or used internally
 */

import React, { useState, useEffect, useRef } from "react";
import { X, Download, Printer, FileText } from "lucide-react";
import html2pdf from "html2pdf.js";
import { API_URL, getAuthHeaders } from "../../../../services/api";

interface MonthlyPayrollReportModalProps {
  period: string;
  companyId: string;
  companyName: string;
  onClose: () => void;
}

interface PayrollData {
  summary: {
    period: string;
    employeeCount: number;
    totalGrossSalary: number;
    totalNSSF: number;
    totalPAYE: number;
    totalWHT: number;
    totalSavings: number;
    totalAdvanceRepayment: number;
    totalOtherDeductions: number;
    totalNetPay: number;
    byFunction: Array<{
      function: string;
      employeeCount: number;
      totalGross: number;
      totalNet: number;
    }>;
    byStatus: Array<{
      status: string;
      count: number;
    }>;
  };
  records: Array<{
    employeeId: string;
    firstName: string;
    lastName: string;
    expenseClassification: string;
    grossSalary: number;
    nssf: number;
    paye: number;
    wht: number;
    savings: number;
    advanceRepayment: number;
    otherDeductions: number;
    netPay: number;
    status: string;
  }>;
}

export default function MonthlyPayrollReportModal({
  period,
  companyId,
  companyName,
  onClose,
}: MonthlyPayrollReportModalProps) {
  const [loading, setLoading] = useState(true);
  const [payrollData, setPayrollData] = useState<PayrollData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadPayrollData();
  }, [period, companyId]);

  const loadPayrollData = async () => {
    setLoading(true);
    setError(null);
    try {
      // Fetch payroll summary
      const summaryResponse = await fetch(
        `${API_URL}/api/payroll/period-report-summary/${companyId}/${period}`,
        { headers: getAuthHeaders() }
      );

      if (!summaryResponse.ok) {
        throw new Error("Failed to load payroll summary");
      }

      const summaryData = await summaryResponse.json();

      // Fetch payroll records
      const recordsResponse = await fetch(
        `${API_URL}/api/payroll/records/${period}?companyId=${companyId}`,
        { headers: getAuthHeaders() }
      );

      if (!recordsResponse.ok) {
        throw new Error("Failed to load payroll records");
      }

      const recordsData = await recordsResponse.json();

      setPayrollData({
        summary: summaryData.summary,
        records: recordsData.records.map((r: any) => ({
          employeeId: r.employee.employeeId,
          firstName: r.employee.firstName,
          lastName: r.employee.lastName,
          expenseClassification: r.employee.expenseClassification,
          grossSalary: Number(r.grossSalary),
          nssf: Number(r.nssf),
          paye: Number(r.paye),
          wht: Number(r.wht),
          savings: Number(r.savings),
          advanceRepayment: Number(r.advanceRepayment),
          otherDeductions: Number(r.otherDeductions),
          netPay: Number(r.netPay),
          status: r.status,
        })),
      });
    } catch (err) {
      console.error("Failed to load payroll data:", err);
      setError(
        err instanceof Error ? err.message : "Failed to load payroll data"
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadPDF = async () => {
    if (!reportRef.current) return;

    const opt: any = {
      margin: [12, 12, 12, 12],
      filename: `Payroll_Report_${companyName.replace(
        /[^a-zA-Z0-9]/g,
        "_"
      )}_${period}.pdf`,
      image: { type: "jpeg", quality: 0.98 },
      html2canvas: {
        scale: 2,
        useCORS: true,
        letterRendering: true,
        logging: false,
      },
      jsPDF: {
        unit: "mm",
        format: "a4",
        orientation: "landscape",
      },
      pagebreak: {
        mode: ["avoid-all", "css", "legacy"],
        before: ".page-break-before",
        after: ".page-break-after",
        avoid: ["tr", ".avoid-break"],
      },
    };

    try {
      await html2pdf().set(opt).from(reportRef.current).save();
    } catch (error) {
      console.error("PDF generation failed:", error);
      alert("Failed to generate PDF. Please try again.");
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-US", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);
  };

  const formatPeriod = (period: string) => {
    const [year, month] = period.split("-");
    const date = new Date(parseInt(year), parseInt(month) - 1);
    return date.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  };

  if (loading) {
    return (
      <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
        <div className="bg-white rounded-lg shadow-xl max-w-6xl w-full max-h-[90vh] overflow-y-auto">
          <div className="p-8 text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
            <p className="mt-4 text-gray-600">Loading payroll report...</p>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
        <div className="bg-white rounded-lg shadow-xl max-w-md w-full p-6">
          <div className="text-center">
            <div className="text-red-600 text-5xl mb-4">⚠️</div>
            <h3 className="text-lg font-semibold text-gray-900 mb-2">
              Error Loading Report
            </h3>
            <p className="text-gray-600 mb-4">{error}</p>
            <button
              onClick={onClose}
              className="px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!payrollData) return null;

  return (
    <>
      {/* Modal */}
      <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4 print:bg-white print:relative print:inset-auto">
        <div className="bg-white rounded-lg shadow-xl max-w-7xl w-full max-h-[95vh] overflow-hidden flex flex-col print:max-w-full print:shadow-none print:max-h-full">
          {/* Header - Hidden when printing */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 print:hidden">
            <div className="flex items-center">
              <FileText className="h-6 w-6 text-blue-600 mr-3" />
              <div>
                <h2 className="text-xl font-bold text-gray-900">
                  Monthly Payroll Report
                </h2>
                <p className="text-sm text-gray-600">
                  {companyName} - {formatPeriod(period)}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handlePrint}
                className="flex items-center px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                <Printer className="h-4 w-4 mr-2" />
                Print
              </button>
              <button
                onClick={handleDownloadPDF}
                className="flex items-center px-4 py-2 text-white bg-blue-600 rounded-lg hover:bg-blue-700"
              >
                <Download className="h-4 w-4 mr-2" />
                Download PDF
              </button>
              <button
                onClick={onClose}
                className="p-2 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Report Content */}
          <div className="flex-1 overflow-y-auto p-6 print:overflow-visible print:p-12 modal-print-container">
            <div ref={reportRef} className="bg-white pb-16">
              {/* Report Header */}
              <div className="text-center mb-12 pb-8 border-b-2 border-gray-300">
                <h1 className="text-3xl font-bold text-gray-900 mb-3">
                  {companyName}
                </h1>
                <h2 className="text-xl font-semibold text-gray-700 mb-2">
                  Monthly Payroll Report
                </h2>
                <p className="text-lg text-gray-600 mb-3">
                  {formatPeriod(period)}
                </p>
                <p className="text-sm text-gray-500">
                  Generated on{" "}
                  {new Date().toLocaleDateString("en-US", {
                    year: "numeric",
                    month: "long",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </p>
              </div>

              {/* Executive Summary */}
              <div className="mb-12 avoid-break">
                <h3 className="text-lg font-bold text-gray-900 mb-4 pb-2 border-b border-gray-300">
                  Executive Summary
                </h3>

                <div className="grid grid-cols-4 gap-4 mb-6">
                  <div className="bg-blue-50 p-3 rounded-lg border border-blue-200">
                    <p className="text-xs text-gray-600 mb-1">
                      Total Employees
                    </p>
                    <p className="text-lg font-bold text-gray-900">
                      {payrollData.summary.employeeCount}
                    </p>
                  </div>

                  <div className="bg-green-50 p-3 rounded-lg border border-green-200">
                    <p className="text-xs text-gray-600 mb-1">Gross Payroll</p>
                    <p className="text-lg font-bold text-gray-900">
                      {formatCurrency(payrollData.summary.totalGrossSalary)}
                    </p>
                  </div>

                  <div className="bg-red-50 p-3 rounded-lg border border-red-200">
                    <p className="text-xs text-gray-600 mb-1">
                      Total Deductions
                    </p>
                    <p className="text-lg font-bold text-gray-900">
                      {formatCurrency(
                        payrollData.summary.totalNSSF +
                          payrollData.summary.totalPAYE +
                          payrollData.summary.totalWHT +
                          payrollData.summary.totalSavings +
                          payrollData.summary.totalAdvanceRepayment +
                          payrollData.summary.totalOtherDeductions
                      )}
                    </p>
                  </div>

                  <div className="bg-purple-50 p-3 rounded-lg border border-purple-200">
                    <p className="text-xs text-gray-600 mb-1">Net Payroll</p>
                    <p className="text-lg font-bold text-gray-900">
                      {formatCurrency(payrollData.summary.totalNetPay)}
                    </p>
                  </div>
                </div>

                {/* Breakdown by Function */}
                <div className="avoid-break">
                  <h4 className="text-xs font-semibold text-gray-800 mb-2">
                    Breakdown by Function
                  </h4>
                  <div className="overflow-x-auto">
                    <table
                      className="min-w-full border-collapse border border-gray-300"
                      style={{ fontSize: "9px" }}
                    >
                      <thead className="bg-gray-100">
                        <tr>
                          <th className="px-2 py-1.5 text-left text-xs font-semibold text-gray-700 uppercase border-b border-gray-300">
                            Function
                          </th>
                          <th className="px-2 py-1.5 text-right text-xs font-semibold text-gray-700 uppercase border-b border-gray-300">
                            Employees
                          </th>
                          <th className="px-2 py-1.5 text-right text-xs font-semibold text-gray-700 uppercase border-b border-gray-300">
                            Gross Salary
                          </th>
                          <th className="px-2 py-1.5 text-right text-xs font-semibold text-gray-700 uppercase border-b border-gray-300">
                            Net Pay
                          </th>
                        </tr>
                      </thead>
                      <tbody className="bg-white">
                        {payrollData.summary.byFunction.map((func, index) => (
                          <tr key={index} className="border-b border-gray-200">
                            <td className="px-2 py-1 text-gray-900">
                              {func.function}
                            </td>
                            <td className="px-2 py-1 text-gray-900 text-right">
                              {func.employeeCount}
                            </td>
                            <td className="px-2 py-1 text-gray-900 text-right">
                              {formatCurrency(func.totalGross)}
                            </td>
                            <td className="px-2 py-1 text-gray-900 text-right">
                              {formatCurrency(func.totalNet)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* Employee Details */}
              <div className="mb-12 page-break-before avoid-break">
                <h3 className="text-lg font-bold text-gray-900 mb-4 pb-2 border-b border-gray-300">
                  Employee Payroll Details
                </h3>

                <div className="overflow-x-auto">
                  <table
                    className="min-w-full border-collapse border border-gray-300"
                    style={{ fontSize: "9px" }}
                  >
                    <thead className="bg-gray-100">
                      <tr>
                        <th className="px-2 py-1.5 text-left text-xs font-semibold text-gray-700 uppercase border-b border-gray-300">
                          Emp ID
                        </th>
                        <th className="px-2 py-1.5 text-left text-xs font-semibold text-gray-700 uppercase border-b border-gray-300">
                          Name
                        </th>
                        <th className="px-2 py-1.5 text-left text-xs font-semibold text-gray-700 uppercase border-b border-gray-300">
                          Function
                        </th>
                        <th className="px-2 py-1.5 text-right text-xs font-semibold text-gray-700 uppercase border-b border-gray-300">
                          Gross
                        </th>
                        <th className="px-2 py-1.5 text-right text-xs font-semibold text-gray-700 uppercase border-b border-gray-300">
                          NSSF
                        </th>
                        <th className="px-2 py-1.5 text-right text-xs font-semibold text-gray-700 uppercase border-b border-gray-300">
                          PAYE
                        </th>
                        <th className="px-2 py-1.5 text-right text-xs font-semibold text-gray-700 uppercase border-b border-gray-300">
                          WHT
                        </th>
                        <th className="px-2 py-1.5 text-right text-xs font-semibold text-gray-700 uppercase border-b border-gray-300">
                          Savings
                        </th>
                        <th className="px-2 py-1.5 text-right text-xs font-semibold text-gray-700 uppercase border-b border-gray-300">
                          Advance
                        </th>
                        <th className="px-2 py-1.5 text-right text-xs font-semibold text-gray-700 uppercase border-b border-gray-300">
                          Other
                        </th>
                        <th className="px-2 py-1.5 text-right text-xs font-semibold text-gray-700 uppercase border-b border-gray-300">
                          Net Pay
                        </th>
                        <th className="px-2 py-1.5 text-left text-xs font-semibold text-gray-700 uppercase border-b border-gray-300">
                          Status
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white">
                      {payrollData.records.map((record, index) => (
                        <tr key={index} className="border-b border-gray-200">
                          <td className="px-2 py-1 text-gray-900">
                            {record.employeeId}
                          </td>
                          <td className="px-2 py-1 text-gray-900">
                            {record.firstName} {record.lastName}
                          </td>
                          <td className="px-2 py-1 text-gray-600">
                            {record.expenseClassification}
                          </td>
                          <td className="px-2 py-1 text-gray-900 text-right">
                            {formatCurrency(record.grossSalary)}
                          </td>
                          <td className="px-2 py-1 text-gray-900 text-right">
                            {formatCurrency(record.nssf)}
                          </td>
                          <td className="px-2 py-1 text-gray-900 text-right">
                            {formatCurrency(record.paye)}
                          </td>
                          <td className="px-2 py-1 text-gray-900 text-right">
                            {formatCurrency(record.wht)}
                          </td>
                          <td className="px-2 py-1 text-gray-900 text-right">
                            {formatCurrency(record.savings)}
                          </td>
                          <td className="px-2 py-1 text-gray-900 text-right">
                            {formatCurrency(record.advanceRepayment)}
                          </td>
                          <td className="px-2 py-1 text-gray-900 text-right">
                            {formatCurrency(record.otherDeductions)}
                          </td>
                          <td className="px-2 py-1 font-semibold text-gray-900 text-right">
                            {formatCurrency(record.netPay)}
                          </td>
                          <td
                            className={`px-2 py-1 text-xs ${
                              record.status === "approved"
                                ? "text-green-700"
                                : record.status === "paid"
                                ? "text-blue-700"
                                : record.status === "review"
                                ? "text-orange-700"
                                : "text-gray-700"
                            }`}
                          >
                            {record.status}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-gray-100 font-semibold">
                      <tr className="border-t-2 border-gray-300">
                        <td colSpan={3} className="px-2 py-1.5 text-gray-900">
                          TOTAL
                        </td>
                        <td className="px-2 py-1.5 text-gray-900 text-right">
                          {formatCurrency(payrollData.summary.totalGrossSalary)}
                        </td>
                        <td className="px-2 py-1.5 text-gray-900 text-right">
                          {formatCurrency(payrollData.summary.totalNSSF)}
                        </td>
                        <td className="px-2 py-1.5 text-gray-900 text-right">
                          {formatCurrency(payrollData.summary.totalPAYE)}
                        </td>
                        <td className="px-2 py-1.5 text-gray-900 text-right">
                          {formatCurrency(payrollData.summary.totalWHT)}
                        </td>
                        <td className="px-2 py-1.5 text-gray-900 text-right">
                          {formatCurrency(payrollData.summary.totalSavings)}
                        </td>
                        <td className="px-2 py-1.5 text-gray-900 text-right">
                          {formatCurrency(
                            payrollData.summary.totalAdvanceRepayment
                          )}
                        </td>
                        <td className="px-2 py-1.5 text-gray-900 text-right">
                          {formatCurrency(
                            payrollData.summary.totalOtherDeductions
                          )}
                        </td>
                        <td className="px-2 py-1.5 text-gray-900 text-right">
                          {formatCurrency(payrollData.summary.totalNetPay)}
                        </td>
                        <td className="px-2 py-1.5"></td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              {/* Signature Section */}
              <div className="mt-8 pt-6 border-t-2 border-gray-300 avoid-break">
                <div className="grid grid-cols-3 gap-8">
                  <div>
                    <p className="text-xs font-semibold text-gray-700 mb-10">
                      Prepared By:
                    </p>
                    <div className="border-t border-gray-400 pt-1.5">
                      <p className="text-xs text-gray-600">Name & Signature</p>
                    </div>
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-gray-700 mb-10">
                      Reviewed By:
                    </p>
                    <div className="border-t border-gray-400 pt-1.5">
                      <p className="text-xs text-gray-600">Name & Signature</p>
                    </div>
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-gray-700 mb-10">
                      Approved By:
                    </p>
                    <div className="border-t border-gray-400 pt-1.5">
                      <p className="text-xs text-gray-600">Name & Signature</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Print Styles */}
      <style>{`
        @media print {
          /* Hide everything except the report */
          body > *:not(.modal-print-container) {
            display: none !important;
          }

          body {
            margin: 0 !important;
            padding: 0 !important;
          }

          /* Show only the report container */
          .modal-print-container {
            display: block !important;
            position: static !important;
            width: 100% !important;
            height: auto !important;
            overflow: visible !important;
            background: white !important;
            padding: 0 !important;
            margin: 0 !important;
          }

          .modal-print-container > * {
            display: block !important;
          }

          .print\\:hidden {
            display: none !important;
          }

          .page-break-before {
            page-break-before: always;
            break-before: always;
          }

          .page-break-after {
            page-break-after: always;
            break-after: always;
          }

          .avoid-break {
            page-break-inside: avoid;
            break-inside: avoid;
          }

          table {
            page-break-inside: auto;
          }

          tr {
            page-break-inside: avoid;
            page-break-after: auto;
            break-inside: avoid;
            break-after: auto;
          }

          thead {
            display: table-header-group;
          }

          tfoot {
            display: table-footer-group;
          }

          @page {
            size: A4 landscape;
            margin: 12mm;
          }
        }
      `}</style>
    </>
  );
}
