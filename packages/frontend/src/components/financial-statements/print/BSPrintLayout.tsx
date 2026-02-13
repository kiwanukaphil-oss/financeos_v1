// Balance Sheet Print Layout for PDF Export
import React from "react";
import { formatCurrency } from "../../../utils/currencyUtils";

interface NoteAccountDetail {
  accountCode: string;
  accountName: string;
  currentBalance: number;
  comparativeBalance?: number;
  variance?: number;
}

interface PPESubCategory {
  name: string;
  costOpening: number;
  costAdditions: number;
  costClosing: number;
  depOpening: number;
  depCharge: number;
  depClosing: number;
  nbvCurrent: number;
  nbvComparative: number;
}

interface PPEMovementSchedule {
  subCategories: PPESubCategory[];
  totalCostOpening: number;
  totalCostAdditions: number;
  totalCostClosing: number;
  totalDepOpening: number;
  totalDepCharge: number;
  totalDepClosing: number;
  totalNbvCurrent: number;
  totalNbvComparative: number;
  depreciationNarrative: string;
}

interface NoteSection {
  noteNumber: number;
  title: string;
  sectionType: "Assets" | "Liabilities" | "Equity";
  subsection?: "Current" | "Non-Current";
  narrative: string;
  accounts: NoteAccountDetail[];
  currentTotal: number;
  comparativeTotal?: number;
  variance?: number;
  noteType?: "standard" | "movement-schedule";
  movementSchedule?: PPEMovementSchedule;
}

interface NotesToFinancialsReport {
  reportTitle: string;
  asAtDate: string;
  comparativeDate?: string;
  currency: string;
  consolidationGroupName?: string;
  companyName?: string;
  notes: NoteSection[];
  generatedAt: string;
}

interface BSPrintLayoutProps {
  dimensionalBS: any;
  entityName: string;
  currency: string;
  periodEnd: string;
  comparativePeriodEnd?: string;
  notesReport?: NotesToFinancialsReport | null;
  includeNotes?: boolean;
  notesOnly?: boolean;
}

const formatPeriod = (period: string): string => {
  const [year, month] = period.split("-");
  const date = new Date(parseInt(year), parseInt(month) - 1);
  return date.toLocaleDateString("en-US", { month: "long", year: "numeric" });
};

const fmt = (amount: number | undefined, curr: string): string => {
  if (amount === undefined || amount === null) return "-";
  return formatCurrency(amount, curr, { decimals: 0 });
};

