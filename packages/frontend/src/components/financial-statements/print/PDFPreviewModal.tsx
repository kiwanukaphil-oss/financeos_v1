// PDF Preview Modal – uses @react-pdf/renderer BlobProvider for vector PDFs
import React, { useCallback } from "react";
import { X, Download, RefreshCw } from "lucide-react";
import { BlobProvider } from "@react-pdf/renderer";
import {
  FinancialStatementDocument,
  type PDFMode,
} from "./pdf/FinancialStatementDocument";

export type { PDFMode };

interface PDFPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  mode: PDFMode;
  entityName: string;
  entityType: "group" | "company";
  currency: string;
  periodEnd: string;
  comparativePeriodEnd?: string;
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

function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9_-]/g, "_");
}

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
  if (!isOpen) return null;

  const filename =
    mode === "report-pack"
      ? `Financial_Report_Pack_${sanitizeFilename(entityName)}_${periodEnd}.pdf`
      : `${modeLabels[mode].replace(/\s+/g, "_")}_${sanitizeFilename(entityName)}_${periodEnd}.pdf`;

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

  return (
    <div className="fixed inset-0 z-[100] flex items-start justify-center bg-black bg-opacity-50 overflow-y-auto py-8">
      <div className="bg-white rounded-lg shadow-2xl w-full max-w-5xl mx-4">
        <BlobProvider
          document={
            <FinancialStatementDocument
              mode={mode}
              entityName={entityName}
              entityType={entityType}
              currency={currency}
              periodEnd={periodEnd}
              comparativePeriodEnd={comparativePeriodEnd}
              bsData={bsData}
              plData={plData}
              cfsData={cfsData}
              soceData={soceData}
            />
          }
        >
          {({ url, loading, error }) => (
            <>
              {/* Modal Header */}
              <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">PDF Preview</h2>
                  <p className="text-sm text-gray-500">{modeLabels[mode]}</p>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => handleDownload(url)}
                    disabled={loading || !url}
                    className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
                  >
                    {loading ? (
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

              {/* PDF Preview */}
              <div className="bg-gray-50" style={{ height: "75vh" }}>
                {loading && (
                  <div className="flex items-center justify-center h-full">
                    <div className="text-center">
                      <RefreshCw className="w-8 h-8 animate-spin text-blue-500 mx-auto mb-3" />
                      <p className="text-gray-600 font-medium">Generating PDF...</p>
                      <p className="text-sm text-gray-400 mt-1">This may take a few seconds</p>
                    </div>
                  </div>
                )}
                {error && (
                  <div className="flex items-center justify-center h-full">
                    <div className="text-center text-red-600">
                      <p className="font-medium">Failed to generate PDF</p>
                      <p className="text-sm mt-1">{error.message}</p>
                    </div>
                  </div>
                )}
                {url && !loading && (
                  <iframe
                    src={url}
                    title="PDF Preview"
                    className="w-full h-full border-0"
                  />
                )}
              </div>
            </>
          )}
        </BlobProvider>
      </div>
    </div>
  );
};
