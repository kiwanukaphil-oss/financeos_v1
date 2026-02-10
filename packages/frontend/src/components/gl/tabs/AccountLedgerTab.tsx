// FILE: packages/frontend/src/components/gl/tabs/AccountLedgerTab.tsx
// Account Ledger tab - refactored to receive company context from parent
import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  FileText,
  Calendar,
  DollarSign,
  Search,
  Filter,
  Download,
  ChevronDown,
  ChevronRight,
  AlertCircle,
  X,
  TrendingUp,
  TrendingDown,
  Edit,
  Archive,
  Trash2,
  RotateCcw,
  CheckCircle,
  Plus,
  GripVertical,
} from "lucide-react";
import { formatCurrency as formatCurrencyUtil } from "../../../utils/currencyUtils";
import { formatDate } from "../../../utils/dateUtils";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { API_URL, getAuthHeaders } from "../../../services/api";

const API_BASE = `${API_URL}/api`;

interface Account {
  id: string;
  accountCode: string;
  accountName: string;
  accountType: string;
  normalBalance: string;
}

// Sortable Row Component for drag-and-drop
interface SortableRowProps {
  line: JournalLine;
  index: number;
  accounts: Account[];
  editLines: JournalLine[];
  updateEditLine: (index: number, field: keyof JournalLine, value: any) => void;
  updateEditLineMultiple: (index: number, updates: Partial<JournalLine>) => void;
  removeEditLine: (index: number) => void;
  insertLineAt: (index: number) => void;
  formatNumberWithCommas: (num: number | string) => string;
  parseNumberFromInput: (str: string) => number;
}

const SortableRow: React.FC<SortableRowProps> = ({
  line,
  index,
  accounts,
  editLines,
  updateEditLine,
  updateEditLineMultiple,
  removeEditLine,
  insertLineAt,
  formatNumberWithCommas,
  parseNumberFromInput,
}) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: line.id });

  // Local state for raw input values (allows typing without formatting interference)
  const [debitInput, setDebitInput] = React.useState(
    line.debit > 0 ? formatNumberWithCommas(line.debit) : ""
  );
  const [creditInput, setCreditInput] = React.useState(
    line.credit > 0 ? formatNumberWithCommas(line.credit) : ""
  );
  const [debitFocused, setDebitFocused] = React.useState(false);
  const [creditFocused, setCreditFocused] = React.useState(false);

  // Refs to track previous values - only reset local state when parent value actually changes
  const prevDebitRef = React.useRef(line.debit);
  const prevCreditRef = React.useRef(line.credit);

  // Sync local state when line values change externally (e.g., credit zeroed when debit entered)
  React.useEffect(() => {
    // Only update if the parent value actually changed and we're not focused
    if (!debitFocused && prevDebitRef.current !== line.debit) {
      setDebitInput(line.debit > 0 ? formatNumberWithCommas(line.debit) : "");
    }
    prevDebitRef.current = line.debit;
  }, [line.debit, debitFocused, formatNumberWithCommas]);

  React.useEffect(() => {
    // Only update if the parent value actually changed and we're not focused
    if (!creditFocused && prevCreditRef.current !== line.credit) {
      setCreditInput(line.credit > 0 ? formatNumberWithCommas(line.credit) : "");
    }
    prevCreditRef.current = line.credit;
  }, [line.credit, creditFocused, formatNumberWithCommas]);

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <>
      <tr
        ref={setNodeRef}
        style={style}
        className={`border-b border-gray-200 hover:bg-gray-50 ${isDragging ? "bg-blue-50" : ""}`}
      >
        {/* Drag Handle */}
        <td className="py-2 px-2 text-center cursor-move" {...attributes} {...listeners}>
          <GripVertical className="h-4 w-4 text-gray-400 hover:text-gray-600 mx-auto" />
        </td>

        {/* Line Number */}
        <td className="py-2 px-2 text-sm text-gray-600">{index + 1}</td>

        {/* Account Selection - Searchable dropdown */}
        <td className="py-2 px-2">
          <AccountSelector
            accounts={accounts}
            value={line.accountId || ""}
            onChange={(accountId) => {
              const selectedAccount = accounts.find((acc) => acc.id === accountId);
              if (selectedAccount) {
                // Update all account fields at once to avoid state race conditions
                updateEditLineMultiple(index, {
                  accountId: selectedAccount.id,
                  accountCode: selectedAccount.accountCode,
                  accountName: selectedAccount.accountName,
                  accountType: selectedAccount.accountType,
                });
              }
            }}
            placeholder="Type to search accounts..."
          />
        </td>

        {/* Debit Amount */}
        <td className="py-2 px-2">
          <input
            type="text"
            inputMode="decimal"
            value={debitInput}
            onChange={(e) => {
              // Allow typing without formatting - just store raw input
              const rawValue = e.target.value.replace(/[^\d.,]/g, "");
              setDebitInput(rawValue);
              // Also update parent state so totals update in real-time
              const numValue = parseNumberFromInput(rawValue);
              updateEditLine(index, "debit", numValue);
            }}
            onFocus={() => setDebitFocused(true)}
            onBlur={(e) => {
              setDebitFocused(false);
              const numValue = parseNumberFromInput(e.target.value);
              updateEditLine(index, "debit", numValue);
              if (numValue > 0) {
                updateEditLine(index, "credit", 0);
                setDebitInput(formatNumberWithCommas(numValue));
              } else {
                setDebitInput("");
              }
            }}
            className="w-full px-2 py-1.5 border border-gray-300 rounded text-sm text-right font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="0.00"
          />
        </td>

        {/* Credit Amount */}
        <td className="py-2 px-2">
          <input
            type="text"
            inputMode="decimal"
            value={creditInput}
            onChange={(e) => {
              // Allow typing without formatting - just store raw input
              const rawValue = e.target.value.replace(/[^\d.,]/g, "");
              setCreditInput(rawValue);
              // Also update parent state so totals update in real-time
              const numValue = parseNumberFromInput(rawValue);
              updateEditLine(index, "credit", numValue);
            }}
            onFocus={() => setCreditFocused(true)}
            onBlur={(e) => {
              setCreditFocused(false);
              const numValue = parseNumberFromInput(e.target.value);
              updateEditLine(index, "credit", numValue);
              if (numValue > 0) {
                updateEditLine(index, "debit", 0);
                setCreditInput(formatNumberWithCommas(numValue));
              } else {
                setCreditInput("");
              }
            }}
            className="w-full px-2 py-1.5 border border-gray-300 rounded text-sm text-right font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="0.00"
          />
        </td>

        {/* Description */}
        <td className="py-2 px-2">
          <input
            type="text"
            value={line.description}
            onChange={(e) => updateEditLine(index, "description", e.target.value)}
            className="w-full px-2 py-1.5 border border-gray-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="Description"
          />
        </td>

        {/* Delete Button */}
        <td className="py-2 px-2 text-center">
          <button
            onClick={() => removeEditLine(index)}
            disabled={editLines.length <= 2}
            className="p-1 text-gray-400 hover:text-red-600 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            title={editLines.length <= 2 ? "Minimum 2 lines required" : "Remove line"}
          >
            <X className="h-4 w-4" />
          </button>
        </td>
      </tr>

      {/* Insert Line Here Button */}
      <tr className="insert-line-row">
        <td colSpan={7} className="p-0">
          <button
            onClick={() => insertLineAt(index + 1)}
            className="w-full py-1 text-xs text-gray-400 hover:text-blue-600 hover:bg-blue-50 transition-colors flex items-center justify-center group"
          >
            <Plus className="h-3 w-3 mr-1 opacity-0 group-hover:opacity-100 transition-opacity" />
            <span className="opacity-0 group-hover:opacity-100 transition-opacity">Insert line here</span>
          </button>
        </td>
      </tr>
    </>
  );
};