export const BSPrintLayout: React.FC<BSPrintLayoutProps> = ({
  dimensionalBS,
  entityName,
  currency,
  periodEnd,
  comparativePeriodEnd,
  notesReport,
  includeNotes = true,
  notesOnly = false,
}) => {
  if (!dimensionalBS && !notesOnly) return null;

  const hasComparative = !notesOnly && !!dimensionalBS?.comparativePeriodEnd;
  const sections = dimensionalBS?.sections;
  const totals = dimensionalBS?.totals;

  const renderLineItems = (items: any[]) =>
    items.map((item: any, idx: number) => (
      <tr key={idx} className="avoid-break">
        <td className="py-1 pl-6 text-sm">{item.categoryValue}</td>
        <td className="py-1 text-right text-sm font-mono">{fmt(item.currentAmount, currency)}</td>
        {hasComparative && (
          <>
            <td className="py-1 text-right text-sm font-mono">{fmt(item.comparativeAmount, currency)}</td>
            <td className="py-1 text-right text-sm font-mono">{fmt(item.variance, currency)}</td>
          </>
        )}
      </tr>
    ));

  const renderSection = (title: string, section: any, sectionTotalLabel: string) => {
    if (!section?.lineItems?.length && section?.unclassified?.currentAmount === 0) return null;
    return (
      <>
        <tr className="avoid-break">
          <td colSpan={hasComparative ? 4 : 2} className="pt-3 pb-1 text-sm font-semibold text-gray-700 border-b border-gray-200">
            {title}
          </td>
        </tr>
        {renderLineItems(section.lineItems || [])}
        {section.unclassified?.currentAmount !== 0 && (
          <tr className="avoid-break">
            <td className="py-1 pl-6 text-sm italic text-gray-500">Unclassified</td>
            <td className="py-1 text-right text-sm font-mono text-gray-500">{fmt(section.unclassified?.currentAmount, currency)}</td>
            {hasComparative && (
              <>
                <td className="py-1 text-right text-sm font-mono text-gray-500">{fmt(section.unclassified?.comparativeAmount, currency)}</td>
                <td className="py-1 text-right text-sm font-mono text-gray-500">{fmt(section.unclassified?.variance, currency)}</td>
              </>
            )}
          </tr>
        )}
        <tr className="avoid-break border-t border-gray-300">
          <td className="py-1 pl-4 text-sm font-semibold">{sectionTotalLabel}</td>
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
  };

  return (
    <div>
      {/* Statement Body - hidden in notesOnly mode */}
      {!notesOnly && dimensionalBS && (
        <>
          {/* Statement Header */}
          <div className="text-center mb-6">
            <h1 className="text-xl font-bold text-gray-900">{entityName}</h1>
            <h2 className="text-lg font-semibold text-gray-700 mt-1">Statement of Financial Position</h2>
            <p className="text-sm text-gray-500">As at {formatPeriod(periodEnd)}</p>
            <p className="text-xs text-gray-400">Currency: {currency}</p>
          </div>

          {/* Assets Section */}
          <table className="w-full border-collapse mb-1">
            <thead>
              <tr className="border-b-2 border-gray-800">
                <th className="py-2 text-left text-sm font-bold" style={{ width: "50%" }}>ASSETS</th>
                <th className="py-2 text-right text-sm font-bold" style={{ width: hasComparative ? "16%" : "50%" }}>
                  {formatPeriod(periodEnd)}
                </th>
                {hasComparative && (
                  <>
                    <th className="py-2 text-right text-sm font-bold" style={{ width: "16%" }}>
                      {formatPeriod(dimensionalBS.comparativePeriodEnd)}
                    </th>
                    <th className="py-2 text-right text-sm font-bold" style={{ width: "18%" }}>Variance</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {renderSection("Current Assets", sections.currentAssets, "Total Current Assets")}
              {renderSection("Non-Current Assets", sections.nonCurrentAssets, "Total Non-Current Assets")}
              <tr className="border-t-2 border-gray-800 avoid-break">
                <td className="py-2 text-sm font-bold">TOTAL ASSETS</td>
                <td className="py-2 text-right text-sm font-mono font-bold">{fmt(totals.totalAssets?.current, currency)}</td>
                {hasComparative && (
                  <>
                    <td className="py-2 text-right text-sm font-mono font-bold">{fmt(totals.totalAssets?.comparative, currency)}</td>
                    <td className="py-2 text-right text-sm font-mono font-bold">
                      {fmt((totals.totalAssets?.current || 0) - (totals.totalAssets?.comparative || 0), currency)}
                    </td>
                  </>
                )}
              </tr>
            </tbody>
          </table>

          {/* Liabilities & Equity Section */}
          <table className="w-full border-collapse mt-6">
            <thead>
              <tr className="border-b-2 border-gray-800">
                <th className="py-2 text-left text-sm font-bold" style={{ width: "50%" }}>LIABILITIES & EQUITY</th>
                <th className="py-2 text-right text-sm font-bold" style={{ width: hasComparative ? "16%" : "50%" }}>
                  {formatPeriod(periodEnd)}
                </th>
                {hasComparative && (
                  <>
                    <th className="py-2 text-right text-sm font-bold" style={{ width: "16%" }}>
                      {formatPeriod(dimensionalBS.comparativePeriodEnd)}
                    </th>
                    <th className="py-2 text-right text-sm font-bold" style={{ width: "18%" }}>Variance</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {renderSection("Current Liabilities", sections.currentLiabilities, "Total Current Liabilities")}
              {renderSection("Non-Current Liabilities", sections.nonCurrentLiabilities, "Total Non-Current Liabilities")}
              <tr className="border-t border-gray-300 avoid-break">
                <td className="py-1 text-sm font-semibold">Total Liabilities</td>
                <td className="py-1 text-right text-sm font-mono font-semibold">{fmt(totals.totalLiabilities?.current, currency)}</td>
                {hasComparative && (
                  <>
                    <td className="py-1 text-right text-sm font-mono font-semibold">{fmt(totals.totalLiabilities?.comparative, currency)}</td>
                    <td className="py-1 text-right text-sm font-mono font-semibold">
                      {fmt((totals.totalLiabilities?.current || 0) - (totals.totalLiabilities?.comparative || 0), currency)}
                    </td>
                  </>
                )}
              </tr>
              {renderSection("Equity", sections.equity, "Total Equity")}
              <tr className="border-t-2 border-gray-800 avoid-break">
                <td className="py-2 text-sm font-bold">TOTAL LIABILITIES & EQUITY</td>
                <td className="py-2 text-right text-sm font-mono font-bold">{fmt(totals.totalLiabilitiesAndEquity?.current, currency)}</td>
                {hasComparative && (
                  <>
                    <td className="py-2 text-right text-sm font-mono font-bold">{fmt(totals.totalLiabilitiesAndEquity?.comparative, currency)}</td>
                    <td className="py-2 text-right text-sm font-mono font-bold">
                      {fmt((totals.totalLiabilitiesAndEquity?.current || 0) - (totals.totalLiabilitiesAndEquity?.comparative || 0), currency)}
                    </td>
                  </>
                )}
              </tr>
            </tbody>
          </table>

          {/* Balance Check */}
          {dimensionalBS.validation && (
            <div className={`mt-4 p-3 rounded text-sm ${dimensionalBS.validation.isBalanced ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800"}`}>
              {dimensionalBS.validation.isBalanced
                ? "Balance Check: Assets = Liabilities + Equity"
                : `Balance Check: Variance of ${fmt(dimensionalBS.validation.variance, currency)}`}
            </div>
          )}
        </>
      )}

      {/* Notes to Financial Statements */}
      {(includeNotes || notesOnly) && notesReport && notesReport.notes.length > 0 && (
        <div className="page-break-before">
          <div className="text-center mb-6">
            <h1 className="text-xl font-bold text-gray-900">{entityName}</h1>
            <h2 className="text-lg font-semibold text-gray-700 mt-1">Notes to the Financial Statements</h2>
            <p className="text-sm text-gray-500">As at {notesReport.asAtDate}</p>
            <p className="text-xs text-gray-400">Currency: {notesReport.currency}</p>
          </div>

          {(["Assets", "Liabilities", "Equity"] as const).map((sectionType) => {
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

                    {note.noteType === "movement-schedule" && note.movementSchedule ? (
                      <table className="w-full border-collapse text-xs mb-2">
                        <thead>
                          <tr className="bg-gray-100 border-b">
                            <th className="py-1 px-2 text-left font-semibold">Category</th>
                            <th className="py-1 px-2 text-right font-semibold">Cost Opening</th>
                            <th className="py-1 px-2 text-right font-semibold">Additions</th>
                            <th className="py-1 px-2 text-right font-semibold">Cost Closing</th>
                            <th className="py-1 px-2 text-right font-semibold">Dep Opening</th>
                            <th className="py-1 px-2 text-right font-semibold">Dep Charge</th>
                            <th className="py-1 px-2 text-right font-semibold">Dep Closing</th>
                            <th className="py-1 px-2 text-right font-semibold">NBV</th>
                          </tr>
                        </thead>
                        <tbody>
                          {note.movementSchedule.subCategories.map((sc, i) => (
                            <tr key={i} className="border-b border-gray-200 avoid-break">
                              <td className="py-1 px-2">{sc.name}</td>
                              <td className="py-1 px-2 text-right font-mono">{fmt(sc.costOpening, currency)}</td>
                              <td className="py-1 px-2 text-right font-mono">{fmt(sc.costAdditions, currency)}</td>
                              <td className="py-1 px-2 text-right font-mono">{fmt(sc.costClosing, currency)}</td>
                              <td className="py-1 px-2 text-right font-mono">{fmt(sc.depOpening, currency)}</td>
                              <td className="py-1 px-2 text-right font-mono">{fmt(sc.depCharge, currency)}</td>
                              <td className="py-1 px-2 text-right font-mono">{fmt(sc.depClosing, currency)}</td>
                              <td className="py-1 px-2 text-right font-mono font-semibold">{fmt(sc.nbvCurrent, currency)}</td>
                            </tr>
                          ))}
                          <tr className="border-t-2 border-gray-800 font-semibold avoid-break">
                            <td className="py-1 px-2">Total</td>
                            <td className="py-1 px-2 text-right font-mono">{fmt(note.movementSchedule.totalCostOpening, currency)}</td>
                            <td className="py-1 px-2 text-right font-mono">{fmt(note.movementSchedule.totalCostAdditions, currency)}</td>
                            <td className="py-1 px-2 text-right font-mono">{fmt(note.movementSchedule.totalCostClosing, currency)}</td>
                            <td className="py-1 px-2 text-right font-mono">{fmt(note.movementSchedule.totalDepOpening, currency)}</td>
                            <td className="py-1 px-2 text-right font-mono">{fmt(note.movementSchedule.totalDepCharge, currency)}</td>
                            <td className="py-1 px-2 text-right font-mono">{fmt(note.movementSchedule.totalDepClosing, currency)}</td>
                            <td className="py-1 px-2 text-right font-mono">{fmt(note.movementSchedule.totalNbvCurrent, currency)}</td>
                          </tr>
                        </tbody>
                      </table>
                    ) : (
                      <table className="w-full border-collapse text-xs mb-2">
                        <thead>
                          <tr className="bg-gray-100 border-b">
                            <th className="py-1 px-2 text-left font-semibold">Account Code</th>
                            <th className="py-1 px-2 text-left font-semibold">Account Name</th>
                            <th className="py-1 px-2 text-right font-semibold">Current</th>
                            {notesReport.comparativeDate && (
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
                              {notesReport.comparativeDate && (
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
                            {notesReport.comparativeDate && (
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
