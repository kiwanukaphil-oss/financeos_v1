// P&L PDF Document
import React from "react";
import { Page, View } from "@react-pdf/renderer";
import { commonStyles } from "./styles";
import { fmt, formatPeriod } from "./formatters";
import {
  StatementHeader,
  TableHeaderRow,
  TableRow,
  SectionTitleRow,
  financialCells,
} from "./primitives";

const expenseFunctionNames: Record<string, string> = {
  COGS: "Cost of Goods Sold (COGS)",
  RD: "Research & Development (R&D)",
  SM: "Sales & Marketing (S&M)",
  GA: "General & Administrative (G&A)",
  DEPR: "Depreciation & Amortization",
  INT: "Interest Expense",
  SBC: "Stock-Based Compensation",
  IMPAIR: "Impairment Charges",
  DISPOSAL: "Loss/Gain on Disposal of Assets",
  TAX: "Income Tax Expense",
  OTHER: "Other Expenses",
};

interface PDFPLDocumentProps {
  report: any;
  entityName: string;
  currency: string;
  periodEnd: string;
  comparativePeriod?: string;
}

export const PDFPLDocument: React.FC<PDFPLDocumentProps> = ({
  report,
  entityName,
  currency,
  periodEnd,
}) => {
  if (!report) return null;

  const hasComparative = !!report.comparativePeriodEnd;

  const columns: { label: string; flex: number; align: "left" | "right" }[] = [
    { label: "Line Item", flex: 50, align: "left" },
    { label: formatPeriod(periodEnd), flex: 16, align: "right" },
  ];
  if (hasComparative) {
    columns.push({ label: formatPeriod(report.comparativePeriodEnd), flex: 16, align: "right" });
    columns.push({ label: "Variance", flex: 18, align: "right" });
  }

  const renderLineItems = (items: any[], isExpense = false) =>
    items.map((item: any, idx: number) => (
      <TableRow
        key={idx}
        cells={financialCells(
          isExpense ? (expenseFunctionNames[item.dimensionValue] || item.dimensionValue) : item.dimensionValue,
          fmt(item.currentAmount, currency),
          hasComparative ? fmt(item.comparativeAmount, currency) : undefined,
          hasComparative ? fmt(item.variance, currency) : undefined,
          { indent: 2 }
        )}
      />
    ));

  const renderSummaryRow = (label: string, data: any, isBold = false) => {
    if (!data) return null;
    return (
      <TableRow
        cells={financialCells(
          label,
          fmt(data.currentAmount ?? data.current, currency),
          hasComparative ? fmt(data.comparativeAmount ?? data.comparative, currency) : undefined,
          hasComparative ? fmt(data.variance, currency) : undefined,
          { bold: true }
        )}
        borderTop
        borderTopWidth={isBold ? 2 : 1}
      />
    );
  };

  return (
    <Page size="A4" style={commonStyles.page}>
      <StatementHeader
        entityName={entityName}
        title="Statement of Profit or Loss"
        periodLabel={`For the period ending ${formatPeriod(periodEnd)}`}
        currency={currency}
      />

      <TableHeaderRow columns={columns} />

      {/* Revenue */}
      <SectionTitleRow title="REVENUE" />
      {renderLineItems(report.revenue?.lineItems || [])}
      {report.revenue?.unclassified && Math.abs(report.revenue.unclassified.currentAmount) > 0.01 && (
        <TableRow
          cells={financialCells(
            "Unclassified Revenue",
            fmt(report.revenue.unclassified.currentAmount, currency),
            hasComparative ? fmt(report.revenue.unclassified.comparativeAmount, currency) : undefined,
            hasComparative ? fmt(report.revenue.unclassified.variance, currency) : undefined,
            { indent: 2, italic: true, color: "#6B7280" }
          )}
        />
      )}
      <TableRow
        cells={financialCells(
          "Total Revenue",
          fmt(report.revenue?.sectionTotal, currency),
          hasComparative ? fmt(report.revenue?.comparativeSectionTotal, currency) : undefined,
          hasComparative
            ? fmt((report.revenue?.sectionTotal || 0) - (report.revenue?.comparativeSectionTotal || 0), currency)
            : undefined,
          { bold: true }
        )}
        borderTop
        borderTopWidth={1}
      />

      {/* Cost of Revenue */}
      {report.costOfRevenue?.lineItems?.length > 0 && (
        <View>
          <SectionTitleRow title="COST OF REVENUE" />
          {renderLineItems(report.costOfRevenue.lineItems, true)}
        </View>
      )}

      {/* Gross Profit */}
      {renderSummaryRow("GROSS PROFIT", report.grossProfit)}

      {/* Operating Expenses */}
      <SectionTitleRow title="OPERATING EXPENSES" />
      {renderLineItems(report.operatingExpenses?.lineItems || [], true)}
      {report.operatingExpenses?.unclassified && Math.abs(report.operatingExpenses.unclassified.currentAmount) > 0.01 && (
        <TableRow
          cells={financialCells(
            "Unclassified OpEx",
            fmt(report.operatingExpenses.unclassified.currentAmount, currency),
            hasComparative ? fmt(report.operatingExpenses.unclassified.comparativeAmount, currency) : undefined,
            hasComparative ? fmt(report.operatingExpenses.unclassified.variance, currency) : undefined,
            { indent: 2, italic: true, color: "#6B7280" }
          )}
        />
      )}

      {/* EBIT */}
      {renderSummaryRow("EBIT (Operating Income)", report.ebit)}

      {/* Non-Operating Items */}
      {report.nonOperatingItems?.lineItems?.length > 0 && (
        <View>
          <SectionTitleRow title="NON-OPERATING ITEMS" />
          {renderLineItems(report.nonOperatingItems.lineItems, true)}
        </View>
      )}

      {/* EBT */}
      {renderSummaryRow("Earnings Before Tax (EBT)", report.ebt)}

      {/* Income Tax */}
      {report.incomeTax && (
        <TableRow
          cells={financialCells(
            "Income Tax Expense",
            fmt(report.incomeTax.currentAmount, currency),
            hasComparative ? fmt(report.incomeTax.comparativeAmount, currency) : undefined,
            hasComparative ? fmt(report.incomeTax.variance, currency) : undefined
          )}
        />
      )}

      {/* Net Income */}
      {renderSummaryRow("NET INCOME", report.netIncome, true)}
    </Page>
  );
};
