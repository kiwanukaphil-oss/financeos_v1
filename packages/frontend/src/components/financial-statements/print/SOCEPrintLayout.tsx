// Statement of Changes in Equity Print Layout for PDF Export
import React from "react";
import { formatCurrency } from "../../../utils/currencyUtils";

interface SOCEMovement {
  movementCode: string;
  movementName: string;
  equityInstruments: number;
  accumulatedDeficit: number;
  otherComprehensive: number;
  totalEquity: number;
}

interface SOCEYear {
  fiscalYear: number;
  openingPeriodLabel: string;
  closingPeriodLabel: string;
  movements: SOCEMovement[];
  openingBalance: {
    equityInstruments: number;
    accumulatedDeficit: number;
    otherComprehensive: number;
    totalEquity: number;
  };
  closingBalance: {
    equityInstruments: number;
    accumulatedDeficit: number;
    otherComprehensive: number;
    totalEquity: number;
  };
}

interface SOCEResult {
  consolidationCurrency: string;
  years: SOCEYear[];
}

interface SOCEPrintLayoutProps {
  report: SOCEResult;
  entityName: string;
  currency: string;
}

const fmt = (amount: number | undefined, curr: string): string => {
  if (amount === undefined || amount === null) return "-";
  return formatCurrency(amount, curr, { decimals: 0 });
};

export const SOCEPrintLayout: React.FC<SOCEPrintLayoutProps> = ({
  report,
  entityName,
  currency,
}) => {
  if (!report || !report.years?.length) return null;

  return (
    <div>
      {/* Statement Header */}
      <div className="text-center mb-6">
        <h1 className="text-xl font-bold text-gray-900">{entityName}</h1>
        <h2 className="text-lg font-semibold text-gray-700 mt-1">Statement of Changes in Equity</h2>
        <p className="text-xs text-gray-400">Currency: {currency}</p>
      </div>

      {report.years.map((year, yearIdx) => (
        <div key={yearIdx} className={`mb-6 ${yearIdx > 0 ? "page-break-before" : ""}`}>
          <h3 className="text-sm font-bold text-gray-800 mb-3 border-b border-gray-300 pb-1">
            Fiscal Year {year.fiscalYear}
          </h3>

          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="bg-gray-100 border-b-2 border-gray-800">
                <th className="py-2 px-2 text-left font-bold" style={{ width: "36%" }}>Movement</th>
                <th className="py-2 px-2 text-right font-bold" style={{ width: "16%" }}>Equity Instruments</th>
                <th className="py-2 px-2 text-right font-bold" style={{ width: "16%" }}>Accumulated Deficit</th>
                <th className="py-2 px-2 text-right font-bold" style={{ width: "16%" }}>Other Comprehensive</th>
                <th className="py-2 px-2 text-right font-bold" style={{ width: "16%" }}>Total Equity</th>
              </tr>
            </thead>
            <tbody>
              {/* Opening Balance */}
              <tr className="border-b border-gray-300 font-semibold bg-gray-50 avoid-break">
                <td className="py-1 px-2">Opening Balance ({year.openingPeriodLabel})</td>
                <td className="py-1 px-2 text-right font-mono">{fmt(year.openingBalance.equityInstruments, currency)}</td>
                <td className="py-1 px-2 text-right font-mono">{fmt(year.openingBalance.accumulatedDeficit, currency)}</td>
                <td className="py-1 px-2 text-right font-mono">{fmt(year.openingBalance.otherComprehensive, currency)}</td>
                <td className="py-1 px-2 text-right font-mono">{fmt(year.openingBalance.totalEquity, currency)}</td>
              </tr>

              {/* Movements */}
              {year.movements.map((movement, idx) => (
                <tr key={idx} className="border-b border-gray-100 avoid-break">
                  <td className="py-1 px-2 pl-4">{movement.movementName}</td>
                  <td className="py-1 px-2 text-right font-mono">{fmt(movement.equityInstruments, currency)}</td>
                  <td className="py-1 px-2 text-right font-mono">{fmt(movement.accumulatedDeficit, currency)}</td>
                  <td className="py-1 px-2 text-right font-mono">{fmt(movement.otherComprehensive, currency)}</td>
                  <td className="py-1 px-2 text-right font-mono">{fmt(movement.totalEquity, currency)}</td>
                </tr>
              ))}

              {/* Closing Balance */}
              <tr className="border-t-2 border-gray-800 font-bold bg-gray-50 avoid-break">
                <td className="py-1 px-2">Closing Balance ({year.closingPeriodLabel})</td>
                <td className="py-1 px-2 text-right font-mono">{fmt(year.closingBalance.equityInstruments, currency)}</td>
                <td className="py-1 px-2 text-right font-mono">{fmt(year.closingBalance.accumulatedDeficit, currency)}</td>
                <td className="py-1 px-2 text-right font-mono">{fmt(year.closingBalance.otherComprehensive, currency)}</td>
                <td className="py-1 px-2 text-right font-mono">{fmt(year.closingBalance.totalEquity, currency)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
};
