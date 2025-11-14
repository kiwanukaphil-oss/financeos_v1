// layouts/AppLayout.tsx
/**
 * Main Application Layout
 * Provides the sidebar navigation and header for all pages
 */

import React, { useState } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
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
} from 'lucide-react';

interface Module {
  id: string;
  name: string;
  path: string;
  icon: any;
  description: string;
}

export default function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);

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
      id: 'viewer',
      name: 'GL Viewer',
      path: '/gl-viewer',
      icon: Eye,
      description: 'View and analyze transactions',
    },
    {
      id: 'accounts',
      name: 'Chart of Accounts',
      path: '/chart-of-accounts',
      icon: BookOpen,
      description: 'Manage account classifications',
    },
    {
      id: 'payroll',
      name: 'Payroll',
      path: '/payroll',
      icon: Briefcase,
      description: 'Payroll management and reconciliation',
    },
    {
      id: 'currency',
      name: 'Currency',
      path: '/currency',
      icon: DollarSign,
      description: 'Exchange rate management',
    },
    {
      id: 'tax-config',
      name: 'Tax Configuration',
      path: '/admin/tax-management',
      icon: Settings,
      description: 'Manage tax and payroll rules',
    },
    {
      id: 'jurisdictions',
      name: 'Jurisdictions',
      path: '/admin/jurisdictions',
      icon: Globe,
      description: 'Manage tax jurisdictions',
    },
    {
      id: 'bank-config',
      name: 'Bank Configuration',
      path: '/admin/bank-configuration',
      icon: Building2,
      description: 'Manage banks and payment settings',
    },
    {
      id: 'reports',
      name: 'Reports',
      path: '/reports',
      icon: FileText,
      description: 'Financial statements',
    },
  ];

  const isActivePath = (modulePath: string) => {
    if (modulePath === '/') {
      return location.pathname === '/';
    }
    return location.pathname.startsWith(modulePath);
  };

  const activeModule = modules.find((m) => isActivePath(m.path));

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
              const isActive = isActivePath(module.path);

              return (
                <button
                  key={module.id}
                  onClick={() => {
                    navigate(module.path);
                    setSidebarOpen(false);
                  }}
                  className={`w-full flex items-center px-3 py-3 text-sm font-medium rounded-lg transition-colors ${
                    isActive
                      ? 'bg-blue-50 text-blue-700 border-r-2 border-blue-600'
                      : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                  }`}
                >
                  <Icon
                    className={`mr-3 h-5 w-5 ${
                      isActive ? 'text-blue-600' : 'text-gray-400'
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
        <main className="flex-1 overflow-y-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
