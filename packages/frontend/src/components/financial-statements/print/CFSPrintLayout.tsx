// Cash Flow Statement Print Layout for PDF Export
import React from "react";
import { formatCurrency } from "../../../utils/currencyUtils";

interface CFSLineItem {
  lineItemCode: string;
  lineItemName: string;
  currentAmount: number;
  comparativeAmount?: number;
  variance?: number;
  isSubtotal?: boolean;
  isHeader?: boolean;
  indent?: number;
}

interface CFSSection {
  sectionName: string;
  lineItems: CFSLineItem[];
  sectionTotal: number;
  comparativeSectionTotal?: number;
}

interface CashReconciliation {
  netChangeInCash: number;
  beginningCashBalance: number;
  fxEffectsOnCash: number;
  endingCashBalance: number;
  calculatedEndingCash: number;
  variance: number;
  isReconciled: boolean;
  comparativeNetChangeInCash?: number;
  comparativeBeginningCash?: number;
  comparativeFxEffectsOnCash?: number;
  comparativeEndingCash?: number;
}

interface CFSPrintLayoutProps {
  report: {
    periodEnd: string;
    comparativePeriodEnd?: string;
    consolidationCurrency: string;
    operatingActivities: CFSSection;
    investingActivities: CFSSection;
    financingActivities: CFSSection;
    reconciliation: CashReconciliation;
  };
  entityName: string;
  currency: string;
}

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

export const CFSPrintLayout: React.FC<CFSPrintLayoutProps> = ({
  report,
  entityName,
  currency,
}) => {
  if (!report) return null;

  const hasComparative = !!report.comparativePeriodEnd;
  const rec = report.reconciliation;

  const renderSection = (section: CFSSection) => (
    <>
      <tr className="avoid-break">
        <td colSpan={hasComparative ? 4 : 2} className="pt-4 pb-1 text-sm font-bold text-gray-700 border-b border-gray-200">
          {section.sectionName}
        </td>
      </tr>
      {section.lineItems.map((item, idx) => (
        <tr key={idx} className={`avoid-break ${item.isSubtotal ? "border-t border-gray-200" : ""}`}>
          <td className={`py-1 text-sm ${item.indent ? `pl-${4 + item.indent * 4}` : "pl-4"} ${item.isSubtotal ? "font-semibold" : ""} ${item.isHeader ? "font-semibold text-gray-600" : ""}`}>
            {item.lineItemName}
          </td>
          <td className={`py-1 text-right text-sm font-mono ${item.isSubtotal ? "font-semibold" : ""}`}>
            {fmt(item.currentAmount, currency)}
          </td>
          {hasComparative && (
            <>
              <td className={`py-1 text-right text-sm font-mono ${item.isSubtotal ? "font-semibold" : ""}`}>
                {fmt(item.comparativeAmount, currency)}
              </td>
              <td className={`py-1 text-right text-sm font-mono ${item.isSubtotal ? "font-semibold" : ""}`}>
                {fmt(item.variance, currency)}
              </td>
            </>
          )}
        </tr>
      ))}
      <tr className="avoid-break border-t border-gray-300">
        <td className="py-1 pl-4 text-sm font-semibold">Net Cash from {section.sectionName}</td>
        <td className="py-1 text-right text-sm font-mono font-semibold">{fmt(section.sectionTotal, currency)}</td>
        {hasComparative && (
          <>
            <td className="py-1 text-right text-sm font-mono font-semibold">{fmt(section.comparativeSectionTotal, currency)}</td>
            <td className="py-1 text-right text-sm font-mono font-semibold">
              {fmt((section.sectionTotal || 0) - (section.comparativeSectionTotal || 0), currency)}
            </td>
          </>
        )}
      </tr>
    </>
  );

  return (
    <div>
      {/* Statement Header */}
      <div className="text-center mb-6">
        <h1 className="text-xl font-bold text-gray-900">{entityName}</h1>
        <h2 className="text-lg font-semibold text-gray-700 mt-1">Statement of Cash Flows</h2>
        <p className="text-sm text-gray-500">For the period ending {formatPeriod(report.periodEnd)}</p>
        <p className="text-xs text-gray-400">Currency: {currency}</p>
      </div>

      <table className="w-full border-collapse">
        <thead>
          <tr className="border-b-2 border-gray-800">
            <th className="py-2 text-left text-sm font-bold" style={{ width: "50%" }}>Line Item</th>
            <th className="py-2 text-right text-sm font-bold" style={{ width: hasComparative ? "16%" : "50%" }}>
              {formatPeriod(report.periodEnd)}
            </th>
            {hasComparative && (
              <>
                <th className="py-2 text-right text-sm font-bold" style={{ width: "16%" }}>
                  {formatPeriod(report.comparativePeriodEnd!)}
                </th>
                <th className="py-2 text-right text-sm font-bold" style={{ width: "18%" }}>Variance</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {renderSection(report.operatingActivities)}
          {renderSection(report.investingActivities)}
          {renderSection(report.financingActivities)}
        </tbody>
      </table>

      {/* Cash Reconciliation */}
      <div className="mt-6 border-t-2 border-gray-800 pt-3">
        <h3 className="text-sm font-bold text-gray-700 mb-2">Cash Reconciliation</h3>
        <table className="w-full border-collapse">
          <tbody>
            <tr className="avoid-break">
              <td className="py-1 text-sm" style={{ width: "50%" }}>Net Change in Cash</td>
              <td className="py-1 text-right text-sm font-mono font-semibold" style={{ width: hasComparative ? "16%" : "50%" }}>
                {fmt(rec.netChangeInCash, currency)}
              </td>
              {hasComparative && (
                <>
                  <td className="py-1 text-right text-sm font-mono font-semibold" style={{ width: "16%" }}>
                    {fmt(rec.comparativeNetChangeInCash, currency)}
                  </td>
                  <td style={{ width: "18%" }}></td>
                </>
              )}
            </tr>
            <tr className="avoid-break">
              <td className="py-1 text-sm">Beginning Cash Balance</td>
              <td className="py-1 text-right text-sm font-mono">{fmt(rec.beginningCashBalance, currency)}</td>
              {hasComparative && (
                <>
                  <td className="py-1 text-right text-sm font-mono">{fmt(rec.comparativeBeginningCash, currency)}</td>
                  <td></td>
                </>
              )}
            </tr>
            <tr className="avoid-break">
              <td className="py-1 text-sm">FX Effects on Cash</td>
              <td className="py-1 text-right text-sm font-mono">{fmt(rec.fxEffectsOnCash, currency)}</td>
              {hasComparative && (
                <>
                  <td className="py-1 text-right text-sm font-mono">{fmt(rec.comparativeFxEffectsOnCash, currency)}</td>
                  <td></td>
                </>
              )}
            </tr>
            <tr className="avoid-break border-t-2 border-gray-800">
              <td className="py-1 text-sm font-bold">Ending Cash Balance</td>
              <td className="py-1 text-right text-sm font-mono font-bold">{fmt(rec.endingCashBalance, currency)}</td>
              {hasComparative && (
                <>
                  <td className="py-1 text-right text-sm font-mono font-bold">{fmt(rec.comparativeEndingCash, currency)}</td>
                  <td></td>
                </>
              )}
            </tr>
          </tbody>
        </table>

        <div className={`mt-3 p-2 rounded text-xs ${rec.isReconciled ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800"}`}>
          {rec.isReconciled
            ? "Cash Reconciliation: Balanced"
            : `Cash Reconciliation: Variance of ${fmt(rec.variance, currency)}`}
        </div>
      </div>
    </div>
  );
};
