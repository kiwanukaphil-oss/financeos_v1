// Monthly Payroll Report – @react-pdf/renderer Document
import React from "react";
import { Document, Page, View, Text, StyleSheet } from "@react-pdf/renderer";

// ─── Types (mirrors PayrollData from MonthlyPayrollReportModal) ──────

export interface PayrollSummary {
  period: string;
  employeeCount: number;
  totalGrossSalary: number;
  totalNSSF: number;
  totalPAYE: number;
  totalWHT: number;
  totalSavings: number;
  totalAdvanceRepayment: number;
  totalOtherDeductions: number;
  totalNetPay: number;
  byFunction: Array<{
    function: string;
    employeeCount: number;
    totalGross: number;
    totalNet: number;
  }>;
}

export interface PayrollRecord {
  employeeId: string;
  firstName: string;
  lastName: string;
  expenseClassification: string;
  grossSalary: number;
  nssf: number;
  paye: number;
  wht: number;
  savings: number;
  advanceRepayment: number;
  otherDeductions: number;
  netPay: number;
  status: string;
}

interface PDFPayrollReportProps {
  companyName: string;
  period: string;
  summary: PayrollSummary;
  records: PayrollRecord[];
}

// ─── Design tokens ───────────────────────────────────────────────────

const colors = {
  gray900: "#111827",
  gray800: "#1F2937",
  gray700: "#374151",
  gray600: "#4B5563",
  gray500: "#6B7280",
  gray400: "#9CA3AF",
  gray300: "#D1D5DB",
  gray200: "#E5E7EB",
  gray100: "#F3F4F6",
  gray50: "#F9FAFB",
  blue50: "#EFF6FF",
  blue200: "#BFDBFE",
  green50: "#F0FDF4",
  green200: "#BBF7D0",
  green700: "#15803D",
  red50: "#FEF2F2",
  red200: "#FECACA",
  purple50: "#FAF5FF",
  purple200: "#E9D5FF",
  blue700: "#1D4ED8",
  orange700: "#C2410C",
};

const fs = { xs: 7, sm: 8, base: 9, md: 10, lg: 12, xl: 16, "2xl": 20 };

// ─── Styles ──────────────────────────────────────────────────────────

const s = StyleSheet.create({
  page: {
    paddingTop: 30,
    paddingRight: 36,
    paddingBottom: 30,
    paddingLeft: 36,
    fontFamily: "Helvetica",
    fontSize: fs.base,
    color: colors.gray900,
  },
  // Header
  headerContainer: { textAlign: "center", marginBottom: 20, paddingBottom: 14, borderBottomWidth: 2, borderBottomColor: colors.gray300 },
  companyName: { fontSize: fs["2xl"], fontFamily: "Helvetica-Bold", color: colors.gray900, marginBottom: 4 },
  reportTitle: { fontSize: fs.xl, fontFamily: "Helvetica-Bold", color: colors.gray700, marginBottom: 3 },
  periodText: { fontSize: fs.lg, color: colors.gray600, marginBottom: 3 },
  generatedText: { fontSize: fs.sm, color: colors.gray500 },
  // Section
  sectionTitle: { fontSize: fs.md, fontFamily: "Helvetica-Bold", color: colors.gray900, marginBottom: 6, paddingBottom: 3, borderBottomWidth: 1, borderBottomColor: colors.gray300 },
  // KPI row
  kpiRow: { flexDirection: "row", marginBottom: 12, gap: 8 },
  kpiCard: { flex: 1, padding: 8, borderRadius: 3, borderWidth: 0.5 },
  kpiLabel: { fontSize: fs.xs, color: colors.gray600, marginBottom: 2 },
  kpiValue: { fontSize: fs.lg, fontFamily: "Helvetica-Bold", color: colors.gray900 },
  // Table
  tableHeaderRow: { flexDirection: "row", backgroundColor: colors.gray100, borderBottomWidth: 1, borderBottomColor: colors.gray300, paddingVertical: 3 },
  thCell: { fontSize: fs.xs, fontFamily: "Helvetica-Bold", color: colors.gray700, textTransform: "uppercase", paddingHorizontal: 2 },
  row: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: colors.gray200, paddingVertical: 3 },
  cell: { fontSize: fs.sm, paddingHorizontal: 2 },
  cellMono: { fontSize: fs.sm, fontFamily: "Courier", paddingHorizontal: 2 },
  cellBold: { fontSize: fs.sm, fontFamily: "Helvetica-Bold", paddingHorizontal: 2 },
  cellMonoBold: { fontSize: fs.sm, fontFamily: "Courier-Bold", paddingHorizontal: 2 },
  totalRow: { flexDirection: "row", backgroundColor: colors.gray100, borderTopWidth: 2, borderTopColor: colors.gray300, paddingVertical: 3 },
  // Signature
  sigSection: { marginTop: 24, paddingTop: 10, borderTopWidth: 2, borderTopColor: colors.gray300 },
  sigRow: { flexDirection: "row", gap: 24 },
  sigBlock: { flex: 1 },
  sigLabel: { fontSize: fs.sm, fontFamily: "Helvetica-Bold", color: colors.gray700, marginBottom: 30 },
  sigLine: { borderTopWidth: 1, borderTopColor: colors.gray400, paddingTop: 3 },
  sigCaption: { fontSize: fs.xs, color: colors.gray600 },
});

