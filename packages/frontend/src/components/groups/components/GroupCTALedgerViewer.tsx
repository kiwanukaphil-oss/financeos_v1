import React, { useState, useEffect } from "react";
import {
  Plus,
  Download,
  Lock,
  Unlock,
  FileText,
  AlertCircle,
  TrendingUp,
  Edit,
  Trash2,
} from "lucide-react";
import { API_URL, getAuthHeaders } from "../../../services/api";
import { EditCTAEntryModal } from "../modals/EditCTAEntryModal";
import { DeleteCTAEntryModal } from "../modals/DeleteCTAEntryModal";
import { YearEndCloseCTAModal } from "../modals/YearEndCloseCTAModal";

interface CTALedgerEntry {
  id: string;
  consolidationGroupId: string;
  period: string;
  postingDate: string;
  description: string;
  debit: number;
  credit: number;
  runningBalance: number;
  openingRetranslationCTA: number | null;
  currentPeriodCTA: number | null;
  postingType: string;
  sourceReference: string | null;
  isLocked: boolean;
  lockedAt: string | null;
  lockedBy: string | null;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string | null;
  notes: string | null;
}

interface GroupCTALedgerViewerProps {
  groupId: string;
  groupName: string;
  consolidationCurrency: string;
  onOpeningBalanceClick?: () => void;
  onManualEntryClick?: () => void;
}

