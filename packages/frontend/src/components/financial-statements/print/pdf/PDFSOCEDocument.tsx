// Statement of Changes in Equity PDF Document (Portrait)
import React from "react";
import { Page, View, Text, StyleSheet } from "@react-pdf/renderer";
import { commonStyles, colors } from "./styles";
import { fmt } from "./formatters";
import { StatementHeader, TableRow } from "./primitives";
import { SOCEResult } from "./types";

interface PDFSOCEDocumentProps {
  report: SOCEResult;
  entityName: string;
  currency: string;
}

// Tighter column proportions for portrait fit
const COL = { label: 28, eq: 18, ad: 18, oc: 18, te: 18 };

const s = StyleSheet.create({
  headerRow: {
    flexDirection: "row",
    borderBottomWidth: 2,
    borderBottomColor: colors.gray800,
    paddingBottom: 4,
    paddingTop: 4,
    backgroundColor: colors.gray100,
  },
  headerCell: {
    fontSize: 6.5,
    fontFamily: "Helvetica-Bold",
    paddingHorizontal: 1,
  },
});

export const PDFSOCEDocument: React.FC<PDFSOCEDocumentProps> = ({
  report,
  entityName,
  currency,
}) => {
  if (!report || !report.years?.length) return null;

  const headers = [
    { label: "Movement", flex: COL.label, align: "left" as const },
    { label: "Equity Instruments", flex: COL.eq, align: "right" as const },
    { label: "Accumulated Deficit", flex: COL.ad, align: "right" as const },
    { label: "Other Comprehensive", flex: COL.oc, align: "right" as const },
    { label: "Total Equity", flex: COL.te, align: "right" as const },
  ];

  const makeCells = (
    label: string,
    eq: number | undefined,
    ad: number | undefined,
    oc: number | undefined,
    te: number | undefined,
    options?: { bold?: boolean; indent?: number }
  ) => [
    { value: label, flex: COL.label, align: "left" as const, bold: options?.bold, indent: options?.indent },
    { value: fmt(eq, currency), flex: COL.eq, align: "right" as const, mono: true, bold: options?.bold },
    { value: fmt(ad, currency), flex: COL.ad, align: "right" as const, mono: true, bold: options?.bold },
    { value: fmt(oc, currency), flex: COL.oc, align: "right" as const, mono: true, bold: options?.bold },
    { value: fmt(te, currency), flex: COL.te, align: "right" as const, mono: true, bold: options?.bold },
  ];

  return (
    <>
      {report.years.map((year, yearIdx) => (
        <Page key={yearIdx} size="A4" style={commonStyles.page}>
          <StatementHeader
            entityName={entityName}
            title="Statement of Changes in Equity"
            periodLabel={`Fiscal Year ${year.fiscalYear}`}
            currency={currency}
          />

          {/* Header row */}
          <View style={s.headerRow} wrap={false}>
            {headers.map((h, i) => (
              <Text key={i} style={[s.headerCell, { flex: h.flex, textAlign: h.align }]}>
                {h.label}
              </Text>
            ))}
          </View>

          {/* Opening Balance */}
          <TableRow
            cells={makeCells(
              `Opening Balance (${year.openingPeriodLabel})`,
              year.openingBalance.equityInstruments,
              year.openingBalance.accumulatedDeficit,
              year.openingBalance.otherComprehensive,
              year.openingBalance.totalEquity,
              { bold: true }
            )}
            backgroundColor={colors.gray50}
          />

          {/* Movements */}
          {year.movements.map((movement, idx) => (
            <TableRow
              key={idx}
              cells={makeCells(
                movement.movementName,
                movement.equityInstruments,
                movement.accumulatedDeficit,
                movement.otherComprehensive,
                movement.totalEquity,
                { indent: 1 }
              )}
            />
          ))}

          {/* Closing Balance */}
          <TableRow
            cells={makeCells(
              `Closing Balance (${year.closingPeriodLabel})`,
              year.closingBalance.equityInstruments,
              year.closingBalance.accumulatedDeficit,
              year.closingBalance.otherComprehensive,
              year.closingBalance.totalEquity,
              { bold: true }
            )}
            borderTop
            borderTopWidth={2}
            backgroundColor={colors.gray50}
          />
        </Page>
      ))}
    </>
  );
};
