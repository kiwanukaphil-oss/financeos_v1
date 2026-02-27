// FILE: packages/frontend/src/components/financial-statements/FinancialStatementsPage.tsx
// Financial Statements Module - Main container with Entity Selection → Workspace flow

import React, { useState, useEffect } from "react";
import {
  Users,
  Building2,
  ArrowLeft,
  CheckCircle,
  FileSpreadsheet,
  TrendingUp,
  TrendingDown,
  PieChart,
  BookOpen,
  DollarSign,
  FileText,
  RefreshCw,
} from "lucide-react";

import { API_URL, getAuthHeaders } from "../../services/api";
import { PDFPreviewModal } from "./print/PDFPreviewModal";

// Tab components
import TrialBalanceTab from "./tabs/TrialBalanceTab";
import DimensionalPLTab from "./tabs/DimensionalPLTab";
import DimensionalBSTab from "./tabs/DimensionalBSTab";
import CashFlowTab, { CashFlowState } from "./tabs/CashFlowTab";
import SOCETab, { SOCEState } from "./tabs/SOCETab";
import CashFlowAdjustmentModal from "./modals/CashFlowAdjustmentModal";
import { GroupRELedgerViewer } from "../groups/components/GroupRELedgerViewer";
import { GroupCTALedgerViewer } from "../groups/components/GroupCTALedgerViewer";
import { OpeningBalanceModal } from "../groups/modals/OpeningBalanceModal";
import { ManualREEntryModal } from "../groups/modals/ManualREEntryModal";
import { ManualCTAEntryModal } from "../groups/modals/ManualCTAEntryModal";
import LiabilitiesAnalysisTab, { LiabilitiesAnalysisState } from "./tabs/LiabilitiesAnalysisTab";

type FSTab = "trial-balance" | "dimensional-pl" | "dimensional-bs" | "cash-flow" | "soce" | "liabilities-analysis" | "re-ledger" | "cta-ledger";
type View = "entity-type-selection" | "group-selection" | "company-selection" | "fs-workspace";
type EntityType = "group" | "company";

interface ConsolidationGroup {
  id: string;
  groupName: string;
  groupCode: string;
  parentCompanyId: string;
  consolidationCurrency: string;
  isActive: boolean;
}

interface Company {
  id: string;
  name: string;
  code?: string;
  functionalCurrency: string;
  countryCode?: string;
}

// Trial Balance state types (lifted up to persist across tab switches)
interface TrialBalanceRow {
  accountCode: string;
  accountName: string;
  accountType: string;
  balance: number;
  isEliminated?: boolean;
  eliminationReason?: string;
}

interface TrialBalancePeriod {
  period: string;
  currency: string;
  rows: TrialBalanceRow[];
  summary: {
    totalDebits: number;
    totalCredits: number;
    isBalanced: boolean;
    totalAccounts: number;
    eliminatedAccounts?: number;
    companiesConsolidated?: number;
  };
  validation?: {
    isBalanced: boolean;
    variance: number;
    errors?: string[];
    warnings?: string[];
  };
}

export interface TrialBalanceState {
  periods: string[];
  trialBalances: TrialBalancePeriod[];
  loading: boolean;
  error: string | null;
  expandedTypes: Set<string>;
  showEliminated: boolean;
  hideZeroBalances: boolean;
  compareFromIdx: number;
  compareToIdx: number;
}

export interface DimensionalBSState {
  periodEnd: string;
  comparativePeriodEnd: string;
  report: any | null;
  loading: boolean;
  error: string | null;
}

export interface DimensionalPLState {
  period: string;
  comparativePeriod: string;
  report: any | null;
  loading: boolean;
  error: string | null;
  showReconciliation: boolean;
  expandedLineItems: Set<string>;
}

// Helper functions for default periods
function getCurrentPeriod(): string {
  const now = new Date();
  return `${now.getFullYear()}-${(now.getMonth() + 1).toString().padStart(2, "0")}`;
}

function getPriorYearPeriod(): string {
  const now = new Date();
  return `${now.getFullYear() - 1}-${(now.getMonth() + 1).toString().padStart(2, "0")}`;
}

