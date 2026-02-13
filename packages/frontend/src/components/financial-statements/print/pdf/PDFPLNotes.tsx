// Notes to P&L PDF
import React from "react";
import { Page, View, Text, StyleSheet } from "@react-pdf/renderer";
import { commonStyles, colors, fontSize } from "./styles";
import { fmt } from "./formatters";
import { StatementHeader, TableRow } from "./primitives";
import { NotesToPLReport } from "./types";

interface PDFPLNotesProps {
  notesReport: NotesToPLReport;
  entityName: string;
  currency: string;
}

const s = StyleSheet.create({
  sectionHeader: {
    fontSize: fontSize.base,
    fontFamily: "Helvetica-Bold",
    color: colors.gray800,
    borderBottomWidth: 2,
    borderBottomColor: colors.gray300,
    paddingBottom: 3,
    marginBottom: 8,
    marginTop: 12,
  },
  noteTitle: {
    fontSize: fontSize.sm,
    fontFamily: "Helvetica-Bold",
    color: colors.gray700,
    marginBottom: 2,
  },
  narrative: {
    fontSize: fontSize.xs,
    fontFamily: "Helvetica-Oblique",
    color: colors.gray500,
    marginBottom: 6,
  },
  noteContainer: {
    marginBottom: 10,
  },
  tableHeader: {
    flexDirection: "row",
    backgroundColor: colors.gray50,
    borderBottomWidth: 0.5,
    borderBottomColor: colors.gray300,
    paddingVertical: 3,
  },
  thCell: {
    fontSize: fontSize.xs,
    fontFamily: "Helvetica-Bold",
  },
  subCatLabel: {
    fontSize: fontSize.xs,
    fontFamily: "Helvetica-Bold",
    color: colors.gray600,
    marginBottom: 2,
    paddingLeft: 4,
    marginTop: 6,
  },
  noteTotalRow: {
    flexDirection: "row",
    borderTopWidth: 2,
    borderTopColor: colors.gray800,
    paddingTop: 3,
    paddingHorizontal: 4,
    marginTop: 4,
  },
});

