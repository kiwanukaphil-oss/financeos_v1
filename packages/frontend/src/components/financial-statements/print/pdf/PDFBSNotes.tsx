// Notes to Financial Statements (BS) PDF
import React from "react";
import { Page, View, Text, StyleSheet } from "@react-pdf/renderer";
import { commonStyles, colors, fontSize } from "./styles";
import { fmt } from "./formatters";
import { StatementHeader, TableRow } from "./primitives";
import { NotesToFinancialsReport } from "./types";

interface PDFBSNotesProps {
  notesReport: NotesToFinancialsReport;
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
    backgroundColor: colors.gray100,
    borderBottomWidth: 0.5,
    borderBottomColor: colors.gray300,
    paddingVertical: 3,
  },
  thCell: {
    fontSize: fontSize.xs,
    fontFamily: "Helvetica-Bold",
  },
});

export const PDFBSNotes: React.FC<PDFBSNotesProps> = ({
  notesReport,
  entityName,
  currency,
}) => {
  if (!notesReport || !notesReport.notes.length) return null;

  const hasComparative = !!notesReport.comparativeDate;

  return (
    <Page size="A4" style={commonStyles.page}>
      <StatementHeader
        entityName={entityName}
        title="Notes to the Financial Statements"
        periodLabel={`As at ${notesReport.asAtDate}`}
        currency={notesReport.currency}
      />

      {(["Assets", "Liabilities", "Equity"] as const).map((sectionType) => {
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

                {note.noteType === "movement-schedule" && note.movementSchedule ? (
                  // PPE Movement Schedule
                  <View>
                    <View style={s.tableHeader} wrap={false}>
                      <Text style={[s.thCell, { flex: 18 }]}>Category</Text>
                      <Text style={[s.thCell, { flex: 12, textAlign: "right" }]}>Cost Opening</Text>
                      <Text style={[s.thCell, { flex: 12, textAlign: "right" }]}>Additions</Text>
                      <Text style={[s.thCell, { flex: 12, textAlign: "right" }]}>Cost Closing</Text>
                      <Text style={[s.thCell, { flex: 12, textAlign: "right" }]}>Dep Opening</Text>
                      <Text style={[s.thCell, { flex: 10, textAlign: "right" }]}>Dep Charge</Text>
                      <Text style={[s.thCell, { flex: 12, textAlign: "right" }]}>Dep Closing</Text>
                      <Text style={[s.thCell, { flex: 12, textAlign: "right" }]}>NBV</Text>
                    </View>
                    {note.movementSchedule.subCategories.map((sc, i) => (
                      <TableRow
                        key={i}
                        cells={[
                          { value: sc.name, flex: 18, align: "left" },
                          { value: fmt(sc.costOpening, currency), flex: 12, align: "right", mono: true },
                          { value: fmt(sc.costAdditions, currency), flex: 12, align: "right", mono: true },
                          { value: fmt(sc.costClosing, currency), flex: 12, align: "right", mono: true },
                          { value: fmt(sc.depOpening, currency), flex: 12, align: "right", mono: true },
                          { value: fmt(sc.depCharge, currency), flex: 10, align: "right", mono: true },
                          { value: fmt(sc.depClosing, currency), flex: 12, align: "right", mono: true },
                          { value: fmt(sc.nbvCurrent, currency), flex: 12, align: "right", mono: true, bold: true },
                        ]}
                      />
                    ))}
                    <TableRow
                      cells={[
                        { value: "Total", flex: 18, align: "left", bold: true },
                        { value: fmt(note.movementSchedule.totalCostOpening, currency), flex: 12, align: "right", mono: true, bold: true },
                        { value: fmt(note.movementSchedule.totalCostAdditions, currency), flex: 12, align: "right", mono: true, bold: true },
                        { value: fmt(note.movementSchedule.totalCostClosing, currency), flex: 12, align: "right", mono: true, bold: true },
                        { value: fmt(note.movementSchedule.totalDepOpening, currency), flex: 12, align: "right", mono: true, bold: true },
                        { value: fmt(note.movementSchedule.totalDepCharge, currency), flex: 10, align: "right", mono: true, bold: true },
                        { value: fmt(note.movementSchedule.totalDepClosing, currency), flex: 12, align: "right", mono: true, bold: true },
                        { value: fmt(note.movementSchedule.totalNbvCurrent, currency), flex: 12, align: "right", mono: true, bold: true },
                      ]}
                      borderTop
                      borderTopWidth={2}
                    />
                  </View>
                ) : (
                  // Standard accounts table
                  <View>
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
                    {note.accounts.map((acc, i) => (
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
                        { value: "Total", flex: 50, align: "left", bold: true },
                        { value: fmt(note.currentTotal, currency), flex: 16, align: "right", mono: true, bold: true },
                        ...(hasComparative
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