interface JournalLine {
  id: string;
  accountId?: string; // Account ID for saving to backend
  accountCode: string;
  accountName: string;
  accountType: string;
  description: string;
  debit: number;
  credit: number;
  expenseFunction?: string;
  revenueType?: string;
  department?: string;
  projectCode?: string;
  entityId?: string;
  entityName?: string;
}

interface JournalEntry {
  id: string;
  date: string;
  reference: string;
  description: string;
  lines: JournalLine[];
}

interface LedgerTransaction {
  lineId: string;
  transactionId: string;
  date: string;
  reference: string;
  description: string;
  debit: number;
  credit: number;
  balance: number;
  period: string;
  sourceSystem: string;
  journalEntry: JournalEntry;
}

interface LedgerResponse {
  success: boolean;
  account: Account;
  dateRange: {
    startDate: string;
    endDate: string;
  };
  openingBalance: number;
  closingBalance: number;
  transactions: LedgerTransaction[];
  summary: {
    transactionCount: number;
    totalDebits: number;
    totalCredits: number;
    netMovement: number;
  };
}

interface AccountLedgerTabProps {
  selectedCompanyId: string;
  drillDownParams?: {
    accountId: string;
    startDate: string;
    endDate: string;
  } | null;
  onDrillDownComplete?: () => void;
}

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
        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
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

