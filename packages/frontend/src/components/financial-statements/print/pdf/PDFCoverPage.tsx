// Cover Page for Full Report Pack PDF
import React from "react";
import { Page, View, Text, StyleSheet } from "@react-pdf/renderer";
import { colors, fontSize } from "./styles";
import { formatPeriod } from "./formatters";

interface PDFCoverPageProps {
  entityName: string;
  entityType: "group" | "company";
  currency: string;
  periodEnd: string;
}

const s = StyleSheet.create({
  page: {
    paddingHorizontal: 60,
    paddingVertical: 40,
    fontFamily: "Helvetica",
    justifyContent: "center",
    alignItems: "center",
  },
  container: {
    textAlign: "center",
    width: "100%",
  },
  topSection: {
    borderBottomWidth: 3,
    borderBottomColor: colors.gray800,
    paddingBottom: 20,
    marginBottom: 30,
  },
  entityName: {
    fontSize: fontSize["4xl"],
    fontFamily: "Helvetica-Bold",
    color: colors.gray900,
    letterSpacing: 0.5,
  },
  entityType: {
    fontSize: fontSize.lg,
    color: colors.gray500,
    marginTop: 6,
    textTransform: "uppercase",
    letterSpacing: 3,
  },
  middleSection: {
    paddingVertical: 30,
  },
  title: {
    fontSize: fontSize["3xl"],
    fontFamily: "Helvetica-Bold",
    color: colors.gray800,
  },
  period: {
    fontSize: fontSize.xl,
    color: colors.gray600,
    marginTop: 8,
  },
  currencySection: {
    borderTopWidth: 1.5,
    borderTopColor: colors.gray300,
    paddingTop: 20,
    marginTop: 30,
  },
  currencyLabel: {
    fontSize: fontSize.sm,
    color: colors.gray500,
    textTransform: "uppercase",
    letterSpacing: 2,
  },
  currencyValue: {
    fontSize: fontSize.lg,
    fontFamily: "Helvetica-Bold",
    color: colors.gray700,
    marginTop: 4,
  },
  footer: {
    marginTop: 50,
  },
  footerText: {
    fontSize: fontSize.xs,
    color: colors.gray400,
  },
});

export const PDFCoverPage: React.FC<PDFCoverPageProps> = ({
  entityName,
  entityType,
  currency,
  periodEnd,
}) => (
  <Page size="A4" style={s.page}>
    <View style={s.container}>
      <View style={s.topSection}>
        <Text style={s.entityName}>{entityName}</Text>
        <Text style={s.entityType}>
          {entityType === "group" ? "Consolidated Group" : "Standalone Entity"}
        </Text>
      </View>

      <View style={s.middleSection}>
        <Text style={s.title}>Financial Statements</Text>
        <Text style={s.period}>As at {formatPeriod(periodEnd)}</Text>
      </View>

      <View style={s.currencySection}>
        <Text style={s.currencyLabel}>Reporting Currency</Text>
        <Text style={s.currencyValue}>{currency}</Text>
      </View>

      <View style={s.footer}>
        <Text style={s.footerText}>
          Generated on {new Date().toLocaleDateString("en-US", { day: "numeric", month: "long", year: "numeric" })}
        </Text>
        <Text style={[s.footerText, { marginTop: 2 }]}>
          Prepared in accordance with IFRS / IAS 1
        </Text>
      </View>
    </View>
  </Page>
);
