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
  RotateCcw,
  FileSpreadsheet,
} from "lucide-react";
import { API_URL, getAuthHeaders } from "../../../services/api";
import { formatCurrency } from "../../../utils/currencyUtils";
import { formatDate } from "../../../utils/dateUtils";
import { Account, JournalEntry } from "../journal-entries/types";
import { API_BASE, transformEntries } from "../journal-entries/utils";
import { StatusBadge } from "../journal-entries/components/StatusBadge";
import { CreateJournalEntryModal } from "../journal-entries/modals/CreateJournalEntryModal";
import { EditJournalEntryModal } from "../journal-entries/modals/EditJournalEntryModal";
import { ViewJournalEntryModal } from "../journal-entries/modals/ViewJournalEntryModal";
import { ApprovalRejectModal } from "../journal-entries/modals/ApprovalRejectModal";
import { ReverseEntryModal } from "../journal-entries/modals/ReverseEntryModal";
import { BulkJournalEntryCreator } from "../journal-entries/modals/BulkJournalEntryCreator";

interface JournalEntriesTabProps {
  selectedCompanyId: string;
}

const JournalEntriesTab: React.FC<JournalEntriesTabProps> = ({
  selectedCompanyId,
}) => {
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [entities, setEntities] = useState<Array<{ id: string; entityCode: string; entityName: string; entityType: string }>>([]);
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
  const [showBulkCreateModal, setShowBulkCreateModal] = useState(false);
  const [showViewModal, setShowViewModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showApprovalModal, setShowApprovalModal] = useState(false);
  const [showReverseModal, setShowReverseModal] = useState(false);
  const [selectedEntry, setSelectedEntry] = useState<JournalEntry | null>(null);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  // Bulk actions
  const [selectedEntries, setSelectedEntries] = useState<Set<string>>(new Set());
  const [bulkActionInProgress, setBulkActionInProgress] = useState(false);
  const [lastSelectedIndex, setLastSelectedIndex] = useState<number | null>(null);

  useEffect(() => {
    if (selectedCompanyId) {
      fetchCompanyCurrency();
      fetchAccounts();
      fetchEntries();
      fetchEntities();
    }
  }, [selectedCompanyId, statusFilter, currentPage]);

  const fetchCompanyCurrency = async () => {
    try {
      const response = await fetch(
        `${API_BASE}/gl-upload/companies/${selectedCompanyId}`,
        {
          headers: getAuthHeaders(),
        }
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

  const fetchEntities = async () => {
    try {
      const response = await fetch(`${API_URL}/api/entities?companyId=${selectedCompanyId}`, {
        headers: getAuthHeaders(),
      });
      const data = await response.json();
      if (data.entities) {
        setEntities(data.entities);
      }
    } catch (err) {
      console.error("Error fetching entities:", err);
    }
  };

  const fetchAccounts = async () => {
    try {
      const response = await fetch(
        `${API_BASE}/gl-upload/companies/${selectedCompanyId}/accounts`,
        {
          headers: getAuthHeaders(),
        }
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

      const response = await fetch(`${API_BASE}/journal-entries?${params}`, {
        headers: getAuthHeaders(),
      });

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
        headers: getAuthHeaders(),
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
        headers: getAuthHeaders(),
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
          headers: getAuthHeaders(),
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
          headers: getAuthHeaders(),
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
          headers: getAuthHeaders(),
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

  // Bulk action handlers
  const toggleSelectAll = () => {
    if (selectedEntries.size === entries.length) {
      setSelectedEntries(new Set());
    } else {
      setSelectedEntries(new Set(entries.map((e) => e.id)));
    }
  };

  const toggleSelectEntry = (id: string, index: number, shiftKey: boolean) => {
    const newSelected = new Set(selectedEntries);

    if (shiftKey && lastSelectedIndex !== null) {
      // Shift-click: select range
      const start = Math.min(lastSelectedIndex, index);
      const end = Math.max(lastSelectedIndex, index);

      for (let i = start; i <= end; i++) {
        newSelected.add(entries[i].id);
      }
    } else {
      // Normal click: toggle single item
      if (newSelected.has(id)) {
        newSelected.delete(id);
      } else {
        newSelected.add(id);
      }
    }

    setSelectedEntries(newSelected);
    setLastSelectedIndex(index);
  };

  const getSelectedEntriesData = () => {
    return entries.filter((e) => selectedEntries.has(e.id));
  };

  const handleBulkPost = async () => {
    const selectedData = getSelectedEntriesData();
    const postableEntries = selectedData.filter((e) => e.status === "DRAFT");

    if (postableEntries.length === 0) {
      alert("No DRAFT entries selected. Only DRAFT entries can be posted.");
      return;
    }

    if (
      !confirm(
        `Post ${postableEntries.length} journal ${
          postableEntries.length === 1 ? "entry" : "entries"
        } to the General Ledger?\n\nThis action will post all selected DRAFT entries.`
      )
    ) {
      return;
    }

    setBulkActionInProgress(true);
    let successCount = 0;
    let failCount = 0;
    const errors: string[] = [];

    for (const entry of postableEntries) {
      try {
        const response = await fetch(`${API_BASE}/journal-entries/${entry.id}/post`, {
          method: "POST",
          headers: getAuthHeaders(),
        });

        if (!response.ok) {
          const error = await response.json();
          throw new Error(error.message || "Failed to post entry");
        }

        successCount++;
      } catch (error: any) {
        failCount++;
        errors.push(`${entry.referenceNumber}: ${error.message}`);
      }
    }

    setBulkActionInProgress(false);
    setSelectedEntries(new Set());

    if (failCount === 0) {
      alert(`Successfully posted ${successCount} ${successCount === 1 ? "entry" : "entries"}!`);
    } else {
      alert(
        `Posted ${successCount} ${successCount === 1 ? "entry" : "entries"}.\n${failCount} failed:\n${errors.join("\n")}`
      );
    }

    fetchEntries();
  };

  const handleBulkApprove = async () => {
    const selectedData = getSelectedEntriesData();
    const approvableEntries = selectedData.filter((e) => e.status === "PENDING_APPROVAL");

    if (approvableEntries.length === 0) {
      alert("No PENDING_APPROVAL entries selected. Only entries pending approval can be approved.");
      return;
    }

    if (
      !confirm(
        `Approve and post ${approvableEntries.length} journal ${
          approvableEntries.length === 1 ? "entry" : "entries"
        }?\n\nThis action will approve and post all selected pending entries.`
      )
    ) {
      return;
    }

    setBulkActionInProgress(true);
    let successCount = 0;
    let failCount = 0;
    const errors: string[] = [];

    for (const entry of approvableEntries) {
      try {
        const response = await fetch(`${API_BASE}/journal-entries/${entry.id}/approve`, {
          method: "POST",
          headers: getAuthHeaders(),
          body: JSON.stringify({ comments: "Bulk approval" }),
        });

        if (!response.ok) {
          const error = await response.json();
          throw new Error(error.message || "Failed to approve entry");
        }

        successCount++;
      } catch (error: any) {
        failCount++;
        errors.push(`${entry.referenceNumber}: ${error.message}`);
      }
    }

    setBulkActionInProgress(false);
    setSelectedEntries(new Set());

    if (failCount === 0) {
      alert(`Successfully approved ${successCount} ${successCount === 1 ? "entry" : "entries"}!`);
    } else {
      alert(
        `Approved ${successCount} ${successCount === 1 ? "entry" : "entries"}.\n${failCount} failed:\n${errors.join("\n")}`
      );
    }

    fetchEntries();
  };

  const handleBulkSubmitForApproval = async () => {
    const selectedData = getSelectedEntriesData();
    const submittableEntries = selectedData.filter((e) => e.status === "DRAFT");

    if (submittableEntries.length === 0) {
      alert("No DRAFT entries selected. Only DRAFT entries can be submitted for approval.");
      return;
    }

    if (
      !confirm(
        `Submit ${submittableEntries.length} journal ${
          submittableEntries.length === 1 ? "entry" : "entries"
        } for approval?`
      )
    ) {
      return;
    }

    setBulkActionInProgress(true);
    let successCount = 0;
    let failCount = 0;
    const errors: string[] = [];

    for (const entry of submittableEntries) {
      try {
        const response = await fetch(`${API_BASE}/journal-entries/${entry.id}/submit`, {
          method: "POST",
          headers: getAuthHeaders(),
        });

        if (!response.ok) {
          const error = await response.json();
          throw new Error(error.message || "Failed to submit entry");
        }

        successCount++;
      } catch (error: any) {
        failCount++;
        errors.push(`${entry.referenceNumber}: ${error.message}`);
      }
    }

    setBulkActionInProgress(false);
    setSelectedEntries(new Set());

    if (failCount === 0) {
      alert(`Successfully submitted ${successCount} ${successCount === 1 ? "entry" : "entries"} for approval!`);
    } else {
      alert(
        `Submitted ${successCount} ${successCount === 1 ? "entry" : "entries"}.\n${failCount} failed:\n${errors.join("\n")}`
      );
    }

    fetchEntries();
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <BookOpen className="h-6 w-6 text-blue-600" />
          <h2 className="text-2xl font-bold text-gray-900">Journal Entries</h2>
        </div>
        <div className="flex gap-3">
          <button
            onClick={() => setShowBulkCreateModal(true)}
            className="flex items-center px-4 py-2 border border-blue-600 text-blue-600 rounded-lg hover:bg-blue-50 transition-colors"
          >
            <FileSpreadsheet className="h-5 w-5 mr-2" />
            Bulk Create
          </button>
          <button
            onClick={() => setShowCreateModal(true)}
            className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            <Plus className="h-5 w-5 mr-2" />
            New Entry
          </button>
        </div>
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

      {/* Bulk Action Bar */}
      {selectedEntries.size > 0 && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <span className="font-medium text-blue-900">
                {selectedEntries.size} {selectedEntries.size === 1 ? "entry" : "entries"} selected
              </span>
              <button
                onClick={() => setSelectedEntries(new Set())}
                className="text-sm text-blue-700 hover:text-blue-900 underline"
              >
                Clear selection
              </button>
            </div>
            <div className="flex items-center space-x-2">
              <button
                onClick={handleBulkSubmitForApproval}
                disabled={bulkActionInProgress}
                className="px-4 py-2 bg-yellow-600 text-white rounded-lg hover:bg-yellow-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center"
              >
                <Send className="h-4 w-4 mr-2" />
                Submit for Approval
              </button>
              <button
                onClick={handleBulkApprove}
                disabled={bulkActionInProgress}
                className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center"
              >
                <CheckCircle className="h-4 w-4 mr-2" />
                Approve & Post
              </button>
              <button
                onClick={handleBulkPost}
                disabled={bulkActionInProgress}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center"
              >
                <Check className="h-4 w-4 mr-2" />
                Post to GL
              </button>
            </div>
          </div>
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
                  <th className="px-4 py-3 text-left">
                    <input
                      type="checkbox"
                      checked={selectedEntries.size === entries.length && entries.length > 0}
                      onChange={toggleSelectAll}
                      className="h-4 w-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                    />
                  </th>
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
                {entries.map((entry, index) => (
                  <tr key={entry.id} className="hover:bg-gray-50">
                    <td className="px-4 py-4 whitespace-nowrap">
                      <input
                        type="checkbox"
                        checked={selectedEntries.has(entry.id)}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSelectEntry(entry.id, index, e.shiftKey);
                        }}
                        onChange={() => {}} // Required for controlled component
                        className="h-4 w-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                      />
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      {formatDate(entry.transactionDate)}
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
                            {formatDate(entry.reversalEntry.transactionDate)}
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
          entities={entities}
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
          entities={entities}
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

      {showBulkCreateModal && (
        <BulkJournalEntryCreator
          companyId={selectedCompanyId}
          companyCurrency={companyCurrency}
          accounts={accounts}
          entities={entities}
          onClose={() => setShowBulkCreateModal(false)}
          onSuccess={() => {
            setShowBulkCreateModal(false);
            fetchEntries();
          }}
        />
      )}
    </div>
  );
};

export default JournalEntriesTab;
