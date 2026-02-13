// Monthly Payroll Report Modal – uses @react-pdf/renderer for vector PDFs
import React, { useState, useEffect, useCallback } from "react";
import { X, Download, Printer, FileText, RefreshCw } from "lucide-react";
import { BlobProvider } from "@react-pdf/renderer";
import { API_URL, getAuthHeaders } from "../../../../services/api";
import { PDFPayrollReport, type PayrollSummary, type PayrollRecord } from "./PDFPayrollReport";

interface MonthlyPayrollReportModalProps {
  period: string;
  companyId: string;
  companyName: string;
  onClose: () => void;
}

interface PayrollData {
  summary: PayrollSummary & {
    byStatus: Array<{ status: string; count: number }>;
  };
  records: PayrollRecord[];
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

  useEffect(() => {
    loadPayrollData();
  }, [period, companyId]);

  const loadPayrollData = async () => {
    setLoading(true);
    setError(null);
    try {
      const summaryResponse = await fetch(
        `${API_URL}/api/payroll/period-report-summary/${companyId}/${period}`,
        { headers: getAuthHeaders() }
      );
      if (!summaryResponse.ok) throw new Error("Failed to load payroll summary");
      const summaryData = await summaryResponse.json();

      const recordsResponse = await fetch(
        `${API_URL}/api/payroll/records/${period}?companyId=${companyId}`,
        { headers: getAuthHeaders() }
      );
      if (!recordsResponse.ok) throw new Error("Failed to load payroll records");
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
      setError(err instanceof Error ? err.message : "Failed to load payroll data");
    } finally {
      setLoading(false);
    }
  };

  const filename = `Payroll_Report_${companyName.replace(/[^a-zA-Z0-9]/g, "_")}_${period}.pdf`;

  const handleDownload = useCallback(
    (url: string | null) => {
      if (!url) return;
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    },
    [filename]
  );

  const handlePrint = () => {
    window.print();
  };

  const formatPeriod = (p: string) => {
    const [year, month] = p.split("-");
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
            <div className="text-red-600 text-5xl mb-4">!</div>
            <h3 className="text-lg font-semibold text-gray-900 mb-2">Error Loading Report</h3>
            <p className="text-gray-600 mb-4">{error}</p>
            <button onClick={onClose} className="px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700">
              Close
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!payrollData) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-7xl w-full max-h-[95vh] overflow-hidden flex flex-col">
        <BlobProvider
          document={
            <PDFPayrollReport
              companyName={companyName}
              period={period}
              summary={payrollData.summary}
              records={payrollData.records}
            />
          }
        >
          {({ url, loading: pdfLoading }) => (
            <>
              {/* Header */}
              <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 print:hidden">
                <div className="flex items-center">
                  <FileText className="h-6 w-6 text-blue-600 mr-3" />
                  <div>
                    <h2 className="text-xl font-bold text-gray-900">Monthly Payroll Report</h2>
                    <p className="text-sm text-gray-600">{companyName} - {formatPeriod(period)}</p>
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
                    onClick={() => handleDownload(url)}
                    disabled={pdfLoading || !url}
                    className="flex items-center px-4 py-2 text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
                  >
                    {pdfLoading ? (
                      <>
                        <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                        Generating...
                      </>
                    ) : (
                      <>
                        <Download className="h-4 w-4 mr-2" />
                        Download PDF
                      </>
                    )}
                  </button>
                  <button
                    onClick={onClose}
                    className="p-2 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>

              {/* PDF Preview */}
              <div className="flex-1 bg-gray-50" style={{ minHeight: "70vh" }}>
                {pdfLoading && (
                  <div className="flex items-center justify-center h-full" style={{ minHeight: "70vh" }}>
                    <div className="text-center">
                      <RefreshCw className="w-8 h-8 animate-spin text-blue-500 mx-auto mb-3" />
                      <p className="text-gray-600 font-medium">Generating PDF...</p>
                      <p className="text-sm text-gray-400 mt-1">This may take a few seconds</p>
                    </div>
                  </div>
                )}
                {url && !pdfLoading && (
                  <iframe src={url} title="Payroll Report PDF Preview" className="w-full border-0" style={{ height: "75vh" }} />
                )}
              </div>
            </>
          )}
        </BlobProvider>
      </div>
    </div>
  );
}