// ─── Helpers ─────────────────────────────────────────────────────────

function fmt(n: number): string {
  return new Intl.NumberFormat("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(n);
}

function formatPeriod(period: string): string {
  const [year, month] = period.split("-");
  const date = new Date(parseInt(year), parseInt(month) - 1);
  return date.toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

// Employee details column flex values (landscape — more room for name/function)
const C = { id: 8, name: 16, fn: 11, gross: 9, nssf: 7, paye: 7, wht: 7, sav: 7, adv: 7, oth: 7, net: 9, st: 5 };

function statusColor(status: string): string {
  if (status === "approved") return colors.green700;
  if (status === "paid") return colors.blue700;
  if (status === "review") return colors.orange700;
  return colors.gray700;
}

// ─── Component ───────────────────────────────────────────────────────

export const PDFPayrollReport: React.FC<PDFPayrollReportProps> = ({
  companyName,
  period,
  summary,
  records,
}) => {
  const totalDeductions =
    summary.totalNSSF +
    summary.totalPAYE +
    summary.totalWHT +
    summary.totalSavings +
    summary.totalAdvanceRepayment +
    summary.totalOtherDeductions;

  return (
    <Document title={`Payroll Report – ${companyName} – ${formatPeriod(period)}`} author={companyName}>
      {/* ── Page 1: Header + Executive Summary ── */}
      <Page size="A4" orientation="landscape" style={s.page}>
        {/* Report header */}
        <View style={s.headerContainer}>
          <Text style={s.companyName}>{companyName}</Text>
          <Text style={s.reportTitle}>Monthly Payroll Report</Text>
          <Text style={s.periodText}>{formatPeriod(period)}</Text>
          <Text style={s.generatedText}>
            Generated on {new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" })}
          </Text>
        </View>

        {/* Executive Summary */}
        <Text style={s.sectionTitle}>Executive Summary</Text>

        <View style={s.kpiRow}>
          <View style={[s.kpiCard, { backgroundColor: colors.blue50, borderColor: colors.blue200 }]}>
            <Text style={s.kpiLabel}>Total Employees</Text>
            <Text style={s.kpiValue}>{summary.employeeCount}</Text>
          </View>
          <View style={[s.kpiCard, { backgroundColor: colors.green50, borderColor: colors.green200 }]}>
            <Text style={s.kpiLabel}>Gross Payroll</Text>
            <Text style={s.kpiValue}>{fmt(summary.totalGrossSalary)}</Text>
          </View>
          <View style={[s.kpiCard, { backgroundColor: colors.red50, borderColor: colors.red200 }]}>
            <Text style={s.kpiLabel}>Total Deductions</Text>
            <Text style={s.kpiValue}>{fmt(totalDeductions)}</Text>
          </View>
          <View style={[s.kpiCard, { backgroundColor: colors.purple50, borderColor: colors.purple200 }]}>
            <Text style={s.kpiLabel}>Net Payroll</Text>
            <Text style={s.kpiValue}>{fmt(summary.totalNetPay)}</Text>
          </View>
        </View>

        {/* Breakdown by Function */}
        <Text style={[s.sectionTitle, { marginTop: 8 }]}>Breakdown by Function</Text>

        <View style={s.tableHeaderRow} wrap={false}>
          <Text style={[s.thCell, { flex: 40 }]}>Function</Text>
          <Text style={[s.thCell, { flex: 15, textAlign: "right" }]}>Employees</Text>
          <Text style={[s.thCell, { flex: 22, textAlign: "right" }]}>Gross Salary</Text>
          <Text style={[s.thCell, { flex: 23, textAlign: "right" }]}>Net Pay</Text>
        </View>
        {summary.byFunction.map((fn, i) => (
          <View key={i} style={s.row} wrap={false}>
            <Text style={[s.cell, { flex: 40 }]}>{fn.function}</Text>
            <Text style={[s.cellMono, { flex: 15, textAlign: "right" }]}>{fn.employeeCount}</Text>
            <Text style={[s.cellMono, { flex: 22, textAlign: "right" }]}>{fmt(fn.totalGross)}</Text>
            <Text style={[s.cellMono, { flex: 23, textAlign: "right" }]}>{fmt(fn.totalNet)}</Text>
          </View>
        ))}

        {/* Deduction Summary */}
        <Text style={[s.sectionTitle, { marginTop: 16 }]}>Deduction Summary</Text>

        <View style={s.tableHeaderRow} wrap={false}>
          <Text style={[s.thCell, { flex: 60 }]}>Deduction Type</Text>
          <Text style={[s.thCell, { flex: 40, textAlign: "right" }]}>Amount</Text>
        </View>
        {[
          { label: "NSSF", value: summary.totalNSSF },
          { label: "PAYE", value: summary.totalPAYE },
          { label: "WHT", value: summary.totalWHT },
          { label: "Savings", value: summary.totalSavings },
          { label: "Advance Repayment", value: summary.totalAdvanceRepayment },
          { label: "Other Deductions", value: summary.totalOtherDeductions },
        ].map((item, i) => (
          <View key={i} style={s.row} wrap={false}>
            <Text style={[s.cell, { flex: 60 }]}>{item.label}</Text>
            <Text style={[s.cellMono, { flex: 40, textAlign: "right" }]}>{fmt(item.value)}</Text>
          </View>
        ))}
        <View style={s.totalRow} wrap={false}>
          <Text style={[s.cellBold, { flex: 60 }]}>Total Deductions</Text>
          <Text style={[s.cellMonoBold, { flex: 40, textAlign: "right" }]}>{fmt(totalDeductions)}</Text>
        </View>

        {/* Advance Repayments */}
        {records.some((r) => r.advanceRepayment > 0) && (
          <View>
            <Text style={[s.sectionTitle, { marginTop: 16 }]}>Advance Repayments</Text>

            <View style={s.tableHeaderRow} wrap={false}>
              <Text style={[s.thCell, { flex: 15 }]}>Emp ID</Text>
              <Text style={[s.thCell, { flex: 30 }]}>Name</Text>
              <Text style={[s.thCell, { flex: 30 }]}>Function</Text>
              <Text style={[s.thCell, { flex: 25, textAlign: "right" }]}>Amount</Text>
            </View>
            {records
              .filter((r) => r.advanceRepayment > 0)
              .map((r, i) => (
                <View key={i} style={s.row} wrap={false}>
                  <Text style={[s.cell, { flex: 15 }]}>{r.employeeId}</Text>
                  <Text style={[s.cell, { flex: 30 }]}>{r.firstName} {r.lastName}</Text>
                  <Text style={[s.cell, { flex: 30, color: colors.gray600 }]}>{r.expenseClassification}</Text>
                  <Text style={[s.cellMono, { flex: 25, textAlign: "right" }]}>{fmt(r.advanceRepayment)}</Text>
                </View>
              ))}
            <View style={s.totalRow} wrap={false}>
              <Text style={[s.cellBold, { flex: 75 }]}>Total Advance Repayments</Text>
              <Text style={[s.cellMonoBold, { flex: 25, textAlign: "right" }]}>{fmt(summary.totalAdvanceRepayment)}</Text>
            </View>
          </View>
        )}

      </Page>

      {/* ── Page 2+: Employee Payroll Details ── */}
      <Page size="A4" orientation="landscape" style={s.page}>
        <Text style={s.sectionTitle}>Employee Payroll Details</Text>

        {/* Column headers */}
        <View style={s.tableHeaderRow} wrap={false}>
          <Text style={[s.thCell, { flex: C.id }]}>Emp ID</Text>
          <Text style={[s.thCell, { flex: C.name }]}>Name</Text>
          <Text style={[s.thCell, { flex: C.fn }]}>Function</Text>
          <Text style={[s.thCell, { flex: C.gross, textAlign: "right" }]}>Gross</Text>
          <Text style={[s.thCell, { flex: C.nssf, textAlign: "right" }]}>NSSF</Text>
          <Text style={[s.thCell, { flex: C.paye, textAlign: "right" }]}>PAYE</Text>
          <Text style={[s.thCell, { flex: C.wht, textAlign: "right" }]}>WHT</Text>
          <Text style={[s.thCell, { flex: C.sav, textAlign: "right" }]}>Savings</Text>
          <Text style={[s.thCell, { flex: C.adv, textAlign: "right" }]}>Advance</Text>
          <Text style={[s.thCell, { flex: C.oth, textAlign: "right" }]}>Other</Text>
          <Text style={[s.thCell, { flex: C.net, textAlign: "right" }]}>Net Pay</Text>
          <Text style={[s.thCell, { flex: C.st, textAlign: "right" }]}>Status</Text>
        </View>

        {/* Employee rows */}
        {records.map((r, i) => (
          <View key={i} style={s.row} wrap={false}>
            <Text style={[s.cell, { flex: C.id }]}>{r.employeeId}</Text>
            <Text style={[s.cell, { flex: C.name }]}>{r.firstName} {r.lastName}</Text>
            <Text style={[s.cell, { flex: C.fn, color: colors.gray600 }]}>{r.expenseClassification}</Text>
            <Text style={[s.cellMono, { flex: C.gross, textAlign: "right" }]}>{fmt(r.grossSalary)}</Text>
            <Text style={[s.cellMono, { flex: C.nssf, textAlign: "right" }]}>{fmt(r.nssf)}</Text>
            <Text style={[s.cellMono, { flex: C.paye, textAlign: "right" }]}>{fmt(r.paye)}</Text>
            <Text style={[s.cellMono, { flex: C.wht, textAlign: "right" }]}>{fmt(r.wht)}</Text>
            <Text style={[s.cellMono, { flex: C.sav, textAlign: "right" }]}>{fmt(r.savings)}</Text>
            <Text style={[s.cellMono, { flex: C.adv, textAlign: "right" }]}>{fmt(r.advanceRepayment)}</Text>
            <Text style={[s.cellMono, { flex: C.oth, textAlign: "right" }]}>{fmt(r.otherDeductions)}</Text>
            <Text style={[s.cellMonoBold, { flex: C.net, textAlign: "right" }]}>{fmt(r.netPay)}</Text>
            <Text style={[s.cell, { flex: C.st, fontSize: fs.xs, textAlign: "right", color: statusColor(r.status) }]}>{r.status}</Text>
          </View>
        ))}

        {/* Totals row */}
        <View style={s.totalRow} wrap={false}>
          <Text style={[s.cellBold, { flex: C.id + C.name + C.fn }]}>TOTAL</Text>
          <Text style={[s.cellMonoBold, { flex: C.gross, textAlign: "right" }]}>{fmt(summary.totalGrossSalary)}</Text>
          <Text style={[s.cellMonoBold, { flex: C.nssf, textAlign: "right" }]}>{fmt(summary.totalNSSF)}</Text>
          <Text style={[s.cellMonoBold, { flex: C.paye, textAlign: "right" }]}>{fmt(summary.totalPAYE)}</Text>
          <Text style={[s.cellMonoBold, { flex: C.wht, textAlign: "right" }]}>{fmt(summary.totalWHT)}</Text>
          <Text style={[s.cellMonoBold, { flex: C.sav, textAlign: "right" }]}>{fmt(summary.totalSavings)}</Text>
          <Text style={[s.cellMonoBold, { flex: C.adv, textAlign: "right" }]}>{fmt(summary.totalAdvanceRepayment)}</Text>
          <Text style={[s.cellMonoBold, { flex: C.oth, textAlign: "right" }]}>{fmt(summary.totalOtherDeductions)}</Text>
          <Text style={[s.cellMonoBold, { flex: C.net, textAlign: "right" }]}>{fmt(summary.totalNetPay)}</Text>
          <Text style={[s.cellBold, { flex: C.st }]}></Text>
        </View>

        {/* Signature Section */}
        <View style={s.sigSection} wrap={false}>
          <View style={s.sigRow}>
            <View style={s.sigBlock}>
              <Text style={s.sigLabel}>Prepared By:</Text>
              <View style={s.sigLine}>
                <Text style={s.sigCaption}>Name & Signature</Text>
              </View>
            </View>
            <View style={s.sigBlock}>
              <Text style={s.sigLabel}>Reviewed By:</Text>
              <View style={s.sigLine}>
                <Text style={s.sigCaption}>Name & Signature</Text>
              </View>
            </View>
            <View style={s.sigBlock}>
              <Text style={s.sigLabel}>Approved By:</Text>
              <View style={s.sigLine}>
                <Text style={s.sigCaption}>Name & Signature</Text>
              </View>
            </View>
          </View>
        </View>
      </Page>
    </Document>
  );
};
