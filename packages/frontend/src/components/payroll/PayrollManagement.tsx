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
} from "lucide-react";
import EmployeeList from "./components/EmployeeList";
import PayrollProcessing from "./components/PayrollProcessing";
import PayrollReconciliation from "./components/PayrollReconciliation";
import PAYECalculator from "./components/PAYECalculator";
import PayrollReports from "./components/PayrollReports";
import DeductionsManagement from "./components/DeductionsManagement";
import SalaryAdvances from "./components/SalaryAdvances";

type PayrollTab = "employees" | "payroll" | "deductions" | "advances" | "reconciliation" | "calculator" | "reports";

interface Company {
  id: string;
  code?: string;
  name: string;
  currency?: string;
  functionalCurrency?: string;
}

const PayrollManagement = () => {
  const [activeTab, setActiveTab] = useState<PayrollTab>("employees");
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>("");
  const [companies, setCompanies] = useState<Company[]>([]);
  const [loadingCompanies, setLoadingCompanies] = useState(true);

  const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3001";

  // Load companies
  useEffect(() => {
    const loadCompanies = async () => {
      try {
        const response = await fetch(`${API_URL}/api/companies`);
        const data = await response.json();
        if (data.success && data.companies) {
          setCompanies(data.companies);
          // Auto-select first company if available
          if (data.companies.length > 0 && !selectedCompanyId) {
            setSelectedCompanyId(data.companies[0].id);
          }
        }
      } catch (error) {
        console.error("Failed to load companies:", error);
      } finally {
        setLoadingCompanies(false);
      }
    };

    loadCompanies();
  }, []);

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

  const renderTabContent = () => {
    switch (activeTab) {
      case "employees":
        return <EmployeeList selectedCompanyId={selectedCompanyId} />;
      case "payroll":
        return <PayrollProcessing selectedCompanyId={selectedCompanyId} />;
      case "deductions":
        return <DeductionsManagement selectedCompanyId={selectedCompanyId} />;
      case "advances":
        return <SalaryAdvances companyId={selectedCompanyId} />;
      case "reconciliation":
        return <PayrollReconciliation selectedCompanyId={selectedCompanyId} />;
      case "calculator":
        return <PAYECalculator />;
      case "reports":
        return <PayrollReports companyId={selectedCompanyId} />;
      default:
        return <EmployeeList selectedCompanyId={selectedCompanyId} />;
    }
  };

  const selectedCompany = companies.find((c) => c.id === selectedCompanyId);

  return (
    <div className="p-6 space-y-6">
      {/* Header with Company Selector */}
      <div className="bg-white rounded-lg shadow p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between space-y-4 lg:space-y-0">
          <div>
            <h2 className="text-2xl font-bold text-gray-900">Payroll Management</h2>
            <p className="text-sm text-gray-600 mt-1">
              Comprehensive payroll processing and reconciliation system
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-start sm:items-center space-y-3 sm:space-y-0 sm:space-x-4">
            {/* Company Selector */}
            <div className="w-full sm:w-auto">
              <label className="block text-xs font-medium text-gray-700 mb-1">
                <Building2 className="h-3 w-3 inline mr-1" />
                Company
              </label>
              {loadingCompanies ? (
                <div className="px-4 py-2 border border-gray-300 rounded-lg text-sm text-gray-500">
                  Loading companies...
                </div>
              ) : companies.length === 0 ? (
                <div className="px-4 py-2 border border-red-300 bg-red-50 rounded-lg text-sm text-red-700">
                  No companies found
                </div>
              ) : (
                <select
                  value={selectedCompanyId}
                  onChange={(e) => setSelectedCompanyId(e.target.value)}
                  className="w-full sm:w-64 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                >
                  {companies.map((company) => (
                    <option key={company.id} value={company.id}>
                      {company.code ? `${company.code} - ${company.name}` : company.name}
                    </option>
                  ))}
                </select>
              )}
              {selectedCompany && (
                <p className="text-xs text-gray-500 mt-1">
                  Selected: {selectedCompany.name}
                </p>
              )}
            </div>
            <div className="flex items-center px-3 py-2 bg-green-50 text-green-700 rounded-lg text-sm">
              <div className="w-2 h-2 bg-green-500 rounded-full mr-2"></div>
              <span>System Ready</span>
            </div>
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

              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center px-4 py-3 text-sm font-medium rounded-lg transition-colors ${
                    isActive
                      ? "bg-blue-50 text-blue-700 border border-blue-200"
                      : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                  }`}
                >
                  <Icon
                    className={`mr-2 h-4 w-4 ${isActive ? "text-blue-600" : "text-gray-400"}`}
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

export default PayrollManagement;
