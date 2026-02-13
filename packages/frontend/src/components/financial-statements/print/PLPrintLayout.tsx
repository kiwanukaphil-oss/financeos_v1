// P&L Print Layout for PDF Export
import React from "react";
import { formatCurrency } from "../../../utils/currencyUtils";

interface PLNoteAccountDetail {
  accountCode: string;
  accountName: string;
  currentBalance: number;
  comparativeBalance?: number;
  variance?: number;
}

interface SubCategoryBreakdown {
  subCategory: string;
  subCategoryLabel: string;
  accounts: PLNoteAccountDetail[];
  currentTotal: number;
  comparativeTotal?: number;
  variance?: number;
  isCollapsible: boolean;
}

interface PLNoteSection {
  noteNumber: number;
  title: string;
  sectionType: "Revenue" | "COGS" | "Operating Expenses" | "Non-Operating" | "Tax";
  narrative: string;
  accounts: PLNoteAccountDetail[];
  subCategoryBreakdown?: SubCategoryBreakdown[];
  currentTotal: number;
  comparativeTotal?: number;
  variance?: number;
}

interface NotesToPLReport {
  reportTitle: string;
  periodDescription: string;
  currency: string;
  consolidationGroupName?: string;
  companyName?: string;
  notes: PLNoteSection[];
  companySummary: any;
  generatedAt: string;
}

interface PLPrintLayoutProps {
  report: any;
  entityName: string;
  currency: string;
  periodEnd: string;
  comparativePeriod?: string;
  notesReport?: NotesToPLReport | null;
  includeNotes?: boolean;
  notesOnly?: boolean;
}

const expenseFunctionNames: Record<string, string> = {
  COGS: "Cost of Goods Sold (COGS)",
  RD: "Research & Development (R&D)",
  SM: "Sales & Marketing (S&M)",
  GA: "General & Administrative (G&A)",
  DEPR: "Depreciation & Amortization",
  INT: "Interest Expense",
  TAX: "Income Tax Expense",
  OTHER: "Other Expenses",
};

const formatPeriod = (period: string): string => {
  if (/^\d{4}-\d{2}$/.test(period)) {
    const [year, month] = period.split("-");
    const date = new Date(parseInt(year), parseInt(month) - 1);
    return date.toLocaleDateString("en-US", { month: "short", year: "numeric" });
  }
  if (/^\d{4}-Q[1-4]$/.test(period)) return period.replace("-", " ");
  if (/^\d{4}$/.test(period)) return `Year ${period}`;
  if (/^\d{4}-\d{2}:\d{4}-\d{2}$/.test(period)) {
    const [start, end] = period.split(":");
    return `${formatPeriod(start)} to ${formatPeriod(end)}`;
  }
  return period;
};

const fmt = (amount: number | undefined, curr: string): string => {
  if (amount === undefined || amount === null) return "-";
  return formatCurrency(amount, curr, { decimals: 0 });
};

