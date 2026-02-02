// FILE: packages/frontend/src/components/groups/components/StructuredPLViewer.tsx
// Structured P&L Display Component - Standard Income Statement Format

import React, { useState } from "react";
import { AlertTriangle, CheckCircle, TrendingUp, TrendingDown, Search, X } from "lucide-react";
import { API_URL, getAuthHeaders } from "../../../services/api";

interface StructuredPLViewerProps {
  dimensionalPL: any;
}

interface UnclassifiedTransaction {
  transactionId: string;
  transactionDate: string;
  accountCode: string;
  accountName: string;
  description: string;
  debit: number;
  credit: number;
  netAmount: number;
  companyId: string;
  companyName: string;
}

export const StructuredPLViewer: React.FC<StructuredPLViewerProps> = ({
  dimensionalPL,
}) => {
  const [showUnclassifiedModal, setShowUnclassifiedModal] = useState(false);
  const [unclassifiedCategory, setUnclassifiedCategory] = useState<"Revenue" | "Expense" | null>(null);
  const [unclassifiedTransactions, setUnclassifiedTransactions] = useState<UnclassifiedTransaction[]>([]);
  const [loadingUnclassified, setLoadingUnclassified] = useState(false);

  if (!dimensionalPL) {
    return (
      <div className="text-center py-12">
        <AlertTriangle className="w-12 h-12 text-yellow-500 mx-auto mb-4" />
        <p className="text-gray-600">Dimensional P&L data not available</p>
      </div>
    );
  }

  const currency = dimensionalPL.consolidationCurrency;

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);
  };

  const fetchUnclassifiedTransactions = async (category: "Revenue" | "Expense") => {
    setLoadingUnclassified(true);
    setUnclassifiedCategory(category);
    setShowUnclassifiedModal(true);

    try {
      const response = await fetch(
        `${API_URL}/api/fs-templates/dimensional-pl/unclassified`,
        {
          method: "POST",
          headers: getAuthHeaders(),
          body: JSON.stringify({
            consolidationGroupId: dimensionalPL.consolidationGroupId,
            companyId: dimensionalPL.companyId,
            periodEnd: dimensionalPL.periodEnd,
            category,
          }),
        }
      );

      const data = await response.json();
      if (data.success) {
        setUnclassifiedTransactions(data.transactions);
      } else {
        console.error("Failed to fetch unclassified transactions:", data.message);
      }
    } catch (error) {
      console.error("Error fetching unclassified transactions:", error);
    } finally {
      setLoadingUnclassified(false);
    }
  };

  const formatPeriod = (period: string): string => {
    const [year, month] = period.split("-");
    const date = new Date(parseInt(year), parseInt(month) - 1);
    return date.toLocaleDateString("en-US", { month: "short", year: "numeric" });
  };

  // Extract expense line items by function
  const getExpenseByFunction = (func: string): number => {
    const item = dimensionalPL.sections.expenses.lineItems.find(
      (item: any) => item.dimensionValue === func
    );
    return item ? item.currentAmount : 0;
  };

  // Calculate totals
  const totalRevenue = dimensionalPL.sections.revenue.sectionTotal;
  const cogs = getExpenseByFunction("COGS");
  const grossProfit = totalRevenue + cogs; // COGS is negative

  // Check for unclassified items (need this before calculating totals)
  const unclassifiedRevenue = dimensionalPL.sections.revenue.unclassified?.currentAmount || 0;
  const unclassifiedExpenses = dimensionalPL.sections.expenses.unclassified?.currentAmount || 0;

  const rd = getExpenseByFunction("RD");
  const sm = getExpenseByFunction("SM");
  const ga = getExpenseByFunction("GA");
  const depr = getExpenseByFunction("DEPR");
  const other = getExpenseByFunction("OTHER");
  const totalOpex = rd + sm + ga + depr + other + unclassifiedExpenses;

  const ebit = grossProfit + totalOpex; // Opex is negative

  const interest = getExpenseByFunction("INT");
  const ebt = ebit + interest; // Interest is negative

  const tax = getExpenseByFunction("TAX");
  const netIncome = ebt + tax; // Tax is negative

  const grossMargin = totalRevenue !== 0 ? (grossProfit / totalRevenue) * 100 : 0;
  const ebitMargin = totalRevenue !== 0 ? (ebit / totalRevenue) * 100 : 0;
  const netMargin = totalRevenue !== 0 ? (netIncome / totalRevenue) * 100 : 0;
  const hasUnclassified = Math.abs(unclassifiedRevenue) > 0.01 || Math.abs(unclassifiedExpenses) > 0.01;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-lg shadow p-6">
        <h3 className="text-2xl font-bold text-center mb-2">
          INCOME STATEMENT
        </h3>
        <div className="text-center text-gray-600">
          <div>For the Period Ended: {formatPeriod(dimensionalPL.periodEnd)}</div>
          <div className="text-sm">Currency: {currency}</div>
        </div>
      </div>

      {/* Warnings */}
      {hasUnclassified && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
          <div className="flex items-start space-x-2">
            <AlertTriangle className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-medium text-yellow-800">Unclassified Items Detected</p>
              <p className="text-sm text-yellow-700 mt-1">
                Some transactions are missing dimension tags. Unclassified amounts:
              </p>
              <ul className="text-sm text-yellow-700 mt-2 list-disc list-inside">
                {Math.abs(unclassifiedRevenue) > 0.01 && (
                  <li>Revenue: {formatCurrency(unclassifiedRevenue)}</li>
                )}
                {Math.abs(unclassifiedExpenses) > 0.01 && (
                  <li>Expenses: {formatCurrency(unclassifiedExpenses)}</li>
                )}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* P&L Statement */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        <table className="w-full">
          <tbody>
            {/* Revenue Section */}
            <tr className="bg-blue-50">
              <td className="px-6 py-3 font-bold text-lg" colSpan={2}>
                REVENUE
              </td>
            </tr>
            {dimensionalPL.sections.revenue.lineItems.map((item: any, idx: number) => (
              <tr key={idx} className="border-b hover:bg-gray-50">
                <td className="px-8 py-2 text-gray-700">{item.dimensionValue}</td>
                <td className="px-6 py-2 text-right font-mono">
                  {formatCurrency(item.currentAmount)}
                </td>
              </tr>
            ))}
            {Math.abs(unclassifiedRevenue) > 0.01 && (
              <tr className="border-b bg-yellow-50 hover:bg-yellow-100">
                <td className="px-8 py-2">
                  <button
                    onClick={() => fetchUnclassifiedTransactions("Revenue")}
                    className="flex items-center space-x-2 text-yellow-700 hover:text-yellow-900"
                  >
                    <Search className="w-4 h-4" />
                    <span>⚠ Unclassified</span>
                  </button>
                </td>
                <td className="px-6 py-2 text-right font-mono text-yellow-700">
                  {formatCurrency(unclassifiedRevenue)}
                </td>
              </tr>
            )}
            <tr className="bg-blue-100 font-bold border-t-2 border-blue-600">
              <td className="px-6 py-3">Total Revenue</td>
              <td className="px-6 py-3 text-right font-mono text-lg">
                {formatCurrency(totalRevenue)}
              </td>
            </tr>

            {/* Cost of Revenue */}
            <tr className="bg-red-50">
              <td className="px-6 py-3 font-bold text-lg" colSpan={2}>
                COST OF REVENUE
              </td>
            </tr>
            <tr className="border-b hover:bg-gray-50">
              <td className="px-8 py-2 text-gray-700">Cost of Goods Sold (COGS)</td>
              <td className="px-6 py-2 text-right font-mono text-red-600">
                {formatCurrency(cogs)}
              </td>
            </tr>

            {/* Gross Profit */}
            <tr className="bg-green-100 font-bold border-t-2 border-green-600">
              <td className="px-6 py-3">
                Gross Profit{" "}
                <span className="text-sm font-normal text-gray-600">
                  ({grossMargin.toFixed(1)}% margin)
                </span>
              </td>
              <td className="px-6 py-3 text-right font-mono text-lg">
                {formatCurrency(grossProfit)}
              </td>
            </tr>

            {/* Operating Expenses */}
            <tr className="bg-orange-50">
              <td className="px-6 py-3 font-bold text-lg" colSpan={2}>
                OPERATING EXPENSES
              </td>
            </tr>
            {rd !== 0 && (
              <tr className="border-b hover:bg-gray-50">
                <td className="px-8 py-2 text-gray-700">Research & Development (R&D)</td>
                <td className="px-6 py-2 text-right font-mono text-red-600">
                  {formatCurrency(rd)}
                </td>
              </tr>
            )}
            {sm !== 0 && (
              <tr className="border-b hover:bg-gray-50">
                <td className="px-8 py-2 text-gray-700">Sales & Marketing (S&M)</td>
                <td className="px-6 py-2 text-right font-mono text-red-600">
                  {formatCurrency(sm)}
                </td>
              </tr>
            )}
            {ga !== 0 && (
              <tr className="border-b hover:bg-gray-50">
                <td className="px-8 py-2 text-gray-700">General & Administrative (G&A)</td>
                <td className="px-6 py-2 text-right font-mono text-red-600">
                  {formatCurrency(ga)}
                </td>
              </tr>
            )}
            {depr !== 0 && (
              <tr className="border-b hover:bg-gray-50">
                <td className="px-8 py-2 text-gray-700">Depreciation & Amortization</td>
                <td className="px-6 py-2 text-right font-mono text-red-600">
                  {formatCurrency(depr)}
                </td>
              </tr>
            )}
            {other !== 0 && (
              <tr className="border-b hover:bg-gray-50">
                <td className="px-8 py-2 text-gray-700">Other Operating Expenses</td>
                <td className="px-6 py-2 text-right font-mono text-red-600">
                  {formatCurrency(other)}
                </td>
              </tr>
            )}
            {Math.abs(unclassifiedExpenses) > 0.01 && (
              <tr className="border-b bg-yellow-50 hover:bg-yellow-100">
                <td className="px-8 py-2">
                  <button
                    onClick={() => fetchUnclassifiedTransactions("Expense")}
                    className="flex items-center space-x-2 text-yellow-700 hover:text-yellow-900"
                  >
                    <Search className="w-4 h-4" />
                    <span>⚠ Unclassified Expenses</span>
                  </button>
                </td>
                <td className="px-6 py-2 text-right font-mono text-yellow-700">
                  {formatCurrency(unclassifiedExpenses)}
                </td>
              </tr>
            )}
            <tr className="bg-orange-100 font-semibold border-t">
              <td className="px-6 py-2">Total Operating Expenses</td>
              <td className="px-6 py-2 text-right font-mono">
                {formatCurrency(totalOpex)}
              </td>
            </tr>

            {/* EBIT */}
            <tr className="bg-purple-100 font-bold border-t-2 border-purple-600">
              <td className="px-6 py-3">
                EBIT (Operating Income){" "}
                <span className="text-sm font-normal text-gray-600">
                  ({ebitMargin.toFixed(1)}% margin)
                </span>
              </td>
              <td className="px-6 py-3 text-right font-mono text-lg">
                {formatCurrency(ebit)}
              </td>
            </tr>

            {/* Interest Expense */}
            {interest !== 0 && (
              <>
                <tr className="bg-gray-50">
                  <td className="px-6 py-2 font-semibold" colSpan={2}>
                    NON-OPERATING ITEMS
                  </td>
                </tr>
                <tr className="border-b hover:bg-gray-50">
                  <td className="px-8 py-2 text-gray-700">Interest Expense</td>
                  <td className="px-6 py-2 text-right font-mono text-red-600">
                    {formatCurrency(interest)}
                  </td>
                </tr>
              </>
            )}

            {/* EBT */}
            <tr className="bg-indigo-100 font-bold border-t-2 border-indigo-600">
              <td className="px-6 py-3">Earnings Before Tax (EBT)</td>
              <td className="px-6 py-3 text-right font-mono text-lg">
                {formatCurrency(ebt)}
              </td>
            </tr>

            {/* Income Tax */}
            {tax !== 0 && (
              <tr className="border-b hover:bg-gray-50">
                <td className="px-8 py-2 text-gray-700">Income Tax Expense</td>
                <td className="px-6 py-2 text-right font-mono text-red-600">
                  {formatCurrency(tax)}
                </td>
              </tr>
            )}

            {/* Net Income */}
            <tr className="bg-green-200 font-bold border-t-4 border-green-700">
              <td className="px-6 py-4 text-xl">
                NET INCOME{" "}
                <span className="text-sm font-normal text-gray-700">
                  ({netMargin.toFixed(1)}% margin)
                </span>
              </td>
              <td className="px-6 py-4 text-right font-mono text-2xl">
                <div className="flex items-center justify-end space-x-2">
                  {netIncome >= 0 ? (
                    <TrendingUp className="w-6 h-6 text-green-700" />
                  ) : (
                    <TrendingDown className="w-6 h-6 text-red-700" />
                  )}
                  <span className={netIncome >= 0 ? "text-green-700" : "text-red-700"}>
                    {formatCurrency(netIncome)}
                  </span>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Key Metrics Summary */}
      <div className="bg-white rounded-lg shadow p-6">
        <h4 className="font-bold text-lg mb-4">Key Metrics</h4>
        <div className="grid grid-cols-3 gap-4">
          <div className="bg-blue-50 p-4 rounded-lg">
            <div className="text-sm text-gray-600 mb-1">Gross Margin</div>
            <div className="text-2xl font-bold text-blue-600">
              {grossMargin.toFixed(1)}%
            </div>
          </div>
          <div className="bg-purple-50 p-4 rounded-lg">
            <div className="text-sm text-gray-600 mb-1">EBIT Margin</div>
            <div className="text-2xl font-bold text-purple-600">
              {ebitMargin.toFixed(1)}%
            </div>
          </div>
          <div className="bg-green-50 p-4 rounded-lg">
            <div className="text-sm text-gray-600 mb-1">Net Margin</div>
            <div className="text-2xl font-bold text-green-600">
              {netMargin.toFixed(1)}%
            </div>
          </div>
        </div>
      </div>

      {/* Reconciliation Status */}
      {dimensionalPL.reconciliation && (
        <div className="bg-white rounded-lg shadow p-6">
          <h4 className="font-bold text-lg mb-4">Reconciliation Status</h4>
          <div className="flex items-center space-x-3">
            {dimensionalPL.reconciliation.isReconciled ? (
              <>
                <CheckCircle className="w-6 h-6 text-green-600" />
                <span className="text-green-600 font-medium">
                  ✓ Reconciled with Trial Balance
                </span>
              </>
            ) : (
              <>
                <AlertTriangle className="w-6 h-6 text-yellow-600" />
                <span className="text-yellow-600 font-medium">
                  ⚠ Variance Detected - Some items may be untagged
                </span>
              </>
            )}
          </div>
          {!dimensionalPL.reconciliation.isReconciled && (
            <div className="mt-3 text-sm text-gray-600">
              <div>Revenue variance: {formatCurrency(dimensionalPL.reconciliation.revenueVariance)}</div>
              <div>Expense variance: {formatCurrency(dimensionalPL.reconciliation.expenseVariance)}</div>
            </div>
          )}
        </div>
      )}

      {/* Unclassified Transactions Modal */}
      {showUnclassifiedModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-6xl w-full mx-4 max-h-[90vh] flex flex-col">
            {/* Modal Header */}
            <div className="flex items-center justify-between p-6 border-b">
              <h3 className="text-xl font-bold">
                Unclassified {unclassifiedCategory} Transactions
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
                  <p className="text-gray-600">Loading transactions...</p>
                </div>
              ) : unclassifiedTransactions.length === 0 ? (
                <div className="text-center py-8">
                  <p className="text-gray-600">No unclassified transactions found.</p>
                </div>
              ) : (
                <>
                  <div className="mb-4">
                    <p className="text-sm text-gray-600">
                      Found {unclassifiedTransactions.length} transaction line(s) missing{" "}
                      {unclassifiedCategory === "Revenue" ? "revenueType" : "expenseFunction"} tags
                    </p>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse">
                      <thead>
                        <tr className="bg-gray-100 border-b">
                          <th className="px-4 py-2 text-left text-sm font-semibold">Date</th>
                          <th className="px-4 py-2 text-left text-sm font-semibold">Company</th>
                          <th className="px-4 py-2 text-left text-sm font-semibold">Account</th>
                          <th className="px-4 py-2 text-left text-sm font-semibold">Description</th>
                          <th className="px-4 py-2 text-right text-sm font-semibold">Debit</th>
                          <th className="px-4 py-2 text-right text-sm font-semibold">Credit</th>
                          <th className="px-4 py-2 text-right text-sm font-semibold">Net Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {unclassifiedTransactions.map((txn, idx) => (
                          <tr key={idx} className="border-b hover:bg-gray-50">
                            <td className="px-4 py-2 text-sm">
                              {new Date(txn.transactionDate).toLocaleDateString()}
                            </td>
                            <td className="px-4 py-2 text-sm">{txn.companyName}</td>
                            <td className="px-4 py-2 text-sm">
                              <div>{txn.accountCode}</div>
                              <div className="text-xs text-gray-500">{txn.accountName}</div>
                            </td>
                            <td className="px-4 py-2 text-sm">{txn.description}</td>
                            <td className="px-4 py-2 text-sm text-right font-mono">
                              {txn.debit > 0 ? formatCurrency(txn.debit) : "-"}
                            </td>
                            <td className="px-4 py-2 text-sm text-right font-mono">
                              {txn.credit > 0 ? formatCurrency(txn.credit) : "-"}
                            </td>
                            <td className="px-4 py-2 text-sm text-right font-mono font-semibold">
                              {formatCurrency(txn.netAmount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="bg-gray-100 font-bold">
                          <td colSpan={6} className="px-4 py-2 text-sm text-right">
                            Total:
                          </td>
                          <td className="px-4 py-2 text-sm text-right font-mono">
                            {formatCurrency(
                              unclassifiedTransactions.reduce((sum, txn) => sum + txn.netAmount, 0)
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
    </div>
  );
};
