// FILE: packages/frontend/src/components/payroll/PayrollManagement.tsx
import React, { useState, useEffect } from "react";
import {
  Users,
  DollarSign,
  FileCheck,
  Calculator,
  TrendingUp,
  Building2,
  MinusCircle,
  Wallet,
  ArrowLeft,
  CheckCircle,
  TrendingDown,
} from "lucide-react";
import { API_URL, getAuthHeaders } from "../../services/api";
import EmployeeList from "./components/EmployeeList";
import PayrollProcessing from "./components/PayrollProcessing";
import PayrollReconciliation from "./components/PayrollReconciliation";
import PAYECalculator from "./components/PAYECalculator";
import PayrollReports from "./components/PayrollReports";
import DeductionsManagement from "./components/DeductionsManagement";
import SalaryAdvances from "./components/SalaryAdvances";
import PersonalSavings from "./components/PersonalSavings";
import PendingPayrollsModal from "./components/modals/PendingPayrollsModal";
import { PayrollErrorBoundary } from "./PayrollErrorBoundary";

type PayrollTab = "employees" | "payroll" | "deductions" | "advances" | "savings" | "reconciliation" | "calculator" | "reports";
type View = "company-selection" | "payroll-workspace";

interface Company {
  id: string;
  code?: string;
  name: string;
  currency?: string;
  functionalCurrency?: string;
  defaultPayrollCurrency?: string;
}