export const PLPrintLayout: React.FC<PLPrintLayoutProps> = ({
  report,
  entityName,
  currency,
  periodEnd,
  comparativePeriod,
  notesReport,
  includeNotes = true,
  notesOnly = false,
}) => {
  if (!report && !notesOnly) return null;

  const hasComparative = !notesOnly && !!report?.comparativePeriodEnd;

  const renderLineItems = (items: any[], isExpense: boolean = false) =>
    items.map((item: any, idx: number) => (
      <tr key={idx} className="avoid-break">
        <td className="py-1 pl-6 text-sm">
          {isExpense ? (expenseFunctionNames[item.dimensionValue] || item.dimensionValue) : item.dimensionValue}
        </td>
        <td className="py-1 text-right text-sm font-mono">{fmt(item.currentAmount, currency)}</td>
        {hasComparative && (
          <>
            <td className="py-1 text-right text-sm font-mono">{fmt(item.comparativeAmount, currency)}</td>
            <td className="py-1 text-right text-sm font-mono">{fmt(item.variance, currency)}</td>
          </>
        )}
      </tr>
    ));

  const renderSummaryRow = (label: string, data: any, isBold: boolean = false) => (
    <tr className={`avoid-break ${isBold ? "border-t-2 border-gray-800" : "border-t border-gray-300"}`}>
      <td className={`py-1 text-sm ${isBold ? "font-bold" : "font-semibold"}`}>{label}</td>
      <td className={`py-1 text-right text-sm font-mono ${isBold ? "font-bold" : "font-semibold"}`}>
        {fmt(data?.currentAmount ?? data?.current, currency)}
      </td>
      {hasComparative && (
        <>
          <td className={`py-1 text-right text-sm font-mono ${isBold ? "font-bold" : "font-semibold"}`}>
            {fmt(data?.comparativeAmount ?? data?.comparative, currency)}
          </td>
          <td className={`py-1 text-right text-sm font-mono ${isBold ? "font-bold" : "font-semibold"}`}>
            {fmt(data?.variance, currency)}
          </td>
        </>
      )}
    </tr>
  );

  return (
    <div>
      {/* Statement Body - hidden in notesOnly mode */}
      {!notesOnly && report && (
        <>
          {/* Statement Header */}
          <div className="text-center mb-6">
            <h1 className="text-xl font-bold text-gray-900">{entityName}</h1>
            <h2 className="text-lg font-semibold text-gray-700 mt-1">Statement of Profit or Loss</h2>
            <p className="text-sm text-gray-500">For the period ending {formatPeriod(periodEnd)}</p>
            <p className="text-xs text-gray-400">Currency: {currency}</p>
          </div>

          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b-2 border-gray-800">
                <th className="py-2 text-left text-sm font-bold" style={{ width: "50%" }}>Line Item</th>
                <th className="py-2 text-right text-sm font-bold" style={{ width: hasComparative ? "16%" : "50%" }}>
                  {formatPeriod(periodEnd)}
                </th>
                {hasComparative && (
                  <>
                    <th className="py-2 text-right text-sm font-bold" style={{ width: "16%" }}>
                      {formatPeriod(report.comparativePeriodEnd)}
                    </th>
                    <th className="py-2 text-right text-sm font-bold" style={{ width: "18%" }}>Variance</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {/* Revenue */}
              <tr className="avoid-break">
                <td colSpan={hasComparative ? 4 : 2} className="pt-4 pb-1 text-sm font-bold text-gray-700 border-b border-gray-200">
                  REVENUE
                </td>
              </tr>
              {renderLineItems(report.revenue?.lineItems || [])}
              {report.revenue?.unclassified && Math.abs(report.revenue.unclassified.currentAmount) > 0.01 && (
                <tr className="avoid-break">
                  <td className="py-1 pl-6 text-sm italic text-gray-500">Unclassified Revenue</td>
                  <td className="py-1 text-right text-sm font-mono text-gray-500">{fmt(report.revenue.unclassified.currentAmount, currency)}</td>
                  {hasComparative && (
                    <>
                      <td className="py-1 text-right text-sm font-mono text-gray-500">{fmt(report.revenue.unclassified.comparativeAmount, currency)}</td>
                      <td className="py-1 text-right text-sm font-mono text-gray-500">{fmt(report.revenue.unclassified.variance, currency)}</td>
                    </>
                  )}
                </tr>
              )}
              <tr className="avoid-break border-t border-gray-300">
                <td className="py-1 text-sm font-semibold">Total Revenue</td>
                <td className="py-1 text-right text-sm font-mono font-semibold">{fmt(report.revenue?.sectionTotal, currency)}</td>
                {hasComparative && (
                  <>
                    <td className="py-1 text-right text-sm font-mono font-semibold">{fmt(report.revenue?.comparativeSectionTotal, currency)}</td>
                    <td className="py-1 text-right text-sm font-mono font-semibold">
                      {fmt((report.revenue?.sectionTotal || 0) - (report.revenue?.comparativeSectionTotal || 0), currency)}
                    </td>
                  </>
                )}
              </tr>

              {/* Cost of Revenue */}
              {report.costOfRevenue?.lineItems?.length > 0 && (
                <>
                  <tr className="avoid-break">
                    <td colSpan={hasComparative ? 4 : 2} className="pt-4 pb-1 text-sm font-bold text-gray-700 border-b border-gray-200">
                      COST OF REVENUE
                    </td>
                  </tr>
                  {renderLineItems(report.costOfRevenue.lineItems, true)}
                </>
              )}

              {/* Gross Profit */}
              {report.grossProfit && renderSummaryRow("GROSS PROFIT", report.grossProfit)}

              {/* Operating Expenses */}
              <tr className="avoid-break">
                <td colSpan={hasComparative ? 4 : 2} className="pt-4 pb-1 text-sm font-bold text-gray-700 border-b border-gray-200">
                  OPERATING EXPENSES
                </td>
              </tr>
              {renderLineItems(report.operatingExpenses?.lineItems || [], true)}
              {report.operatingExpenses?.unclassified && Math.abs(report.operatingExpenses.unclassified.currentAmount) > 0.01 && (
                <tr className="avoid-break">
                  <td className="py-1 pl-6 text-sm italic text-gray-500">Unclassified OpEx</td>
                  <td className="py-1 text-right text-sm font-mono text-gray-500">{fmt(report.operatingExpenses.unclassified.currentAmount, currency)}</td>
                  {hasComparative && (
                    <>
                      <td className="py-1 text-right text-sm font-mono text-gray-500">{fmt(report.operatingExpenses.unclassified.comparativeAmount, currency)}</td>
                      <td className="py-1 text-right text-sm font-mono text-gray-500">{fmt(report.operatingExpenses.unclassified.variance, currency)}</td>
                    </>
                  )}
                </tr>
              )}

              {/* EBIT */}
              {report.ebit && renderSummaryRow("EBIT (Operating Income)", report.ebit)}

              {/* Non-Operating Items */}
              {report.nonOperatingItems?.lineItems?.length > 0 && (
                <>
                  <tr className="avoid-break">
                    <td colSpan={hasComparative ? 4 : 2} className="pt-4 pb-1 text-sm font-bold text-gray-700 border-b border-gray-200">
                      NON-OPERATING ITEMS
                    </td>
                  </tr>
                  {renderLineItems(report.nonOperatingItems.lineItems, true)}
                </>
              )}

              {/* EBT */}
              {report.ebt && renderSummaryRow("Earnings Before Tax (EBT)", report.ebt)}

              {/* Income Tax */}
              {report.incomeTax && (
                <tr className="avoid-break">
                  <td className="py-1 text-sm">Income Tax Expense</td>
                  <td className="py-1 text-right text-sm font-mono">{fmt(report.incomeTax.currentAmount, currency)}</td>
                  {hasComparative && (
                    <>
                      <td className="py-1 text-right text-sm font-mono">{fmt(report.incomeTax.comparativeAmount, currency)}</td>
                      <td className="py-1 text-right text-sm font-mono">{fmt(report.incomeTax.variance, currency)}</td>
                    </>
                  )}
                </tr>
              )}

              {/* Net Income */}
              {renderSummaryRow("NET INCOME", report.netIncome, true)}
            </tbody>
          </table>
        </>
      )}

      {/* Notes to P&L */}
      {(includeNotes || notesOnly) && notesReport && notesReport.notes.length > 0 && (
        <div className="page-break-before">
          <div className="text-center mb-6">
            <h1 className="text-xl font-bold text-gray-900">{entityName}</h1>
            <h2 className="text-lg font-semibold text-gray-700 mt-1">Notes to the Statement of Profit or Loss</h2>
            <p className="text-sm text-gray-500">{notesReport.periodDescription}</p>
            <p className="text-xs text-gray-400">Currency: {notesReport.currency}</p>
          </div>

          {(["Revenue", "COGS", "Operating Expenses", "Non-Operating", "Tax"] as const).map((sectionType) => {
            const sectionNotes = notesReport.notes.filter((n) => n.sectionType === sectionType);
            if (sectionNotes.length === 0) return null;

            return (
              <div key={sectionType} className="mb-6">
                <h3 className="text-base font-bold text-gray-800 border-b-2 border-gray-300 pb-1 mb-3">
                  {sectionType}
                </h3>

                {sectionNotes.map((note) => (
                  <div key={note.noteNumber} className="mb-4 avoid-break">
                    <h4 className="text-sm font-semibold text-gray-700 mb-1">
                      Note {note.noteNumber}: {note.title}
                    </h4>
                    <p className="text-xs text-gray-500 italic mb-2">{note.narrative}</p>

                    {note.subCategoryBreakdown && note.subCategoryBreakdown.length > 0 ? (
                      // Sub-category breakdown
                      <div className="space-y-3">
                        {note.subCategoryBreakdown.map((subCat) => (
                          <div key={subCat.subCategory}>
                            <p className="text-xs font-semibold text-gray-600 mb-1 pl-2">{subCat.subCategoryLabel}</p>
                            <table className="w-full border-collapse text-xs mb-1">
                              <thead>
                                <tr className="bg-gray-50 border-b">
                                  <th className="py-1 px-2 text-left font-semibold">Account Code</th>
                                  <th className="py-1 px-2 text-left font-semibold">Account Name</th>
                                  <th className="py-1 px-2 text-right font-semibold">Current</th>
                                  {notesReport.notes[0]?.comparativeTotal !== undefined && (
                                    <>
                                      <th className="py-1 px-2 text-right font-semibold">Comparative</th>
                                      <th className="py-1 px-2 text-right font-semibold">Variance</th>
                                    </>
                                  )}
                                </tr>
                              </thead>
                              <tbody>
                                {subCat.accounts.map((acc, i) => (
                                  <tr key={i} className="border-b border-gray-100 avoid-break">
                                    <td className="py-1 px-2 font-mono">{acc.accountCode}</td>
                                    <td className="py-1 px-2">{acc.accountName}</td>
                                    <td className="py-1 px-2 text-right font-mono">{fmt(acc.currentBalance, currency)}</td>
                                    {notesReport.notes[0]?.comparativeTotal !== undefined && (
                                      <>
                                        <td className="py-1 px-2 text-right font-mono">{fmt(acc.comparativeBalance, currency)}</td>
                                        <td className="py-1 px-2 text-right font-mono">{fmt(acc.variance, currency)}</td>
                                      </>
                                    )}
                                  </tr>
                                ))}
                                <tr className="border-t border-gray-300 font-semibold avoid-break">
                                  <td className="py-1 px-2" colSpan={2}>Subtotal: {subCat.subCategoryLabel}</td>
                                  <td className="py-1 px-2 text-right font-mono">{fmt(subCat.currentTotal, currency)}</td>
                                  {notesReport.notes[0]?.comparativeTotal !== undefined && (
                                    <>
                                      <td className="py-1 px-2 text-right font-mono">{fmt(subCat.comparativeTotal, currency)}</td>
                                      <td className="py-1 px-2 text-right font-mono">{fmt(subCat.variance, currency)}</td>
                                    </>
                                  )}
                                </tr>
                              </tbody>
                            </table>
                          </div>
                        ))}
                        <div className="border-t-2 border-gray-800 pt-1 flex justify-between text-xs font-bold px-2">
                          <span>Total: {note.title}</span>
                          <span className="font-mono">{fmt(note.currentTotal, currency)}</span>
                        </div>
                      </div>
                    ) : (
                      // Flat accounts
                      <table className="w-full border-collapse text-xs mb-2">
                        <thead>
                          <tr className="bg-gray-50 border-b">
                            <th className="py-1 px-2 text-left font-semibold">Account Code</th>
                            <th className="py-1 px-2 text-left font-semibold">Account Name</th>
                            <th className="py-1 px-2 text-right font-semibold">Current</th>
                            {note.comparativeTotal !== undefined && (
                              <>
                                <th className="py-1 px-2 text-right font-semibold">Comparative</th>
                                <th className="py-1 px-2 text-right font-semibold">Variance</th>
                              </>
                            )}
                          </tr>
                        </thead>
                        <tbody>
                          {note.accounts.map((acc, i) => (
                            <tr key={i} className="border-b border-gray-100 avoid-break">
                              <td className="py-1 px-2 font-mono">{acc.accountCode}</td>
                              <td className="py-1 px-2">{acc.accountName}</td>
                              <td className="py-1 px-2 text-right font-mono">{fmt(acc.currentBalance, currency)}</td>
                              {note.comparativeTotal !== undefined && (
                                <>
                                  <td className="py-1 px-2 text-right font-mono">{fmt(acc.comparativeBalance, currency)}</td>
                                  <td className="py-1 px-2 text-right font-mono">{fmt(acc.variance, currency)}</td>
                                </>
                              )}
                            </tr>
                          ))}
                          <tr className="border-t border-gray-300 font-semibold avoid-break">
                            <td className="py-1 px-2" colSpan={2}>Total</td>
                            <td className="py-1 px-2 text-right font-mono">{fmt(note.currentTotal, currency)}</td>
                            {note.comparativeTotal !== undefined && (
                              <>
                                <td className="py-1 px-2 text-right font-mono">{fmt(note.comparativeTotal, currency)}</td>
                                <td className="py-1 px-2 text-right font-mono">{fmt(note.variance, currency)}</td>
                              </>
                            )}
                          </tr>
                        </tbody>
                      </table>
                    )}
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