export const PDFPLNotes: React.FC<PDFPLNotesProps> = ({
  notesReport,
  entityName,
  currency,
}) => {
  if (!notesReport || !notesReport.notes.length) return null;

  const hasComparative = notesReport.notes[0]?.comparativeTotal !== undefined;

  return (
    <Page size="A4" style={commonStyles.page}>
      <StatementHeader
        entityName={entityName}
        title="Notes to the Statement of Profit or Loss"
        periodLabel={notesReport.periodDescription}
        currency={notesReport.currency}
      />

      {(["Revenue", "COGS", "Operating Expenses", "Non-Operating", "Tax"] as const).map((sectionType) => {
        const sectionNotes = notesReport.notes.filter((n) => n.sectionType === sectionType);
        if (sectionNotes.length === 0) return null;

        return (
          <View key={sectionType}>
            <Text style={s.sectionHeader}>{sectionType}</Text>

            {sectionNotes.map((note) => (
              <View key={note.noteNumber} style={s.noteContainer} wrap={false}>
                <Text style={s.noteTitle}>
                  Note {note.noteNumber}: {note.title}
                </Text>
                <Text style={s.narrative}>{note.narrative}</Text>

                {note.subCategoryBreakdown && note.subCategoryBreakdown.length > 0 ? (
                  // Sub-category breakdown
                  <View>
                    {note.subCategoryBreakdown.map((subCat) => (
                      <View key={subCat.subCategory}>
                        <Text style={s.subCatLabel}>{subCat.subCategoryLabel}</Text>
                        <View style={s.tableHeader} wrap={false}>
                          <Text style={[s.thCell, { flex: 15 }]}>Account Code</Text>
                          <Text style={[s.thCell, { flex: 35 }]}>Account Name</Text>
                          <Text style={[s.thCell, { flex: 16, textAlign: "right" }]}>Current</Text>
                          {hasComparative && (
                            <>
                              <Text style={[s.thCell, { flex: 16, textAlign: "right" }]}>Comparative</Text>
                              <Text style={[s.thCell, { flex: 18, textAlign: "right" }]}>Variance</Text>
                            </>
                          )}
                        </View>
                        {subCat.accounts.map((acc, i) => (
                          <TableRow
                            key={i}
                            cells={[
                              { value: acc.accountCode, flex: 15, align: "left", mono: true },
                              { value: acc.accountName, flex: 35, align: "left" },
                              { value: fmt(acc.currentBalance, currency), flex: 16, align: "right", mono: true },
                              ...(hasComparative
                                ? [
                                    { value: fmt(acc.comparativeBalance, currency), flex: 16, align: "right" as const, mono: true },
                                    { value: fmt(acc.variance, currency), flex: 18, align: "right" as const, mono: true },
                                  ]
                                : []),
                            ]}
                          />
                        ))}
                        <TableRow
                          cells={[
                            { value: `Subtotal: ${subCat.subCategoryLabel}`, flex: 50, align: "left", bold: true },
                            { value: fmt(subCat.currentTotal, currency), flex: 16, align: "right", mono: true, bold: true },
                            ...(hasComparative
                              ? [
                                  { value: fmt(subCat.comparativeTotal, currency), flex: 16, align: "right" as const, mono: true, bold: true },
                                  { value: fmt(subCat.variance, currency), flex: 18, align: "right" as const, mono: true, bold: true },
                                ]
                              : []),
                          ]}
                          borderTop
                          borderTopWidth={1}
                        />
                      </View>
                    ))}
                    {/* Note grand total */}
                    <View style={s.noteTotalRow} wrap={false}>
                      <Text style={{ flex: 50, fontSize: fontSize.xs, fontFamily: "Helvetica-Bold" }}>
                        Total: {note.title}
                      </Text>
                      <Text style={{ flex: 16, fontSize: fontSize.xs, fontFamily: "Courier-Bold", textAlign: "right" }}>
                        {fmt(note.currentTotal, currency)}
                      </Text>
                    </View>
                  </View>
                ) : (
                  // Flat accounts table
                  <View>
                    <View style={s.tableHeader} wrap={false}>
                      <Text style={[s.thCell, { flex: 15 }]}>Account Code</Text>
                      <Text style={[s.thCell, { flex: 35 }]}>Account Name</Text>
                      <Text style={[s.thCell, { flex: 16, textAlign: "right" }]}>Current</Text>
                      {note.comparativeTotal !== undefined && (
                        <>
                          <Text style={[s.thCell, { flex: 16, textAlign: "right" }]}>Comparative</Text>
                          <Text style={[s.thCell, { flex: 18, textAlign: "right" }]}>Variance</Text>
                        </>
                      )}
                    </View>
                    {note.accounts.map((acc, i) => (
                      <TableRow
                        key={i}
                        cells={[
                          { value: acc.accountCode, flex: 15, align: "left", mono: true },
                          { value: acc.accountName, flex: 35, align: "left" },
                          { value: fmt(acc.currentBalance, currency), flex: 16, align: "right", mono: true },
                          ...(note.comparativeTotal !== undefined
                            ? [
                                { value: fmt(acc.comparativeBalance, currency), flex: 16, align: "right" as const, mono: true },
                                { value: fmt(acc.variance, currency), flex: 18, align: "right" as const, mono: true },
                              ]
                            : []),
                        ]}
                      />
                    ))}
                    <TableRow
                      cells={[
                        { value: "Total", flex: 50, align: "left", bold: true },
                        { value: fmt(note.currentTotal, currency), flex: 16, align: "right", mono: true, bold: true },
                        ...(note.comparativeTotal !== undefined
                          ? [
                              { value: fmt(note.comparativeTotal, currency), flex: 16, align: "right" as const, mono: true, bold: true },
                              { value: fmt(note.variance, currency), flex: 18, align: "right" as const, mono: true, bold: true },
                            ]
                          : []),
                      ]}
                      borderTop
                      borderTopWidth={1}
                    />
                  </View>
                )}
              </View>
            ))}
          </View>
        );
      })}
    </Page>
  );
};
