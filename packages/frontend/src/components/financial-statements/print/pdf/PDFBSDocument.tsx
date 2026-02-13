// Balance Sheet PDF Document
import React from "react";
import { Page, View, Text } from "@react-pdf/renderer";
import { commonStyles } from "./styles";
import { fmt, formatPeriod } from "./formatters";
import {
  StatementHeader,
  TableHeaderRow,
  TableRow,
  SectionTitleRow,
  ValidationBadge,
  financialCells,
} from "./primitives";

interface PDFBSDocumentProps {
  dimensionalBS: any;
  entityName: string;
  currency: string;
  periodEnd: string;
  comparativePeriodEnd?: string;
}

export const PDFBSDocument: React.FC<PDFBSDocumentProps> = ({
  dimensionalBS,
  entityName,
  currency,
  periodEnd,
  comparativePeriodEnd,
}) => {
  if (!dimensionalBS) return null;

  const hasComparative = !!dimensionalBS.comparativePeriodEnd;
  const sections = dimensionalBS.sections;
  const totals = dimensionalBS.totals;

  const makeColumns = (headerLabel: string) => {
    const cols: { label: string; flex: number; align: "left" | "right" }[] = [
      { label: headerLabel, flex: 50, align: "left" },
      { label: formatPeriod(periodEnd), flex: 16, align: "right" },
    ];
    if (hasComparative) {
      cols.push({ label: formatPeriod(dimensionalBS.comparativePeriodEnd), flex: 16, align: "right" });
      cols.push({ label: "Variance", flex: 18, align: "right" });
    }
    return cols;
  };

  const renderLineItems = (items: any[]) =>
    items.map((item: any, idx: number) => (
      <TableRow
        key={idx}
        cells={financialCells(
          item.categoryValue,
          fmt(item.currentAmount, currency),
          hasComparative ? fmt(item.comparativeAmount, currency) : undefined,
          hasComparative ? fmt(item.variance, currency) : undefined,
          { indent: 2 }
        )}
      />
    ));

  const renderSection = (title: string, section: any, totalLabel: string) => {
    if (!section?.lineItems?.length && section?.unclassified?.currentAmount === 0) return null;
    return (
      <View>
        <SectionTitleRow title={title} />
        {renderLineItems(section.lineItems || [])}
        {section.unclassified?.currentAmount !== 0 && (
          <TableRow
            cells={financialCells(
              "Unclassified",
              fmt(section.unclassified?.currentAmount, currency),
              hasComparative ? fmt(section.unclassified?.comparativeAmount, currency) : undefined,
              hasComparative ? fmt(section.unclassified?.variance, currency) : undefined,
              { indent: 2, italic: true, color: "#6B7280" }
            )}
          />
        )}
        <TableRow
          cells={financialCells(
            totalLabel,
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
  };

  return (
    <Page size="A4" style={commonStyles.page}>
      <StatementHeader
        entityName={entityName}
        title="Statement of Financial Position"
        periodLabel={`As at ${formatPeriod(periodEnd)}`}
        currency={currency}
      />

      {/* Assets */}
      <TableHeaderRow columns={makeColumns("ASSETS")} />
      {renderSection("Current Assets", sections.currentAssets, "Total Current Assets")}
      {renderSection("Non-Current Assets", sections.nonCurrentAssets, "Total Non-Current Assets")}
      <TableRow
        cells={financialCells(
          "TOTAL ASSETS",
          fmt(totals.totalAssets?.current, currency),
          hasComparative ? fmt(totals.totalAssets?.comparative, currency) : undefined,
          hasComparative
            ? fmt((totals.totalAssets?.current || 0) - (totals.totalAssets?.comparative || 0), currency)
            : undefined,
          { bold: true }
        )}
        borderTop
        borderTopWidth={2}
      />

      {/* Spacing between tables */}
      <View style={{ marginTop: 16 }} />

      {/* Liabilities & Equity */}
      <TableHeaderRow columns={makeColumns("LIABILITIES & EQUITY")} />
      {renderSection("Current Liabilities", sections.currentLiabilities, "Total Current Liabilities")}
      {renderSection("Non-Current Liabilities", sections.nonCurrentLiabilities, "Total Non-Current Liabilities")}
      <TableRow
        cells={financialCells(
          "Total Liabilities",
          fmt(totals.totalLiabilities?.current, currency),
          hasComparative ? fmt(totals.totalLiabilities?.comparative, currency) : undefined,
          hasComparative
            ? fmt((totals.totalLiabilities?.current || 0) - (totals.totalLiabilities?.comparative || 0), currency)
            : undefined,
          { bold: true }
        )}
        borderTop
        borderTopWidth={1}
      />
      {renderSection("Equity", sections.equity, "Total Equity")}
      <TableRow
        cells={financialCells(
          "TOTAL LIABILITIES & EQUITY",
          fmt(totals.totalLiabilitiesAndEquity?.current, currency),
          hasComparative ? fmt(totals.totalLiabilitiesAndEquity?.comparative, currency) : undefined,
          hasComparative
            ? fmt(
                (totals.totalLiabilitiesAndEquity?.current || 0) - (totals.totalLiabilitiesAndEquity?.comparative || 0),
                currency
              )
            : undefined,
          { bold: true }
        )}
        borderTop
        borderTopWidth={2}
      />

      {/* Balance Check */}
      {dimensionalBS.validation && (
        <ValidationBadge
          isValid={dimensionalBS.validation.isBalanced}
          validMessage="Balance Check: Assets = Liabilities + Equity"
          invalidMessage={`Balance Check: Variance of ${fmt(dimensionalBS.validation.variance, currency)}`}
        />
      )}
    </Page>
  );
};
