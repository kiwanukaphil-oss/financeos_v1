// Cover Page for Full Report Pack PDF
import React from "react";

interface CoverPageProps {
  entityName: string;
  entityType: "group" | "company";
  currency: string;
  periodEnd: string;
}

const formatPeriod = (period: string): string => {
  const [year, month] = period.split("-");
  const date = new Date(parseInt(year), parseInt(month) - 1);
  return date.toLocaleDateString("en-US", { month: "long", year: "numeric" });
};

export const CoverPage: React.FC<CoverPageProps> = ({
  entityName,
  entityType,
  currency,
  periodEnd,
}) => {
  return (
    <div className="flex flex-col items-center justify-center" style={{ minHeight: "900px" }}>
      <div className="text-center space-y-8">
        <div className="border-b-4 border-gray-800 pb-6">
          <h1 className="text-4xl font-bold text-gray-900 tracking-tight">
            {entityName}
          </h1>
          <p className="text-lg text-gray-500 mt-2 uppercase tracking-widest">
            {entityType === "group" ? "Consolidated Group" : "Standalone Entity"}
          </p>
        </div>

        <div className="space-y-3 py-8">
          <h2 className="text-3xl font-semibold text-gray-800">
            Financial Statements
          </h2>
          <p className="text-xl text-gray-600">
            As at {formatPeriod(periodEnd)}
          </p>
        </div>

        <div className="border-t-2 border-gray-300 pt-6 space-y-2">
          <p className="text-sm text-gray-500 uppercase tracking-wider">
            Reporting Currency
          </p>
          <p className="text-lg font-semibold text-gray-700">{currency}</p>
        </div>

        <div className="pt-12">
          <p className="text-xs text-gray-400">
            Generated on {new Date().toLocaleDateString("en-US", {
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </p>
          <p className="text-xs text-gray-400 mt-1">
            Prepared in accordance with IFRS / IAS 1
          </p>
        </div>
      </div>
    </div>
  );
};