const AccountLedgerTab: React.FC<AccountLedgerTabProps> = ({
  selectedCompanyId,
  drillDownParams,
  onDrillDownComplete
}) => {
  // Data state
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [ledgerData, setLedgerData] = useState<LedgerResponse | null>(null);
  const [companyCurrency, setCompanyCurrency] = useState<string>("USD");

  // Selection state
  const [selectedAccount, setSelectedAccount] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [filter, setFilter] = useState<"all" | "debit" | "credit">("all");

  // UI state
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedTransaction, setExpandedTransaction] = useState<string | null>(null);

  // Edit/Delete/Archive state
  const [editingTransaction, setEditingTransaction] = useState<LedgerTransaction | null>(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editDate, setEditDate] = useState("");
  const [editLines, setEditLines] = useState<JournalLine[]>([]);
  const [showArchiveModal, setShowArchiveModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [selectedTransactionForAction, setSelectedTransactionForAction] = useState<LedgerTransaction | null>(null);
  const [archiveReason, setArchiveReason] = useState("");
  const [showArchivedView, setShowArchivedView] = useState(false);
  const [archivedTransactions, setArchivedTransactions] = useState<any[]>([]);
  const [actionLoading, setActionLoading] = useState(false);

  // Fetch accounts and company currency when company changes
  useEffect(() => {
    if (selectedCompanyId) {
      fetchAccounts(selectedCompanyId);
      fetchCompanyCurrency(selectedCompanyId);
    } else {
      setAccounts([]);
      setSelectedAccount("");
      setCompanyCurrency("USD");
    }
  }, [selectedCompanyId]);

  // Set default date range to current month
  useEffect(() => {
    const today = new Date();
    const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);
    const lastDay = new Date(today.getFullYear(), today.getMonth() + 1, 0);

    setStartDate(firstDay.toISOString().split("T")[0]);
    setEndDate(lastDay.toISOString().split("T")[0]);
  }, []);

  // Handle drill-down from Trial Balance
  useEffect(() => {
    if (drillDownParams && accounts.length > 0) {
      // Set the account and dates from drill-down params
      setSelectedAccount(drillDownParams.accountId);
      setStartDate(drillDownParams.startDate);
      setEndDate(drillDownParams.endDate);

      // Auto-fetch the ledger using parameters directly to avoid async state issues
      fetchLedgerWithParams(
        drillDownParams.accountId,
        drillDownParams.startDate,
        drillDownParams.endDate
      );

      // Clear the drill-down params after applying
      if (onDrillDownComplete) {
        onDrillDownComplete();
      }
    }
  }, [drillDownParams, accounts]);

  const fetchAccounts = async (companyId: string) => {
    try {
      const response = await fetch(
        `${API_BASE}/gl-upload/companies/${companyId}/accounts`,
        { headers: getAuthHeaders() }
      );
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();
      setAccounts(data.accounts || []);
    } catch (error) {
      console.error("Error fetching accounts:", error);
      setError("Failed to fetch accounts");
    }
  };

  const fetchCompanyCurrency = async (companyId: string) => {
    try {
      const response = await fetch(
        `${API_BASE}/gl-upload/companies/${companyId}`,
        { headers: getAuthHeaders() }
      );
      if (!response.ok) {
        throw new Error("Failed to fetch company");
      }
      const data = await response.json();
      setCompanyCurrency(data.company?.currency || data.company?.presentationCurrency || "USD");
    } catch (error) {
      console.error("Error fetching company currency:", error);
      setCompanyCurrency("USD"); // Fallback to USD
    }
  };

  // Fetch ledger with explicit parameters (used for drill-down to avoid async state issues)
  const fetchLedgerWithParams = async (
    accountId: string,
    start: string,
    end: string
  ) => {
    if (!accountId || !selectedCompanyId || !start || !end) {
      setError("Please select all required fields");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams({
        companyId: selectedCompanyId,
        startDate: start,
        endDate: end,
        filter,
      });

      const response = await fetch(
        `${API_BASE}/gl-upload/accounts/${accountId}/ledger?${params}`,
        { headers: getAuthHeaders() }
      );

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const data: LedgerResponse = await response.json();
      setLedgerData(data);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Failed to fetch ledger data"
      );
      console.error("Error fetching ledger:", error);
    } finally {
      setLoading(false);
    }
  };

  const fetchLedger = async () => {
    if (!selectedAccount || !selectedCompanyId || !startDate || !endDate) {
      setError("Please select all required fields");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams({
        companyId: selectedCompanyId,
        startDate,
        endDate,
        filter,
      });

      const response = await fetch(
        `${API_BASE}/gl-upload/accounts/${selectedAccount}/ledger?${params}`,
        { headers: getAuthHeaders() }
      );

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const data: LedgerResponse = await response.json();
      setLedgerData(data);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Failed to fetch ledger data"
      );
      console.error("Error fetching ledger:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleExport = () => {
    if (!ledgerData) return;

    const csvRows = [
      [
        "Date",
        "Reference",
        "Description",
        "Debit",
        "Credit",
        "Balance",
      ].join(","),
      [
        "",
        "",
        "Opening Balance",
        "",
        "",
        ledgerData.openingBalance.toFixed(2),
      ].join(","),
    ];

    ledgerData.transactions.forEach((txn) => {
      csvRows.push(
        [
          formatDate(txn.date),
          txn.reference,
          `"${txn.description.replace(/"/g, '""')}"`,
          txn.debit.toFixed(2),
          txn.credit.toFixed(2),
          txn.balance.toFixed(2),
        ].join(",")
      );
    });

    csvRows.push(
      [
        "",
        "",
        "Closing Balance",
        "",
        "",
        ledgerData.closingBalance.toFixed(2),
      ].join(",")
    );

    const csvContent = csvRows.join("\n");
    const blob = new Blob([csvContent], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Account_Ledger_${ledgerData.account.accountCode}_${startDate}_${endDate}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
  };

  const formatCurrency = (amount: number) => {
    return formatCurrencyUtil(Math.abs(amount), companyCurrency);
  };

  // Using formatDate from dateUtils to avoid timezone issues

  // Archive transaction
  const handleArchiveTransaction = async () => {
    if (!selectedTransactionForAction) return;

    setActionLoading(true);
    try {
      const response = await fetch(
        `${API_BASE}/gl-upload/transactions/${selectedTransactionForAction.transactionId}/archive`,
        {
          method: "POST",
          headers: getAuthHeaders(),
          body: JSON.stringify({ reason: archiveReason }),
        }
      );

      if (!response.ok) throw new Error("Failed to archive transaction");

      setShowArchiveModal(false);
      setArchiveReason("");
      setSelectedTransactionForAction(null);
      fetchLedger(); // Refresh ledger
    } catch (error) {
      setError(error instanceof Error ? error.message : "Failed to archive transaction");
    } finally {
      setActionLoading(false);
    }
  };

  // Delete transaction
  const handleDeleteTransaction = async () => {
    if (!selectedTransactionForAction) return;

    setActionLoading(true);
    try {
      const response = await fetch(
        `${API_BASE}/gl-upload/transactions/${selectedTransactionForAction.transactionId}`,
        {
          method: "DELETE",
          headers: getAuthHeaders(),
          body: JSON.stringify({ confirmPermanentDelete: true }),
        }
      );

      if (!response.ok) throw new Error("Failed to delete transaction");

      setShowDeleteModal(false);
      setSelectedTransactionForAction(null);
      fetchLedger(); // Refresh ledger
    } catch (error) {
      setError(error instanceof Error ? error.message : "Failed to delete transaction");
    } finally {
      setActionLoading(false);
    }
  };

  // Fetch archived transactions
  const fetchArchivedTransactions = async () => {
    try {
      const params = new URLSearchParams({
        startDate,
        endDate,
      });

      const response = await fetch(
        `${API_BASE}/gl-upload/companies/${selectedCompanyId}/archived-transactions?${params}`,
        { headers: getAuthHeaders() }
      );

      if (!response.ok) throw new Error("Failed to fetch archived transactions");

      const data = await response.json();
      setArchivedTransactions(data.transactions || []);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Failed to fetch archived transactions");
    }
  };

  // Restore archived transaction
  const handleRestoreTransaction = async (transactionId: string) => {
    setActionLoading(true);
    try {
      const response = await fetch(
        `${API_BASE}/gl-upload/transactions/${transactionId}/unarchive`,
        {
          method: "POST",
          headers: getAuthHeaders(),
        }
      );

      if (!response.ok) throw new Error("Failed to restore transaction");

      fetchArchivedTransactions(); // Refresh archived list
      fetchLedger(); // Refresh main ledger
    } catch (error) {
      setError(error instanceof Error ? error.message : "Failed to restore transaction");
    } finally {
      setActionLoading(false);
    }
  };

  // Open edit modal
  const openEditModal = (transaction: LedgerTransaction) => {
    setEditingTransaction(transaction);
    setEditDate(transaction.date.split("T")[0]); // Initialize date for editing
    setEditLines([...transaction.journalEntry.lines]); // Clone the lines
    setShowEditModal(true);
  };

  // Update a line in the edit modal (uses functional setState to handle rapid updates)
  const updateEditLine = (index: number, field: keyof JournalLine, value: any) => {
    setEditLines((prevLines) => {
      const newLines = [...prevLines];
      newLines[index] = { ...newLines[index], [field]: value };
      return newLines;
    });
  };

  // Update multiple fields of a line at once (for account selection)
  const updateEditLineMultiple = (index: number, updates: Partial<JournalLine>) => {
    setEditLines((prevLines) => {
      const newLines = [...prevLines];
      newLines[index] = { ...newLines[index], ...updates };
      return newLines;
    });
  };

  // Format number with thousand separators (memoized to prevent unnecessary re-renders)
  const formatNumberWithCommas = useCallback((num: number | string): string => {
    if (!num && num !== 0) return "";
    const value = typeof num === "string" ? parseFloat(num) : num;
    if (isNaN(value)) return "";
    return value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }, []);

  // Parse number from comma-separated string (memoized to prevent unnecessary re-renders)
  const parseNumberFromInput = useCallback((str: string): number => {
    if (!str) return 0;
    const cleaned = str.replace(/,/g, "");
    const value = parseFloat(cleaned);
    return isNaN(value) ? 0 : value;
  }, []);

  // Add new line
  const addEditLine = () => {
    const newLine: JournalLine = {
      id: `temp-${Date.now()}`, // Temporary ID for new lines
      accountCode: "",
      accountName: "",
      accountType: "",
      description: "",
      debit: 0,
      credit: 0,
    };
    setEditLines([...editLines, newLine]);
  };

  // Insert line at specific position
  const insertLineAt = (position: number) => {
    const newLine: JournalLine = {
      id: `temp-${Date.now()}`, // Temporary ID for new lines
      accountCode: "",
      accountName: "",
      accountType: "",
      description: "",
      debit: 0,
      credit: 0,
    };
    const newLines = [...editLines];
    newLines.splice(position, 0, newLine);
    setEditLines(newLines);
  };

  // Handle drag end
  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;

    if (over && active.id !== over.id) {
      const oldIndex = editLines.findIndex((line) => line.id === active.id);
      const newIndex = editLines.findIndex((line) => line.id === over.id);

      setEditLines(arrayMove(editLines, oldIndex, newIndex));
    }
  };

  // Sensors for drag-and-drop
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  // Remove line
  const removeEditLine = (index: number) => {
    if (editLines.length <= 2) {
      setError("Journal entry must have at least 2 lines");
      return;
    }
    const newLines = editLines.filter((_, i) => i !== index);
    setEditLines(newLines);
  };

  // Calculate totals
  const calculateTotals = () => {
    const totalDebits = editLines.reduce((sum, line) => sum + Number(line.debit || 0), 0);
    const totalCredits = editLines.reduce((sum, line) => sum + Number(line.credit || 0), 0);
    const difference = totalDebits - totalCredits;
    const isBalanced = Math.abs(difference) < 0.01;
    return { totalDebits, totalCredits, difference, isBalanced };
  };

  // Save edited transaction
  const handleSaveEdit = async () => {
    if (!editingTransaction) return;

    const { isBalanced } = calculateTotals();
    if (!isBalanced) {
      setError("Transaction must be balanced before saving");
      return;
    }

    setActionLoading(true);
    try {
      // Format lines for API - must include accountId for backend
      const formattedLines = editLines.map((line) => ({
        accountId: line.accountId, // Required for backend
        accountCode: line.accountCode, // For reference
        lineDescription: line.description, // Backend expects lineDescription, not description
        debitAmountFunctional: Number(line.debit || 0),
        creditAmountFunctional: Number(line.credit || 0),
        expenseFunction: line.expenseFunction || null,
        revenueType: line.revenueType || null,
        department: line.department || null,
        projectCode: line.projectCode || null,
      }));

      const response = await fetch(
        `${API_BASE}/gl-upload/transactions/${editingTransaction.transactionId}`,
        {
          method: "PUT",
          headers: getAuthHeaders(),
          body: JSON.stringify({ transactionDate: editDate, lines: formattedLines }),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to update transaction");
      }

      setShowEditModal(false);
      setEditingTransaction(null);
      setEditDate("");
      setEditLines([]);
      fetchLedger(); // Refresh ledger
    } catch (error) {
      setError(error instanceof Error ? error.message : "Failed to save transaction");
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Error Alert */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4">
          <div className="flex items-center">
            <AlertCircle className="h-5 w-5 text-red-400 mr-3" />
            <div>
              <p className="text-red-800 font-medium">Error</p>
              <p className="text-red-700 text-sm">{error}</p>
            </div>
            <button
              onClick={() => setError(null)}
              className="ml-auto text-red-400 hover:text-red-600"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}

      {/* Selection Filters */}
      <div className="bg-gray-50 rounded-lg border border-gray-200 p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Account Ledger Settings</h3>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
          {/* Account */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              <FileText className="inline h-4 w-4 mr-1" />
              Account
            </label>
            <AccountSelector
              accounts={accounts}
              value={selectedAccount}
              onChange={(accountId) => setSelectedAccount(accountId)}
              placeholder="Type to search accounts..."
            />
          </div>

          {/* Start Date */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              <Calendar className="inline h-4 w-4 mr-1" />
              Start Date
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* End Date */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              <Calendar className="inline h-4 w-4 mr-1" />
              End Date
            </label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Filter */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              <Filter className="inline h-4 w-4 mr-1" />
              Transaction Filter
            </label>
            <select
              value={filter}
              onChange={(e) =>
                setFilter(e.target.value as "all" | "debit" | "credit")
              }
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All Transactions</option>
              <option value="debit">Debits Only</option>
              <option value="credit">Credits Only</option>
            </select>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            onClick={fetchLedger}
            disabled={loading || !selectedAccount || !startDate || !endDate}
            className="flex items-center px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {loading ? (
              <>
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                Loading...
              </>
            ) : (
              <>
                <Search className="h-4 w-4 mr-2" />
                View Ledger
              </>
            )}
          </button>
        </div>
      </div>

      {/* Ledger Display */}
      {ledgerData && (
        <>
          {/* Account Header */}
          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xl font-bold text-gray-900">
                  {ledgerData.account.accountCode} - {ledgerData.account.accountName}
                </h3>
                <p className="text-gray-600 mt-1">
                  {ledgerData.account.accountType} • {ledgerData.account.normalBalance} balance
                </p>
                <p className="text-sm text-gray-500 mt-1">
                  Period: {formatDate(ledgerData.dateRange.startDate)} to{" "}
                  {formatDate(ledgerData.dateRange.endDate)}
                </p>
              </div>
              <div className="flex items-center space-x-3">
                <button
                  onClick={() => {
                    setShowArchivedView(!showArchivedView);
                    if (!showArchivedView) fetchArchivedTransactions();
                  }}
                  className="flex items-center px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  <Archive className="h-4 w-4 mr-2" />
                  {showArchivedView ? "Hide Archive" : "View Archive"}
                </button>
                <button
                  onClick={handleExport}
                  className="flex items-center px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  <Download className="h-4 w-4 mr-2" />
                  Export CSV
                </button>
              </div>
            </div>
          </div>

          {/* Summary Stats */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-white rounded-lg border border-gray-200 p-4">
              <div className="flex items-center">
                <TrendingUp className="h-8 w-8 text-blue-600 mr-3" />
                <div>
                  <p className="text-sm font-medium text-gray-600">Opening Balance</p>
                  <p
                    className={`text-xl font-bold ${
                      ledgerData.openingBalance >= 0 ? "text-green-600" : "text-red-600"
                    }`}
                  >
                    {formatCurrency(ledgerData.openingBalance)}
                  </p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-lg border border-gray-200 p-4">
              <div className="flex items-center">
                <DollarSign className="h-8 w-8 text-green-600 mr-3" />
                <div>
                  <p className="text-sm font-medium text-gray-600">Total Debits</p>
                  <p className="text-xl font-bold text-gray-900">
                    {formatCurrency(ledgerData.summary.totalDebits)}
                  </p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-lg border border-gray-200 p-4">
              <div className="flex items-center">
                <DollarSign className="h-8 w-8 text-red-600 mr-3" />
                <div>
                  <p className="text-sm font-medium text-gray-600">Total Credits</p>
                  <p className="text-xl font-bold text-gray-900">
                    {formatCurrency(ledgerData.summary.totalCredits)}
                  </p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-lg border border-gray-200 p-4">
              <div className="flex items-center">
                <TrendingDown className="h-8 w-8 text-purple-600 mr-3" />
                <div>
                  <p className="text-sm font-medium text-gray-600">Closing Balance</p>
                  <p
                    className={`text-xl font-bold ${
                      ledgerData.closingBalance >= 0 ? "text-green-600" : "text-red-600"
                    }`}
                  >
                    {formatCurrency(ledgerData.closingBalance)}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Transactions Table */}
          <div className="bg-white rounded-lg border border-gray-200">
            <div className="px-6 py-4 border-b border-gray-200 bg-gray-50">
              <h4 className="text-lg font-bold text-gray-900">
                Transaction History ({ledgerData.summary.transactionCount} entries)
              </h4>
            </div>

            <div className="overflow-x-auto">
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
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Debit
                    </th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Credit
                    </th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Balance
                    </th>
                    <th className="px-6 py-3"></th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {/* Opening Balance Row */}
                  <tr className="bg-blue-50">
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                      {formatDate(ledgerData.dateRange.startDate)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">—</td>
                    <td className="px-6 py-4 text-sm font-medium text-gray-900">
                      Opening Balance
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-right text-gray-500">—</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-right text-gray-500">—</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-right font-semibold">
                      <span
                        className={
                          ledgerData.openingBalance >= 0 ? "text-green-600" : "text-red-600"
                        }
                      >
                        {formatCurrency(ledgerData.openingBalance)}
                      </span>
                    </td>
                    <td></td>
                  </tr>

                  {/* Transactions */}
                  {ledgerData.transactions.map((txn) => (
                    <React.Fragment key={txn.lineId}>
                      <tr className="hover:bg-gray-50">
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {formatDate(txn.date)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 font-medium">
                          {txn.reference}
                        </td>
                        <td className="px-6 py-4 text-sm text-gray-900">{txn.description}</td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-right font-mono">
                          {txn.debit > 0 ? (
                            <span className="text-green-600 font-semibold">
                              {formatCurrency(txn.debit)}
                            </span>
                          ) : (
                            <span className="text-gray-400">—</span>
                          )}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-right font-mono">
                          {txn.credit > 0 ? (
                            <span className="text-red-600 font-semibold">
                              {formatCurrency(txn.credit)}
                            </span>
                          ) : (
                            <span className="text-gray-400">—</span>
                          )}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-right font-semibold">
                          <span className={txn.balance >= 0 ? "text-green-600" : "text-red-600"}>
                            {formatCurrency(txn.balance)}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-right text-sm">
                          <div className="flex items-center justify-end space-x-2">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setExpandedTransaction(
                                  expandedTransaction === txn.lineId ? null : txn.lineId
                                );
                              }}
                              className="p-1 text-gray-400 hover:text-blue-600 transition-colors"
                              title="View journal entry"
                            >
                              {expandedTransaction === txn.lineId ? (
                                <ChevronDown className="h-5 w-5" />
                              ) : (
                                <ChevronRight className="h-5 w-5" />
                              )}
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                openEditModal(txn);
                              }}
                              className="p-1 text-gray-400 hover:text-blue-600 transition-colors"
                              title="Edit transaction"
                            >
                              <Edit className="h-4 w-4" />
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedTransactionForAction(txn);
                                setShowArchiveModal(true);
                              }}
                              className="p-1 text-gray-400 hover:text-yellow-600 transition-colors"
                              title="Archive transaction"
                            >
                              <Archive className="h-4 w-4" />
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedTransactionForAction(txn);
                                setShowDeleteModal(true);
                              }}
                              className="p-1 text-gray-400 hover:text-red-600 transition-colors"
                              title="Delete transaction"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>

                      {/* Expanded Journal Entry */}
                      {expandedTransaction === txn.lineId && (
                        <tr>
                          <td colSpan={7} className="px-6 py-4 bg-gray-50">
                            <div className="bg-white rounded-lg p-4 border border-gray-200">
                              <h5 className="text-sm font-semibold text-gray-900 mb-3">
                                Complete Journal Entry
                              </h5>
                              <div className="overflow-x-auto">
                                <table className="min-w-full">
                                  <thead>
                                    <tr className="border-b border-gray-200">
                                      <th className="text-left py-2 px-2 text-xs font-semibold text-gray-500 uppercase">
                                        Account
                                      </th>
                                      <th className="text-left py-2 px-2 text-xs font-semibold text-gray-500 uppercase">
                                        Entity
                                      </th>
                                      <th className="text-left py-2 px-2 text-xs font-semibold text-gray-500 uppercase">
                                        Description
                                      </th>
                                      <th className="text-right py-2 px-2 text-xs font-semibold text-gray-500 uppercase">
                                        Debit
                                      </th>
                                      <th className="text-right py-2 px-2 text-xs font-semibold text-gray-500 uppercase">
                                        Credit
                                      </th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-gray-200">
                                    {txn.journalEntry.lines.map((line) => (
                                      <tr
                                        key={line.id}
                                        className={line.id === txn.lineId ? "bg-blue-50" : ""}
                                      >
                                        <td className="py-3 px-2">
                                          <div className="font-semibold text-gray-900">
                                            {line.accountCode}
                                          </div>
                                          <div className="text-sm text-gray-500">
                                            {line.accountName}
                                          </div>
                                        </td>
                                        <td className="py-3 px-2 text-sm text-gray-600">
                                          {line.entityName || "—"}
                                        </td>
                                        <td className="py-3 px-2 text-sm text-gray-900">
                                          {line.description}
                                        </td>
                                        <td className="py-3 px-2 text-right font-mono text-sm">
                                          {line.debit > 0 ? (
                                            <span className="text-green-600 font-semibold">
                                              {formatCurrency(line.debit)}
                                            </span>
                                          ) : (
                                            <span className="text-gray-400">—</span>
                                          )}
                                        </td>
                                        <td className="py-3 px-2 text-right font-mono text-sm">
                                          {line.credit > 0 ? (
                                            <span className="text-red-600 font-semibold">
                                              {formatCurrency(line.credit)}
                                            </span>
                                          ) : (
                                            <span className="text-gray-400">—</span>
                                          )}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  ))}

                  {/* Closing Balance Row */}
                  <tr className="bg-blue-50 font-semibold">
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      {formatDate(ledgerData.dateRange.endDate)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">—</td>
                    <td className="px-6 py-4 text-sm font-bold text-gray-900">
                      Closing Balance
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-right text-gray-500">—</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-right text-gray-500">—</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-right font-bold">
                      <span
                        className={
                          ledgerData.closingBalance >= 0 ? "text-green-600" : "text-red-600"
                        }
                      >
                        {formatCurrency(ledgerData.closingBalance)}
                      </span>
                    </td>
                    <td></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Empty State */}
      {!ledgerData && !loading && (
        <div className="bg-white rounded-lg border border-gray-200 p-12 text-center">
          <FileText className="h-16 w-16 text-gray-300 mx-auto mb-4" />
          <h4 className="text-lg font-medium text-gray-900 mb-2">No Ledger Data</h4>
          <p className="text-gray-600">
            Select an account and date range to view the ledger
          </p>
        </div>
      )}

      {/* Archived Transactions View */}
      {showArchivedView && (
        <div className="bg-white rounded-lg border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-bold text-gray-900">
              Archived Transactions ({archivedTransactions.length})
            </h3>
            <button
              onClick={() => setShowArchivedView(false)}
              className="text-gray-400 hover:text-gray-600"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {archivedTransactions.length === 0 ? (
            <p className="text-gray-500 text-center py-8">No archived transactions found</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      Date
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      Reference
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      Description
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      Archived By
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      Reason
                    </th>
                    <th className="px-4 py-3"></th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {archivedTransactions.map((txn) => (
                    <tr key={txn.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">
                        {formatDate(txn.transactionDate)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-gray-900">
                        {txn.referenceNumber}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-900">{txn.description}</td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-600">
                        {txn.archivedBy || "System"}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-600">
                        {txn.archiveReason || "—"}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-right text-sm">
                        <button
                          onClick={() => handleRestoreTransaction(txn.id)}
                          disabled={actionLoading}
                          className="flex items-center px-3 py-1 text-sm text-blue-600 hover:text-blue-800 disabled:opacity-50"
                        >
                          <RotateCcw className="h-4 w-4 mr-1" />
                          Restore
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Archive Modal */}
      {showArchiveModal && selectedTransactionForAction && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col">
            <div className="p-6 border-b border-gray-200">
              <div className="flex items-center mb-4">
                <div className="flex-shrink-0 w-10 h-10 rounded-full bg-yellow-100 flex items-center justify-center">
                  <Archive className="h-5 w-5 text-yellow-600" />
                </div>
                <div className="ml-3">
                  <h3 className="text-lg font-semibold text-gray-900">Archive Transaction</h3>
                  <p className="text-sm text-gray-600">
                    {selectedTransactionForAction.reference} • {formatDate(selectedTransactionForAction.date)}
                  </p>
                </div>
              </div>

              <p className="text-sm text-gray-600">
                Are you sure you want to archive this transaction? It will be removed from all reports
                and ledgers but can be restored later.
              </p>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {/* Journal Entry Details */}
              <div className="mb-4">
                <h4 className="text-sm font-semibold text-gray-700 mb-3">Complete Journal Entry</h4>
                <div className="border border-gray-200 rounded-lg overflow-hidden">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Account</th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Entity</th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Description</th>
                        <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase">Debit</th>
                        <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase">Credit</th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {selectedTransactionForAction.journalEntry.lines.map((line) => (
                        <tr key={line.id} className={line.id === selectedTransactionForAction.lineId ? "bg-blue-50" : ""}>
                          <td className="px-4 py-2 text-sm">
                            <div className="font-medium text-gray-900">{line.accountCode}</div>
                            <div className="text-xs text-gray-500">{line.accountName}</div>
                          </td>
                          <td className="px-4 py-2 text-sm text-gray-600">{line.entityName || "—"}</td>
                          <td className="px-4 py-2 text-sm text-gray-900">{line.description}</td>
                          <td className="px-4 py-2 text-sm text-right font-mono">
                            {line.debit > 0 ? (
                              <span className="text-green-600 font-semibold">{formatCurrency(line.debit)}</span>
                            ) : (
                              <span className="text-gray-400">—</span>
                            )}
                          </td>
                          <td className="px-4 py-2 text-sm text-right font-mono">
                            {line.credit > 0 ? (
                              <span className="text-red-600 font-semibold">{formatCurrency(line.credit)}</span>
                            ) : (
                              <span className="text-gray-400">—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                      <tr className="bg-gray-50 font-semibold">
                        <td colSpan={3} className="px-4 py-2 text-sm text-gray-700">Total</td>
                        <td className="px-4 py-2 text-sm text-right text-green-600 font-mono">
                          {formatCurrency(selectedTransactionForAction.journalEntry.lines.reduce((sum, l) => sum + l.debit, 0))}
                        </td>
                        <td className="px-4 py-2 text-sm text-right text-red-600 font-mono">
                          {formatCurrency(selectedTransactionForAction.journalEntry.lines.reduce((sum, l) => sum + l.credit, 0))}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Archive Reason */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Reason for archiving (optional)
                </label>
                <textarea
                  value={archiveReason}
                  onChange={(e) => setArchiveReason(e.target.value)}
                  rows={3}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="e.g., Duplicate entry, data correction, etc."
                />
              </div>
            </div>

            <div className="p-6 border-t border-gray-200 bg-gray-50">
              <div className="flex justify-end space-x-3">
                <button
                  onClick={() => {
                    setShowArchiveModal(false);
                    setArchiveReason("");
                    setSelectedTransactionForAction(null);
                  }}
                  className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleArchiveTransaction}
                  disabled={actionLoading}
                  className="px-4 py-2 text-sm font-medium text-white bg-yellow-600 rounded-md hover:bg-yellow-700 disabled:opacity-50"
                >
                  {actionLoading ? "Archiving..." : "Archive Transaction"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Modal */}
      {showDeleteModal && selectedTransactionForAction && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col">
            <div className="p-6 border-b border-gray-200">
              <div className="flex items-center mb-4">
                <div className="flex-shrink-0 w-10 h-10 rounded-full bg-red-100 flex items-center justify-center">
                  <AlertCircle className="h-5 w-5 text-red-600" />
                </div>
                <div className="ml-3">
                  <h3 className="text-lg font-semibold text-gray-900">Permanently Delete Transaction</h3>
                  <p className="text-sm text-gray-600">
                    {selectedTransactionForAction.reference} • {formatDate(selectedTransactionForAction.date)}
                  </p>
                </div>
              </div>

              <div className="bg-red-50 border border-red-200 rounded p-4">
                <p className="text-sm font-semibold text-red-800 mb-2">
                  ⚠️ Warning: This action cannot be undone!
                </p>
                <p className="text-sm text-red-700">
                  This will permanently delete the transaction from the database. Consider archiving
                  instead to preserve the audit trail.
                </p>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {/* Journal Entry Details */}
              <div>
                <h4 className="text-sm font-semibold text-gray-700 mb-3">Complete Journal Entry to be Deleted</h4>
                <div className="border border-gray-200 rounded-lg overflow-hidden">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Account</th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Entity</th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Description</th>
                        <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase">Debit</th>
                        <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase">Credit</th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {selectedTransactionForAction.journalEntry.lines.map((line) => (
                        <tr key={line.id} className={line.id === selectedTransactionForAction.lineId ? "bg-blue-50" : ""}>
                          <td className="px-4 py-2 text-sm">
                            <div className="font-medium text-gray-900">{line.accountCode}</div>
                            <div className="text-xs text-gray-500">{line.accountName}</div>
                          </td>
                          <td className="px-4 py-2 text-sm text-gray-600">{line.entityName || "—"}</td>
                          <td className="px-4 py-2 text-sm text-gray-900">{line.description}</td>
                          <td className="px-4 py-2 text-sm text-right font-mono">
                            {line.debit > 0 ? (
                              <span className="text-green-600 font-semibold">{formatCurrency(line.debit)}</span>
                            ) : (
                              <span className="text-gray-400">—</span>
                            )}
                          </td>
                          <td className="px-4 py-2 text-sm text-right font-mono">
                            {line.credit > 0 ? (
                              <span className="text-red-600 font-semibold">{formatCurrency(line.credit)}</span>
                            ) : (
                              <span className="text-gray-400">—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                      <tr className="bg-gray-50 font-semibold">
                        <td colSpan={3} className="px-4 py-2 text-sm text-gray-700">Total</td>
                        <td className="px-4 py-2 text-sm text-right text-green-600 font-mono">
                          {formatCurrency(selectedTransactionForAction.journalEntry.lines.reduce((sum, l) => sum + l.debit, 0))}
                        </td>
                        <td className="px-4 py-2 text-sm text-right text-red-600 font-mono">
                          {formatCurrency(selectedTransactionForAction.journalEntry.lines.reduce((sum, l) => sum + l.credit, 0))}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="p-6 border-t border-gray-200 bg-gray-50">
              <div className="flex justify-end space-x-3">
                <button
                  onClick={() => {
                    setShowDeleteModal(false);
                    setSelectedTransactionForAction(null);
                  }}
                  className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleDeleteTransaction}
                  disabled={actionLoading}
                  className="px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-md hover:bg-red-700 disabled:opacity-50"
                >
                  {actionLoading ? "Deleting..." : "Delete Permanently"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Transaction Modal */}
      {showEditModal && editingTransaction && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-7xl w-full max-h-[90vh] overflow-hidden flex flex-col">
            {/* Modal Header */}
            <div className="p-6 border-b border-gray-200">
              <div className="flex items-center justify-between">
                <div className="flex items-center">
                  <div className="flex-shrink-0 w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center">
                    <Edit className="h-5 w-5 text-blue-600" />
                  </div>
                  <div className="ml-3">
                    <h3 className="text-lg font-semibold text-gray-900">Edit Transaction</h3>
                    <p className="text-sm text-gray-600">
                      {editingTransaction.reference}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-sm font-medium text-gray-700">Date:</label>
                  <input
                    type="date"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <button
                  onClick={() => {
                    setShowEditModal(false);
                    setEditingTransaction(null);
                    setEditLines([]);
                  }}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Balance Status */}
              {(() => {
                const { totalDebits, totalCredits, difference, isBalanced } = calculateTotals();
                return (
                  <div className="mt-4 flex items-center justify-between bg-gray-50 rounded-lg p-4">
                    <div className="flex items-center space-x-6">
                      <div>
                        <p className="text-xs text-gray-600 uppercase">Total Debits</p>
                        <p className="text-lg font-semibold text-green-600 font-mono">
                          {formatCurrencyUtil(totalDebits, companyCurrency)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-600 uppercase">Total Credits</p>
                        <p className="text-lg font-semibold text-red-600 font-mono">
                          {formatCurrencyUtil(totalCredits, companyCurrency)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-600 uppercase">Difference</p>
                        <p className={`text-lg font-semibold font-mono ${isBalanced ? "text-green-600" : "text-red-600"}`}>
                          {formatCurrencyUtil(Math.abs(difference), companyCurrency)}
                        </p>
                      </div>
                    </div>
                    <div className={`px-4 py-2 rounded-lg flex items-center ${
                      isBalanced ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"
                    }`}>
                      {isBalanced ? (
                        <>
                          <CheckCircle className="h-5 w-5 mr-2" />
                          Balanced
                        </>
                      ) : (
                        <>
                          <AlertCircle className="h-5 w-5 mr-2" />
                          Not Balanced
                        </>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Modal Body - Table Layout */}
            <div className="flex-1 overflow-auto p-6">
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleDragEnd}
              >
                <table className="w-full border-collapse">
                  <thead>
                    <tr className="border-b-2 border-gray-300">
                      <th className="text-left py-3 px-2 text-xs font-semibold text-gray-600 uppercase w-10"></th>
                      <th className="text-left py-3 px-2 text-xs font-semibold text-gray-600 uppercase w-12">#</th>
                      <th className="text-left py-3 px-2 text-xs font-semibold text-gray-600 uppercase">Account</th>
                      <th className="text-right py-3 px-2 text-xs font-semibold text-gray-600 uppercase w-40">Debits ({companyCurrency})</th>
                      <th className="text-right py-3 px-2 text-xs font-semibold text-gray-600 uppercase w-40">Credits ({companyCurrency})</th>
                      <th className="text-left py-3 px-2 text-xs font-semibold text-gray-600 uppercase">Description</th>
                      <th className="w-10"></th>
                    </tr>
                  </thead>
                  <tbody>
                    <SortableContext
                      items={editLines.map((line) => line.id)}
                      strategy={verticalListSortingStrategy}
                    >
                      {editLines.map((line, index) => (
                        <SortableRow
                          key={line.id}
                          line={line}
                          index={index}
                          accounts={accounts}
                          editLines={editLines}
                          updateEditLine={updateEditLine}
                          updateEditLineMultiple={updateEditLineMultiple}
                          removeEditLine={removeEditLine}
                          insertLineAt={insertLineAt}
                          formatNumberWithCommas={formatNumberWithCommas}
                          parseNumberFromInput={parseNumberFromInput}
                        />
                      ))}
                    </SortableContext>

                    {/* Add Line Row */}
                    <tr>
                      <td colSpan={7} className="py-2 px-2">
                        <button
                          onClick={addEditLine}
                          className="w-full py-2 border border-dashed border-gray-300 rounded text-sm text-gray-600 hover:border-blue-400 hover:text-blue-600 hover:bg-blue-50 transition-colors flex items-center justify-center"
                        >
                          <Plus className="h-4 w-4 mr-1" />
                          Add Line at End
                        </button>
                      </td>
                    </tr>

                    {/* Totals Row */}
                    {(() => {
                      const { totalDebits, totalCredits } = calculateTotals();
                      return (
                        <tr className="border-t-2 border-gray-300 bg-gray-50 font-semibold">
                          <td colSpan={3} className="py-3 px-2 text-sm text-gray-700">
                            Total {companyCurrency}
                          </td>
                          <td className="py-3 px-2 text-sm text-right text-green-600 font-mono">
                            {formatNumberWithCommas(totalDebits)}
                          </td>
                          <td className="py-3 px-2 text-sm text-right text-red-600 font-mono">
                            {formatNumberWithCommas(totalCredits)}
                          </td>
                          <td colSpan={2}></td>
                        </tr>
                      );
                    })()}
                  </tbody>
                </table>
              </DndContext>
            </div>

            {/* Modal Footer */}
            <div className="p-6 border-t border-gray-200 bg-gray-50">
              <div className="flex justify-end space-x-3">
                <button
                  onClick={() => {
                    setShowEditModal(false);
                    setEditingTransaction(null);
                    setEditLines([]);
                  }}
                  className="px-6 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSaveEdit}
                  disabled={actionLoading || !calculateTotals().isBalanced}
                  className="px-6 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center"
                >
                  {actionLoading ? (
                    <>
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                      Saving...
                    </>
                  ) : (
                    "Save Changes"
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AccountLedgerTab;
