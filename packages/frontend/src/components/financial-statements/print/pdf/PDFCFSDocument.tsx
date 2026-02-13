// Cash Flow Statement PDF Document
import React from "react";
import { Page, View } from "@react-pdf/renderer";
import { commonStyles } from "./styles";
import { fmt, formatPeriod } from "./formatters";
import {
  StatementHeader,
  TableHeaderRow,
  TableRow,
  SectionTitleRow,
  ValidationBadge,
  getFinancialColumns,
  financialCells,
} from "./primitives";
import { CFSReport, CFSSection } from "./types";

interface PDFCFSDocumentProps {
  report: CFSReport;
  entityName: string;
  currency: string;
}

export const PDFCFSDocument: React.FC<PDFCFSDocumentProps> = ({
  report,
  entityName,
  currency,
}) => {
  if (!report) return null;

  const hasComparative = !!report.comparativePeriodEnd;
  const rec = report.reconciliation;

  const columns = getFinancialColumns(
    report.periodEnd,
    report.comparativePeriodEnd
  );
  columns[0].label = "Line Item";

  const renderSection = (section: CFSSection) => (
    <View>
      <SectionTitleRow title={section.sectionName} />
      {section.lineItems.map((item, idx) => (
        <TableRow
          key={idx}
          cells={financialCells(
            item.lineItemName,
            fmt(item.currentAmount, currency),
            hasComparative ? fmt(item.comparativeAmount, currency) : undefined,
            hasComparative ? fmt(item.variance, currency) : undefined,
            { bold: item.isSubtotal, indent: item.indent ? 1 + item.indent : 1 }
          )}
          borderBottom={!item.isSubtotal}
          borderTop={item.isSubtotal}
        />
      ))}
      <TableRow
        cells={financialCells(
          `Net Cash from ${section.sectionName}`,
          fmt(section.sectionTotal, currency),
          hasComparative ? fmt(section.comparativeSectionTotal, currency) : undefined,
          hasComparative
            ? fmt((section.sectionTotal || 0) - (section.comparativeSectionTotal || 0), currency)
            : undefined,
          { bold: true, indent: 1 }
        )}
        borderTop
        borderTopWidth={1}
      />
    </View>
  );

  return (
    <Page size="A4" style={commonStyles.page}>
      <StatementHeader
        entityName={entityName}
        title="Statement of Cash Flows"
        periodLabel={`For the period ending ${formatPeriod(report.periodEnd)}`}
        currency={currency}
      />

      <TableHeaderRow columns={columns} />

      {renderSection(report.operatingActivities)}
      {renderSection(report.investingActivities)}
      {renderSection(report.financingActivities)}

      {/* Cash Reconciliation */}
      <View style={{ marginTop: 16, borderTopWidth: 2, borderTopColor: "#1F2937", paddingTop: 8 }}>
        <SectionTitleRow title="Cash Reconciliation" />

        <TableRow
          cells={financialCells(
            "Net Change in Cash",
            fmt(rec.netChangeInCash, currency),
            hasComparative ? fmt(rec.comparativeNetChangeInCash, currency) : undefined,
            undefined,
            { bold: true }
          )}
        />
        <TableRow
          cells={financialCells(
            "Beginning Cash Balance",
            fmt(rec.beginningCashBalance, currency),
            hasComparative ? fmt(rec.comparativeBeginningCash, currency) : undefined
          )}
        />
        <TableRow
          cells={financialCells(
            "FX Effects on Cash",
            fmt(rec.fxEffectsOnCash, currency),
            hasComparative ? fmt(rec.comparativeFxEffectsOnCash, currency) : undefined
          )}
        />
        <TableRow
          cells={financialCells(
            "Ending Cash Balance",
            fmt(rec.endingCashBalance, currency),
            hasComparative ? fmt(rec.comparativeEndingCash, currency) : undefined,
            undefined,
            { bold: true }
          )}
          borderTop
          borderTopWidth={2}
        />
      </View>

      <ValidationBadge
        isValid={rec.isReconciled}
        validMessage="Cash Reconciliation: Balanced"
        invalidMessage={`Cash Reconciliation: Variance of ${fmt(rec.variance, currency)}`}
      />
    </Page>
  );
};
