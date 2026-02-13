// Central StyleSheet and design tokens for all PDF components
import { StyleSheet } from "@react-pdf/renderer";

export const colors = {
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
  white: "#FFFFFF",
  green50: "#F0FDF4",
  green800: "#166534",
  red50: "#FEF2F2",
  red800: "#991B1B",
};

export const fontSize = {
  xs: 7,
  sm: 9,
  base: 10,
  lg: 13,
  xl: 16,
  "2xl": 18,
  "3xl": 22,
  "4xl": 28,
};

export const commonStyles = StyleSheet.create({
  page: {
    paddingTop: 40,
    paddingRight: 34,
    paddingBottom: 40,
    paddingLeft: 34,
    fontFamily: "Helvetica",
    fontSize: fontSize.sm,
    color: colors.gray900,
  },
  // Table styles
  tableHeaderRow: {
    flexDirection: "row" as const,
    borderBottomWidth: 2,
    borderBottomColor: colors.gray800,
    paddingBottom: 4,
    paddingTop: 4,
  },
  tableRow: {
    flexDirection: "row" as const,
    borderBottomWidth: 0.5,
    borderBottomColor: colors.gray200,
    paddingVertical: 3,
  },
  sectionTotalRow: {
    flexDirection: "row" as const,
    borderTopWidth: 1,
    borderTopColor: colors.gray300,
    paddingVertical: 3,
  },
  grandTotalRow: {
    flexDirection: "row" as const,
    borderTopWidth: 2,
    borderTopColor: colors.gray800,
    paddingVertical: 5,
  },
  sectionTitleRow: {
    flexDirection: "row" as const,
    borderBottomWidth: 0.5,
    borderBottomColor: colors.gray200,
    paddingTop: 10,
    paddingBottom: 3,
  },
});