const PayrollManagement = () => {
  const [view, setView] = useState<View>("company-selection");
  const [activeTab, setActiveTab] = useState<PayrollTab>("employees");
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>("");
  const [companies, setCompanies] = useState<Company[]>([]);
  const [loadingCompanies, setLoadingCompanies] = useState(true);
  const [selectedPeriod, setSelectedPeriod] = useState<string>(""); // Shared period state
  const [draftPayrollCount, setDraftPayrollCount] = useState<number>(0);
  const [showPendingModal, setShowPendingModal] = useState(false);

  // Load companies
  useEffect(() => {
    const loadCompanies = async () => {
      try {
        const response = await fetch(`${API_URL}/api/companies`, {
          headers: getAuthHeaders(),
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

    loadCompanies();
  }, []);

  // Fetch draft/pending payroll status summary
  const fetchStatusSummary = async () => {
    if (!selectedCompanyId || view !== "payroll-workspace") return;

    try {
      const response = await fetch(`${API_URL}/api/payroll/status-summary/${selectedCompanyId}`, {
        headers: getAuthHeaders(),
      });
      const data = await response.json();
      if (data.success) {
        // Count draft and processed (pending approval) records
        const draftCount = data.summary
          .filter((item: any) => item.status === 'draft' || item.status === 'processed')
          .reduce((sum: number, item: any) => sum + item._count, 0);
        setDraftPayrollCount(draftCount);
      }
    } catch (error) {
      console.error("Failed to fetch status summary:", error);
    }
  };

  useEffect(() => {
    fetchStatusSummary();

    // Refresh every 30 seconds when in payroll workspace
    const interval = setInterval(fetchStatusSummary, 30000);
    return () => clearInterval(interval);
  }, [selectedCompanyId, view, API_URL]);

  const tabs = [
    {
      id: "employees" as PayrollTab,
      name: "Employees",
      icon: Users,
      description: "Manage employee records",
    },
    {
      id: "payroll" as PayrollTab,
      name: "Payroll Processing",
      icon: DollarSign,
      description: "Process monthly payroll",
    },
    {
      id: "deductions" as PayrollTab,
      name: "Deductions",
      icon: MinusCircle,
      description: "Manage other deductions",
    },
    {
      id: "advances" as PayrollTab,
      name: "Salary Advances",
      icon: Wallet,
      description: "Manage employee advances",
    },
    {
      id: "savings" as PayrollTab,
      name: "Personal Savings",
      icon: TrendingDown,
      description: "Variable savings & investments",
    },
    {
      id: "reconciliation" as PayrollTab,
      name: "Reconciliation",
      icon: FileCheck,
      description: "Payroll to GL reconciliation",
    },
    {
      id: "calculator" as PayrollTab,
      name: "PAYE Calculator",
      icon: Calculator,
      description: "Calculate PAYE taxes",
    },
    {
      id: "reports" as PayrollTab,
      name: "Reports",
      icon: TrendingUp,
      description: "Payroll analytics",
    },
  ];

  const handleSelectCompany = (companyId: string) => {
    setSelectedCompanyId(companyId);
    setView("payroll-workspace");
    setActiveTab("employees"); // Reset to employees tab when entering company
  };

  const handleBackToCompanySelection = () => {
    setView("company-selection");
    setSelectedCompanyId("");
  };

  const handleProcessPayroll = (period: string) => {
    setSelectedPeriod(period);
    setActiveTab("payroll");
  };

  const renderTabContent = () => {
    switch (activeTab) {
      case "employees":
        return (
          <PayrollErrorBoundary section="employee-list" resetKeys={[selectedCompanyId]}>
            <EmployeeList
              selectedCompanyId={selectedCompanyId}
              onProcessPayroll={handleProcessPayroll}
            />
          </PayrollErrorBoundary>
        );
      case "payroll":
        return (
          <PayrollErrorBoundary section="payroll-processing" resetKeys={[selectedCompanyId, selectedPeriod]}>
            <PayrollProcessing
              selectedCompanyId={selectedCompanyId}
              initialPeriod={selectedPeriod}
              onPayrollChange={fetchStatusSummary}
            />
          </PayrollErrorBoundary>
        );
      case "deductions":
        return (
          <PayrollErrorBoundary section="deductions" resetKeys={[selectedCompanyId]}>
            <DeductionsManagement selectedCompanyId={selectedCompanyId} />
          </PayrollErrorBoundary>
        );
      case "advances":
        return (
          <PayrollErrorBoundary section="advances" resetKeys={[selectedCompanyId]}>
            <SalaryAdvances companyId={selectedCompanyId} />
          </PayrollErrorBoundary>
        );
      case "savings":
        return (
          <PayrollErrorBoundary section="general" resetKeys={[selectedCompanyId, selectedPeriod]}>
            <PersonalSavings
              companyId={selectedCompanyId}
              period={selectedPeriod}
              setPeriod={setSelectedPeriod}
            />
          </PayrollErrorBoundary>
        );
      case "reconciliation":
        return (
          <PayrollErrorBoundary section="general" resetKeys={[selectedCompanyId]}>
            <PayrollReconciliation selectedCompanyId={selectedCompanyId} />
          </PayrollErrorBoundary>
        );
      case "calculator":
        return (
          <PayrollErrorBoundary section="general" resetKeys={[selectedCompanyId]}>
            <PAYECalculator selectedCompanyId={selectedCompanyId} />
          </PayrollErrorBoundary>
        );
      case "reports":
        return (
          <PayrollErrorBoundary section="reports" resetKeys={[selectedCompanyId]}>
            <PayrollReports companyId={selectedCompanyId} />
          </PayrollErrorBoundary>
        );
      default:
        return (
          <PayrollErrorBoundary section="employee-list" resetKeys={[selectedCompanyId]}>
            <EmployeeList
              selectedCompanyId={selectedCompanyId}
              onProcessPayroll={handleProcessPayroll}
            />
          </PayrollErrorBoundary>
        );
    }
  };

  const selectedCompany = companies.find((c) => c.id === selectedCompanyId);

  // Company Selection View
  if (view === "company-selection") {
    return (
      <div className="p-6 space-y-6">
        {/* Header */}
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-2xl font-bold text-gray-900">Payroll Management</h2>
          <p className="text-sm text-gray-600 mt-1">
            Select a company to manage payroll operations
          </p>
        </div>

        {/* Company Grid */}
        <div className="bg-white rounded-lg shadow p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Select Company</h3>

          {loadingCompanies ? (
            <div className="text-center py-12">
              <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
              <p className="text-gray-500 mt-4">Loading companies...</p>
            </div>
          ) : companies.length === 0 ? (
            <div className="text-center py-12">
              <Building2 className="h-12 w-12 text-gray-400 mx-auto mb-4" />
              <p className="text-gray-500 mb-2">No companies found</p>
              <p className="text-sm text-gray-400">Please create a company first to manage payroll</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {companies.map((company) => (
                <button
                  key={company.id}
                  onClick={() => handleSelectCompany(company.id)}
                  className="group relative p-6 bg-white border-2 border-gray-200 rounded-lg hover:border-blue-500 hover:shadow-lg transition-all text-left"
                >
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-3">
                      <div className="h-12 w-12 rounded-lg bg-blue-100 flex items-center justify-center group-hover:bg-blue-200 transition-colors">
                        <Building2 className="h-6 w-6 text-blue-600" />
                      </div>
                      <div>
                        {company.code && (
                          <p className="text-xs font-medium text-gray-500 uppercase">{company.code}</p>
                        )}
                        <h4 className="text-lg font-semibold text-gray-900 group-hover:text-blue-600 transition-colors">
                          {company.name}
                        </h4>
                      </div>
                    </div>
                  </div>

                  {(company.defaultPayrollCurrency || company.functionalCurrency) && (
                    <div className="mt-3 pt-3 border-t border-gray-100">
                      <p className="text-sm text-gray-600">
                        <span className="font-medium">Payroll Currency:</span> {company.defaultPayrollCurrency || company.functionalCurrency}
                      </p>
                    </div>
                  )}

                  <div className="mt-4 flex items-center text-blue-600 text-sm font-medium opacity-0 group-hover:opacity-100 transition-opacity">
                    <span>Enter Payroll</span>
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

  // Payroll Workspace View
  return (
    <div className="p-6 space-y-6">
      {/* Header with Locked Company Context */}
      <div className="bg-white rounded-lg shadow p-6">
        <div className="flex items-center justify-between mb-4">
          <button
            onClick={handleBackToCompanySelection}
            className="flex items-center text-gray-600 hover:text-gray-900 transition-colors"
          >
            <ArrowLeft className="h-5 w-5 mr-2" />
            <span className="text-sm font-medium">Back to Companies</span>
          </button>
          <div className="flex items-center px-3 py-2 bg-green-50 text-green-700 rounded-lg text-sm">
            <CheckCircle className="h-4 w-4 mr-2" />
            <span>Active Session</span>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="h-14 w-14 rounded-lg bg-blue-100 flex items-center justify-center">
            <Building2 className="h-7 w-7 text-blue-600" />
          </div>
          <div className="flex-1">
            <div className="flex items-center gap-3">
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
              All payroll operations are for this company only
              {(selectedCompany?.defaultPayrollCurrency || selectedCompany?.functionalCurrency) && ` • Payroll Currency: ${selectedCompany.defaultPayrollCurrency || selectedCompany.functionalCurrency}`}
            </p>
          </div>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="bg-white rounded-lg shadow">
        <div className="border-b border-gray-200">
          <nav className="flex space-x-2 p-2" aria-label="Tabs">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              const showBadge = tab.id === "payroll" && draftPayrollCount > 0;

              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative flex items-center px-4 py-3 text-sm font-medium rounded-lg transition-colors ${
                    isActive
                      ? "bg-blue-50 text-blue-700 border border-blue-200"
                      : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                  }`}
                >
                  <Icon
                    className={`mr-2 h-4 w-4 ${isActive ? "text-blue-600" : "text-gray-400"}`}
                  />
                  <div className="text-left">
                    <div className="flex items-center gap-2">
                      {tab.name}
                      {showBadge && (
                        <span
                          onClick={(e) => {
                            e.stopPropagation();
                            setShowPendingModal(true);
                          }}
                          className="flex items-center justify-center h-5 min-w-[20px] px-1.5 bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold rounded-full transition-colors cursor-pointer"
                          title="Click to view pending payrolls"
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              e.stopPropagation();
                              setShowPendingModal(true);
                            }
                          }}
                        >
                          {draftPayrollCount}
                        </span>
                      )}
                    </div>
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

      {/* Pending Payrolls Modal */}
      <PendingPayrollsModal
        isOpen={showPendingModal}
        onClose={() => setShowPendingModal(false)}
        companyId={selectedCompanyId}
        onSelectRecord={(record) => {
          // Switch to payroll tab and set the period
          setSelectedPeriod(record.period);
          setActiveTab("payroll");
          setShowPendingModal(false);
        }}
      />
    </div>
  );
};

export default PayrollManagement;
