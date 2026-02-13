// Master PDF Document assembler – conditionally renders pages based on mode
import React from "react";
import { Document } from "@react-pdf/renderer";
import { PDFCoverPage } from "./PDFCoverPage";
import { PDFBSDocument } from "./PDFBSDocument";
import { PDFPLDocument } from "./PDFPLDocument";
import { PDFCFSDocument } from "./PDFCFSDocument";
import { PDFSOCEDocument } from "./PDFSOCEDocument";
import { PDFBSNotes } from "./PDFBSNotes";
import { PDFPLNotes } from "./PDFPLNotes";
import { NotesToFinancialsReport, NotesToPLReport, CFSReport, SOCEResult } from "./types";

export type PDFMode = "bs" | "pl" | "cfs" | "soce" | "report-pack";

export interface FinancialStatementDocumentProps {
  mode: PDFMode;
  entityName: string;
  entityType: "group" | "company";
  currency: string;
  periodEnd: string;
  comparativePeriodEnd?: string;
  bsData?: { dimensionalBS: any; notesReport?: NotesToFinancialsReport };
  plData?: { report: any; notesReport?: NotesToPLReport };
  cfsData?: { report: CFSReport };
  soceData?: { report: SOCEResult };
}

export const FinancialStatementDocument: React.FC<FinancialStatementDocumentProps> = ({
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
}) => (
  <Document
    title={`Financial Statements – ${entityName}`}
    author={entityName}
    subject={mode === "report-pack" ? "Full Financial Report Pack" : mode.toUpperCase()}
  >
    {/* ── Individual statement modes ── */}
    {mode === "bs" && bsData?.dimensionalBS && (
      <>
        <PDFBSDocument
          dimensionalBS={bsData.dimensionalBS}
          entityName={entityName}
          currency={currency}
          periodEnd={periodEnd}
          comparativePeriodEnd={comparativePeriodEnd}
        />
        {bsData.notesReport && (
          <PDFBSNotes
            notesReport={bsData.notesReport}
            entityName={entityName}
            currency={currency}
          />
        )}
      </>
    )}

    {mode === "pl" && plData?.report && (
      <>
        <PDFPLDocument
          report={plData.report}
          entityName={entityName}
          currency={currency}
          periodEnd={periodEnd}
          comparativePeriod={comparativePeriodEnd}
        />
        {plData.notesReport && (
          <PDFPLNotes
            notesReport={plData.notesReport}
            entityName={entityName}
            currency={currency}
          />
        )}
      </>
    )}

    {mode === "cfs" && cfsData?.report && (
      <PDFCFSDocument
        report={cfsData.report}
        entityName={entityName}
        currency={currency}
      />
    )}

    {mode === "soce" && soceData?.report && (
      <PDFSOCEDocument
        report={soceData.report}
        entityName={entityName}
        currency={currency}
      />
    )}

    {/* ── Report Pack mode: Cover → Statements → Notes ── */}
    {mode === "report-pack" && (
      <>
        <PDFCoverPage
          entityName={entityName}
          entityType={entityType}
          currency={currency}
          periodEnd={periodEnd}
        />

        {/* Statements */}
        {bsData?.dimensionalBS && (
          <PDFBSDocument
            dimensionalBS={bsData.dimensionalBS}
            entityName={entityName}
            currency={currency}
            periodEnd={periodEnd}
            comparativePeriodEnd={comparativePeriodEnd}
          />
        )}
        {plData?.report && (
          <PDFPLDocument
            report={plData.report}
            entityName={entityName}
            currency={currency}
            periodEnd={periodEnd}
            comparativePeriod={comparativePeriodEnd}
          />
        )}
        {cfsData?.report && (
          <PDFCFSDocument
            report={cfsData.report}
            entityName={entityName}
            currency={currency}
          />
        )}
        {soceData?.report && (
          <PDFSOCEDocument
            report={soceData.report}
            entityName={entityName}
            currency={currency}
          />
        )}

        {/* Notes (after all statements) */}
        {bsData?.notesReport && (
          <PDFBSNotes
            notesReport={bsData.notesReport}
            entityName={entityName}
            currency={currency}
          />
        )}
        {plData?.notesReport && (
          <PDFPLNotes
            notesReport={plData.notesReport}
            entityName={entityName}
            currency={currency}
          />
        )}
      </>
    )}
  </Document>
);
