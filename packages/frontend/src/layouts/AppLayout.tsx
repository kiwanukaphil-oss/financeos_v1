// layouts/AppLayout.tsx
/**
 * Main Application Layout
 * Provides the sidebar navigation and header for all pages
 */

import React, { useState } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import {
  Building2,
  Upload,
  DollarSign,
  BarChart3,
  FileText,
  FileSpreadsheet,
  Menu,
  Users,
  X,
  Home,
  Eye,
  BookOpen,
  Briefcase,
  Settings,
  Globe,
  ChevronDown,
  ChevronRight,
  Database,
  Layers,
} from 'lucide-react';

interface SubModule {
  id: string;
  name: string;
  path: string;
  icon: any;
  description: string;
}

interface Module {
  id: string;
  name: string;
  path?: string;
  icon: any;
  description: string;
  subModules?: SubModule[];
}

export default function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [payrollManagementOpen, setPayrollManagementOpen] = useState(false);
  const [masterDataOpen, setMasterDataOpen] = useState(false);

  const modules: Module[] = [
    {
      id: 'dashboard',
      name: 'Dashboard',
      path: '/',
      icon: Home,
      description: 'Overview and consolidation',
    },
    {
      id: 'companies',
      name: 'Companies',
      path: '/companies',
      icon: Building2,
      description: 'Manage company hierarchy',
    },
    {
      id: 'groups',
      name: 'Groups',
      path: '/groups',
      icon: Users,
      description: 'Consolidation groups',
    },
    {
      id: 'upload',
      name: 'GL Upload',
      path: '/gl-upload',
      icon: Upload,
      description: 'Upload and process files',
    },
    {
      id: 'general-ledger',
      name: 'General Ledger',
      path: '/general-ledger',
      icon: FileText,
      description: 'GL transactions and account ledgers',
    },
    {
      id: 'accounts',
      name: 'Chart of Accounts',
      path: '/chart-of-accounts',
      icon: BookOpen,
      description: 'Manage account classifications',
    },
    {
      id: 'entities',
      name: 'Entities',
      path: '/entities',
      icon: Building2,
      description: 'Vendors, customers & counterparties',
    },
    {
      id: 'bulk-editor',
      name: 'Bulk Data Editor',
      path: '/admin/bulk-editor',
      icon: Database,
      description: 'Query and bulk update GL data',
    },
    {
      id: 'master-data',
      name: 'Master Data',
      icon: Layers,
      description: 'Manage reference data and dimensions',
      subModules: [
        {
          id: 'dimensions',
          name: 'Dimension Values',
          path: '/admin/dimensions',
          icon: Layers,
          description: 'Manage departments, revenue types, projects',
        },
      ],
    },
    {
      id: 'payroll-management',
      name: 'Payroll Management',
      icon: Briefcase,
      description: 'Comprehensive payroll system',
      subModules: [
        {
          id: 'payroll',
          name: 'Payroll',
          path: '/payroll',
          icon: Briefcase,
          description: 'Employee payroll processing',
        },
        {
          id: 'tax-config',
          name: 'Tax Configuration',
          path: '/admin/tax-management',
          icon: Settings,
          description: 'Tax and payroll rules',
        },
        {
          id: 'jurisdictions',
          name: 'Jurisdictions',
          path: '/admin/jurisdictions',
          icon: Globe,
          description: 'Tax jurisdictions',
        },
        {
          id: 'bank-config',
          name: 'Bank Configuration',
          path: '/admin/bank-configuration',
          icon: Building2,
          description: 'Banks and payments',
        },
      ],
    },
    {
      id: 'currency',
      name: 'Currency',
      path: '/currency',
      icon: DollarSign,
      description: 'Exchange rate management',
    },
    {
      id: 'fs-designer',
      name: 'Statements',
      path: '/financial-statements',
      icon: FileSpreadsheet,
      description: 'Financial statement generation',
    },
    {
      id: 'reports',
      name: 'Reports',
      path: '/reports',
      icon: FileText,
      description: 'Financial statements',
    },
  ];

  const isActivePath = (modulePath?: string) => {
    if (!modulePath) return false;
    if (modulePath === '/') {
      return location.pathname === '/';
    }
    return location.pathname.startsWith(modulePath);
  };

  // Find active module, checking both top-level and sub-modules
  const activeModule = (() => {
    for (const module of modules) {
      if (module.path && isActivePath(module.path)) {
        return module;
      }
      if (module.subModules) {
        const activeSubModule = module.subModules.find((sub) => isActivePath(sub.path));
        if (activeSubModule) {
          return activeSubModule;
        }
      }
    }
    return undefined;
  })();

  return (
    <div className="min-h-screen bg-gray-50 flex">
      {/* Sidebar */}
      <div
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-white shadow-lg transform transition-transform duration-300 ease-in-out ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        } lg:translate-x-0 lg:static lg:inset-0`}
      >
        {/* Logo */}
        <div className="flex items-center justify-between h-16 px-6 border-b border-gray-200">
          <div className="flex items-center cursor-pointer" onClick={() => navigate('/')}>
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
              const hasSubModules = module.subModules && module.subModules.length > 0;
              const isGroupActive = hasSubModules && module.subModules?.some((sub) => isActivePath(sub.path));
              const isModuleActive = module.path ? isActivePath(module.path) : false;

              if (hasSubModules) {
                // Render collapsible group
                const isOpen = module.id === 'payroll-management'
                  ? payrollManagementOpen
                  : module.id === 'master-data'
                  ? masterDataOpen
                  : false;
                const ChevronIcon = isOpen ? ChevronDown : ChevronRight;

                return (
                  <div key={module.id}>
                    {/* Group Header */}
                    <button
                      onClick={() => {
                        if (module.id === 'payroll-management') {
                          setPayrollManagementOpen(!payrollManagementOpen);
                        } else if (module.id === 'master-data') {
                          setMasterDataOpen(!masterDataOpen);
                        }
                      }}
                      className={`w-full flex items-center px-3 py-3 text-sm font-medium rounded-lg transition-colors ${
                        isGroupActive
                          ? 'bg-blue-50 text-blue-700'
                          : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                      }`}
                    >
                      <Icon
                        className={`mr-3 h-5 w-5 ${
                          isGroupActive ? 'text-blue-600' : 'text-gray-400'
                        }`}
                      />
                      <div className="text-left flex-1">
                        <div className="font-medium">{module.name}</div>
                        <div className="text-xs text-gray-500 mt-0.5">
                          {module.description}
                        </div>
                      </div>
                      <ChevronIcon className="h-4 w-4 text-gray-400" />
                    </button>

                    {/* Sub-modules */}
                    {isOpen && (
                      <div className="ml-4 mt-1 space-y-1">
                        {module.subModules?.map((subModule) => {
                          const SubIcon = subModule.icon;
                          const isSubActive = isActivePath(subModule.path);

                          return (
                            <button
                              key={subModule.id}
                              onClick={() => {
                                navigate(subModule.path);
                                setSidebarOpen(false);
                              }}
                              className={`w-full flex items-center px-3 py-2 text-sm rounded-lg transition-colors ${
                                isSubActive
                                  ? 'bg-blue-50 text-blue-700 border-r-2 border-blue-600'
                                  : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                              }`}
                            >
                              <SubIcon
                                className={`mr-3 h-4 w-4 ${
                                  isSubActive ? 'text-blue-600' : 'text-gray-400'
                                }`}
                              />
                              <div className="text-left flex-1">
                                <div className={isSubActive ? 'font-medium' : ''}>{subModule.name}</div>
                                <div className="text-xs text-gray-500 mt-0.5">
                                  {subModule.description}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              }

              // Render regular module
              return (
                <button
                  key={module.id}
                  onClick={() => {
                    if (module.path) {
                      navigate(module.path);
                      setSidebarOpen(false);
                    }
                  }}
                  className={`w-full flex items-center px-3 py-3 text-sm font-medium rounded-lg transition-colors ${
                    isModuleActive
                      ? 'bg-blue-50 text-blue-700 border-r-2 border-blue-600'
                      : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                  }`}
                >
                  <Icon
                    className={`mr-3 h-5 w-5 ${
                      isModuleActive ? 'text-blue-600' : 'text-gray-400'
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
            Version 2.0.0 • Tax Config Enhanced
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
                  {activeModule?.name || 'FinanceOS'}
                </h1>
                {activeModule && (
                  <p className="text-sm text-gray-600 mt-0.5">
                    {activeModule.description}
                  </p>
                )}
              </div>
            </div>

            {/* User Info — derived from auth context (ADR-006) */}
            <div className="flex items-center space-x-4">
              <div className="text-right hidden sm:block">
                <div className="text-sm font-medium text-gray-900">
                  {user?.name || 'User'}
                </div>
                <div className="text-xs text-gray-500">{user?.email || ''}</div>
              </div>
              <button
                onClick={() => logout().then(() => navigate('/login'))}
                className="h-8 w-8 bg-blue-600 rounded-full flex items-center justify-center hover:bg-blue-700"
                title="Sign out"
              >
                <span className="text-white text-sm font-medium">
                  {user?.name ? user.name.charAt(0).toUpperCase() : 'U'}
                </span>
              </button>
            </div>
          </div>
        </header>

        {/* Module Content */}
        <main className="flex-1 overflow-y-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
