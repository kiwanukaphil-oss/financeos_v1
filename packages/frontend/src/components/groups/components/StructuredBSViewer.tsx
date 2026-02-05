// FILE: packages/frontend/src/components/groups/components/StructuredBSViewer.tsx
// Structured Balance Sheet Display Component - IFRS/IAS 1 Format

import React, { useState } from "react";
import { AlertTriangle, CheckCircle, Search, X, Download, ChevronRight, ChevronDown } from "lucide-react";
import { API_URL, getAuthHeaders } from "../../../services/api";
import * as XLSX from "xlsx";

interface StructuredBSViewerProps {
  dimensionalBS: any;
}

interface UnclassifiedAccount {
  accountId: string;
  accountCode: string;
  accountName: string;
  accountType: string;
  balance: number;
  companyId: string;
  companyName: string;
}

interface CategoryCompanyBreakdown {
  companyId: string;
  companyName: string;
  originalCurrency: string;
  originalBalance: number;
  exchangeRate: number;
  translatedBalance: number;
}

interface CategoryAccountDetail {
  accountCode: string;
  accountName: string;
  currentBalance: number;
  comparativeBalance?: number;
  variance?: number;
  companyBreakdown: CategoryCompanyBreakdown[];
}

export const StructuredBSViewer: React.FC<StructuredBSViewerProps> = ({
  dimensionalBS,
}) => {
  const [showUnclassifiedModal, setShowUnclassifiedModal] = useState(false);
  const [unclassifiedAccountType, setUnclassifiedAccountType] = useState<
    "Assets" | "Liabilities" | "Equity" | null
  >(null);
  const [unclassifiedAccounts, setUnclassifiedAccounts] = useState<
    UnclassifiedAccount[]
  >([]);
  const [loadingUnclassified, setLoadingUnclassified] = useState(false);

  // Category drill-down modal state
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [selectedAccountType, setSelectedAccountType] = useState<"Assets" | "Liabilities" | null>(null);
  const [categoryAccounts, setCategoryAccounts] = useState<CategoryAccountDetail[]>([]);
  const [loadingCategory, setLoadingCategory] = useState(false);
  const [expandedAccounts, setExpandedAccounts] = useState<Set<string>>(new Set());

  if (!dimensionalBS) {
    return (
      <div className="text-center py-12">
        <AlertTriangle className="w-12 h-12 text-yellow-500 mx-auto mb-4" />
        <p className="text-gray-600">Dimensional Balance Sheet data not available</p>
      </div>
    );
  }

  const currency = dimensionalBS.consolidationCurrency || "USD";
  const hasComparative = !!dimensionalBS.comparativePeriodEnd;

  const formatCurrency = (amount: number | undefined): string => {
    if (amount === undefined || amount === null) return "-";
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);
  };

  const fetchUnclassifiedAccounts = async (
    accountType: "Assets" | "Liabilities" | "Equity"
  ) => {
    setLoadingUnclassified(true);
    setUnclassifiedAccountType(accountType);
    setShowUnclassifiedModal(true);

    try {
      const response = await fetch(
        `${API_URL}/api/fs-templates/dimensional-bs/unclassified`,
        {
          method: "POST",
          headers: getAuthHeaders(),
          body: JSON.stringify({
            consolidationGroupId: dimensionalBS.consolidationGroupId,
            companyId: dimensionalBS.companyId,
            periodEnd: dimensionalBS.periodEnd,
            accountType,
          }),
        }
      );

      const data = await response.json();
      if (data.success) {
        setUnclassifiedAccounts(data.accounts);
      } else {
        console.error("Failed to fetch unclassified accounts:", data.message);
      }
    } catch (error) {
      console.error("Error fetching unclassified accounts:", error);
    } finally {
      setLoadingUnclassified(false);
    }
  };

  const fetchCategoryAccounts = async (
    accountType: "Assets" | "Liabilities",
    category: string
  ) => {
    setLoadingCategory(true);
    setSelectedAccountType(accountType);
    setSelectedCategory(category);
    setShowCategoryModal(true);
    setExpandedAccounts(new Set()); // Reset expanded state

    try {
      const response = await fetch(
        `${API_URL}/api/fs-templates/dimensional-bs/category-accounts`,
        {
          method: "POST",
          headers: getAuthHeaders(),
          body: JSON.stringify({
            consolidationGroupId: dimensionalBS.consolidationGroupId,
            companyId: dimensionalBS.companyId,
            periodEnd: dimensionalBS.periodEnd,
            comparativePeriodEnd: dimensionalBS.comparativePeriodEnd,
            accountType,
            balanceSheetCategory: category,
          }),
        }
      );

      const data = await response.json();
      if (data.success) {
        setCategoryAccounts(data.accounts);
      } else {
        console.error("Failed to fetch category accounts:", data.message);
        setCategoryAccounts([]);
      }
    } catch (error) {
      console.error("Error fetching category accounts:", error);
      setCategoryAccounts([]);
    } finally {
      setLoadingCategory(false);
    }
  };

  const formatPeriod = (period: string): string => {
    const [year, month] = period.split("-");
    const date = new Date(parseInt(year), parseInt(month) - 1);
    return date.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  };

  const exportToExcel = () => {
    if (!dimensionalBS) return;

    // Create workbook and worksheet
    const wb = XLSX.utils.book_new();
    const wsData: any[][] = [];

    // Header
    wsData.push(["STATEMENT OF FINANCIAL POSITION"]);
    wsData.push([`As at ${formatPeriod(dimensionalBS.periodEnd)}`]);
    wsData.push([`Currency: ${currency}`]);
    wsData.push([]); // Empty row

    // ASSETS Section
    wsData.push(["ASSETS", ""]);
    wsData.push([]); // Empty row

    // Current Assets
    wsData.push(["Current Assets", ""]);
    currentAssets.lineItems.forEach((item: any) => {
      wsData.push([`  ${item.categoryValue}`, item.currentAmount]);
    });
    if (hasUnclassifiedCurrentAssets) {
      wsData.push([
        "  ⚠ Unclassified Current Assets",
        currentAssets.unclassified.currentAmount,
      ]);
    }
    wsData.push(["Total Current Assets", currentAssets.sectionTotal]);
    wsData.push([]); // Empty row

    // Non-Current Assets
    wsData.push(["Non-Current Assets", ""]);
    nonCurrentAssets.lineItems.forEach((item: any) => {
      wsData.push([`  ${item.categoryValue}`, item.currentAmount]);
    });
    if (hasUnclassifiedNonCurrentAssets) {
      wsData.push([
        "  ⚠ Unclassified Non-Current Assets",
        nonCurrentAssets.unclassified.currentAmount,
      ]);
    }
    wsData.push(["Total Non-Current Assets", nonCurrentAssets.sectionTotal]);
    wsData.push([]); // Empty row

    wsData.push(["TOTAL ASSETS", totalAssets]);
    wsData.push([]); // Empty row
    wsData.push([]); // Empty row

    // LIABILITIES AND EQUITY Section
    wsData.push(["LIABILITIES AND EQUITY", ""]);
    wsData.push([]); // Empty row

    // Current Liabilities
    wsData.push(["Current Liabilities", ""]);
    currentLiabilities.lineItems.forEach((item: any) => {
      wsData.push([`  ${item.categoryValue}`, item.currentAmount]);
    });
    if (hasUnclassifiedCurrentLiabilities) {
      wsData.push([
        "  ⚠ Unclassified Current Liabilities",
        currentLiabilities.unclassified.currentAmount,
      ]);
    }
    wsData.push(["Total Current Liabilities", currentLiabilities.sectionTotal]);
    wsData.push([]); // Empty row

    // Non-Current Liabilities
    wsData.push(["Non-Current Liabilities", ""]);
    nonCurrentLiabilities.lineItems.forEach((item: any) => {
      wsData.push([`  ${item.categoryValue}`, item.currentAmount]);
    });
    if (hasUnclassifiedNonCurrentLiabilities) {
      wsData.push([
        "  ⚠ Unclassified Non-Current Liabilities",
        nonCurrentLiabilities.unclassified.currentAmount,
      ]);
    }
    wsData.push([
      "Total Non-Current Liabilities",
      nonCurrentLiabilities.sectionTotal,
    ]);
    wsData.push([]); // Empty row

    wsData.push(["Total Liabilities", totalLiabilities]);
    wsData.push([]); // Empty row

    // Equity
    wsData.push(["Equity", ""]);
    equity.lineItems.forEach((item: any) => {
      wsData.push([`  ${item.categoryValue}`, item.currentAmount]);
    });
    if (hasUnclassifiedEquity) {
      wsData.push([
        "  ⚠ Unclassified Equity",
        equity.unclassified.currentAmount,
      ]);
    }
    wsData.push(["Total Equity", totalEquity]);
    wsData.push([]); // Empty row

    wsData.push(["TOTAL LIABILITIES AND EQUITY", totalLiabilitiesAndEquity]);
    wsData.push([]); // Empty row

    // Balance Check
    wsData.push(["BALANCE CHECK", ""]);
    wsData.push(["Total Assets", totalAssets]);
    wsData.push(["Total Liabilities + Equity", totalLiabilitiesAndEquity]);
    wsData.push(["Variance", variance]);
    wsData.push([
      "Status",
      isBalanced ? "✓ BALANCED" : "✗ OUT OF BALANCE",
    ]);

    // Add reconciliation if available
    if (dimensionalBS.reconciliation) {
      wsData.push([]); // Empty row
      wsData.push(["RECONCILIATION TO TRIAL BALANCE", ""]);
      wsData.push(["Account Type", "Trial Balance", "Dimensional", "Variance", "Status"]);

      wsData.push([
        "Assets",
        dimensionalBS.reconciliation.trialBalanceAssets,
        dimensionalBS.reconciliation.dimensionalAssets,
        dimensionalBS.reconciliation.assetsVariance,
        Math.abs(dimensionalBS.reconciliation.assetsVariance) < 0.01 ? "✓ Match" : "✗ Variance",
      ]);

      wsData.push([
        "Liabilities",
        dimensionalBS.reconciliation.trialBalanceLiabilities,
        dimensionalBS.reconciliation.dimensionalLiabilities,
        dimensionalBS.reconciliation.liabilitiesVariance,
        Math.abs(dimensionalBS.reconciliation.liabilitiesVariance) < 0.01 ? "✓ Match" : "✗ Variance",
      ]);

      wsData.push([
        "Equity",
        dimensionalBS.reconciliation.trialBalanceEquity,
        dimensionalBS.reconciliation.dimensionalEquity,
        dimensionalBS.reconciliation.equityVariance,
        Math.abs(dimensionalBS.reconciliation.equityVariance) < 0.01 ? "✓ Match" : "✗ Variance",
      ]);
    }

    // Create worksheet
    const ws = XLSX.utils.aoa_to_sheet(wsData);

    // Set column widths
    ws["!cols"] = [{ wch: 50 }, { wch: 20 }];

    // Add worksheet to workbook
    XLSX.utils.book_append_sheet(wb, ws, "Balance Sheet");

    // Generate filename
    const filename = `Balance_Sheet_${formatPeriod(dimensionalBS.periodEnd).replace(/ /g, "_")}.xlsx`;

    // Write file
    XLSX.writeFile(wb, filename);
  };

  // Extract sections
  const currentAssets = dimensionalBS.sections.currentAssets;
  const nonCurrentAssets = dimensionalBS.sections.nonCurrentAssets;
  const currentLiabilities = dimensionalBS.sections.currentLiabilities;
  const nonCurrentLiabilities = dimensionalBS.sections.nonCurrentLiabilities;
  const equity = dimensionalBS.sections.equity;

  // Extract totals
  const totalAssets = dimensionalBS.totals.totalAssets.current;
  const totalLiabilities = dimensionalBS.totals.totalLiabilities.current;
  const totalEquity = dimensionalBS.totals.totalEquity.current;
  const totalLiabilitiesAndEquity =
    dimensionalBS.totals.totalLiabilitiesAndEquity.current;

  // Validation
  const isBalanced = dimensionalBS.validation.isBalanced;
  const variance = dimensionalBS.validation.variance;

  // Check for unclassified items
  const hasUnclassifiedCurrentAssets =
    Math.abs(currentAssets.unclassified.currentAmount) > 0.01;
  const hasUnclassifiedNonCurrentAssets =
    Math.abs(nonCurrentAssets.unclassified.currentAmount) > 0.01;
  const hasUnclassifiedCurrentLiabilities =
    Math.abs(currentLiabilities.unclassified.currentAmount) > 0.01;
  const hasUnclassifiedNonCurrentLiabilities =
    Math.abs(nonCurrentLiabilities.unclassified.currentAmount) > 0.01;
  const hasUnclassifiedEquity =
    Math.abs(equity.unclassified.currentAmount) > 0.01;

  const hasUnclassified =
    hasUnclassifiedCurrentAssets ||
    hasUnclassifiedNonCurrentAssets ||
    hasUnclassifiedCurrentLiabilities ||
    hasUnclassifiedNonCurrentLiabilities ||
    hasUnclassifiedEquity;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-lg shadow p-6">
        <div className="flex items-start justify-between mb-4">
          <div className="flex-1">
            <h3 className="text-2xl font-bold text-center mb-2">
              STATEMENT OF FINANCIAL POSITION
            </h3>
            <p className="text-center text-gray-600">
              As at {formatPeriod(dimensionalBS.periodEnd)}
              {hasComparative && (
                <span className="text-gray-500">
                  {" "}(Comparative: {formatPeriod(dimensionalBS.comparativePeriodEnd)})
                </span>
              )}
            </p>
            <p className="text-center text-sm text-gray-500 mt-1">
              Currency: {currency}
            </p>
          </div>
          <button
            onClick={exportToExcel}
            className="flex items-center gap-2 px-4 py-2 bg-green-600 hover:bg-green-700 rounded-lg text-white font-medium transition-colors"
          >
            <Download className="w-4 h-4" />
            Export to Excel
          </button>
        </div>
      </div>

      {/* Warnings */}
      {hasUnclassified && (
        <div className="bg-yellow-50 border-l-4 border-yellow-400 p-4">
          <div className="flex">
            <AlertTriangle className="h-5 w-5 text-yellow-400" />
            <div className="ml-3">
              <p className="text-sm text-yellow-700">
                Some accounts are missing balanceSheetCategory tags. Click on
                "Unclassified" items to view details.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Assets Section */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        <div className="bg-blue-600 text-white px-6 py-3">
          <h4 className="text-lg font-bold">ASSETS</h4>
        </div>

        <table className="w-full">
          {hasComparative && (
            <thead>
              <tr className="bg-gray-100 border-b text-sm">
                <th className="px-6 py-2 text-left"></th>
                <th className="px-4 py-2 text-right font-semibold">Current</th>
                <th className="px-4 py-2 text-right font-semibold">Comparative</th>
                <th className="px-4 py-2 text-right font-semibold">Variance</th>
              </tr>
            </thead>
          )}
          <tbody>
            {/* Current Assets */}
            <tr className="bg-blue-50">
              <td className="px-6 py-2 font-semibold text-blue-900" colSpan={hasComparative ? 4 : 2}>
                Current Assets
              </td>
            </tr>
            {currentAssets.lineItems.map((item: any, idx: number) => (
              <tr key={idx} className="border-b hover:bg-gray-50">
                <td
                  className="px-8 py-2 text-gray-700 cursor-pointer hover:text-blue-600 hover:underline"
                  onClick={() => fetchCategoryAccounts("Assets", item.categoryValue)}
                >
                  {item.categoryValue}
                </td>
                <td className="px-4 py-2 text-right font-mono">
                  {formatCurrency(item.currentAmount)}
                </td>
                {hasComparative && (
                  <>
                    <td className="px-4 py-2 text-right font-mono text-gray-600">
                      {formatCurrency(item.comparativeAmount)}
                    </td>
                    <td className={`px-4 py-2 text-right font-mono ${item.variance > 0 ? 'text-green-600' : item.variance < 0 ? 'text-red-600' : ''}`}>
                      {item.variance !== undefined ? formatCurrency(item.variance) : '-'}
                    </td>
                  </>
                )}
              </tr>
            ))}
            {hasUnclassifiedCurrentAssets && (
              <tr className="border-b bg-yellow-50 hover:bg-yellow-100">
                <td className="px-8 py-2">
                  <button
                    onClick={() => fetchUnclassifiedAccounts("Assets")}
                    className="flex items-center space-x-2 text-yellow-700 hover:text-yellow-900"
                  >
                    <Search className="w-4 h-4" />
                    <span>⚠ Unclassified Current Assets</span>
                  </button>
                </td>
                <td className="px-4 py-2 text-right font-mono text-yellow-700">
                  {formatCurrency(currentAssets.unclassified.currentAmount)}
                </td>
                {hasComparative && (
                  <>
                    <td className="px-4 py-2 text-right font-mono text-gray-600">
                      {formatCurrency(currentAssets.unclassified.comparativeAmount)}
                    </td>
                    <td className="px-4 py-2 text-right font-mono">
                      {formatCurrency(currentAssets.unclassified.variance)}
                    </td>
                  </>
                )}
              </tr>
            )}
            <tr className="bg-blue-100 font-semibold border-t">
              <td className="px-6 py-2">Total Current Assets</td>
              <td className="px-4 py-2 text-right font-mono">
                {formatCurrency(currentAssets.sectionTotal)}
              </td>
              {hasComparative && (
                <>
                  <td className="px-4 py-2 text-right font-mono text-gray-600">
                    {formatCurrency(currentAssets.comparativeSectionTotal)}
                  </td>
                  <td className="px-4 py-2 text-right font-mono">
                    {formatCurrency((currentAssets.sectionTotal || 0) - (currentAssets.comparativeSectionTotal || 0))}
                  </td>
                </>
              )}
            </tr>

            {/* Non-Current Assets */}
            <tr className="bg-blue-50">
              <td className="px-6 py-2 font-semibold text-blue-900" colSpan={hasComparative ? 4 : 2}>
                Non-Current Assets
              </td>
            </tr>
            {nonCurrentAssets.lineItems.map((item: any, idx: number) => (
              <tr key={idx} className="border-b hover:bg-gray-50">
                <td
                  className="px-8 py-2 text-gray-700 cursor-pointer hover:text-blue-600 hover:underline"
                  onClick={() => fetchCategoryAccounts("Assets", item.categoryValue)}
                >
                  {item.categoryValue}
                </td>
                <td className="px-4 py-2 text-right font-mono">
                  {formatCurrency(item.currentAmount)}
                </td>
                {hasComparative && (
                  <>
                    <td className="px-4 py-2 text-right font-mono text-gray-600">
                      {formatCurrency(item.comparativeAmount)}
                    </td>
                    <td className={`px-4 py-2 text-right font-mono ${item.variance > 0 ? 'text-green-600' : item.variance < 0 ? 'text-red-600' : ''}`}>
                      {item.variance !== undefined ? formatCurrency(item.variance) : '-'}
                    </td>
                  </>
                )}
              </tr>
            ))}
            {hasUnclassifiedNonCurrentAssets && (
              <tr className="border-b bg-yellow-50 hover:bg-yellow-100">
                <td className="px-8 py-2">
                  <button
                    onClick={() => fetchUnclassifiedAccounts("Assets")}
                    className="flex items-center space-x-2 text-yellow-700 hover:text-yellow-900"
                  >
                    <Search className="w-4 h-4" />
                    <span>⚠ Unclassified Non-Current Assets</span>
                  </button>
                </td>
                <td className="px-4 py-2 text-right font-mono text-yellow-700">
                  {formatCurrency(nonCurrentAssets.unclassified.currentAmount)}
                </td>
                {hasComparative && (
                  <>
                    <td className="px-4 py-2 text-right font-mono text-gray-600">
                      {formatCurrency(nonCurrentAssets.unclassified.comparativeAmount)}
                    </td>
                    <td className="px-4 py-2 text-right font-mono">
                      {formatCurrency(nonCurrentAssets.unclassified.variance)}
                    </td>
                  </>
                )}
              </tr>
            )}
            <tr className="bg-blue-100 font-semibold border-t">
              <td className="px-6 py-2">Total Non-Current Assets</td>
              <td className="px-4 py-2 text-right font-mono">
                {formatCurrency(nonCurrentAssets.sectionTotal)}
              </td>
              {hasComparative && (
                <>
                  <td className="px-4 py-2 text-right font-mono text-gray-600">
                    {formatCurrency(nonCurrentAssets.comparativeSectionTotal)}
                  </td>
                  <td className="px-4 py-2 text-right font-mono">
                    {formatCurrency((nonCurrentAssets.sectionTotal || 0) - (nonCurrentAssets.comparativeSectionTotal || 0))}
                  </td>
                </>
              )}
            </tr>

            {/* Total Assets */}
            <tr className="bg-blue-600 text-white font-bold border-t-2">
              <td className="px-6 py-3">TOTAL ASSETS</td>
              <td className="px-4 py-3 text-right font-mono text-lg">
                {formatCurrency(totalAssets)}
              </td>
              {hasComparative && (
                <>
                  <td className="px-4 py-3 text-right font-mono">
                    {formatCurrency(dimensionalBS.totals.totalAssets.comparative)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono">
                    {formatCurrency((totalAssets || 0) - (dimensionalBS.totals.totalAssets.comparative || 0))}
                  </td>
                </>
              )}
            </tr>
          </tbody>
        </table>
      </div>

      {/* Liabilities and Equity Section */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        <div className="bg-green-600 text-white px-6 py-3">
          <h4 className="text-lg font-bold">LIABILITIES AND EQUITY</h4>
        </div>

        <table className="w-full">
          {hasComparative && (
            <thead>
              <tr className="bg-gray-100 border-b text-sm">
                <th className="px-6 py-2 text-left"></th>
                <th className="px-4 py-2 text-right font-semibold">Current</th>
                <th className="px-4 py-2 text-right font-semibold">Comparative</th>
                <th className="px-4 py-2 text-right font-semibold">Variance</th>
              </tr>
            </thead>
          )}
          <tbody>
            {/* Current Liabilities */}
            <tr className="bg-green-50">
              <td className="px-6 py-2 font-semibold text-green-900" colSpan={hasComparative ? 4 : 2}>
                Current Liabilities
              </td>
            </tr>
            {currentLiabilities.lineItems.map((item: any, idx: number) => (
              <tr key={idx} className="border-b hover:bg-gray-50">
                <td
                  className="px-8 py-2 text-gray-700 cursor-pointer hover:text-blue-600 hover:underline"
                  onClick={() => fetchCategoryAccounts("Liabilities", item.categoryValue)}
                >
                  {item.categoryValue}
                </td>
                <td className="px-4 py-2 text-right font-mono">
                  {formatCurrency(item.currentAmount)}
                </td>
                {hasComparative && (
                  <>
                    <td className="px-4 py-2 text-right font-mono text-gray-600">
                      {formatCurrency(item.comparativeAmount)}
                    </td>
                    <td className={`px-4 py-2 text-right font-mono ${item.variance > 0 ? 'text-green-600' : item.variance < 0 ? 'text-red-600' : ''}`}>
                      {item.variance !== undefined ? formatCurrency(item.variance) : '-'}
                    </td>
                  </>
                )}
              </tr>
            ))}
            {hasUnclassifiedCurrentLiabilities && (
              <tr className="border-b bg-yellow-50 hover:bg-yellow-100">
                <td className="px-8 py-2">
                  <button
                    onClick={() => fetchUnclassifiedAccounts("Liabilities")}
                    className="flex items-center space-x-2 text-yellow-700 hover:text-yellow-900"
                  >
                    <Search className="w-4 h-4" />
                    <span>⚠ Unclassified Current Liabilities</span>
                  </button>
                </td>
                <td className="px-4 py-2 text-right font-mono text-yellow-700">
                  {formatCurrency(currentLiabilities.unclassified.currentAmount)}
                </td>
                {hasComparative && (
                  <>
                    <td className="px-4 py-2 text-right font-mono text-gray-600">
                      {formatCurrency(currentLiabilities.unclassified.comparativeAmount)}
                    </td>
                    <td className="px-4 py-2 text-right font-mono">
                      {formatCurrency(currentLiabilities.unclassified.variance)}
                    </td>
                  </>
                )}
              </tr>
            )}
            <tr className="bg-green-100 font-semibold border-t">
              <td className="px-6 py-2">Total Current Liabilities</td>
              <td className="px-4 py-2 text-right font-mono">
                {formatCurrency(currentLiabilities.sectionTotal)}
              </td>
              {hasComparative && (
                <>
                  <td className="px-4 py-2 text-right font-mono text-gray-600">
                    {formatCurrency(currentLiabilities.comparativeSectionTotal)}
                  </td>
                  <td className="px-4 py-2 text-right font-mono">
                    {formatCurrency((currentLiabilities.sectionTotal || 0) - (currentLiabilities.comparativeSectionTotal || 0))}
                  </td>
                </>
              )}
            </tr>

            {/* Non-Current Liabilities */}
            <tr className="bg-green-50">
              <td className="px-6 py-2 font-semibold text-green-900" colSpan={hasComparative ? 4 : 2}>
                Non-Current Liabilities
              </td>
            </tr>
            {nonCurrentLiabilities.lineItems.map((item: any, idx: number) => (
              <tr key={idx} className="border-b hover:bg-gray-50">
                <td
                  className="px-8 py-2 text-gray-700 cursor-pointer hover:text-blue-600 hover:underline"
                  onClick={() => fetchCategoryAccounts("Liabilities", item.categoryValue)}
                >
                  {item.categoryValue}
                </td>
                <td className="px-4 py-2 text-right font-mono">
                  {formatCurrency(item.currentAmount)}
                </td>
                {hasComparative && (
                  <>
                    <td className="px-4 py-2 text-right font-mono text-gray-600">
                      {formatCurrency(item.comparativeAmount)}
                    </td>
                    <td className={`px-4 py-2 text-right font-mono ${item.variance > 0 ? 'text-green-600' : item.variance < 0 ? 'text-red-600' : ''}`}>
                      {item.variance !== undefined ? formatCurrency(item.variance) : '-'}
                    </td>
                  </>
                )}
              </tr>
            ))}
            {hasUnclassifiedNonCurrentLiabilities && (
              <tr className="border-b bg-yellow-50 hover:bg-yellow-100">
                <td className="px-8 py-2">
                  <button
                    onClick={() => fetchUnclassifiedAccounts("Liabilities")}
                    className="flex items-center space-x-2 text-yellow-700 hover:text-yellow-900"
                  >
                    <Search className="w-4 h-4" />
                    <span>⚠ Unclassified Non-Current Liabilities</span>
                  </button>
                </td>
                <td className="px-4 py-2 text-right font-mono text-yellow-700">
                  {formatCurrency(nonCurrentLiabilities.unclassified.currentAmount)}
                </td>
                {hasComparative && (
                  <>
                    <td className="px-4 py-2 text-right font-mono text-gray-600">
                      {formatCurrency(nonCurrentLiabilities.unclassified.comparativeAmount)}
                    </td>
                    <td className="px-4 py-2 text-right font-mono">
                      {formatCurrency(nonCurrentLiabilities.unclassified.variance)}
                    </td>
                  </>
                )}
              </tr>
            )}
            <tr className="bg-green-100 font-semibold border-t">
              <td className="px-6 py-2">Total Non-Current Liabilities</td>
              <td className="px-4 py-2 text-right font-mono">
                {formatCurrency(nonCurrentLiabilities.sectionTotal)}
              </td>
              {hasComparative && (
                <>
                  <td className="px-4 py-2 text-right font-mono text-gray-600">
                    {formatCurrency(nonCurrentLiabilities.comparativeSectionTotal)}
                  </td>
                  <td className="px-4 py-2 text-right font-mono">
                    {formatCurrency((nonCurrentLiabilities.sectionTotal || 0) - (nonCurrentLiabilities.comparativeSectionTotal || 0))}
                  </td>
                </>
              )}
            </tr>

            {/* Total Liabilities */}
            <tr className="bg-green-200 font-bold border-t">
              <td className="px-6 py-2">Total Liabilities</td>
              <td className="px-4 py-2 text-right font-mono">
                {formatCurrency(totalLiabilities)}
              </td>
              {hasComparative && (
                <>
                  <td className="px-4 py-2 text-right font-mono text-gray-600">
                    {formatCurrency(dimensionalBS.totals.totalLiabilities.comparative)}
                  </td>
                  <td className="px-4 py-2 text-right font-mono">
                    {formatCurrency((totalLiabilities || 0) - (dimensionalBS.totals.totalLiabilities.comparative || 0))}
                  </td>
                </>
              )}
            </tr>

            {/* Equity */}
            <tr className="bg-purple-50">
              <td className="px-6 py-2 font-semibold text-purple-900" colSpan={hasComparative ? 4 : 2}>
                Equity
              </td>
            </tr>
            {equity.lineItems.map((item: any, idx: number) => (
              <tr key={idx} className="border-b hover:bg-gray-50">
                <td className="px-8 py-2 text-gray-700">{item.categoryValue}</td>
                <td className="px-4 py-2 text-right font-mono">
                  {formatCurrency(item.currentAmount)}
                </td>
                {hasComparative && (
                  <>
                    <td className="px-4 py-2 text-right font-mono text-gray-600">
                      {formatCurrency(item.comparativeAmount)}
                    </td>
                    <td className={`px-4 py-2 text-right font-mono ${item.variance > 0 ? 'text-green-600' : item.variance < 0 ? 'text-red-600' : ''}`}>
                      {item.variance !== undefined ? formatCurrency(item.variance) : '-'}
                    </td>
                  </>
                )}
              </tr>
            ))}
            {hasUnclassifiedEquity && (
              <tr className="border-b bg-yellow-50 hover:bg-yellow-100">
                <td className="px-8 py-2">
                  <button
                    onClick={() => fetchUnclassifiedAccounts("Equity")}
                    className="flex items-center space-x-2 text-yellow-700 hover:text-yellow-900"
                  >
                    <Search className="w-4 h-4" />
                    <span>⚠ Unclassified Equity</span>
                  </button>
                </td>
                <td className="px-4 py-2 text-right font-mono text-yellow-700">
                  {formatCurrency(equity.unclassified.currentAmount)}
                </td>
                {hasComparative && (
                  <>
                    <td className="px-4 py-2 text-right font-mono text-gray-600">
                      {formatCurrency(equity.unclassified.comparativeAmount)}
                    </td>
                    <td className="px-4 py-2 text-right font-mono">
                      {formatCurrency(equity.unclassified.variance)}
                    </td>
                  </>
                )}
              </tr>
            )}
            <tr className="bg-purple-100 font-semibold border-t">
              <td className="px-6 py-2">Total Equity</td>
              <td className="px-4 py-2 text-right font-mono">
                {formatCurrency(totalEquity)}
              </td>
              {hasComparative && (
                <>
                  <td className="px-4 py-2 text-right font-mono text-gray-600">
                    {formatCurrency(dimensionalBS.totals.totalEquity.comparative)}
                  </td>
                  <td className="px-4 py-2 text-right font-mono">
                    {formatCurrency((totalEquity || 0) - (dimensionalBS.totals.totalEquity.comparative || 0))}
                  </td>
                </>
              )}
            </tr>

            {/* Total Liabilities and Equity */}
            <tr className="bg-green-600 text-white font-bold border-t-2">
              <td className="px-6 py-3">TOTAL LIABILITIES AND EQUITY</td>
              <td className="px-4 py-3 text-right font-mono text-lg">
                {formatCurrency(totalLiabilitiesAndEquity)}
              </td>
              {hasComparative && (
                <>
                  <td className="px-4 py-3 text-right font-mono">
                    {formatCurrency(dimensionalBS.totals.totalLiabilitiesAndEquity.comparative)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono">
                    {formatCurrency((totalLiabilitiesAndEquity || 0) - (dimensionalBS.totals.totalLiabilitiesAndEquity.comparative || 0))}
                  </td>
                </>
              )}
            </tr>
          </tbody>
        </table>
      </div>

      {/* Balance Check */}
      <div
        className={`rounded-lg shadow p-6 ${
          isBalanced ? "bg-green-50 border-2 border-green-500" : "bg-red-50 border-2 border-red-500"
        }`}
      >
        <div className="flex items-center justify-center space-x-3">
          {isBalanced ? (
            <>
              <CheckCircle className="w-6 h-6 text-green-600" />
              <span className="text-lg font-semibold text-green-900">
                ✓ BALANCE SHEET BALANCED
              </span>
            </>
          ) : (
            <>
              <AlertTriangle className="w-6 h-6 text-red-600" />
              <span className="text-lg font-semibold text-red-900">
                ✗ BALANCE SHEET OUT OF BALANCE
              </span>
            </>
          )}
        </div>
        <div className="text-center mt-2 text-sm text-gray-700">
          <p>
            Total Assets: {formatCurrency(totalAssets)} ={" "}
            {isBalanced ? "" : "≠ "}
            Total Liabilities + Equity: {formatCurrency(totalLiabilitiesAndEquity)}
          </p>
          {!isBalanced && (
            <p className="text-red-600 font-semibold mt-1">
              Variance: {formatCurrency(variance)}
            </p>
          )}
        </div>
      </div>

      {/* Reconciliation with Trial Balance */}
      {dimensionalBS.reconciliation && (
        <div className="bg-white rounded-lg shadow p-6">
          <h4 className="text-lg font-semibold mb-4">
            Reconciliation to Trial Balance
          </h4>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-gray-100">
                  <th className="px-4 py-2 text-left">Account Type</th>
                  <th className="px-4 py-2 text-right">Trial Balance</th>
                  <th className="px-4 py-2 text-right">Dimensional</th>
                  <th className="px-4 py-2 text-right">Variance</th>
                  <th className="px-4 py-2 text-center">Status</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b">
                  <td className="px-4 py-2">Assets</td>
                  <td className="px-4 py-2 text-right font-mono">
                    {formatCurrency(dimensionalBS.reconciliation.trialBalanceAssets)}
                  </td>
                  <td className="px-4 py-2 text-right font-mono">
                    {formatCurrency(dimensionalBS.reconciliation.dimensionalAssets)}
                  </td>
                  <td className="px-4 py-2 text-right font-mono">
                    {formatCurrency(dimensionalBS.reconciliation.assetsVariance)}
                  </td>
                  <td className="px-4 py-2 text-center">
                    {Math.abs(dimensionalBS.reconciliation.assetsVariance) <
                    0.01 ? (
                      <span className="text-green-600">✓ Match</span>
                    ) : (
                      <span className="text-red-600">✗ Variance</span>
                    )}
                  </td>
                </tr>
                <tr className="border-b">
                  <td className="px-4 py-2">Liabilities</td>
                  <td className="px-4 py-2 text-right font-mono">
                    {formatCurrency(
                      dimensionalBS.reconciliation.trialBalanceLiabilities
                    )}
                  </td>
                  <td className="px-4 py-2 text-right font-mono">
                    {formatCurrency(
                      dimensionalBS.reconciliation.dimensionalLiabilities
                    )}
                  </td>
                  <td className="px-4 py-2 text-right font-mono">
                    {formatCurrency(
                      dimensionalBS.reconciliation.liabilitiesVariance
                    )}
                  </td>
                  <td className="px-4 py-2 text-center">
                    {Math.abs(
                      dimensionalBS.reconciliation.liabilitiesVariance
                    ) < 0.01 ? (
                      <span className="text-green-600">✓ Match</span>
                    ) : (
                      <span className="text-red-600">✗ Variance</span>
                    )}
                  </td>
                </tr>
                <tr className="border-b">
                  <td className="px-4 py-2">Equity</td>
                  <td className="px-4 py-2 text-right font-mono">
                    {formatCurrency(dimensionalBS.reconciliation.trialBalanceEquity)}
                  </td>
                  <td className="px-4 py-2 text-right font-mono">
                    {formatCurrency(dimensionalBS.reconciliation.dimensionalEquity)}
                  </td>
                  <td className="px-4 py-2 text-right font-mono">
                    {formatCurrency(dimensionalBS.reconciliation.equityVariance)}
                  </td>
                  <td className="px-4 py-2 text-center">
                    {Math.abs(dimensionalBS.reconciliation.equityVariance) <
                    0.01 ? (
                      <span className="text-green-600">✓ Match</span>
                    ) : (
                      <span className="text-red-600">✗ Variance</span>
                    )}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          {dimensionalBS.reconciliation.isReconciled ? (
            <div className="mt-4 flex items-center text-green-700">
              <CheckCircle className="w-5 h-5 mr-2" />
              <span className="font-semibold">
                All account types reconciled with trial balance
              </span>
            </div>
          ) : (
            <div className="mt-4 flex items-center text-yellow-700">
              <AlertTriangle className="w-5 h-5 mr-2" />
              <span className="font-semibold">
                Variances detected - review unclassified items
              </span>
            </div>
          )}
        </div>
      )}

      {/* Unclassified Accounts Modal */}
      {showUnclassifiedModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-6xl w-full mx-4 max-h-[90vh] flex flex-col">
            {/* Modal Header */}
            <div className="flex items-center justify-between p-6 border-b">
              <h3 className="text-xl font-bold">
                Unclassified {unclassifiedAccountType} Accounts
              </h3>
              <button
                onClick={() => setShowUnclassifiedModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-6">
              {loadingUnclassified ? (
                <div className="text-center py-8">
                  <p className="text-gray-600">Loading accounts...</p>
                </div>
              ) : unclassifiedAccounts.length === 0 ? (
                <div className="text-center py-8">
                  <p className="text-gray-600">No unclassified accounts found.</p>
                </div>
              ) : (
                <>
                  <div className="mb-4">
                    <p className="text-sm text-gray-600">
                      Found {unclassifiedAccounts.length} account(s) missing
                      balanceSheetCategory tags
                    </p>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse">
                      <thead>
                        <tr className="bg-gray-100 border-b">
                          <th className="px-4 py-2 text-left text-sm font-semibold">
                            Company
                          </th>
                          <th className="px-4 py-2 text-left text-sm font-semibold">
                            Account Code
                          </th>
                          <th className="px-4 py-2 text-left text-sm font-semibold">
                            Account Name
                          </th>
                          <th className="px-4 py-2 text-right text-sm font-semibold">
                            Balance
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {unclassifiedAccounts.map((account, idx) => (
                          <tr key={idx} className="border-b hover:bg-gray-50">
                            <td className="px-4 py-2 text-sm">
                              {account.companyName}
                            </td>
                            <td className="px-4 py-2 text-sm font-mono">
                              {account.accountCode}
                            </td>
                            <td className="px-4 py-2 text-sm">
                              {account.accountName}
                            </td>
                            <td className="px-4 py-2 text-sm text-right font-mono font-semibold">
                              {formatCurrency(account.balance)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="bg-gray-100 font-bold">
                          <td colSpan={3} className="px-4 py-2 text-sm text-right">
                            Total:
                          </td>
                          <td className="px-4 py-2 text-sm text-right font-mono">
                            {formatCurrency(
                              unclassifiedAccounts.reduce(
                                (sum, acc) => sum + acc.balance,
                                0
                              )
                            )}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </>
              )}
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-end p-6 border-t bg-gray-50">
              <button
                onClick={() => setShowUnclassifiedModal(false)}
                className="px-4 py-2 bg-gray-600 text-white rounded hover:bg-gray-700"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Category Accounts Modal */}
      {showCategoryModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-6xl w-full mx-4 max-h-[90vh] flex flex-col">
            {/* Modal Header */}
            <div className="flex items-center justify-between p-6 border-b">
              <h3 className="text-xl font-bold">
                {selectedCategory} - Account Details
              </h3>
              <button
                onClick={() => setShowCategoryModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-6">
              {loadingCategory ? (
                <div className="text-center py-8">
                  <p className="text-gray-600">Loading accounts...</p>
                </div>
              ) : categoryAccounts.length === 0 ? (
                <div className="text-center py-8">
                  <p className="text-gray-600">No accounts found for this category.</p>
                </div>
              ) : (
                <>
                  <div className="mb-4">
                    <p className="text-sm text-gray-600">
                      {categoryAccounts.length} consolidated account(s) in {selectedCategory}
                    </p>
                    <p className="text-xs text-gray-500 mt-1">
                      Click on an account to expand company breakdown
                    </p>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse">
                      <thead>
                        <tr className="bg-gray-100 border-b">
                          <th className="px-4 py-2 text-left text-sm font-semibold w-8"></th>
                          <th className="px-4 py-2 text-left text-sm font-semibold">
                            Account Code
                          </th>
                          <th className="px-4 py-2 text-left text-sm font-semibold">
                            Account Name
                          </th>
                          <th className="px-4 py-2 text-right text-sm font-semibold">
                            Current
                          </th>
                          {hasComparative && (
                            <>
                              <th className="px-4 py-2 text-right text-sm font-semibold">
                                Comparative
                              </th>
                              <th className="px-4 py-2 text-right text-sm font-semibold">
                                Variance
                              </th>
                            </>
                          )}
                        </tr>
                      </thead>
                      <tbody>
                        {categoryAccounts.map((account, idx) => {
                          const isExpanded = expandedAccounts.has(account.accountCode);
                          const hasBreakdown = account.companyBreakdown && account.companyBreakdown.length > 0;

                          return (
                            <React.Fragment key={idx}>
                              {/* Main Account Row */}
                              <tr
                                className={`border-b hover:bg-gray-50 ${hasBreakdown ? 'cursor-pointer' : ''}`}
                                onClick={() => {
                                  if (hasBreakdown) {
                                    const newExpanded = new Set(expandedAccounts);
                                    if (isExpanded) {
                                      newExpanded.delete(account.accountCode);
                                    } else {
                                      newExpanded.add(account.accountCode);
                                    }
                                    setExpandedAccounts(newExpanded);
                                  }
                                }}
                              >
                                <td className="px-4 py-2 text-sm">
                                  {hasBreakdown ? (
                                    isExpanded ? (
                                      <ChevronDown className="w-4 h-4 text-gray-500" />
                                    ) : (
                                      <ChevronRight className="w-4 h-4 text-gray-500" />
                                    )
                                  ) : null}
                                </td>
                                <td className="px-4 py-2 text-sm font-mono font-medium">
                                  {account.accountCode}
                                </td>
                                <td className="px-4 py-2 text-sm">
                                  {account.accountName}
                                </td>
                                <td className="px-4 py-2 text-sm text-right font-mono font-semibold">
                                  {formatCurrency(account.currentBalance)}
                                </td>
                                {hasComparative && (
                                  <>
                                    <td className="px-4 py-2 text-sm text-right font-mono text-gray-600">
                                      {formatCurrency(account.comparativeBalance)}
                                    </td>
                                    <td className={`px-4 py-2 text-sm text-right font-mono ${(account.variance || 0) > 0 ? 'text-green-600' : (account.variance || 0) < 0 ? 'text-red-600' : ''}`}>
                                      {account.variance !== undefined ? formatCurrency(account.variance) : '-'}
                                    </td>
                                  </>
                                )}
                              </tr>

                              {/* Company Breakdown Rows (when expanded) */}
                              {isExpanded && account.companyBreakdown.map((company, cIdx) => (
                                <tr key={`${idx}-${cIdx}`} className="bg-blue-50 border-b">
                                  <td className="px-4 py-1"></td>
                                  <td className="px-4 py-1 text-xs text-gray-500 pl-8" colSpan={2}>
                                    <span className="font-medium">{company.companyName}</span>
                                    <span className="text-gray-400 ml-2">
                                      ({company.originalCurrency}) @ {company.exchangeRate.toFixed(4)}
                                    </span>
                                    {company.originalCurrency !== currency && (
                                      <span className="text-gray-400 ml-2">
                                        Original: {new Intl.NumberFormat("en-US", {
                                          style: "currency",
                                          currency: company.originalCurrency,
                                          minimumFractionDigits: 0,
                                          maximumFractionDigits: 0,
                                        }).format(company.originalBalance)}
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-4 py-1 text-xs text-right font-mono text-gray-600">
                                    {formatCurrency(company.translatedBalance)}
                                  </td>
                                  {hasComparative && (
                                    <>
                                      <td className="px-4 py-1 text-xs text-right font-mono text-gray-400">-</td>
                                      <td className="px-4 py-1 text-xs text-right font-mono text-gray-400">-</td>
                                    </>
                                  )}
                                </tr>
                              ))}
                            </React.Fragment>
                          );
                        })}
                      </tbody>
                      <tfoot>
                        <tr className="bg-gray-100 font-bold">
                          <td></td>
                          <td colSpan={2} className="px-4 py-2 text-sm text-right">
                            Total:
                          </td>
                          <td className="px-4 py-2 text-sm text-right font-mono">
                            {formatCurrency(
                              categoryAccounts.reduce(
                                (sum, acc) => sum + acc.currentBalance,
                                0
                              )
                            )}
                          </td>
                          {hasComparative && (
                            <>
                              <td className="px-4 py-2 text-sm text-right font-mono text-gray-600">
                                {formatCurrency(
                                  categoryAccounts.reduce(
                                    (sum, acc) => sum + (acc.comparativeBalance || 0),
                                    0
                                  )
                                )}
                              </td>
                              <td className="px-4 py-2 text-sm text-right font-mono">
                                {formatCurrency(
                                  categoryAccounts.reduce(
                                    (sum, acc) => sum + (acc.variance || 0),
                                    0
                                  )
                                )}
                              </td>
                            </>
                          )}
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </>
              )}
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-end p-6 border-t bg-gray-50">
              <button
                onClick={() => setShowCategoryModal(false)}
                className="px-4 py-2 bg-gray-600 text-white rounded hover:bg-gray-700"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
