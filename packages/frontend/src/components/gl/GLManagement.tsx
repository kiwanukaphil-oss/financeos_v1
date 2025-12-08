// FILE: packages/frontend/src/components/gl/GLManagement.tsx
// General Ledger Management - Main container with Group → Company → Tabs context
import React, { useState, useEffect } from "react";
import {
  Users,
  Building2,
  ArrowLeft,
  CheckCircle,
  FileText,
  Scale,
  BookOpen,
  RefreshCw,
} from "lucide-react";

// Tab components
import AccountLedgerTab from "./tabs/AccountLedgerTab";
import TrialBalanceTab from "./tabs/TrialBalanceTab";
import JournalEntriesTab from "./tabs/JournalEntriesTab";
import { RecurringTemplatesTab } from "./tabs/RecurringTemplatesTab";
import GLReconciliationTab from "./tabs/GLReconciliationTab";
import { API_URL, getAuthHeaders } from "../../services/api";

type GLTab = "ledger" | "trial-balance" | "journal-entries" | "recurring-templates" | "reconciliation";
type View = "group-selection" | "company-selection" | "gl-workspace";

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

interface GroupMember {
  id: string;
  companyId: string;
  company: Company;
}

const GLManagement = () => {
  const [view, setView] = useState<View>("group-selection");
  const [activeTab, setActiveTab] = useState<GLTab>("ledger");
  const [selectedGroupId, setSelectedGroupId] = useState<string>("");
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>("");
  const [groups, setGroups] = useState<ConsolidationGroup[]>([]);
  const [allCompanies, setAllCompanies] = useState<Company[]>([]);
  const [groupMembers, setGroupMembers] = useState<GroupMember[]>([]);
  const [loadingGroups, setLoadingGroups] = useState(true);
  const [loadingCompanies, setLoadingCompanies] = useState(false);

  // State for drill-down from Trial Balance to Account Ledger
  const [ledgerDrillDown, setLedgerDrillDown] = useState<{
    accountId: string;
    startDate: string;
    endDate: string;
  } | null>(null);

  // Load consolidation groups
  useEffect(() => {
    const loadGroups = async () => {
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

    loadGroups();
  }, [API_URL]);

  // Load all companies (for parent company lookup)
  useEffect(() => {
    const loadCompanies = async () => {
      try {
        const response = await fetch(`${API_URL}/api/companies`, {
          headers: getAuthHeaders()
        });
        const data = await response.json();
        if (data.success && data.companies) {
          setAllCompanies(data.companies);
        }
      } catch (error) {
        console.error("Failed to load companies:", error);
      }
    };

    loadCompanies();
  }, [API_URL]);

  // Load group members when group is selected
  useEffect(() => {
    const loadGroupMembers = async () => {
      if (!selectedGroupId) {
        setGroupMembers([]);
        return;
      }

      setLoadingCompanies(true);
      try {
        const group = groups.find((g) => g.id === selectedGroupId);
        if (!group) return;

        const response = await fetch(
          `${API_URL}/api/companies/${group.parentCompanyId}/relationships`,
          { headers: getAuthHeaders() }
        );
        if (response.ok) {
          const data = await response.json();
          const activeMembers = (data.relationships?.asParent || [])
            .filter((rel: any) => !rel.disposalDate)
            .map((rel: any) => ({
              id: rel.id,
              companyId: rel.subsidiaryCompany.id,
              company: rel.subsidiaryCompany,
            }));

          // Add parent company to the list
          const parentCompany = allCompanies.find(
            (c) => c.id === group.parentCompanyId
          );

          if (parentCompany) {
            setGroupMembers([
              {
                id: "parent",
                companyId: parentCompany.id,
                company: parentCompany,
              },
              ...activeMembers,
            ]);
          } else {
            setGroupMembers(activeMembers);
          }
        }
      } catch (error) {
        console.error("Failed to load group members:", error);
        setGroupMembers([]);
      } finally {
        setLoadingCompanies(false);
      }
    };

    loadGroupMembers();
  }, [selectedGroupId, groups, allCompanies, API_URL]);

  const tabs = [
    {
      id: "ledger" as GLTab,
      name: "Account Ledger",
      icon: FileText,
      description: "Detailed account transaction history",
    },
    {
      id: "trial-balance" as GLTab,
      name: "Trial Balance",
      icon: Scale,
      description: "Account balances summary",
    },
    {
      id: "journal-entries" as GLTab,
      name: "Journal Entries",
      icon: BookOpen,
      description: "Create manual journal entries",
    },
    {
      id: "recurring-templates" as GLTab,
      name: "Recurring Templates",
      icon: RefreshCw,
      description: "Automate recurring journal entries",
    },
    {
      id: "reconciliation" as GLTab,
      name: "GL Reconciliation",
      icon: RefreshCw,
      description: "Reconcile GL to source systems",
    },
  ];

  const handleSelectGroup = (groupId: string) => {
    setSelectedGroupId(groupId);
    setView("company-selection");
  };

  const handleSelectCompany = (companyId: string) => {
    setSelectedCompanyId(companyId);
    setView("gl-workspace");
    setActiveTab("ledger"); // Default to account ledger
  };

  const handleBackToGroups = () => {
    setView("group-selection");
    setSelectedGroupId("");
    setSelectedCompanyId("");
  };

  const handleBackToCompanies = () => {
    setView("company-selection");
    setSelectedCompanyId("");
  };

  // Handle drill-down from Trial Balance to Account Ledger
  const handleDrillDownToLedger = (accountId: string, startDate: string, endDate: string) => {
    setLedgerDrillDown({ accountId, startDate, endDate });
    setActiveTab("ledger");
  };

  const renderTabContent = () => {
    switch (activeTab) {
      case "ledger":
        return (
          <AccountLedgerTab
            selectedCompanyId={selectedCompanyId}
            drillDownParams={ledgerDrillDown}
            onDrillDownComplete={() => setLedgerDrillDown(null)}
          />
        );
      case "trial-balance":
        return (
          <TrialBalanceTab
            selectedCompanyId={selectedCompanyId}
            onDrillDownToLedger={handleDrillDownToLedger}
          />
        );
      case "journal-entries":
        return <JournalEntriesTab selectedCompanyId={selectedCompanyId} />;
      case "recurring-templates":
        return (
          <RecurringTemplatesTab
            selectedCompanyId={selectedCompanyId}
            companyCurrency={selectedCompany?.functionalCurrency || "USD"}
          />
        );
      case "reconciliation":
        return <GLReconciliationTab selectedCompanyId={selectedCompanyId} />;
      default:
        return <AccountLedgerTab selectedCompanyId={selectedCompanyId} />;
    }
  };

  const selectedGroup = groups.find((g) => g.id === selectedGroupId);
  const selectedCompany = groupMembers.find(
    (m) => m.companyId === selectedCompanyId
  )?.company;

  // VIEW 1: Group Selection
  if (view === "group-selection") {
    return (
      <div className="p-6 space-y-6">
        {/* Header */}
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-2xl font-bold text-gray-900">General Ledger Management</h2>
          <p className="text-sm text-gray-600 mt-1">
            Select a consolidation group to access GL operations
          </p>
        </div>

        {/* Group Grid */}
        <div className="bg-white rounded-lg shadow p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Select Consolidation Group</h3>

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
                Please create a consolidation group first to access GL operations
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

  // VIEW 2: Company Selection
  if (view === "company-selection") {
    return (
      <div className="p-6 space-y-6">
        {/* Header with Back Button */}
        <div className="bg-white rounded-lg shadow p-6">
          <button
            onClick={handleBackToGroups}
            className="flex items-center text-gray-600 hover:text-gray-900 transition-colors mb-4"
          >
            <ArrowLeft className="h-5 w-5 mr-2" />
            <span className="text-sm font-medium">Back to Groups</span>
          </button>

          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-lg bg-blue-100 flex items-center justify-center">
              <Users className="h-6 w-6 text-blue-600" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-gray-900">{selectedGroup?.groupName}</h2>
              <p className="text-sm text-gray-600 mt-1">
                Select a company from this group to access GL operations
              </p>
            </div>
          </div>
        </div>

        {/* Company Grid */}
        <div className="bg-white rounded-lg shadow p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Select Company</h3>

          {loadingCompanies ? (
            <div className="text-center py-12">
              <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
              <p className="text-gray-500 mt-4">Loading companies...</p>
            </div>
          ) : groupMembers.length === 0 ? (
            <div className="text-center py-12">
              <Building2 className="h-12 w-12 text-gray-400 mx-auto mb-4" />
              <p className="text-gray-500 mb-2">No companies found in this group</p>
              <p className="text-sm text-gray-400">
                Please add companies to this consolidation group
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {groupMembers.map((member) => (
                <button
                  key={member.id}
                  onClick={() => handleSelectCompany(member.companyId)}
                  className="group relative p-6 bg-white border-2 border-gray-200 rounded-lg hover:border-blue-500 hover:shadow-lg transition-all text-left"
                >
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-3">
                      <div className="h-12 w-12 rounded-lg bg-green-100 flex items-center justify-center group-hover:bg-green-200 transition-colors">
                        <Building2 className="h-6 w-6 text-green-600" />
                      </div>
                      <div>
                        {member.company.code && (
                          <p className="text-xs font-medium text-gray-500 uppercase">
                            {member.company.code}
                          </p>
                        )}
                        <h4 className="text-lg font-semibold text-gray-900 group-hover:text-blue-600 transition-colors">
                          {member.company.name}
                        </h4>
                      </div>
                    </div>
                    {member.id === "parent" && (
                      <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                        Parent
                      </span>
                    )}
                  </div>

                  <div className="mt-3 pt-3 border-t border-gray-100">
                    <p className="text-sm text-gray-600">
                      <span className="font-medium">Currency:</span> {member.company.functionalCurrency}
                    </p>
                    {member.company.countryCode && (
                      <p className="text-sm text-gray-600 mt-1">
                        <span className="font-medium">Country:</span> {member.company.countryCode}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 flex items-center text-blue-600 text-sm font-medium opacity-0 group-hover:opacity-100 transition-opacity">
                    <span>Enter GL</span>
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

  // VIEW 3: GL Workspace
  return (
    <div className="p-6 space-y-6">
      {/* Header with Locked Context */}
      <div className="bg-white rounded-lg shadow p-6">
        <div className="flex items-center justify-between mb-4">
          <button
            onClick={handleBackToCompanies}
            className="flex items-center text-gray-600 hover:text-gray-900 transition-colors"
          >
            <ArrowLeft className="h-5 w-5 mr-2" />
            <span className="text-sm font-medium">Back to Companies</span>
          </button>
          <div className="flex items-center px-3 py-2 bg-green-50 text-green-700 rounded-lg text-sm">
            <CheckCircle className="h-4 w-4 mr-2" />
            <span>Active GL Session</span>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="h-14 w-14 rounded-lg bg-blue-100 flex items-center justify-center">
            <Building2 className="h-7 w-7 text-blue-600" />
          </div>
          <div className="flex-1">
            <div className="flex items-center gap-3 flex-wrap">
              <span className="px-3 py-1 bg-purple-100 text-purple-800 text-sm font-semibold rounded">
                {selectedGroup?.groupName}
              </span>
              <h2 className="text-2xl font-bold text-gray-900">
                {selectedCompany?.name || "Unknown Company"}
              </h2>
              {selectedCompany?.code && (
                <span className="px-3 py-1 bg-blue-100 text-blue-800 text-sm font-semibold rounded">
                  {selectedCompany.code}
                </span>
              )}
            </div>
            <p className="text-sm text-gray-600 mt-1">
              All GL operations are for this company only • Currency: {selectedCompany?.functionalCurrency}
            </p>
          </div>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="bg-white rounded-lg shadow">
        <div className="border-b border-gray-200">
          <nav className="flex space-x-2 p-2 overflow-x-auto" aria-label="Tabs">
            {tabs.map((tab) => {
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
    </div>
  );
};

export default GLManagement;