const FinancialStatementsPage: React.FC = () => {
  const [view, setView] = useState<View>("entity-type-selection");
  const [activeTab, setActiveTab] = useState<FSTab>("trial-balance");
  const [entityType, setEntityType] = useState<EntityType | null>(null);
  const [selectedGroupId, setSelectedGroupId] = useState<string>("");
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>("");
  const [groups, setGroups] = useState<ConsolidationGroup[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [loadingGroups, setLoadingGroups] = useState(false);
  const [loadingCompanies, setLoadingCompanies] = useState(false);

  // RE Ledger modal states
  const [isOpeningBalanceModalOpen, setIsOpeningBalanceModalOpen] = useState(false);
  const [isManualEntryModalOpen, setIsManualEntryModalOpen] = useState(false);
  const [reLedgerRefreshTrigger, setReLedgerRefreshTrigger] = useState(0);

  // CTA Ledger modal states
  const [isCTAOpeningBalanceModalOpen, setIsCTAOpeningBalanceModalOpen] = useState(false);
  const [isCTAManualEntryModalOpen, setIsCTAManualEntryModalOpen] = useState(false);
  const [ctaLedgerRefreshTrigger, setCTALedgerRefreshTrigger] = useState(0);

  // Trial Balance state - persists across tab switches
  const [trialBalanceState, setTrialBalanceState] = useState<TrialBalanceState>({
    periods: [],
    trialBalances: [],
    loading: false,
    error: null,
    expandedTypes: new Set(["Assets", "Liabilities", "Equity", "Revenue", "Expenses"]),
    showEliminated: false,
    hideZeroBalances: false,
    compareFromIdx: 0,
    compareToIdx: 1,
  });

  // Dimensional BS state - persists across tab switches
  const [dimensionalBSState, setDimensionalBSState] = useState<DimensionalBSState>({
    periodEnd: getCurrentPeriod(),
    comparativePeriodEnd: getPriorYearPeriod(),
    report: null,
    loading: false,
    error: null,
  });

  // Dimensional PL state - persists across tab switches
  const [dimensionalPLState, setDimensionalPLState] = useState<DimensionalPLState>({
    period: getCurrentPeriod(),
    comparativePeriod: getPriorYearPeriod(),
    report: null,
    loading: false,
    error: null,
    showReconciliation: false,
    expandedLineItems: new Set(),
  });

  // Cash Flow state - persists across tab switches
  const [cashFlowState, setCashFlowState] = useState<CashFlowState>({
    periodEnd: getCurrentPeriod(),
    comparativePeriodEnd: getPriorYearPeriod(),
    report: null,
    loading: false,
    error: null,
    expandedSections: new Set(["Operating Activities"]),
    showAdjustmentModal: false,
    selectedSection: null,
  });

  // SOCE state - persists across tab switches
  const [soceState, setSoceState] = useState<SOCEState>({
    fiscalYearEnd: getCurrentPeriod(),
    report: null,
    loading: false,
    error: null,
  });

  // Liabilities Analysis state - persists across tab switches
  const [liabilitiesAnalysisState, setLiabilitiesAnalysisState] = useState<LiabilitiesAnalysisState>({
    periodEnd: getCurrentPeriod(),
    availableAccounts: [],
    selectedAccountCodes: [],
    report: null,
    loading: false,
    loadingAccounts: false,
    error: null,
  });

  // Report Pack state
  const [showReportPack, setShowReportPack] = useState(false);
  const [showReportPackConfig, setShowReportPackConfig] = useState(false);
  const [reportPackPeriod, setReportPackPeriod] = useState(getCurrentPeriod());
  const [reportPackComparativePeriod, setReportPackComparativePeriod] = useState(getPriorYearPeriod());
  const [reportPackLoading, setReportPackLoading] = useState(false);
  const [reportPackData, setReportPackData] = useState<{
    bs?: any; bsNotes?: any;
    pl?: any; plNotes?: any;
    cfs?: any;
    soce?: any;
  } | null>(null);

  // Load consolidation groups
  const loadGroups = async () => {
    setLoadingGroups(true);
    try {
      const response = await fetch(`${API_URL}/api/companies/consolidation-groups`, {
        headers: getAuthHeaders()
      });
      const data = await response.json();
      if (data.success && data.consolidationGroups) {
        setGroups(data.consolidationGroups);
      }
    } catch (error) {
      console.error("Failed to load groups:", error);
    } finally {
      setLoadingGroups(false);
    }
  };

  // Load all companies
  const loadCompanies = async () => {
    setLoadingCompanies(true);
    try {
      const response = await fetch(`${API_URL}/api/companies`, {
        headers: getAuthHeaders()
      });
      const data = await response.json();
      if (data.success && data.companies) {
        setCompanies(data.companies);
      }
    } catch (error) {
      console.error("Failed to load companies:", error);
    } finally {
      setLoadingCompanies(false);
    }
  };

  const tabs = [
    {
      id: "trial-balance" as FSTab,
      name: "Trial Balance",
      icon: FileSpreadsheet,
      description: "Comparative trial balance",
    },
    {
      id: "dimensional-bs" as FSTab,
      name: "Dimensional BS",
      icon: FileSpreadsheet,
      description: "BS by balanceSheetCategory tags",
    },
    {
      id: "dimensional-pl" as FSTab,
      name: "Dimensional P&L",
      icon: PieChart,
      description: "P&L by expense function & revenue type",
    },
    {
      id: "cash-flow" as FSTab,
      name: "Cash Flow",
      icon: DollarSign,
      description: "Statement of Cash Flows (Indirect)",
    },
    {
      id: "soce" as FSTab,
      name: "SOCE",
      icon: TrendingUp,
      description: "Statement of Changes in Equity",
    },
    {
      id: "liabilities-analysis" as FSTab,
      name: "Liabilities",
      icon: TrendingDown,
      description: "Liabilities analysis with movements",
      groupOnly: true,
    },
    {
      id: "re-ledger" as FSTab,
      name: "RE Ledger",
      icon: BookOpen,
      description: "Retained Earnings ledger",
    },
    {
      id: "cta-ledger" as FSTab,
      name: "CTA Ledger",
      icon: BookOpen,
      description: "Cumulative Translation Adjustment ledger",
      groupOnly: true,
    },
  ];

  const handleSelectEntityType = (type: EntityType) => {
    setEntityType(type);
    if (type === "group") {
      loadGroups();
      setView("group-selection");
    } else {
      loadCompanies();
      setView("company-selection");
    }
  };

  // Reset trial balance state when changing entities
  const resetTrialBalanceState = () => {
    setTrialBalanceState({
      periods: [],
      trialBalances: [],
      loading: false,
      error: null,
      expandedTypes: new Set(["Assets", "Liabilities", "Equity", "Revenue", "Expenses"]),
      showEliminated: false,
      hideZeroBalances: false,
      compareFromIdx: 0,
      compareToIdx: 1,
    });
  };

  const handleSelectGroup = (groupId: string) => {
    setSelectedGroupId(groupId);
    setSelectedCompanyId(""); // Clear company when selecting group
    resetTrialBalanceState(); // Clear cached data for new entity
    setView("fs-workspace");
    setActiveTab("trial-balance");
  };

  const handleSelectCompany = (companyId: string) => {
    setSelectedCompanyId(companyId);
    setSelectedGroupId(""); // Clear group when selecting company
    resetTrialBalanceState(); // Clear cached data for new entity
    setView("fs-workspace");
    setActiveTab("trial-balance");
  };

  const handleBackToEntityType = () => {
    setView("entity-type-selection");
    setEntityType(null);
    setSelectedGroupId("");
    setSelectedCompanyId("");
  };

  const handleBackToSelection = () => {
    if (entityType === "group") {
      setView("group-selection");
    } else {
      setView("company-selection");
    }
    setSelectedGroupId("");
    setSelectedCompanyId("");
  };

  const selectedGroup = groups.find((g) => g.id === selectedGroupId);
  const selectedCompany = companies.find((c) => c.id === selectedCompanyId);

  const entityName = entityType === "group"
    ? selectedGroup?.groupName || "Unknown"
    : selectedCompany?.name || "Unknown";

  const currencyValue = entityType === "group"
    ? selectedGroup?.consolidationCurrency || "USD"
    : selectedCompany?.functionalCurrency || "USD";

  const handleGenerateReportPack = async () => {
    setReportPackLoading(true);
    setShowReportPackConfig(false);
    const period = reportPackPeriod;
    const comparativePeriod = reportPackComparativePeriod;
    const entityParams = {
      consolidationGroupId: entityType === "group" ? selectedGroupId : undefined,
      companyId: entityType === "company" ? selectedCompanyId : undefined,
    };

    try {
      const fetchJSON = async (url: string, body: any) => {
        const response = await fetch(`${API_URL}${url}`, {
          method: "POST",
          headers: getAuthHeaders(),
          body: JSON.stringify(body),
        });
        const data = await response.json();
        return data.success ? data.report : null;
      };

      // For P&L and CFS: convert month period (YYYY-MM) to annual period (YYYY)
      // For BS: keep the month-end period (YYYY-MM) as-is for "as at" date
      const extractYear = (periodStr: string) => {
        if (!periodStr) return periodStr;
        return periodStr.split("-")[0]; // "2025-12" → "2025"
      };

      const plPeriod = extractYear(period);
      const plComparativePeriod = comparativePeriod ? extractYear(comparativePeriod) : undefined;

      const commonBody = { ...entityParams, periodEnd: period, comparativePeriodEnd: comparativePeriod || undefined };
      const plBody = { ...entityParams, periodEnd: plPeriod, comparativePeriodEnd: plComparativePeriod };

      const [bs, pl, cfs, soce, bsNotes, plNotes] = await Promise.all([
        fetchJSON("/api/fs-templates/dimensional-bs/generate", commonBody), // BS: use month-end
        fetchJSON("/api/fs-templates/dimensional-pl/generate", plBody), // P&L: use full year
        fetchJSON("/api/fs-templates/cash-flow-statement/generate", plBody), // CFS: use full year
        fetchJSON("/api/fs-templates/soce/generate", { ...entityParams, fiscalYearEnd: period }),
        fetchJSON("/api/fs-templates/notes-to-financials/generate", commonBody), // BS Notes: use month-end
        fetchJSON("/api/fs-templates/notes-to-pl/generate", plBody), // P&L Notes: use full year
      ]);

      setReportPackData({ bs, bsNotes, pl, plNotes, cfs, soce });
      setShowReportPack(true);
    } catch (error) {
      console.error("Failed to generate report pack:", error);
      alert("Failed to generate report pack. Please try again.");
    } finally {
      setReportPackLoading(false);
    }
  };

  const handleReportPackPeriodChange = (newPeriod: string) => {
    setReportPackPeriod(newPeriod);
    const [year, month] = newPeriod.split("-");
    setReportPackComparativePeriod(`${parseInt(year) - 1}-${month}`);
  };

  const renderTabContent = () => {
    const commonProps = {
      entityType: entityType!,
      groupId: selectedGroupId || undefined,
      companyId: selectedCompanyId || undefined,
      currency: entityType === "group"
        ? selectedGroup?.consolidationCurrency || "USD"
        : selectedCompany?.functionalCurrency || "USD",
      entityName,
    };

    switch (activeTab) {
      case "trial-balance":
        return (
          <TrialBalanceTab
            {...commonProps}
            trialBalanceState={trialBalanceState}
            onStateChange={setTrialBalanceState}
          />
        );
      case "dimensional-bs":
        return (
          <DimensionalBSTab
            {...commonProps}
            dimensionalBSState={dimensionalBSState}
            onStateChange={setDimensionalBSState}
          />
        );
      case "dimensional-pl":
        return (
          <DimensionalPLTab
            {...commonProps}
            dimensionalPLState={dimensionalPLState}
            onStateChange={setDimensionalPLState}
          />
        );
      case "cash-flow":
        return (
          <CashFlowTab
            {...commonProps}
            cashFlowState={cashFlowState}
            onStateChange={setCashFlowState}
          />
        );
      case "soce":
        return (
          <SOCETab
            {...commonProps}
            soceState={soceState}
            onStateChange={setSoceState}
          />
        );
      case "liabilities-analysis":
        return (
          <LiabilitiesAnalysisTab
            {...commonProps}
            liabilitiesAnalysisState={liabilitiesAnalysisState}
            onStateChange={setLiabilitiesAnalysisState}
          />
        );
      case "re-ledger":
        if (entityType === "group" && selectedGroupId) {
          return (
            <GroupRELedgerViewer
              key={reLedgerRefreshTrigger}
              groupId={selectedGroupId}
              groupName={selectedGroup?.groupName || ""}
              consolidationCurrency={selectedGroup?.consolidationCurrency || "USD"}
              onOpeningBalanceClick={() => setIsOpeningBalanceModalOpen(true)}
              onManualEntryClick={() => setIsManualEntryModalOpen(true)}
            />
          );
        }
        if (entityType === "company" && selectedCompanyId) {
          return (
            <GroupRELedgerViewer
              key={reLedgerRefreshTrigger}
              groupId=""
              entityType="company"
              entityId={selectedCompanyId}
              groupName={selectedCompany?.name || ""}
              consolidationCurrency={selectedCompany?.functionalCurrency || "USD"}
              onOpeningBalanceClick={() => setIsOpeningBalanceModalOpen(true)}
              onManualEntryClick={() => setIsManualEntryModalOpen(true)}
            />
          );
        }
        return <div className="text-center text-gray-500">Select a group or company to view the RE Ledger</div>;
      case "cta-ledger":
        if (entityType !== "group" || !selectedGroupId) {
          return <div className="text-center text-gray-500">CTA Ledger is only available for consolidation groups</div>;
        }
        return (
          <GroupCTALedgerViewer
            key={ctaLedgerRefreshTrigger}
            groupId={selectedGroupId}
            groupName={selectedGroup?.groupName || ""}
            consolidationCurrency={selectedGroup?.consolidationCurrency || "USD"}
            onOpeningBalanceClick={() => setIsCTAOpeningBalanceModalOpen(true)}
            onManualEntryClick={() => setIsCTAManualEntryModalOpen(true)}
          />
        );
      default:
        return (
          <TrialBalanceTab
            {...commonProps}
            trialBalanceState={trialBalanceState}
            onStateChange={setTrialBalanceState}
          />
        );
    }
  };

  // VIEW 1: Entity Type Selection
  if (view === "entity-type-selection") {
    return (
      <div className="p-6 space-y-6">
        {/* Header */}
        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center gap-3">
            <FileSpreadsheet className="w-8 h-8 text-blue-600" />
            <div>
              <h2 className="text-2xl font-bold text-gray-900">Financial Statements</h2>
              <p className="text-sm text-gray-600 mt-1">
                Generate financial statements from trial balance data
              </p>
            </div>
          </div>
        </div>

        {/* Entity Type Selection */}
        <div className="bg-white rounded-lg shadow p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-6">Select Statement Scope</h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl">
            {/* Consolidation Group Option */}
            <button
              onClick={() => handleSelectEntityType("group")}
              className="group relative p-8 bg-white border-2 border-gray-200 rounded-xl hover:border-blue-500 hover:shadow-lg transition-all text-left"
            >
              <div className="flex flex-col items-center text-center">
                <div className="h-16 w-16 rounded-xl bg-blue-100 flex items-center justify-center group-hover:bg-blue-200 transition-colors mb-4">
                  <Users className="h-8 w-8 text-blue-600" />
                </div>
                <h4 className="text-xl font-semibold text-gray-900 group-hover:text-blue-600 transition-colors mb-2">
                  Consolidation Group
                </h4>
                <p className="text-sm text-gray-500">
                  Generate consolidated financial statements for a group of companies with currency translation
                </p>
              </div>

              <div className="mt-6 flex items-center justify-center text-blue-600 text-sm font-medium opacity-0 group-hover:opacity-100 transition-opacity">
                <span>Select Group</span>
                <svg className="ml-2 h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </div>
            </button>

            {/* Single Company Option */}
            <button
              onClick={() => handleSelectEntityType("company")}
              className="group relative p-8 bg-white border-2 border-gray-200 rounded-xl hover:border-green-500 hover:shadow-lg transition-all text-left"
            >
              <div className="flex flex-col items-center text-center">
                <div className="h-16 w-16 rounded-xl bg-green-100 flex items-center justify-center group-hover:bg-green-200 transition-colors mb-4">
                  <Building2 className="h-8 w-8 text-green-600" />
                </div>
                <h4 className="text-xl font-semibold text-gray-900 group-hover:text-green-600 transition-colors mb-2">
                  Single Company
                </h4>
                <p className="text-sm text-gray-500">
                  Generate standalone financial statements for an individual company
                </p>
              </div>

              <div className="mt-6 flex items-center justify-center text-green-600 text-sm font-medium opacity-0 group-hover:opacity-100 transition-opacity">
                <span>Select Company</span>
                <svg className="ml-2 h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </div>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // VIEW 2: Group Selection
  if (view === "group-selection") {
    return (
      <div className="p-6 space-y-6">
        {/* Header with Back Button */}
        <div className="bg-white rounded-lg shadow p-6">
          <button
            onClick={handleBackToEntityType}
            className="flex items-center text-gray-600 hover:text-gray-900 transition-colors mb-4"
          >
            <ArrowLeft className="h-5 w-5 mr-2" />
            <span className="text-sm font-medium">Back to Selection</span>
          </button>

          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-lg bg-blue-100 flex items-center justify-center">
              <Users className="h-6 w-6 text-blue-600" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-gray-900">Select Consolidation Group</h2>
              <p className="text-sm text-gray-600 mt-1">
                Choose a group to generate consolidated financial statements
              </p>
            </div>
          </div>
        </div>

        {/* Group Grid */}
        <div className="bg-white rounded-lg shadow p-6">
          {loadingGroups ? (
            <div className="text-center py-12">
              <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
              <p className="text-gray-500 mt-4">Loading groups...</p>
            </div>
          ) : groups.length === 0 ? (
            <div className="text-center py-12">
              <Users className="h-12 w-12 text-gray-400 mx-auto mb-4" />
              <p className="text-gray-500 mb-2">No consolidation groups found</p>
              <p className="text-sm text-gray-400">
                Please create a consolidation group first
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {groups.map((group) => (
                <button
                  key={group.id}
                  onClick={() => handleSelectGroup(group.id)}
                  className="group relative p-6 bg-white border-2 border-gray-200 rounded-lg hover:border-blue-500 hover:shadow-lg transition-all text-left"
                >
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-3">
                      <div className="h-12 w-12 rounded-lg bg-blue-100 flex items-center justify-center group-hover:bg-blue-200 transition-colors">
                        <Users className="h-6 w-6 text-blue-600" />
                      </div>
                      <div>
                        <p className="text-xs font-medium text-gray-500 uppercase">
                          {group.groupCode}
                        </p>
                        <h4 className="text-lg font-semibold text-gray-900 group-hover:text-blue-600 transition-colors">
                          {group.groupName}
                        </h4>
                      </div>
                    </div>
                    {group.isActive && (
                      <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800">
                        Active
                      </span>
                    )}
                  </div>

                  <div className="mt-3 pt-3 border-t border-gray-100">
                    <p className="text-sm text-gray-600">
                      <span className="font-medium">Currency:</span> {group.consolidationCurrency}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center text-blue-600 text-sm font-medium opacity-0 group-hover:opacity-100 transition-opacity">
                    <span>Select Group</span>
                    <svg className="ml-2 h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                    </svg>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // VIEW 3: Company Selection
  if (view === "company-selection") {
    return (
      <div className="p-6 space-y-6">
        {/* Header with Back Button */}
        <div className="bg-white rounded-lg shadow p-6">
          <button
            onClick={handleBackToEntityType}
            className="flex items-center text-gray-600 hover:text-gray-900 transition-colors mb-4"
          >
            <ArrowLeft className="h-5 w-5 mr-2" />
            <span className="text-sm font-medium">Back to Selection</span>
          </button>

          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-lg bg-green-100 flex items-center justify-center">
              <Building2 className="h-6 w-6 text-green-600" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-gray-900">Select Company</h2>
              <p className="text-sm text-gray-600 mt-1">
                Choose a company to generate standalone financial statements
              </p>
            </div>
          </div>
        </div>

        {/* Company Grid */}
        <div className="bg-white rounded-lg shadow p-6">
          {loadingCompanies ? (
            <div className="text-center py-12">
              <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-green-600"></div>
              <p className="text-gray-500 mt-4">Loading companies...</p>
            </div>
          ) : companies.length === 0 ? (
            <div className="text-center py-12">
              <Building2 className="h-12 w-12 text-gray-400 mx-auto mb-4" />
              <p className="text-gray-500 mb-2">No companies found</p>
              <p className="text-sm text-gray-400">
                Please create a company first
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {companies.map((company) => (
                <button
                  key={company.id}
                  onClick={() => handleSelectCompany(company.id)}
                  className="group relative p-6 bg-white border-2 border-gray-200 rounded-lg hover:border-green-500 hover:shadow-lg transition-all text-left"
                >
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-3">
                      <div className="h-12 w-12 rounded-lg bg-green-100 flex items-center justify-center group-hover:bg-green-200 transition-colors">
                        <Building2 className="h-6 w-6 text-green-600" />
                      </div>
                      <div>
                        {company.code && (
                          <p className="text-xs font-medium text-gray-500 uppercase">
                            {company.code}
                          </p>
                        )}
                        <h4 className="text-lg font-semibold text-gray-900 group-hover:text-green-600 transition-colors">
                          {company.name}
                        </h4>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 pt-3 border-t border-gray-100">
                    <p className="text-sm text-gray-600">
                      <span className="font-medium">Currency:</span> {company.functionalCurrency}
                    </p>
                    {company.countryCode && (
                      <p className="text-sm text-gray-600 mt-1">
                        <span className="font-medium">Country:</span> {company.countryCode}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 flex items-center text-green-600 text-sm font-medium opacity-0 group-hover:opacity-100 transition-opacity">
                    <span>Select Company</span>
                    <svg className="ml-2 h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                    </svg>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // VIEW 4: FS Workspace
  return (
    <div className="p-6 space-y-6">
      {/* Header with Locked Context */}
      <div className="bg-white rounded-lg shadow p-6">
        <div className="flex items-center justify-between mb-4">
          <button
            onClick={handleBackToSelection}
            className="flex items-center text-gray-600 hover:text-gray-900 transition-colors"
          >
            <ArrowLeft className="h-5 w-5 mr-2" />
            <span className="text-sm font-medium">
              Back to {entityType === "group" ? "Groups" : "Companies"}
            </span>
          </button>
          <div className="flex items-center gap-3">
            <div className="relative">
              <button
                onClick={() => setShowReportPackConfig(!showReportPackConfig)}
                disabled={reportPackLoading}
                className="flex items-center gap-2 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50 text-sm font-medium"
              >
                {reportPackLoading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Generating...</span>
                  </>
                ) : (
                  <>
                    <FileText className="w-4 h-4" />
                    <span>Full Report Pack PDF</span>
                  </>
                )}
              </button>

              {/* Period Selection Dropdown */}
              {showReportPackConfig && (
                <div className="absolute right-0 top-full mt-2 w-80 bg-white rounded-lg shadow-xl border border-gray-200 p-4 z-50">
                  <h4 className="text-sm font-semibold text-gray-900 mb-3">Report Pack Period</h4>
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Period End (As at)</label>
                      <input
                        type="month"
                        value={reportPackPeriod}
                        onChange={(e) => handleReportPackPeriodChange(e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Comparative Period (Optional)</label>
                      <input
                        type="month"
                        value={reportPackComparativePeriod}
                        onChange={(e) => setReportPackComparativePeriod(e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                      />
                    </div>
                    <div className="flex gap-2 pt-1">
                      <button
                        onClick={handleGenerateReportPack}
                        className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 text-sm font-medium"
                      >
                        <FileText className="w-4 h-4" />
                        <span>Generate</span>
                      </button>
                      <button
                        onClick={() => setShowReportPackConfig(false)}
                        className="px-4 py-2 text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200 text-sm"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
            <div className="flex items-center px-3 py-2 bg-green-50 text-green-700 rounded-lg text-sm">
              <CheckCircle className="h-4 w-4 mr-2" />
              <span>Active Session</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className={`h-14 w-14 rounded-lg ${entityType === "group" ? "bg-blue-100" : "bg-green-100"} flex items-center justify-center`}>
            {entityType === "group" ? (
              <Users className="h-7 w-7 text-blue-600" />
            ) : (
              <Building2 className="h-7 w-7 text-green-600" />
            )}
          </div>
          <div className="flex-1">
            <div className="flex items-center gap-3 flex-wrap">
              <span className={`px-3 py-1 ${entityType === "group" ? "bg-blue-100 text-blue-800" : "bg-green-100 text-green-800"} text-sm font-semibold rounded`}>
                {entityType === "group" ? "Consolidation" : "Standalone"}
              </span>
              <h2 className="text-2xl font-bold text-gray-900">
                {entityType === "group"
                  ? selectedGroup?.groupName
                  : selectedCompany?.name || "Unknown"}
              </h2>
              {entityType === "group" && selectedGroup?.groupCode && (
                <span className="px-3 py-1 bg-purple-100 text-purple-800 text-sm font-semibold rounded">
                  {selectedGroup.groupCode}
                </span>
              )}
            </div>
            <p className="text-sm text-gray-600 mt-1">
              {entityType === "group"
                ? `Consolidated statements • Currency: ${selectedGroup?.consolidationCurrency}`
                : `Standalone statements • Currency: ${selectedCompany?.functionalCurrency}`}
            </p>
          </div>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="bg-white rounded-lg shadow">
        <div className="border-b border-gray-200">
          <nav className="flex space-x-2 p-2 overflow-x-auto" aria-label="Tabs">
            {tabs
              .filter((tab) => {
                // Filter out group-only tabs when viewing a company
                if ((tab as any).groupOnly && entityType !== "group") {
                  return false;
                }
                return true;
              })
              .map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;

                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`relative flex items-center px-4 py-3 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                      isActive
                        ? "bg-blue-50 text-blue-700 border border-blue-200"
                        : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                    }`}
                  >
                    <Icon
                      className={`mr-2 h-4 w-4 flex-shrink-0 ${isActive ? "text-blue-600" : "text-gray-400"}`}
                    />
                    <div className="text-left">
                      <div>{tab.name}</div>
                      {isActive && (
                        <div className="text-xs text-gray-500 mt-0.5">{tab.description}</div>
                      )}
                    </div>
                  </button>
                );
              })}
          </nav>
        </div>

        {/* Tab Content */}
        <div className="p-6">{renderTabContent()}</div>
      </div>

      {/* RE Ledger Modals — group scope */}
      {activeTab === "re-ledger" && entityType === "group" && selectedGroupId && (
        <>
          <OpeningBalanceModal
            isOpen={isOpeningBalanceModalOpen}
            onClose={() => setIsOpeningBalanceModalOpen(false)}
            groupId={selectedGroupId}
            groupName={selectedGroup?.groupName || ""}
            consolidationCurrency={selectedGroup?.consolidationCurrency || "USD"}
            ledgerType="re"
            onSuccess={() => {
              setIsOpeningBalanceModalOpen(false);
              setReLedgerRefreshTrigger(prev => prev + 1);
            }}
          />
          <ManualREEntryModal
            isOpen={isManualEntryModalOpen}
            onClose={() => setIsManualEntryModalOpen(false)}
            groupId={selectedGroupId}
            groupName={selectedGroup?.groupName || ""}
            consolidationCurrency={selectedGroup?.consolidationCurrency || "USD"}
            onSuccess={() => {
              setIsManualEntryModalOpen(false);
              setReLedgerRefreshTrigger(prev => prev + 1);
            }}
          />
        </>
      )}

      {/* RE Ledger Modals — company scope */}
      {activeTab === "re-ledger" && entityType === "company" && selectedCompanyId && (
        <>
          <OpeningBalanceModal
            isOpen={isOpeningBalanceModalOpen}
            onClose={() => setIsOpeningBalanceModalOpen(false)}
            groupId={selectedCompanyId}
            groupName={selectedCompany?.name || ""}
            consolidationCurrency={selectedCompany?.functionalCurrency || "USD"}
            ledgerType="re"
            apiBase="company-ledger"
            onSuccess={() => {
              setIsOpeningBalanceModalOpen(false);
              setReLedgerRefreshTrigger(prev => prev + 1);
            }}
          />
          <ManualREEntryModal
            isOpen={isManualEntryModalOpen}
            onClose={() => setIsManualEntryModalOpen(false)}
            groupId={selectedCompanyId}
            groupName={selectedCompany?.name || ""}
            consolidationCurrency={selectedCompany?.functionalCurrency || "USD"}
            apiBase="company-ledger"
            onSuccess={() => {
              setIsManualEntryModalOpen(false);
              setReLedgerRefreshTrigger(prev => prev + 1);
            }}
          />
        </>
      )}

      {/* CTA Ledger Modals */}
      {activeTab === "cta-ledger" && selectedGroupId && (
        <>
          <OpeningBalanceModal
            isOpen={isCTAOpeningBalanceModalOpen}
            onClose={() => setIsCTAOpeningBalanceModalOpen(false)}
            groupId={selectedGroupId}
            groupName={selectedGroup?.groupName || ""}
            consolidationCurrency={selectedGroup?.consolidationCurrency || "USD"}
            ledgerType="cta"
            onSuccess={() => {
              setIsCTAOpeningBalanceModalOpen(false);
              setCTALedgerRefreshTrigger(prev => prev + 1);
            }}
          />
          <ManualCTAEntryModal
            isOpen={isCTAManualEntryModalOpen}
            onClose={() => setIsCTAManualEntryModalOpen(false)}
            groupId={selectedGroupId}
            groupName={selectedGroup?.groupName || ""}
            consolidationCurrency={selectedGroup?.consolidationCurrency || "USD"}
            onSuccess={() => {
              setIsCTAManualEntryModalOpen(false);
              setCTALedgerRefreshTrigger(prev => prev + 1);
            }}
          />
        </>
      )}

      {/* Cash Flow Adjustment Modal */}
      {activeTab === "cash-flow" && cashFlowState.showAdjustmentModal && (
        <CashFlowAdjustmentModal
          isOpen={cashFlowState.showAdjustmentModal}
          onClose={() => setCashFlowState({ ...cashFlowState, showAdjustmentModal: false, selectedSection: null })}
          entityType={entityType!}
          entityId={entityType === "group" ? selectedGroupId : selectedCompanyId}
          period={cashFlowState.periodEnd}
          section={cashFlowState.selectedSection as "Operating" | "Investing" | "Financing"}
          currency={entityType === "group"
            ? selectedGroup?.consolidationCurrency || "USD"
            : selectedCompany?.functionalCurrency || "USD"}
          onSuccess={() => {
            setCashFlowState({ ...cashFlowState, showAdjustmentModal: false, selectedSection: null });
            // Trigger report regeneration would happen here
          }}
        />
      )}

      {/* Full Report Pack PDF Modal */}
      {reportPackData && (
        <PDFPreviewModal
          isOpen={showReportPack}
          onClose={() => setShowReportPack(false)}
          mode="report-pack"
          entityName={entityName}
          entityType={entityType!}
          currency={currencyValue}
          periodEnd={reportPackPeriod}
          comparativePeriodEnd={reportPackComparativePeriod || undefined}
          bsData={{ dimensionalBS: reportPackData.bs, notesReport: reportPackData.bsNotes }}
          plData={{ report: reportPackData.pl, notesReport: reportPackData.plNotes }}
          cfsData={{ report: reportPackData.cfs }}
          soceData={{ report: reportPackData.soce }}
        />
      )}
    </div>
  );
};


export default FinancialStatementsPage;
