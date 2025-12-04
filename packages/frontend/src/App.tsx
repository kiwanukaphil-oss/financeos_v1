// FILE: packages/frontend/src/App.tsx
import React, { useState } from "react";
import {
  Building2,
  Upload,
  DollarSign,
  BarChart3,
  FileText,
  Menu,
  Users,
  X,
  Home,
  Eye,
  BookOpen,
  Briefcase,
  Settings,
  Globe,
} from "lucide-react";

// Import all modules
import Dashboard from "./components/Dashboard";
import CompanyManagement from "./components/companies/CompanyManagement";
import GLUpload from "./components/GLUpload";
import CurrencyManagement from "./components/CurrencyManagement";
import ReportsDashboard from "./components/ReportsDashboard";
import GroupManagement from "./components/groups/GroupManagement";
import GLManagement from "./components/gl/GLManagement";
import ChartOfAccounts from "./components/ChartOfAccounts";
import PayrollManagement from "./components/payroll/PayrollManagement";
import TaxConfigurationManager from "./components/admin/TaxConfigurationManager";
import JurisdictionManagement from "./components/admin/JurisdictionManagement";
import BankConfigurationManager from "./components/admin/BankConfigurationManager";
import EntityManagementPage from "./components/entities/EntityManagementPage";
import { ToastProvider } from "./components/ui/toast";
import { AuthProvider } from "./contexts/AuthContext";
import { QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { queryClient } from "./lib/queryClient";

const App = () => {
  const [activeModule, setActiveModule] = useState("dashboard");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const modules = [
    {
      id: "dashboard",
      name: "Dashboard",
      icon: Home,
      description: "Overview and consolidation",
    },
    {
      id: "companies",
      name: "Companies",
      icon: Building2,
      description: "Manage company hierarchy",
    },
    {
      id: "groups",
      name: "Groups",
      icon: Users,
      description: "Consolidation groups",
    },
    {
      id: "upload",
      name: "GL Upload",
      icon: Upload,
      description: "Upload and process files",
    },
    {
      id: "general-ledger",
      name: "General Ledger",
      icon: FileText,
      description: "GL transactions and account ledgers",
    },
    {
      id: "accounts",
      name: "Chart of Accounts",
      icon: BookOpen,
      description: "Manage account classifications",
    },    {
      id: "entities",
      name: "Entities",
      icon: Building2,
      description: "Vendors, customers & counterparties",
    },

    {
      id: "payroll",
      name: "Payroll",
      icon: Briefcase,
      description: "Payroll management and reconciliation",
    },
    {
      id: "currency",
      name: "Currency",
      icon: DollarSign,
      description: "Exchange rate management",
    },
    {
      id: "tax-config",
      name: "Tax Configuration",
      icon: Settings,
      description: "Manage tax and payroll rules",
    },
    {
      id: "jurisdictions",
      name: "Jurisdictions",
      icon: Globe,
      description: "Manage tax jurisdictions",
    },
    {
      id: "bank-config",
      name: "Bank Configuration",
      icon: Building2,
      description: "Manage banks and payment settings",
    },
    {
      id: "reports",
      name: "Reports",
      icon: FileText,
      description: "Financial statements",
    },
  ];

  const renderActiveModule = () => {
    switch (activeModule) {
      case "dashboard":
        return <Dashboard />;
      case "companies":
        return <CompanyManagement />;
      case "groups":
        return <GroupManagement />;
      case "upload":
        return <GLUpload />;
      case "general-ledger":
        return <GLManagement />;
      case "accounts":
        return <ChartOfAccounts />;
      case "entities":
        return <EntityManagementPage />;
      case "payroll":
        return <PayrollManagement />;
      case "currency":
        return <CurrencyManagement />;
      case "tax-config":
        return <TaxConfigurationManager />;
      case "jurisdictions":
        return <JurisdictionManagement />;
      case "bank-config":
        return <BankConfigurationManager />;
      case "reports":
        return <ReportsDashboard />;
      default:
        return <Dashboard />;
    }
  };

  const activeModuleInfo = modules.find((m) => m.id === activeModule);

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ToastProvider>
          <div className="min-h-screen bg-gray-50 flex">
      {/* Sidebar */}
      <div
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-white shadow-lg transform transition-transform duration-300 ease-in-out ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        } lg:translate-x-0 lg:static lg:inset-0`}
      >
        {/* Logo */}
        <div className="flex items-center justify-between h-16 px-6 border-b border-gray-200">
          <div className="flex items-center">
            <BarChart3 className="h-8 w-8 text-blue-600 mr-3" />
            <span className="text-xl font-bold text-gray-900">FinanceOS</span>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-2 rounded-md text-gray-400 hover:text-gray-500 hover:bg-gray-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="mt-6 px-3">
          <div className="space-y-1">
            {modules.map((module) => {
              const Icon = module.icon;
              const isActive = activeModule === module.id;

              return (
                <button
                  key={module.id}
                  onClick={() => {
                    setActiveModule(module.id);
                    setSidebarOpen(false);
                  }}
                  className={`w-full flex items-center px-3 py-3 text-sm font-medium rounded-lg transition-colors ${
                    isActive
                      ? "bg-blue-50 text-blue-700 border-r-2 border-blue-600"
                      : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                  }`}
                >
                  <Icon
                    className={`mr-3 h-5 w-5 ${
                      isActive ? "text-blue-600" : "text-gray-400"
                    }`}
                  />
                  <div className="text-left">
                    <div className="font-medium">{module.name}</div>
                    <div className="text-xs text-gray-500 mt-0.5">
                      {module.description}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </nav>

        {/* Status Footer */}
        <div className="absolute bottom-0 left-0 right-0 p-4 border-t border-gray-200">
          <div className="flex items-center text-sm text-gray-600">
            <div className="w-2 h-2 bg-green-400 rounded-full mr-2"></div>
            <span>All Systems Operational</span>
          </div>
          <div className="text-xs text-gray-500 mt-1">
            Version 1.0.0 • Production Ready
          </div>
        </div>
      </div>

      {/* Overlay for mobile */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-gray-600 bg-opacity-75 z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="bg-white shadow-sm border-b border-gray-200">
          <div className="flex items-center justify-between h-16 px-4 sm:px-6 lg:px-8">
            <div className="flex items-center">
              {/* Mobile menu button */}
              <button
                onClick={() => setSidebarOpen(true)}
                className="lg:hidden p-2 rounded-md text-gray-400 hover:text-gray-500 hover:bg-gray-100 mr-2"
              >
                <Menu className="h-5 w-5" />
              </button>

              <div>
                <h1 className="text-2xl font-bold text-gray-900">
                  {activeModuleInfo?.name}
                </h1>
                <p className="text-sm text-gray-600 mt-0.5">
                  {activeModuleInfo?.description}
                </p>
              </div>
            </div>

            {/* User Info */}
            <div className="flex items-center space-x-4">
              <div className="text-right hidden sm:block">
                <div className="text-sm font-medium text-gray-900">
                  System Admin
                </div>
                <div className="text-xs text-gray-500">admin@financeos.com</div>
              </div>
              <div className="h-8 w-8 bg-blue-600 rounded-full flex items-center justify-center">
                <span className="text-white text-sm font-medium">SA</span>
              </div>
            </div>
          </div>
        </header>

        {/* Module Content */}
        <main className="flex-1 overflow-y-auto">{renderActiveModule()}</main>
      </div>
    </div>
          </ToastProvider>
        </AuthProvider>
        {/* React Query DevTools - only in development */}
        <ReactQueryDevtools initialIsOpen={false} position="bottom" />
      </QueryClientProvider>
    );
  };

export default App;
