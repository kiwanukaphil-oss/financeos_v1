// FILE: packages/frontend/src/components/gl/tabs/JournalEntriesTab.tsx
// Journal Entries - Manual journal entry creation and management

import React, { useState, useEffect } from "react";
import {
  BookOpen,
  Plus,
  Search,
  Eye,
  Edit,
  Trash2,
  Send,
  Check,
  CheckCircle,
  XCircle,
  FileCheck,
  RotateCcw,
} from "lucide-react";
import { formatCurrency } from "../../../utils/currencyUtils";
import { Account, JournalEntry } from "../journal-entries/types";
import { API_BASE, transformEntries } from "../journal-entries/utils";
import { StatusBadge } from "../journal-entries/components/StatusBadge";
import { CreateJournalEntryModal } from "../journal-entries/modals/CreateJournalEntryModal";
import { EditJournalEntryModal } from "../journal-entries/modals/EditJournalEntryModal";
import { ViewJournalEntryModal } from "../journal-entries/modals/ViewJournalEntryModal";
import { ApprovalRejectModal } from "../journal-entries/modals/ApprovalRejectModal";
import { ReverseEntryModal } from "../journal-entries/modals/ReverseEntryModal";

interface JournalEntriesTabProps {
  selectedCompanyId: string;
}

const JournalEntriesTab: React.FC<JournalEntriesTabProps> = ({
  selectedCompanyId,
}) => {
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [companyCurrency, setCompanyCurrency] = useState<string>("USD");

  // Filters
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  // Modal states
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showViewModal, setShowViewModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showApprovalModal, setShowApprovalModal] = useState(false);
  const [showReverseModal, setShowReverseModal] = useState(false);
  const [selectedEntry, setSelectedEntry] = useState<JournalEntry | null>(null);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  useEffect(() => {
    if (selectedCompanyId) {
      fetchCompanyCurrency();
      fetchAccounts();
      fetchEntries();
    }
  }, [selectedCompanyId, statusFilter, currentPage]);

  const fetchCompanyCurrency = async () => {
    try {
      const response = await fetch(
        `${API_BASE}/gl-upload/companies/${selectedCompanyId}`
      );
      if (!response.ok) throw new Error("Failed to fetch company");
      const data = await response.json();
      setCompanyCurrency(
        data.company?.currency || data.company?.presentationCurrency || "USD"
      );
    } catch (error) {
      console.error("Error fetching company currency:", error);
      setCompanyCurrency("USD");
    }
  };

  const fetchAccounts = async () => {
    try {
      const response = await fetch(
        `${API_BASE}/gl-upload/companies/${selectedCompanyId}/accounts`
      );
      if (!response.ok) throw new Error("Failed to fetch accounts");
      const data = await response.json();
      setAccounts(data.accounts || []);
    } catch (error) {
      console.error("Error fetching accounts:", error);
    }
  };

  const fetchEntries = async () => {
    setLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams({
        companyId: selectedCompanyId,
        page: currentPage.toString(),
        limit: "20",
      });

      if (statusFilter && statusFilter !== "all") {
        params.append("status", statusFilter);
      }

      if (searchQuery) {
        params.append("search", searchQuery);
      }

      if (dateFrom) {
        params.append("startDate", dateFrom);
      }

      if (dateTo) {
        params.append("endDate", dateTo);
      }

      const response = await fetch(`${API_BASE}/journal-entries?${params}`);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();
      setEntries(transformEntries(data.entries || []));
      setTotalPages(data.pagination?.totalPages || 1);
    } catch (error: any) {
      console.error("Error fetching journal entries:", error);
      setError(error.message || "Failed to fetch journal entries");
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = () => {
    setCurrentPage(1);
    fetchEntries();
  };

  const handleDeleteEntry = async (id: string) => {
    if (!confirm("Are you sure you want to delete this journal entry?")) {
      return;
    }

    try {
      const response = await fetch(`${API_BASE}/journal-entries/${id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || "Failed to delete entry");
      }

      alert("Journal entry deleted successfully");
      fetchEntries();
    } catch (error: any) {
      alert(error.message || "Failed to delete journal entry");
    }
  };

  const handlePostEntry = async (id: string) => {
    if (!confirm("Are you sure you want to post this journal entry?")) {
      return;
    }

    try {
      const response = await fetch(`${API_BASE}/journal-entries/${id}/post`, {
        method: "POST",
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || "Failed to post entry");
      }

      alert("Journal entry posted successfully");
      fetchEntries();
    } catch (error: any) {
      alert(error.message || "Failed to post journal entry");
    }
  };

  const handleSubmitForApproval = async (id: string) => {
    try {
      const response = await fetch(
        `${API_BASE}/journal-entries/${id}/submit`,
        {
          method: "POST",
        }
      );

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || "Failed to submit entry");
      }

      alert("Journal entry submitted for approval");
      fetchEntries();
    } catch (error: any) {
      alert(error.message || "Failed to submit journal entry");
    }
  };

  const handleApproveEntry = async (id: string, comments?: string) => {
    try {
      const response = await fetch(
        `${API_BASE}/journal-entries/${id}/approve`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ comments }),
        }
      );

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || "Failed to approve entry");
      }

      alert("Journal entry approved");
      fetchEntries();
    } catch (error: any) {
      alert(error.message || "Failed to approve journal entry");
    }
  };

  const handleRejectEntry = async (id: string, reason: string) => {
    try {
      const response = await fetch(
        `${API_BASE}/journal-entries/${id}/reject`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason }),
        }
      );

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || "Failed to reject entry");
      }

      alert("Journal entry rejected");
      fetchEntries();
    } catch (error: any) {
      alert(error.message || "Failed to reject journal entry");
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <BookOpen className="h-6 w-6 text-blue-600" />
          <h2 className="text-2xl font-bold text-gray-900">Journal Entries</h2>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
        >
          <Plus className="h-5 w-5 mr-2" />
          New Entry
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg border border-gray-200 p-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {/* Status Filter */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Status
            </label>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All Statuses</option>
              <option value="DRAFT">Draft</option>
              <option value="PENDING_APPROVAL">Pending Approval</option>
              <option value="APPROVED">Approved</option>
              <option value="POSTED">Posted</option>
              <option value="REJECTED">Rejected</option>
              <option value="REVERSED">Reversed</option>
            </select>
          </div>

          {/* Date From */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Date From
            </label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Date To */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Date To
            </label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Search */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Search
            </label>
            <div className="flex space-x-2">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                placeholder="Ref or description..."
                className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                onClick={handleSearch}
                className="px-3 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
              >
                <Search className="h-5 w-5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Error Message */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4">
          <p className="text-red-800">{error}</p>
        </div>
      )}

      {/* Entries Table */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        {loading ? (
          <div className="p-12 text-center">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
            <p className="mt-2 text-gray-600">Loading journal entries...</p>
          </div>
        ) : entries.length === 0 ? (
          <div className="p-12 text-center">
            <BookOpen className="h-12 w-12 text-gray-400 mx-auto mb-3" />
            <p className="text-gray-600">No journal entries found</p>
            <button
              onClick={() => setShowCreateModal(true)}
              className="mt-4 text-blue-600 hover:text-blue-700 font-medium"
            >
              Create your first journal entry
            </button>
          </div>
        ) : (
          <>
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Date
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Reference
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Description
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Amount
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {entries.map((entry) => (
                  <tr key={entry.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      {new Date(entry.transactionDate).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-blue-600">
                      {entry.referenceNumber}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-900">
                      <div>
                        <div>{entry.description}</div>
                        {entry.reversalEntry && (
                          <div className="mt-1 flex items-center text-xs text-purple-600">
                            <RotateCcw className="h-3 w-3 mr-1" />
                            Reversed by {entry.reversalEntry.referenceNumber} on{" "}
                            {new Date(
                              entry.reversalEntry.transactionDate
                            ).toLocaleDateString()}
                          </div>
                        )}
                        {entry.reversedFrom && (
                          <div className="mt-1 flex items-center text-xs text-purple-600">
                            <RotateCcw className="h-3 w-3 mr-1" />
                            Reversal of {entry.reversedFrom.referenceNumber}
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <StatusBadge status={entry.status} />
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-right text-gray-900">
                      {formatCurrency(
                        entry.totalAmountFunctional,
                        companyCurrency
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                      <div className="flex items-center justify-end space-x-2">
                        <button
                          onClick={() => {
                            setSelectedEntry(entry);
                            setShowViewModal(true);
                          }}
                          className="text-gray-600 hover:text-gray-900"
                          title="View"
                        >
                          <Eye className="h-4 w-4" />
                        </button>

                        {entry.status === "DRAFT" && (
                          <>
                            <button
                              onClick={() => {
                                setSelectedEntry(entry);
                                setShowEditModal(true);
                              }}
                              className="text-blue-600 hover:text-blue-900"
                              title="Edit"
                            >
                              <Edit className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => handleDeleteEntry(entry.id)}
                              className="text-red-600 hover:text-red-900"
                              title="Delete"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => handleSubmitForApproval(entry.id)}
                              className="text-yellow-600 hover:text-yellow-900"
                              title="Submit for Approval"
                            >
                              <Send className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => handlePostEntry(entry.id)}
                              className="text-green-600 hover:text-green-900"
                              title="Post Directly"
                            >
                              <Check className="h-4 w-4" />
                            </button>
                          </>
                        )}

                        {entry.status === "PENDING_APPROVAL" && (
                          <>
                            <button
                              onClick={() => {
                                setSelectedEntry(entry);
                                setShowApprovalModal(true);
                              }}
                              className="text-green-600 hover:text-green-900"
                              title="Approve"
                            >
                              <CheckCircle className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => {
                                setSelectedEntry(entry);
                                setShowApprovalModal(true);
                              }}
                              className="text-red-600 hover:text-red-900"
                              title="Reject"
                            >
                              <XCircle className="h-4 w-4" />
                            </button>
                          </>
                        )}

                        {entry.status === "APPROVED" && (
                          <button
                            onClick={() => handlePostEntry(entry.id)}
                            className="text-green-600 hover:text-green-900"
                            title="Post to GL"
                          >
                            <FileCheck className="h-4 w-4" />
                          </button>
                        )}

                        {entry.status === "POSTED" && !entry.reversalEntry && (
                          <button
                            onClick={() => {
                              setSelectedEntry(entry);
                              setShowReverseModal(true);
                            }}
                            className="text-purple-600 hover:text-purple-900"
                            title="Reverse Entry"
                          >
                            <RotateCcw className="h-4 w-4" />
                          </button>
                        )}

                        {entry.status === "POSTED" && entry.reversalEntry && (
                          <span
                            className="text-xs text-gray-500 italic"
                            title="This entry has been reversed"
                          >
                            Reversed
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="px-6 py-4 border-t border-gray-200 flex items-center justify-between">
                <div className="text-sm text-gray-700">
                  Page {currentPage} of {totalPages}
                </div>
                <div className="flex space-x-2">
                  <button
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="px-3 py-1 border border-gray-300 rounded hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Previous
                  </button>
                  <button
                    onClick={() =>
                      setCurrentPage((p) => Math.min(totalPages, p + 1))
                    }
                    disabled={currentPage === totalPages}
                    className="px-3 py-1 border border-gray-300 rounded hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Modals */}
      {showCreateModal && (
        <CreateJournalEntryModal
          companyId={selectedCompanyId}
          accounts={accounts}
          companyCurrency={companyCurrency}
          onClose={() => setShowCreateModal(false)}
          onSuccess={() => {
            setShowCreateModal(false);
            fetchEntries();
          }}
        />
      )}

      {showViewModal && selectedEntry && (
        <ViewJournalEntryModal
          entry={selectedEntry}
          companyCurrency={companyCurrency}
          onClose={() => {
            setShowViewModal(false);
            setSelectedEntry(null);
          }}
        />
      )}

      {showEditModal && selectedEntry && (
        <EditJournalEntryModal
          companyId={selectedCompanyId}
          accounts={accounts}
          entry={selectedEntry}
          companyCurrency={companyCurrency}
          onClose={() => {
            setShowEditModal(false);
            setSelectedEntry(null);
          }}
          onSuccess={() => {
            setShowEditModal(false);
            setSelectedEntry(null);
            fetchEntries();
          }}
        />
      )}

      {showApprovalModal && selectedEntry && (
        <ApprovalRejectModal
          entry={selectedEntry}
          companyCurrency={companyCurrency}
          onClose={() => {
            setShowApprovalModal(false);
            setSelectedEntry(null);
          }}
          onApprove={(comments) => {
            handleApproveEntry(selectedEntry.id, comments);
            setShowApprovalModal(false);
            setSelectedEntry(null);
          }}
          onReject={(reason) => {
            handleRejectEntry(selectedEntry.id, reason);
            setShowApprovalModal(false);
            setSelectedEntry(null);
          }}
        />
      )}

      {showReverseModal && selectedEntry && (
        <ReverseEntryModal
          entry={selectedEntry}
          companyId={selectedCompanyId}
          companyCurrency={companyCurrency}
          onClose={() => {
            setShowReverseModal(false);
            setSelectedEntry(null);
          }}
          onSuccess={() => {
            setShowReverseModal(false);
            setSelectedEntry(null);
            fetchEntries();
          }}
        />
      )}
    </div>
  );
};

export default JournalEntriesTab;
