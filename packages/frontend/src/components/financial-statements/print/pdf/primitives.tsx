// Reusable table primitives for @react-pdf/renderer PDF components
import React from "react";
import { View, Text, StyleSheet } from "@react-pdf/renderer";
import { colors, fontSize } from "./styles";
import { formatPeriod } from "./formatters";

// ─── Statement Header ───────────────────────────────────────────

interface StatementHeaderProps {
  entityName: string;
  title: string;
  periodLabel: string;
  currency: string;
}

export const StatementHeader: React.FC<StatementHeaderProps> = ({
  entityName,
  title,
  periodLabel,
  currency,
}) => (
  <View style={headerStyles.container}>
    <Text style={headerStyles.entityName}>{entityName}</Text>
    <Text style={headerStyles.title}>{title}</Text>
    <Text style={headerStyles.period}>{periodLabel}</Text>
    <Text style={headerStyles.currency}>Currency: {currency}</Text>
  </View>
);

const headerStyles = StyleSheet.create({
  container: { textAlign: "center", marginBottom: 16 },
  entityName: { fontSize: fontSize.xl, fontFamily: "Helvetica-Bold", color: colors.gray900 },
  title: { fontSize: fontSize.lg, fontFamily: "Helvetica-Bold", color: colors.gray700, marginTop: 3 },
  period: { fontSize: fontSize.sm, color: colors.gray500, marginTop: 2 },
  currency: { fontSize: fontSize.xs, color: colors.gray400, marginTop: 1 },
});

// ─── Table Header Row ───────────────────────────────────────────

interface TableHeaderRowProps {
  columns: { label: string; flex: number; align?: "left" | "right" }[];
}

export const TableHeaderRow: React.FC<TableHeaderRowProps> = ({ columns }) => (
  <View style={tableStyles.headerRow} wrap={false}>
    {columns.map((col, i) => (
      <Text
        key={i}
        style={[
          tableStyles.headerCell,
          { flex: col.flex, textAlign: col.align || "left" },
        ]}
      >
        {col.label}
      </Text>
    ))}
  </View>
);

// ─── Table Row (generic) ────────────────────────────────────────

interface TableRowProps {
  cells: { value: string; flex: number; align?: "left" | "right"; mono?: boolean; bold?: boolean; italic?: boolean; color?: string; indent?: number }[];
  borderBottom?: boolean;
  borderTop?: boolean;
  borderTopWidth?: number;
  backgroundColor?: string;
  paddingTop?: number;
}

export const TableRow: React.FC<TableRowProps> = ({
  cells,
  borderBottom = true,
  borderTop = false,
  borderTopWidth = 0.5,
  backgroundColor,
  paddingTop,
}) => (
  <View
    style={[
      tableStyles.row,
      borderBottom ? { borderBottomWidth: 0.5, borderBottomColor: colors.gray200 } : { borderBottomWidth: 0 },
      borderTop ? { borderTopWidth, borderTopColor: borderTopWidth >= 2 ? colors.gray800 : colors.gray300 } : {},
      backgroundColor ? { backgroundColor } : {},
      paddingTop !== undefined ? { paddingTop } : {},
    ]}
    wrap={false}
  >
    {cells.map((cell, i) => (
      <Text
        key={i}
        style={[
          tableStyles.cell,
          { flex: cell.flex, textAlign: cell.align || "left" },
          cell.mono ? { fontFamily: "Courier" } : {},
          cell.bold ? { fontFamily: cell.mono ? "Courier-Bold" : "Helvetica-Bold" } : {},
          cell.italic ? { fontFamily: "Helvetica-Oblique" } : {},
          cell.color ? { color: cell.color } : {},
          cell.indent ? { paddingLeft: cell.indent * 8 } : {},
        ]}
      >
        {cell.value}
      </Text>
    ))}
  </View>
);

// ─── Section Title Row ──────────────────────────────────────────

interface SectionTitleRowProps {
  title: string;
  colSpan?: number;
}

export const SectionTitleRow: React.FC<SectionTitleRowProps> = ({ title }) => (
  <View style={tableStyles.sectionTitle} wrap={false}>
    <Text style={tableStyles.sectionTitleText}>{title}</Text>
  </View>
);

// ─── Validation Badge ───────────────────────────────────────────

interface ValidationBadgeProps {
  isValid: boolean;
  validMessage: string;
  invalidMessage: string;
}

export const ValidationBadge: React.FC<ValidationBadgeProps> = ({
  isValid,
  validMessage,
  invalidMessage,
}) => (
  <View
    style={[
      tableStyles.badge,
      isValid
        ? { backgroundColor: colors.green50, color: colors.green800 }
        : { backgroundColor: colors.red50, color: colors.red800 },
    ]}
    wrap={false}
  >
    <Text style={{ color: isValid ? colors.green800 : colors.red800, fontSize: fontSize.sm }}>
      {isValid ? validMessage : invalidMessage}
    </Text>
  </View>
);

// ─── Column helpers ─────────────────────────────────────────────

export function getFinancialColumns(
  periodEnd: string,
  comparativePeriodEnd?: string
): { label: string; flex: number; align: "left" | "right" }[] {
  const cols: { label: string; flex: number; align: "left" | "right" }[] = [
    { label: "", flex: 50, align: "left" },
    { label: formatPeriod(periodEnd), flex: 16, align: "right" },
  ];
  if (comparativePeriodEnd) {
    cols.push({ label: formatPeriod(comparativePeriodEnd), flex: 16, align: "right" });
    cols.push({ label: "Variance", flex: 18, align: "right" });
  }
  return cols;
}

export function financialCells(
  label: string,
  current: string,
  comparative?: string,
  variance?: string,
  options?: { bold?: boolean; indent?: number; italic?: boolean; color?: string }
) {
  const cells: TableRowProps["cells"] = [
    {
      value: label,
      flex: 50,
      align: "left" as const,
      bold: options?.bold,
      indent: options?.indent,
      italic: options?.italic,
      color: options?.color,
    },
    { value: current, flex: 16, align: "right" as const, mono: true, bold: options?.bold, color: options?.color },
  ];
  if (comparative !== undefined) {
    cells.push({ value: comparative, flex: 16, align: "right" as const, mono: true, bold: options?.bold, color: options?.color });
    cells.push({ value: variance || "-", flex: 18, align: "right" as const, mono: true, bold: options?.bold, color: options?.color });
  }
  return cells;
}

// ─── Styles ─────────────────────────────────────────────────────

const tableStyles = StyleSheet.create({
  headerRow: {
    flexDirection: "row",
    borderBottomWidth: 2,
    borderBottomColor: colors.gray800,
    paddingBottom: 4,
    paddingTop: 4,
  },
  headerCell: {
    fontSize: fontSize.sm,
    fontFamily: "Helvetica-Bold",
  },
  row: {
    flexDirection: "row",
    paddingVertical: 2,
  },
  cell: {
    fontSize: fontSize.sm,
  },
  sectionTitle: {
    borderBottomWidth: 0.5,
    borderBottomColor: colors.gray200,
    paddingTop: 10,
    paddingBottom: 2,
  },
  sectionTitleText: {
    fontSize: fontSize.sm,
    fontFamily: "Helvetica-Bold",
    color: colors.gray700,
  },
  badge: {
    marginTop: 10,
    padding: 8,
    borderRadius: 3,
  },
});