export const GroupCTALedgerViewer: React.FC<GroupCTALedgerViewerProps> = ({
  groupId,
  groupName,
  consolidationCurrency,
  onOpeningBalanceClick,
  onManualEntryClick,
}) => {
  const [entries, setEntries] = useState<CTALedgerEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [periodStart, setPeriodStart] = useState<string>("");
  const [periodEnd, setPeriodEnd] = useState<string>("");
  const [postingTypeFilter, setPostingTypeFilter] = useState<string>("all");
  const [runningBalance, setRunningBalance] = useState<number>(0);
  const [editingEntry, setEditingEntry] = useState<CTALedgerEntry | null>(null);
  const [deletingEntry, setDeletingEntry] = useState<CTALedgerEntry | null>(null);
  const [isYearEndCloseModalOpen, setIsYearEndCloseModalOpen] = useState(false);

  useEffect(() => {
    fetchLedgerEntries();
  }, [groupId, periodStart, periodEnd, postingTypeFilter]);

  const fetchLedgerEntries = async () => {
    setLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams();
      if (periodStart) params.append("periodStart", periodStart);
      if (periodEnd) params.append("periodEnd", periodEnd);
      if (postingTypeFilter !== "all")
        params.append("postingType", postingTypeFilter);

      const response = await fetch(
        `${API_URL}/api/group-ledger/cta/${groupId}?${params.toString()}`,
        { headers: getAuthHeaders() }
      );

      if (!response.ok) {
        throw new Error(`Failed to fetch CTA ledger: ${response.statusText}`);
      }

      const data = await response.json();
      setEntries(data.entries || []);

      // Calculate running balance (last entry's running balance)
      if (data.entries && data.entries.length > 0) {
        const lastEntry = data.entries[data.entries.length - 1];
        setRunningBalance(lastEntry.runningBalance);
      }
    } catch (err: any) {
      console.error("Error fetching CTA ledger:", err);
      setError(err.message || "Failed to fetch CTA ledger");
    } finally {
      setLoading(false);
    }
  };

  const exportToExcel = () => {
    const headers = [
      "Date",
      "Period",
      "Description",
      "Debit",
      "Credit",
      "Balance",
      "Opening Retranslation",
      "Current Period CTA",
      "Type",
      "Status",
      "Created By",
      "Notes",
    ];

    const rows = entries.map((entry) => [
      new Date(entry.postingDate).toLocaleDateString(),
      entry.period,
      entry.description,
      entry.debit.toFixed(2),
      entry.credit.toFixed(2),
      entry.runningBalance.toFixed(2),
      entry.openingRetranslationCTA?.toFixed(2) || "",
      entry.currentPeriodCTA?.toFixed(2) || "",
      entry.postingType,
      entry.isLocked ? "Locked" : "Open",
      entry.createdBy,
      entry.notes || "",
    ]);

    const csv = [headers, ...rows].map((row) => row.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `CTA_Ledger_${groupName}_${new Date().toISOString()}.csv`;
    a.click();
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-US", {
      style: "decimal",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Math.abs(amount));
  };

  const getPostingTypeBadge = (type: string) => {
    const badges: Record<string, { color: string; label: string }> = {
      opening_balance: { color: "bg-blue-100 text-blue-800", label: "Opening" },
      monthly_cta: { color: "bg-purple-100 text-purple-800", label: "Monthly CTA" },
      manual_adjustment: {
        color: "bg-yellow-100 text-yellow-800",
        label: "Adjustment",
      },
    };

    const badge = badges[type] || {
      color: "bg-gray-100 text-gray-800",
      label: type,
    };
    return (
      <span
        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${badge.color}`}
      >
        {badge.label}
      </span>
    );
  };

  const handleEditSuccess = () => {
    setEditingEntry(null);
    fetchLedgerEntries(); // Refresh the list
  };

  const handleDeleteSuccess = () => {
    setDeletingEntry(null);
    fetchLedgerEntries(); // Refresh the list
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-purple-600"></div>
          <p className="mt-2 text-sm text-gray-500">Loading CTA Ledger...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-md bg-red-50 p-4">
        <div className="flex">
          <AlertCircle className="h-5 w-5 text-red-400" />
          <div className="ml-3">
            <h3 className="text-sm font-medium text-red-800">Error</h3>
            <p className="mt-2 text-sm text-red-700">{error}</p>
            <button
              onClick={fetchLedgerEntries}
              className="mt-3 text-sm font-medium text-red-800 hover:text-red-900"
            >
              Try again
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">
            CTA (Cumulative Translation Adjustment) Ledger
          </h2>
          <p className="text-sm text-gray-500">{groupName}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={onOpeningBalanceClick}
            className="inline-flex items-center px-3 py-2 border border-gray-300 shadow-sm text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50"
          >
            <Plus className="h-4 w-4 mr-2" />
            Opening Balance
          </button>
          <button
            onClick={onManualEntryClick}
            className="inline-flex items-center px-3 py-2 border border-gray-300 shadow-sm text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50"
          >
            <FileText className="h-4 w-4 mr-2" />
            Manual Entry
          </button>
          <button
            onClick={() => setIsYearEndCloseModalOpen(true)}
            className="inline-flex items-center px-3 py-2 border border-purple-300 shadow-sm text-sm font-medium rounded-md text-purple-700 bg-purple-50 hover:bg-purple-100"
          >
            <Lock className="h-4 w-4 mr-2" />
            Close Year-End
          </button>
          <button
            onClick={exportToExcel}
            className="inline-flex items-center px-3 py-2 border border-gray-300 shadow-sm text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50"
          >
            <Download className="h-4 w-4 mr-2" />
            Export
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-lg shadow-sm border border-gray-200">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Period Start
            </label>
            <input
              type="month"
              value={periodStart}
              onChange={(e) => setPeriodStart(e.target.value)}
              className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-purple-500 focus:border-purple-500 sm:text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Period End
            </label>
            <input
              type="month"
              value={periodEnd}
              onChange={(e) => setPeriodEnd(e.target.value)}
              className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-purple-500 focus:border-purple-500 sm:text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Posting Type
            </label>
            <select
              value={postingTypeFilter}
              onChange={(e) => setPostingTypeFilter(e.target.value)}
              className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-purple-500 focus:border-purple-500 sm:text-sm"
            >
              <option value="all">All Types</option>
              <option value="opening_balance">Opening Balance</option>
              <option value="monthly_cta">Monthly CTA</option>
              <option value="manual_adjustment">Manual Adjustments</option>
            </select>
          </div>
        </div>
      </div>

      {/* Ledger Table */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Date
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Period
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Description
                </th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Debit
                </th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Credit
                </th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Balance
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Type
                </th>
                <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Status
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Created By
                </th>
                <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {entries.length === 0 ? (
                <tr>
                  <td
                    colSpan={10}
                    className="px-4 py-8 text-center text-sm text-gray-500"
                  >
                    No CTA ledger entries found. CTA will be auto-posted when TB runs.
                  </td>
                </tr>
              ) : (
                entries.map((entry) => (
                  <tr
                    key={entry.id}
                    className={`hover:bg-gray-50 ${
                      entry.isLocked ? "bg-gray-50" : ""
                    }`}
                  >
                    <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">
                      {new Date(entry.postingDate).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">
                      {entry.period}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-900">
                      {entry.description}
                      {entry.notes && (
                        <p className="text-xs text-gray-500 mt-1">
                          {entry.notes}
                        </p>
                      )}
                      {(entry.openingRetranslationCTA || entry.currentPeriodCTA) && (
                        <div className="text-xs text-purple-600 mt-1">
                          {entry.openingRetranslationCTA && (
                            <span className="mr-2">
                              Opening: {formatCurrency(entry.openingRetranslationCTA)}
                            </span>
                          )}
                          {entry.currentPeriodCTA && (
                            <span>
                              Current: {formatCurrency(entry.currentPeriodCTA)}
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-sm text-right text-gray-900 font-mono">
                      {entry.debit > 0
                        ? formatCurrency(entry.debit)
                        : ""}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-sm text-right text-gray-900 font-mono">
                      {entry.credit > 0
                        ? formatCurrency(entry.credit)
                        : ""}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-sm text-right font-semibold font-mono">
                      <span
                        className={
                          entry.runningBalance >= 0
                            ? "text-purple-600"
                            : "text-red-600"
                        }
                      >
                        {formatCurrency(entry.runningBalance)}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-sm">
                      {getPostingTypeBadge(entry.postingType)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-center">
                      {entry.isLocked ? (
                        <Lock className="h-4 w-4 text-gray-400 inline" />
                      ) : (
                        <Unlock className="h-4 w-4 text-green-500 inline" />
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">
                      {entry.createdBy}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-center text-sm">
                      {!entry.isLocked && (
                        <div className="flex items-center justify-center gap-2">
                          <button
                            onClick={() => setEditingEntry(entry)}
                            className="text-purple-600 hover:text-purple-900"
                            title="Edit entry"
                          >
                            <Edit className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => setDeletingEntry(entry)}
                            className="text-red-600 hover:text-red-900"
                            title="Delete entry"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                      {entry.isLocked && (
                        <span className="text-xs text-gray-400 italic">Locked</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Running Balance Summary */}
      <div className="bg-gradient-to-r from-purple-50 to-pink-50 rounded-lg p-4 border border-purple-200">
        <div className="flex items-center justify-between">
          <div className="flex items-center">
            <TrendingUp className="h-5 w-5 text-purple-600 mr-2" />
            <span className="text-sm font-medium text-gray-700">
              Cumulative Translation Adjustment (CTA)
            </span>
          </div>
          <div className="text-right">
            <div className="text-2xl font-bold text-purple-900 font-mono">
              {formatCurrency(runningBalance)} {consolidationCurrency}
            </div>
            <div className="text-xs text-purple-600">
              {entries.length} ledger entries
            </div>
          </div>
        </div>
      </div>

      {/* Edit Entry Modal */}
      {editingEntry && (
        <EditCTAEntryModal
          isOpen={!!editingEntry}
          onClose={() => setEditingEntry(null)}
          entry={editingEntry}
          consolidationCurrency={consolidationCurrency}
          onSuccess={handleEditSuccess}
        />
      )}

      {/* Delete Entry Modal */}
      {deletingEntry && (
        <DeleteCTAEntryModal
          isOpen={!!deletingEntry}
          onClose={() => setDeletingEntry(null)}
          entry={deletingEntry}
          consolidationCurrency={consolidationCurrency}
          onSuccess={handleDeleteSuccess}
        />
      )}

      {/* Year-End Close Modal */}
      <YearEndCloseCTAModal
        isOpen={isYearEndCloseModalOpen}
        onClose={() => setIsYearEndCloseModalOpen(false)}
        groupId={groupId}
        groupName={groupName}
        consolidationCurrency={consolidationCurrency}
        onSuccess={() => {
          setIsYearEndCloseModalOpen(false);
          fetchLedgerEntries(); // Refresh the ledger after closing
        }}
      />
    </div>
  );
};
