// FILE: packages/frontend/src/components/gl/tabs/JournalEntriesTab.tsx
// Journal Entries - Manual journal entry creation and management

import React, { useState, useEffect, useRef } from "react";
import {
  BookOpen,
  Plus,
  Search,
  Filter,
  ChevronDown,
  Edit,
  Trash2,
  Check,
  X,
  RotateCcw,
  Eye,
  Send,
  Calendar,
  Download,
  CheckCircle,
  XCircle,
  FileCheck,
} from "lucide-react";
import { formatCurrency, formatDebit, formatCredit, formatAmount } from "../../../utils/currencyUtils";

const API_BASE = "http://localhost:3001/api";

interface JournalEntriesTabProps {
  selectedCompanyId: string;
}

interface JournalLine {
  id?: string;
  accountId: string;
  accountCode?: string;
  accountName?: string;
  accountType?: string;
  description: string;
  debit: number | string;
  credit: number | string;
  expenseFunction?: string;
  revenueType?: string;
  department?: string;
  projectCode?: string;
}

interface JournalEntry {
  id: string;
  transactionDate: string;
  referenceNumber: string;
  description: string;
  status: "DRAFT" | "PENDING_APPROVAL" | "APPROVED" | "POSTED" | "REJECTED" | "REVERSED";
  totalAmountFunctional: number;
  department?: string;
  projectCode?: string;
  createdBy?: string;
  createdAt: string;
  lines: JournalLine[];
  attachments?: any[];
  reversedFrom?: {
    id: string;
    referenceNumber: string;
    transactionDate: string;
  };
  reversalEntry?: {
    id: string;
    referenceNumber: string;
    transactionDate: string;
  };
}

