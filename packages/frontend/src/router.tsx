// router.tsx
/**
 * Application Router Configuration
 * Defines all routes for the FinanceOS application.
 * All authenticated routes are wrapped in ProtectedLayout which
 * redirects to /login if the user is not authenticated. (ADR-006)
 */

import { createBrowserRouter, Navigate } from 'react-router-dom';
import AppLayout from './layouts/AppLayout';
import ProtectedLayout from './layouts/ProtectedLayout';
import LoginPage from './pages/LoginPage';

// Main modules
import Dashboard from './components/Dashboard';
import CompanyManagement from './components/companies/CompanyManagement';
import GLUpload from './components/GLUpload';
import CurrencyManagement from './components/CurrencyManagement';
import ReportsDashboard from './components/ReportsDashboard';
import GroupManagement from './components/groups/GroupManagement';
import GLManagement from './components/gl/GLManagement';
import ChartOfAccounts from './components/ChartOfAccounts';
import PayrollManagement from './components/payroll/PayrollManagement';
import EntityManagementPage from './components/entities/EntityManagementPage';
import { BulkDataEditor } from './components/admin/bulk-editor';
import { FinancialStatementsPage } from './components/financial-statements';

// Tax Configuration Pages
import TaxManagementDashboard from './pages/admin/TaxManagementDashboard';
import TaxConfigurations from './pages/admin/TaxConfigurations';
import TaxConfigurationForm from './pages/admin/TaxConfigurationForm';
import TaxConfigurationDetail from './pages/admin/TaxConfigurationDetail';
import SocialSecurityConfigurations from './pages/admin/SocialSecurityConfigurations';
import SocialSecurityConfigurationForm from './pages/admin/SocialSecurityConfigurationForm';
import WithholdingTaxConfigurations from './pages/admin/WithholdingTaxConfigurations';
import WithholdingTaxConfigurationForm from './pages/admin/WithholdingTaxConfigurationForm';
import TaxCalculator from './pages/admin/TaxCalculator';
import JurisdictionManagement from './components/admin/JurisdictionManagement';
import BankConfigurationManager from './components/admin/BankConfigurationManager';
import DimensionManagement from './pages/admin/DimensionManagement';

export const router = createBrowserRouter([
  // Public route — login page (outside ProtectedLayout)
  {
    path: '/login',
    element: <LoginPage />,
  },
  // All authenticated routes wrapped in ProtectedLayout (ADR-006)
  {
    path: '/',
    element: <ProtectedLayout />,
    children: [
      {
        index: true,
        element: <Dashboard />,
      },
      {
        path: 'companies',
        element: <CompanyManagement />,
      },
      {
        path: 'groups',
        element: <GroupManagement />,
      },
      {
        path: 'gl-upload',
        element: <GLUpload />,
      },
      {
        path: 'general-ledger',
        element: <GLManagement />,
      },
      {
        path: 'chart-of-accounts',
        element: <ChartOfAccounts />,
      },
      {
        path: 'entities',
        element: <EntityManagementPage />,
      },
      {
        path: 'payroll',
        element: <PayrollManagement />,
      },
      {
        path: 'currency',
        element: <CurrencyManagement />,
      },
      {
        path: 'reports',
        element: <ReportsDashboard />,
      },
      // Tax Configuration Routes
      {
        path: 'admin/tax-management',
        element: <TaxManagementDashboard />,
      },
      {
        path: 'admin/tax-calculator',
        element: <TaxCalculator />,
      },
      {
        path: 'admin/jurisdictions',
        element: <JurisdictionManagement />,
      },
      {
        path: 'admin/bank-configuration',
        element: <BankConfigurationManager />,
      },
      {
        path: 'admin/bulk-editor',
        element: <BulkDataEditor />,
      },
      {
        path: 'admin/dimensions',
        element: <DimensionManagement />,
      },
      // Financial Statements Module
      {
        path: 'financial-statements',
        element: <FinancialStatementsPage />,
      },
      // PAYE/Tax Configuration Routes
      {
        path: 'admin/tax-configurations',
        element: <TaxConfigurations />,
      },
      {
        path: 'admin/tax-configurations/new',
        element: <TaxConfigurationForm />,
      },
      {
        path: 'admin/tax-configurations/:id',
        element: <TaxConfigurationDetail />,
      },
      {
        path: 'admin/tax-configurations/:id/edit',
        element: <TaxConfigurationForm />,
      },
      // Social Security (NSSF) Routes
      {
        path: 'admin/social-security-configurations',
        element: <SocialSecurityConfigurations />,
      },
      {
        path: 'admin/social-security-configurations/new',
        element: <SocialSecurityConfigurationForm />,
      },
      {
        path: 'admin/social-security-configurations/:id',
        element: <Navigate to="/admin/social-security-configurations" replace />, // No detail page yet
      },
      {
        path: 'admin/social-security-configurations/:id/edit',
        element: <SocialSecurityConfigurationForm />,
      },
      // Withholding Tax (WHT) Routes
      {
        path: 'admin/withholding-tax-configurations',
        element: <WithholdingTaxConfigurations />,
      },
      {
        path: 'admin/withholding-tax-configurations/new',
        element: <WithholdingTaxConfigurationForm />,
      },
      {
        path: 'admin/withholding-tax-configurations/:id',
        element: <Navigate to="/admin/withholding-tax-configurations" replace />, // No detail page yet
      },
      {
        path: 'admin/withholding-tax-configurations/:id/edit',
        element: <WithholdingTaxConfigurationForm />,
      },
    ],
  },
]);
