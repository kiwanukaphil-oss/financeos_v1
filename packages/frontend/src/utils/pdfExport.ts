// PDF Export utility using html2pdf.js
// Follows the pattern from MonthlyPayrollReportModal.tsx
import html2pdf from "html2pdf.js";

export interface PDFExportOptions {
  filename: string;
  orientation?: "portrait" | "landscape";
  margins?: [number, number, number, number]; // [top, right, bottom, left] in mm
}

const DEFAULT_OPTIONS = {
  margin: [15, 12, 15, 12] as [number, number, number, number],
  image: { type: "jpeg" as const, quality: 0.98 },
  html2canvas: {
    scale: 2,
    useCORS: true,
    letterRendering: true,
    logging: false,
  },
  jsPDF: {
    unit: "mm" as const,
    format: "a4" as const,
    orientation: "portrait" as const,
  },
  pagebreak: {
    mode: ["avoid-all", "css", "legacy"],
    before: ".page-break-before",
    after: ".page-break-after",
    avoid: ["tr", ".avoid-break"],
  },
};

export async function exportToPDF(
  element: HTMLElement,
  options: PDFExportOptions
): Promise<void> {
  const opt = {
    ...DEFAULT_OPTIONS,
    filename: options.filename,
    margin: options.margins || DEFAULT_OPTIONS.margin,
    jsPDF: {
      ...DEFAULT_OPTIONS.jsPDF,
      orientation: options.orientation || "portrait",
    },
  };

  await html2pdf().set(opt).from(element).save();
}

export function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9_-]/g, "_");
}