interface Account {
  id: string;
  accountCode: string;
  accountName: string;
  accountType: string;
  normalBalance: string;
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
      setCompanyCurrency(data.company?.currency || data.company?.presentationCurrency || "USD");
    } catch (error) {
      console.error("Error fetching company currency:", error);
      setCompanyCurrency("USD"); // Fallback to USD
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

      // Transform entries to flatten account data into lines
      const transformedEntries = (data.entries || []).map((entry: any) => ({
        ...entry,
        lines: (entry.lines || []).map((line: any) => ({
          ...line,
          accountCode: line.account?.accountCode || "",
          accountName: line.account?.accountName || "",
          accountType: line.account?.accountType || "",
          description: line.lineDescription || "",
          debit: parseFloat(line.debitAmountFunctional || 0),
          credit: parseFloat(line.creditAmountFunctional || 0),
        })),
      }));

      setEntries(transformedEntries);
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
      const response = await fetch(`${API_BASE}/journal-entries/${id}/submit`, {
        method: "POST",
      });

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
      const response = await fetch(`${API_BASE}/journal-entries/${id}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ comments }),
      });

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
      const response = await fetch(`${API_BASE}/journal-entries/${id}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      });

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

  const getStatusBadge = (status: string) => {
    const statusConfig: Record<string, { bg: string; text: string; label: string }> = {
      DRAFT: { bg: "bg-gray-100", text: "text-gray-800", label: "Draft" },
      PENDING_APPROVAL: { bg: "bg-yellow-100", text: "text-yellow-800", label: "Pending" },
      APPROVED: { bg: "bg-green-100", text: "text-green-800", label: "Approved" },
      POSTED: { bg: "bg-blue-100", text: "text-blue-800", label: "Posted" },
      REJECTED: { bg: "bg-red-100", text: "text-red-800", label: "Rejected" },
      REVERSED: { bg: "bg-purple-100", text: "text-purple-800", label: "Reversed" },
    };

    const config = statusConfig[status] || statusConfig.DRAFT;

    return (
      <span className={`px-2 py-1 rounded-full text-xs font-medium ${config.bg} ${config.text}`}>
        {config.label}
      </span>
    );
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
                            {new Date(entry.reversalEntry.transactionDate).toLocaleDateString()}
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
                      {getStatusBadge(entry.status)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-right text-gray-900">
                      {formatCurrency(entry.totalAmountFunctional, companyCurrency)}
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
                          <span className="text-xs text-gray-500 italic" title="This entry has been reversed">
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
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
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

// Searchable Account Selector Component
const AccountSelector: React.FC<{
  accounts: Account[];
  value: string;
  onChange: (accountId: string) => void;
  placeholder?: string;
}> = ({ accounts, value, onChange, placeholder = "Search account..." }) => {
  const [searchTerm, setSearchTerm] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [dropdownPosition, setDropdownPosition] = useState({ top: 0, left: 0, width: 0 });
  const containerRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<(HTMLDivElement | null)[]>([]);

  // Filter accounts based on search term
  const filteredAccounts = accounts.filter((account) => {
    const searchLower = searchTerm.toLowerCase();
    return (
      account.accountCode.toLowerCase().includes(searchLower) ||
      account.accountName.toLowerCase().includes(searchLower)
    );
  });

  // Get selected account display text
  const selectedAccount = accounts.find((a) => a.id === value);
  const displayText = selectedAccount
    ? `${selectedAccount.accountCode} - ${selectedAccount.accountName}`
    : "";

  // Calculate dropdown position
  const updateDropdownPosition = () => {
    if (inputRef.current) {
      const rect = inputRef.current.getBoundingClientRect();
      setDropdownPosition({
        top: rect.bottom,
        left: rect.left,
        width: rect.width
      });
    }
  };

  // Scroll highlighted item into view
  const scrollToHighlighted = (index: number) => {
    const option = optionRefs.current[index];
    if (option && dropdownRef.current) {
      const dropdown = dropdownRef.current;
      const optionTop = option.offsetTop;
      const optionBottom = optionTop + option.offsetHeight;
      const dropdownTop = dropdown.scrollTop;
      const dropdownBottom = dropdownTop + dropdown.clientHeight;

      if (optionBottom > dropdownBottom) {
        // Scroll down to show the option
        dropdown.scrollTop = optionBottom - dropdown.clientHeight;
      } else if (optionTop < dropdownTop) {
        // Scroll up to show the option
        dropdown.scrollTop = optionTop;
      }
    }
  };

  // Handle keyboard navigation
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isOpen) {
      if (e.key === "Enter" || e.key === "ArrowDown") {
        setIsOpen(true);
        updateDropdownPosition();
        e.preventDefault();
      }
      return;
    }

    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setHighlightedIndex((prev) => {
          const newIndex = prev < filteredAccounts.length - 1 ? prev + 1 : prev;
          scrollToHighlighted(newIndex);
          return newIndex;
        });
        break;
      case "ArrowUp":
        e.preventDefault();
        setHighlightedIndex((prev) => {
          const newIndex = prev > 0 ? prev - 1 : 0;
          scrollToHighlighted(newIndex);
          return newIndex;
        });
        break;
      case "Enter":
        e.preventDefault();
        if (filteredAccounts[highlightedIndex]) {
          onChange(filteredAccounts[highlightedIndex].id);
          setIsOpen(false);
          setSearchTerm("");
        }
        break;
      case "Escape":
        setIsOpen(false);
        setSearchTerm("");
        break;
    }
  };

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node) &&
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
        setSearchTerm("");
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Update position on scroll and resize
  useEffect(() => {
    if (isOpen) {
      const handleScroll = () => {
        updateDropdownPosition();
      };

      window.addEventListener("scroll", handleScroll, true);
      window.addEventListener("resize", handleScroll);

      return () => {
        window.removeEventListener("scroll", handleScroll, true);
        window.removeEventListener("resize", handleScroll);
      };
    }
  }, [isOpen]);

  // Reset highlighted index when filtered accounts change
  useEffect(() => {
    setHighlightedIndex(0);
  }, [searchTerm]);

  return (
    <div ref={containerRef} className="relative w-full">
      <input
        ref={inputRef}
        type="text"
        value={isOpen ? searchTerm : displayText}
        onChange={(e) => {
          setSearchTerm(e.target.value);
          setIsOpen(true);
          updateDropdownPosition();
        }}
        onFocus={() => {
          setIsOpen(true);
          updateDropdownPosition();
        }}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        className="w-full px-2 py-1 border border-gray-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
      />

      {isOpen && (
        <div
          ref={dropdownRef}
          className="fixed z-[9999] bg-white border border-gray-300 rounded-lg shadow-lg max-h-60 overflow-y-auto min-w-[300px]"
          style={{
            top: `${dropdownPosition.top}px`,
            left: `${dropdownPosition.left}px`,
            width: `${dropdownPosition.width || 300}px`,
          }}
        >
          {filteredAccounts.length === 0 ? (
            <div className="px-3 py-2 text-sm text-gray-500">
              No accounts found
            </div>
          ) : (
            filteredAccounts.map((account, index) => (
              <div
                key={account.id}
                ref={(el) => (optionRefs.current[index] = el)}
                onClick={() => {
                  onChange(account.id);
                  setIsOpen(false);
                  setSearchTerm("");
                }}
                onMouseEnter={() => setHighlightedIndex(index)}
                className={`px-3 py-2 cursor-pointer text-sm ${
                  index === highlightedIndex
                    ? "bg-blue-100 text-blue-900"
                    : "hover:bg-gray-100"
                } ${value === account.id ? "font-semibold bg-blue-50" : ""}`}
              >
                <div className="font-medium text-gray-900">
                  {account.accountCode}
                </div>
                <div className="text-xs text-gray-600">{account.accountName}</div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};

// Create Journal Entry Modal Component
const CreateJournalEntryModal: React.FC<{
  companyId: string;
  accounts: Account[];
  companyCurrency: string;
  onClose: () => void;
  onSuccess: () => void;
}> = ({ companyId, accounts, companyCurrency, onClose, onSuccess }) => {
  const parseAmount = (value: number | string) => {
    if (typeof value === "number") {
      return value || 0;
    }
    if (!value) return 0;
    const cleaned = value.toString().replace(/,/g, "");
    const parsed = Number(cleaned);
    return Number.isNaN(parsed) ? 0 : parsed;
  };

  const formatAmountInput = (value: string) => {
    const cleaned = value.replace(/,/g, "");
    if (cleaned === "") return "";
    if (!/^\d*\.?\d*$/.test(cleaned)) return null;

    const [integerPart, decimalPart] = cleaned.split(".");
    const integerNumber = integerPart ? parseInt(integerPart, 10) : 0;
    const formattedInteger = integerNumber.toLocaleString("en-US");

    return decimalPart !== undefined
      ? `${formattedInteger}.${decimalPart}`
      : formattedInteger;
  };

  const [transactionDate, setTransactionDate] = useState(
    new Date().toISOString().split("T")[0]
  );
  const [referenceNumber, setReferenceNumber] = useState("");
  const [autoGenerateRef, setAutoGenerateRef] = useState(true);
  const [suggestedRefNumber, setSuggestedRefNumber] = useState("");
  const [description, setDescription] = useState("");
  const [department, setDepartment] = useState("");
  const [projectCode, setProjectCode] = useState("");
  const [lines, setLines] = useState<JournalLine[]>([
    { accountId: "", description: "", debit: "", credit: "" },
    { accountId: "", description: "", debit: "", credit: "" },
  ]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Fetch next reference number when date changes or on mount
  useEffect(() => {
    if (autoGenerateRef) {
      fetchNextReferenceNumber();
    }
  }, [transactionDate, autoGenerateRef]);

  const fetchNextReferenceNumber = async () => {
    try {
      const response = await fetch(
        `${API_BASE}/journal-entries/next-number?companyId=${companyId}&date=${transactionDate}`
      );
      if (response.ok) {
        const data = await response.json();
        setSuggestedRefNumber(data.nextNumber);
        if (autoGenerateRef) {
          setReferenceNumber(data.nextNumber);
        }
      }
    } catch (error) {
      console.error("Error fetching next reference number:", error);
    }
  };

  const addLine = () => {
    setLines([...lines, { accountId: "", description: "", debit: 0, credit: 0 }]);
  };

  const removeLine = (index: number) => {
    if (lines.length <= 2) {
      alert("Minimum 2 lines required");
      return;
    }
    setLines(lines.filter((_, i) => i !== index));
  };

  const updateLine = (index: number, field: keyof JournalLine, value: any) => {
    const newLines = [...lines];
    newLines[index] = { ...newLines[index], [field]: value };
    setLines(newLines);
  };

  const getTotalDebits = () => {
    return lines.reduce((sum, line) => sum + parseAmount(line.debit), 0);
  };

  const getTotalCredits = () => {
    return lines.reduce((sum, line) => sum + parseAmount(line.credit), 0);
  };

  const getBalance = () => {
    return getTotalDebits() - getTotalCredits();
  };

  const isBalanced = () => {
    return Math.abs(getBalance()) < 0.01;
  };

  const handleSave = async (status: "DRAFT" | "POSTED") => {
    // Validation
    if (!description) {
      setError("Description is required");
      return;
    }

    if (lines.length < 2) {
      setError("At least 2 lines are required");
      return;
    }

    if (!isBalanced()) {
      setError(`Journal entry is out of balance by ${Math.abs(getBalance()).toFixed(2)}`);
      return;
    }

    // Check all lines have accounts
    if (lines.some((line) => !line.accountId)) {
      setError("All lines must have an account selected");
      return;
    }

    // Normalize debit/credit to numbers before saving
    const normalizedLines = lines.map((line) => ({
      ...line,
      debit: parseAmount(line.debit),
      credit: parseAmount(line.credit),
    }));

    setSaving(true);
    setError(null);

    try {
      const response = await fetch(`${API_BASE}/journal-entries`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          transactionDate,
          referenceNumber,
          description,
          department,
          projectCode,
          lines: normalizedLines,
          status,
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || "Failed to create journal entry");
      }

      alert(`Journal entry ${status === "DRAFT" ? "saved as draft" : "posted"} successfully`);
      onSuccess();
    } catch (error: any) {
      setError(error.message || "Failed to create journal entry");
    } finally {
      setSaving(false);
    }
  };


  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-6xl w-full max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
          <h3 className="text-xl font-bold text-gray-900">New Journal Entry</h3>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {error && (
            <div className="mb-4 bg-red-50 border border-red-200 rounded-lg p-4">
              <p className="text-red-800">{error}</p>
            </div>
          )}

          {/* Header Fields */}
          <div className="grid grid-cols-2 gap-4 mb-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Date *
              </label>
              <input
                type="date"
                value={transactionDate}
                onChange={(e) => setTransactionDate(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Reference Number
              </label>
              <div className="flex items-center space-x-2">
                <input
                  type="text"
                  value={referenceNumber}
                  onChange={(e) => {
                    setReferenceNumber(e.target.value);
                    setAutoGenerateRef(false);
                  }}
                  placeholder={suggestedRefNumber || "Auto-generated"}
                  disabled={autoGenerateRef}
                  className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50 disabled:text-gray-500"
                />
                <button
                  onClick={() => {
                    setAutoGenerateRef(!autoGenerateRef);
                    if (!autoGenerateRef && suggestedRefNumber) {
                      setReferenceNumber(suggestedRefNumber);
                    }
                  }}
                  className="px-3 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50"
                  title={autoGenerateRef ? "Enter manually" : "Auto-generate"}
                >
                  {autoGenerateRef ? "Manual" : "Auto"}
                </button>
              </div>
              {autoGenerateRef && suggestedRefNumber && (
                <p className="mt-1 text-xs text-gray-500">
                  Next number: {suggestedRefNumber}
                </p>
              )}
            </div>

            <div className="col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Description *
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Enter journal entry description"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Department
              </label>
              <input
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Project Code
              </label>
              <input
                type="text"
                value={projectCode}
                onChange={(e) => setProjectCode(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* Line Items */}
          <div className="mb-6">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-lg font-semibold text-gray-900">Line Items</h4>
              <button
                onClick={addLine}
                className="flex items-center px-3 py-1 text-sm bg-blue-600 text-white rounded hover:bg-blue-700"
              >
                <Plus className="h-4 w-4 mr-1" />
                Add Line
              </button>
            </div>

            <div className="border border-gray-200 rounded-lg overflow-hidden">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                      Account
                    </th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                      Description
                    </th>
                    <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 uppercase">
                      Debit
                    </th>
                    <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 uppercase">
                      Credit
                    </th>
                    <th className="px-3 py-2 text-center text-xs font-medium text-gray-500 uppercase">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {lines.map((line, index) => (
                    <tr key={index}>
                      <td className="px-3 py-2">
                        <AccountSelector
                          accounts={accounts}
                          value={line.accountId}
                          onChange={(accountId) => updateLine(index, "accountId", accountId)}
                          placeholder="Type to search accounts..."
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          value={line.description}
                          onChange={(e) => updateLine(index, "description", e.target.value)}
                          className="w-full px-2 py-1 border border-gray-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                          placeholder="Line description"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          value={line.debit as string}
                          onChange={(e) => {
                            const formatted = formatAmountInput(e.target.value);
                            if (formatted === null) return;
                            updateLine(index, "debit", formatted);
                          }}
                          className="w-full px-2 py-1 border border-gray-300 rounded text-sm text-right focus:outline-none focus:ring-2 focus:ring-blue-500"
                          placeholder="0.00"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          value={line.credit as string}
                          onChange={(e) => {
                            const formatted = formatAmountInput(e.target.value);
                            if (formatted === null) return;
                            updateLine(index, "credit", formatted);
                          }}
                          className="w-full px-2 py-1 border border-gray-300 rounded text-sm text-right focus:outline-none focus:ring-2 focus:ring-blue-500"
                          placeholder="0.00"
                        />
                      </td>
                      <td className="px-3 py-2 text-center">
                        <button
                          onClick={() => removeLine(index)}
                          disabled={lines.length <= 2}
                          className="text-red-600 hover:text-red-800 disabled:opacity-30 disabled:cursor-not-allowed"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-gray-50">
                  <tr>
                    <td colSpan={2} className="px-3 py-2 text-right font-semibold">
                      Totals:
                    </td>
                    <td className="px-3 py-2 text-right font-semibold">
                      {formatCurrency(getTotalDebits(), companyCurrency)}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold">
                      {formatCurrency(getTotalCredits(), companyCurrency)}
                    </td>
                    <td className="px-3 py-2 text-center">
                      {isBalanced() ? (
                        <Check className="h-5 w-5 text-green-600 mx-auto" />
                      ) : (
                        <X className="h-5 w-5 text-red-600 mx-auto" />
                      )}
                    </td>
                  </tr>
                  <tr>
                    <td colSpan={2} className="px-3 py-2 text-right">
                      Balance:
                    </td>
                    <td colSpan={3} className={`px-3 py-2 text-right font-semibold ${
                      isBalanced() ? "text-green-600" : "text-red-600"
                    }`}>
                      {formatCurrency(Math.abs(getBalance()), companyCurrency)}
                      {!isBalanced() && (
                        <span className="ml-2 text-sm">
                          ({getBalance() > 0 ? "Debit heavy" : "Credit heavy"})
                        </span>
                      )}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-200 flex items-center justify-end space-x-3">
          <button
            onClick={onClose}
            disabled={saving}
            className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={() => handleSave("DRAFT")}
            disabled={saving}
            className="px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save as Draft"}
          </button>
          <button
            onClick={() => handleSave("POSTED")}
            disabled={saving || !isBalanced()}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
          >
            {saving ? "Posting..." : "Post Entry"}
          </button>
        </div>
      </div>
    </div>
  );
};

// View Journal Entry Modal Component (simplified for now)
const ViewJournalEntryModal: React.FC<{
  entry: JournalEntry;
  companyCurrency: string;
  onClose: () => void;
}> = ({ entry, companyCurrency, onClose }) => {
  const parseAmount = (value: number | string) => {
    if (typeof value === "number") {
      return value || 0;
    }
    if (!value) return 0;
    const cleaned = value.toString().replace(/,/g, "");
    const parsed = Number(cleaned);
    return Number.isNaN(parsed) ? 0 : parsed;
  };


  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col">
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
          <h3 className="text-xl font-bold text-gray-900">
            Journal Entry: {entry.referenceNumber}
          </h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X className="h-6 w-6" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          <div className="grid grid-cols-2 gap-4 mb-6">
            <div>
              <p className="text-sm text-gray-500">Date</p>
              <p className="font-medium">{new Date(entry.transactionDate).toLocaleDateString()}</p>
            </div>
            <div>
              <p className="text-sm text-gray-500">Status</p>
              <p className="font-medium">{entry.status}</p>
            </div>
            <div className="col-span-2">
              <p className="text-sm text-gray-500">Description</p>
              <p className="font-medium">{entry.description}</p>
            </div>
          </div>

          {/* Reversal Information */}
          {(entry.reversalEntry || entry.reversedFrom) && (
            <div className="mb-6 p-4 bg-purple-50 border border-purple-200 rounded-lg">
              <div className="flex items-center mb-2">
                <RotateCcw className="h-5 w-5 text-purple-600 mr-2" />
                <h4 className="font-semibold text-purple-900">Reversal Information</h4>
              </div>

              {entry.reversalEntry && (
                <div className="text-sm text-purple-800">
                  <p className="mb-1">
                    <strong>This entry has been reversed</strong>
                  </p>
                  <p>
                    Reversal Entry: <span className="font-medium">{entry.reversalEntry.referenceNumber}</span> dated{" "}
                    <span className="font-medium">{new Date(entry.reversalEntry.transactionDate).toLocaleDateString()}</span>
                  </p>
                  <p className="mt-2 text-xs text-purple-600 italic">
                    Both this entry and the reversal entry appear in the ledger with a net effect of zero.
                  </p>
                </div>
              )}

              {entry.reversedFrom && (
                <div className="text-sm text-purple-800">
                  <p className="mb-1">
                    <strong>This is a reversal entry</strong>
                  </p>
                  <p>
                    Original Entry: <span className="font-medium">{entry.reversedFrom.referenceNumber}</span> dated{" "}
                    <span className="font-medium">{new Date(entry.reversedFrom.transactionDate).toLocaleDateString()}</span>
                  </p>
                  <p className="mt-2 text-xs text-purple-600 italic">
                    This entry reverses the original by flipping all debits and credits.
                  </p>
                </div>
              )}
            </div>
          )}

          <div className="border border-gray-200 rounded-lg overflow-hidden">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                    Account
                  </th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                    Description
                  </th>
                  <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase">
                    Debit
                  </th>
                  <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase">
                    Credit
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {entry.lines.map((line) => (
                  <tr key={line.id}>
                    <td className="px-4 py-2 text-sm">
                      {line.accountCode} - {line.accountName}
                    </td>
                    <td className="px-4 py-2 text-sm">{line.description}</td>
                    <td className="px-4 py-2 text-sm text-right">
                      {parseAmount(line.debit) > 0
                        ? formatCurrency(parseAmount(line.debit), companyCurrency)
                        : "-"}
                    </td>
                    <td className="px-4 py-2 text-sm text-right">
                      {parseAmount(line.credit) > 0
                        ? formatCurrency(parseAmount(line.credit), companyCurrency)
                        : "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-gray-200 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

// Edit Journal Entry Modal Component (reuses Create modal with pre-filled data)
const EditJournalEntryModal: React.FC<{
  companyId: string;
  accounts: Account[];
  entry: JournalEntry;
  companyCurrency: string;
  onClose: () => void;
  onSuccess: () => void;
}> = ({ companyId, accounts, entry, companyCurrency, onClose, onSuccess }) => {
  const parseAmount = (value: number | string) => {
    if (typeof value === "number") {
      return value || 0;
    }
    if (!value) return 0;
    const cleaned = value.toString().replace(/,/g, "");
    const parsed = Number(cleaned);
    return Number.isNaN(parsed) ? 0 : parsed;
  };

  const formatAmountInput = (value: string) => {
    const cleaned = value.replace(/,/g, "");
    if (cleaned === "") return "";
    if (!/^\d*\.?\d*$/.test(cleaned)) return null;

    const [integerPart, decimalPart] = cleaned.split(".");
    const integerNumber = integerPart ? parseInt(integerPart, 10) : 0;
    const formattedInteger = integerNumber.toLocaleString("en-US");

    return decimalPart !== undefined
      ? `${formattedInteger}.${decimalPart}`
      : formattedInteger;
  };

  const [transactionDate, setTransactionDate] = useState(
    entry.transactionDate.split("T")[0]
  );
  const [referenceNumber, setReferenceNumber] = useState(entry.referenceNumber);
  const [description, setDescription] = useState(entry.description);
  const [department, setDepartment] = useState(entry.department || "");
  const [projectCode, setProjectCode] = useState(entry.projectCode || "");
  const [lines, setLines] = useState<JournalLine[]>(
    entry.lines.map(line => ({
      accountId: line.accountId,
      description: line.description,
      debit: parseAmount(line.debit) === 0 ? "" : new Intl.NumberFormat("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(parseAmount(line.debit)),
      credit: parseAmount(line.credit) === 0 ? "" : new Intl.NumberFormat("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(parseAmount(line.credit)),
    }))
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const addLine = () => {
    setLines([...lines, { accountId: "", description: "", debit: "", credit: "" }]);
  };

  const removeLine = (index: number) => {
    if (lines.length <= 2) {
      alert("Minimum 2 lines required");
      return;
    }
    setLines(lines.filter((_, i) => i !== index));
  };

  const updateLine = (index: number, field: string, value: any) => {
    const newLines = [...lines];
    (newLines[index] as any)[field] = value;
    setLines(newLines);
  };

  const getTotalDebits = () => {
    return lines.reduce((sum, line) => sum + parseAmount(line.debit), 0);
  };

  const getTotalCredits = () => {
    return lines.reduce((sum, line) => sum + parseAmount(line.credit), 0);
  };

  const getBalance = () => {
    return getTotalDebits() - getTotalCredits();
  };

  const isBalanced = () => {
    return Math.abs(getBalance()) < 0.01;
  };

  const handleSave = async () => {
    if (!description) {
      setError("Description is required");
      return;
    }

    if (lines.length < 2) {
      setError("At least 2 lines are required");
      return;
    }

    if (lines.some(line => !line.accountId)) {
      setError("All lines must have an account selected");
      return;
    }

    if (!isBalanced()) {
      setError("Debits and credits must balance");
      return;
    }

    // Normalize debit/credit to numbers before saving
    const normalizedLines = lines.map((line) => ({
      ...line,
      debit: Number(line.debit) || 0,
      credit: Number(line.credit) || 0,
    }));

    setSaving(true);
    setError(null);

    try {
      const response = await fetch(`${API_BASE}/journal-entries/${entry.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transactionDate,
          referenceNumber,
          description,
          department,
          projectCode,
          lines: normalizedLines,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to update journal entry");
      }

      onSuccess();
    } catch (err: any) {
      setError(err.message || "Failed to update journal entry");
      setSaving(false);
    }
  };


  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-6xl w-full max-h-[90vh] overflow-hidden flex flex-col">
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
          <h3 className="text-xl font-bold text-gray-900">Edit Journal Entry</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X className="h-6 w-6" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {error && (
            <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-2 gap-4 mb-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Date *
              </label>
              <input
                type="date"
                value={transactionDate}
                onChange={(e) => setTransactionDate(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Reference Number *
              </label>
              <input
                type="text"
                value={referenceNumber}
                onChange={(e) => setReferenceNumber(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Description *
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Department
              </label>
              <input
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Project Code
              </label>
              <input
                type="text"
                value={projectCode}
                onChange={(e) => setProjectCode(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="mb-4">
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-lg font-semibold text-gray-900">Journal Lines</h4>
              <button
                onClick={addLine}
                className="px-3 py-1 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm flex items-center"
              >
                <Plus className="h-4 w-4 mr-1" /> Add Line
              </button>
            </div>

            <div className="border border-gray-200 rounded-lg overflow-hidden">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                      Account
                    </th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                      Description
                    </th>
                    <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 uppercase">
                      Debit
                    </th>
                    <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 uppercase">
                      Credit
                    </th>
                    <th className="px-3 py-2 text-center text-xs font-medium text-gray-500 uppercase">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {lines.map((line, index) => (
                    <tr key={index}>
                      <td className="px-3 py-2">
                        <AccountSelector
                          accounts={accounts}
                          value={line.accountId}
                          onChange={(accountId) => updateLine(index, "accountId", accountId)}
                          placeholder="Type to search accounts..."
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          value={line.description}
                          onChange={(e) => updateLine(index, "description", e.target.value)}
                          className="w-full px-2 py-1 border border-gray-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                          placeholder="Line description"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          value={line.debit as string}
                          onChange={(e) => {
                            const formatted = formatAmountInput(e.target.value);
                            if (formatted === null) return;
                            updateLine(index, "debit", formatted);
                          }}
                          className="w-full px-2 py-1 border border-gray-300 rounded text-sm text-right focus:outline-none focus:ring-2 focus:ring-blue-500"
                          placeholder="0.00"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          value={line.credit as string}
                          onChange={(e) => {
                            const formatted = formatAmountInput(e.target.value);
                            if (formatted === null) return;
                            updateLine(index, "credit", formatted);
                          }}
                          className="w-full px-2 py-1 border border-gray-300 rounded text-sm text-right focus:outline-none focus:ring-2 focus:ring-blue-500"
                          placeholder="0.00"
                        />
                      </td>
                      <td className="px-3 py-2 text-center">
                        <button
                          onClick={() => removeLine(index)}
                          className="text-red-600 hover:text-red-900"
                          title="Remove line"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-gray-50">
                  <tr>
                    <td colSpan={2} className="px-3 py-2 text-right font-semibold">
                      Totals:
                    </td>
                    <td className="px-3 py-2 text-right font-semibold">
                      {formatCurrency(getTotalDebits(), companyCurrency)}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold">
                      {formatCurrency(getTotalCredits(), companyCurrency)}
                    </td>
                    <td className="px-3 py-2"></td>
                  </tr>
                  <tr>
                    <td colSpan={2} className="px-3 py-2 text-right font-semibold">
                      Balance:
                    </td>
                    <td
                      colSpan={3}
                      className={`px-3 py-2 text-right font-semibold ${
                        isBalanced() ? "text-green-600" : "text-red-600"
                      }`}
                    >
                      {formatCurrency(Math.abs(getBalance()), companyCurrency)}
                      {isBalanced() ? " ✓" : " ✗ (Must be 0)"}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-gray-200 flex justify-end space-x-3">
          <button
            onClick={onClose}
            className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
            disabled={saving}
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving || !isBalanced()}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {saving ? "Saving..." : "Update Entry"}
          </button>
        </div>
      </div>
    </div>
  );
};

// Approval/Rejection Modal Component
const ApprovalRejectModal: React.FC<{
  entry: JournalEntry;
  companyCurrency: string;
  onClose: () => void;
  onApprove: (comments?: string) => void;
  onReject: (reason: string) => void;
}> = ({ entry, companyCurrency, onClose, onApprove, onReject }) => {
  const [action, setAction] = useState<"approve" | "reject">("approve");
  const [comments, setComments] = useState("");

  const handleSubmit = () => {
    if (action === "reject" && !comments.trim()) {
      alert("Rejection reason is required");
      return;
    }

    if (action === "approve") {
      onApprove(comments || undefined);
    } else {
      onReject(comments);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full">
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
          <h3 className="text-xl font-bold text-gray-900">
            {action === "approve" ? "Approve" : "Reject"} Journal Entry
          </h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X className="h-6 w-6" />
          </button>
        </div>

        <div className="p-6">
          <div className="mb-4 p-4 bg-gray-50 rounded-lg">
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <span className="font-medium">Reference:</span> {entry.referenceNumber}
              </div>
              <div>
                <span className="font-medium">Date:</span>{" "}
                {new Date(entry.transactionDate).toLocaleDateString()}
              </div>
              <div className="col-span-2">
                <span className="font-medium">Description:</span> {entry.description}
              </div>
              <div>
                <span className="font-medium">Amount:</span> {formatCurrency(entry.totalAmountFunctional, companyCurrency)}
              </div>
            </div>
          </div>

          <div className="mb-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Action
            </label>
            <div className="flex space-x-4">
              <label className="flex items-center">
                <input
                  type="radio"
                  value="approve"
                  checked={action === "approve"}
                  onChange={() => setAction("approve")}
                  className="mr-2"
                />
                <CheckCircle className="h-5 w-5 text-green-600 mr-1" />
                Approve
              </label>
              <label className="flex items-center">
                <input
                  type="radio"
                  value="reject"
                  checked={action === "reject"}
                  onChange={() => setAction("reject")}
                  className="mr-2"
                />
                <XCircle className="h-5 w-5 text-red-600 mr-1" />
                Reject
              </label>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              {action === "approve" ? "Comments (Optional)" : "Rejection Reason *"}
            </label>
            <textarea
              value={comments}
              onChange={(e) => setComments(e.target.value)}
              rows={4}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder={
                action === "approve"
                  ? "Enter any comments..."
                  : "Please provide a reason for rejection..."
              }
            />
          </div>
        </div>

        <div className="px-6 py-4 border-t border-gray-200 flex justify-end space-x-3">
          <button
            onClick={onClose}
            className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            className={`px-4 py-2 text-white rounded-lg ${
              action === "approve"
                ? "bg-green-600 hover:bg-green-700"
                : "bg-red-600 hover:bg-red-700"
            }`}
          >
            {action === "approve" ? "Approve Entry" : "Reject Entry"}
          </button>
        </div>
      </div>
    </div>
  );
};

// Reverse Entry Modal Component
const ReverseEntryModal: React.FC<{
  entry: JournalEntry;
  companyId: string;
  companyCurrency: string;
  onClose: () => void;
  onSuccess: () => void;
}> = ({ entry, companyId, companyCurrency, onClose, onSuccess }) => {
  const [reversalDate, setReversalDate] = useState(
    new Date().toISOString().split("T")[0]
  );
  const [reversing, setReversing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleReverse = async () => {
    setReversing(true);
    setError(null);

    try {
      const response = await fetch(`${API_BASE}/journal-entries/${entry.id}/reverse`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reversalDate }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to reverse entry");
      }

      onSuccess();
    } catch (err: any) {
      setError(err.message || "Failed to reverse journal entry");
      setReversing(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full">
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
          <h3 className="text-xl font-bold text-gray-900">Reverse Journal Entry</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X className="h-6 w-4" />
          </button>
        </div>

        <div className="p-6">
          {error && (
            <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
              {error}
            </div>
          )}

          <div className="mb-4 p-4 bg-purple-50 border border-purple-200 rounded-lg">
            <p className="text-sm text-purple-900 mb-2">
              <strong>Note:</strong> This will create a reversal entry with all debits and credits flipped.
            </p>
            <p className="text-sm text-purple-700">
              Both the original and reversal entries will remain in the system for audit trail.
            </p>
          </div>

          <div className="mb-4 p-4 bg-gray-50 rounded-lg">
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <span className="font-medium">Original Reference:</span> {entry.referenceNumber}
              </div>
              <div>
                <span className="font-medium">Original Date:</span>{" "}
                {new Date(entry.transactionDate).toLocaleDateString()}
              </div>
              <div className="col-span-2">
                <span className="font-medium">Description:</span> {entry.description}
              </div>
              <div>
                <span className="font-medium">Amount:</span> {formatCurrency(entry.totalAmountFunctional, companyCurrency)}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Reversal Date *
            </label>
            <input
              type="date"
              value={reversalDate}
              onChange={(e) => setReversalDate(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <p className="mt-1 text-xs text-gray-500">
              The reversal entry will be dated on this date
            </p>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-gray-200 flex justify-end space-x-3">
          <button
            onClick={onClose}
            className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
            disabled={reversing}
          >
            Cancel
          </button>
          <button
            onClick={handleReverse}
            disabled={reversing}
            className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center"
          >
            {reversing ? (
              "Reversing..."
            ) : (
              <>
                <RotateCcw className="h-4 w-4 mr-2" />
                Create Reversal
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default JournalEntriesTab;
