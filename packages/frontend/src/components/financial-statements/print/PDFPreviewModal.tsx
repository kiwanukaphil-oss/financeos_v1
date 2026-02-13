// PDF Preview Modal - renders print layouts and generates PDF
import React, { useRef, useState } from "react";
import { X, Download, RefreshCw } from "lucide-react";
import { exportToPDF, sanitizeFilename } from "../../../utils/pdfExport";
import { CoverPage } from "./CoverPage";
import { BSPrintLayout } from "./BSPrintLayout";
import { PLPrintLayout } from "./PLPrintLayout";
import { CFSPrintLayout } from "./CFSPrintLayout";
import { SOCEPrintLayout } from "./SOCEPrintLayout";

export type PDFMode = "bs" | "pl" | "cfs" | "soce" | "report-pack";

interface PDFPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  mode: PDFMode;
  entityName: string;
  entityType: "group" | "company";
  currency: string;
  periodEnd: string;
  comparativePeriodEnd?: string;
  // Data props - each optional, included based on mode
  bsData?: { dimensionalBS: any; notesReport: any };
  plData?: { report: any; notesReport: any };
  cfsData?: { report: any };
  soceData?: { report: any };
}

const modeLabels: Record<PDFMode, string> = {
  bs: "Statement of Financial Position",
  pl: "Statement of Profit or Loss",
  cfs: "Statement of Cash Flows",
  soce: "Statement of Changes in Equity",
  "report-pack": "Full Financial Report Pack",
};

export const PDFPreviewModal: React.FC<PDFPreviewModalProps> = ({
  isOpen,
  onClose,
  mode,
  entityName,
  entityType,
  currency,
  periodEnd,
  comparativePeriodEnd,
  bsData,
  plData,
  cfsData,
  soceData,
}) => {
  const reportRef = useRef<HTMLDivElement>(null);
  const [generating, setGenerating] = useState(false);

  if (!isOpen) return null;

  const handleDownloadPDF = async () => {
    if (!reportRef.current) return;

    setGenerating(true);
    try {
      const filename = mode === "report-pack"
        ? `Financial_Report_Pack_${sanitizeFilename(entityName)}_${periodEnd}.pdf`
        : `${modeLabels[mode].replace(/\s+/g, "_")}_${sanitizeFilename(entityName)}_${periodEnd}.pdf`;

      await exportToPDF(reportRef.current, {
        filename,
        orientation: mode === "soce" ? "landscape" : "portrait",
      });
    } catch (error) {
      console.error("PDF generation failed:", error);
      alert("Failed to generate PDF. Please try again.");
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-start justify-center bg-black bg-opacity-50 overflow-y-auto py-8">
      <div className="bg-white rounded-lg shadow-2xl w-full max-w-5xl mx-4">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">PDF Preview</h2>
            <p className="text-sm text-gray-500">{modeLabels[mode]}</p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={handleDownloadPDF}
              disabled={generating}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
            >
              {generating ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Generating...</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  <span>Download PDF</span>
                </>
              )}
            </button>
            <button
              onClick={onClose}
              className="p-2 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Print Content */}
        <div className="p-6 max-h-[75vh] overflow-y-auto bg-gray-50">
          <div
            ref={reportRef}
            className="bg-white p-8 shadow-sm mx-auto"
            style={{ maxWidth: "210mm", minHeight: "297mm" }}
          >
            {/* Report Pack: Cover Page */}
            {mode === "report-pack" && (
              <CoverPage
                entityName={entityName}
                entityType={entityType}
                currency={currency}
                periodEnd={periodEnd}
              />
            )}

            {/* Individual statement mode: statement + notes together */}
            {mode === "bs" && bsData?.dimensionalBS && (
              <BSPrintLayout
                dimensionalBS={bsData.dimensionalBS}
                entityName={entityName}
                currency={currency}
                periodEnd={periodEnd}
                comparativePeriodEnd={comparativePeriodEnd}
                notesReport={bsData.notesReport}
                includeNotes={true}
              />
            )}

            {mode === "pl" && plData?.report && (
              <div className="page-break-before">
                <PLPrintLayout
                  report={plData.report}
                  entityName={entityName}
                  currency={currency}
                  periodEnd={periodEnd}
                  comparativePeriod={comparativePeriodEnd}
                  notesReport={plData.notesReport}
                  includeNotes={true}
                />
              </div>
            )}

            {mode === "cfs" && cfsData?.report && (
              <div className="page-break-before">
                <CFSPrintLayout
                  report={cfsData.report}
                  entityName={entityName}
                  currency={currency}
                />
              </div>
            )}

            {mode === "soce" && soceData?.report && (
              <div className="page-break-before">
                <SOCEPrintLayout
                  report={soceData.report}
                  entityName={entityName}
                  currency={currency}
                />
              </div>
            )}

            {/* Report Pack mode: ALL statements first, then ALL notes */}
            {/* Statements */}
            {mode === "report-pack" && bsData?.dimensionalBS && (
              <div className="page-break-before">
                <BSPrintLayout
                  dimensionalBS={bsData.dimensionalBS}
                  entityName={entityName}
                  currency={currency}
                  periodEnd={periodEnd}
                  comparativePeriodEnd={comparativePeriodEnd}
                  includeNotes={false}
                />
              </div>
            )}

            {mode === "report-pack" && plData?.report && (
              <div className="page-break-before">
                <PLPrintLayout
                  report={plData.report}
                  entityName={entityName}
                  currency={currency}
                  periodEnd={periodEnd}
                  comparativePeriod={comparativePeriodEnd}
                  includeNotes={false}
                />
              </div>
            )}

            {mode === "report-pack" && cfsData?.report && (
              <div className="page-break-before">
                <CFSPrintLayout
                  report={cfsData.report}
                  entityName={entityName}
                  currency={currency}
                />
              </div>
            )}

            {mode === "report-pack" && soceData?.report && (
              <div className="page-break-before">
                <SOCEPrintLayout
                  report={soceData.report}
                  entityName={entityName}
                  currency={currency}
                />
              </div>
            )}

            {/* Notes (after all statements) */}
            {mode === "report-pack" && bsData?.notesReport && (
              <div className="page-break-before">
                <BSPrintLayout
                  dimensionalBS={bsData.dimensionalBS}
                  entityName={entityName}
                  currency={currency}
                  periodEnd={periodEnd}
                  comparativePeriodEnd={comparativePeriodEnd}
                  notesReport={bsData.notesReport}
                  notesOnly={true}
                />
              </div>
            )}

            {mode === "report-pack" && plData?.notesReport && (
              <div className="page-break-before">
                <PLPrintLayout
                  report={plData.report}
                  entityName={entityName}
                  currency={currency}
                  periodEnd={periodEnd}
                  comparativePeriod={comparativePeriodEnd}
                  notesReport={plData.notesReport}
                  notesOnly={true}
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
