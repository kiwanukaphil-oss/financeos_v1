// components/ReportsDashboard.tsx
import React, { useState } from "react";
import TrialBalanceReport from "./Reports/TrialBalanceReport";
import PayrollStatusReport from "../pages/reports/PayrollStatusReport";
import GLViewer from "./GLViewer";
import { BarChartHorizontal, PieChart, Users, FileText } from "lucide-react";

// A placeholder for another report component to demonstrate the tab structure
const ExpenseSummaryReportPlaceholder = () => (
  <div className="p-6 bg-white rounded-lg shadow border border-gray-200">
    <h3 className="text-xl font-semibold text-gray-800">
      Expense Summary by Function
    </h3>
    <p className="text-gray-500 mt-2">
      This report is available on the GL Upload page. This tab is a placeholder
      to demonstrate a multi-report dashboard structure.
    </p>
  </div>
);

const ReportsDashboard = () => {
  const [activeTab, setActiveTab] = useState("trialBalance");

  const renderContent = () => {
    switch (activeTab) {
      case "trialBalance":
        return <TrialBalanceReport />;
      case "transactionReport":
        return <GLViewer />;
      case "expenseSummary":
        return <ExpenseSummaryReportPlaceholder />;
      case "payrollStatus":
        return <PayrollStatusReport />;
      default:
        return <TrialBalanceReport />;
    }
  };

  const TabButton = ({
    id,
    label,
    icon,
  }: {
    id: string;
    label: string;
    icon: React.ReactNode;
  }) => (
    <button
      onClick={() => setActiveTab(id)}
      className={`flex items-center px-4 py-2 text-sm font-medium rounded-md transition-colors ${
        activeTab === id
          ? "bg-blue-600 text-white shadow"
          : "text-gray-600 hover:bg-gray-200"
      }`}
    >
      {icon}
      <span className="ml-2">{label}</span>
    </button>
  );

  return (
    <div className="p-6 bg-gray-50 min-h-screen">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-gray-900">
            Financial Reports
          </h1>
          <p className="text-gray-600 mt-1">
            Analyze your financial data with comprehensive reports.
          </p>
        </div>

        {/* Tab Navigation */}
        <div className="flex space-x-2 mb-6">
          <TabButton
            id="trialBalance"
            label="Trial Balance"
            icon={<BarChartHorizontal className="h-5 w-5" />}
          />
          <TabButton
            id="transactionReport"
            label="Transaction Report"
            icon={<FileText className="h-5 w-5" />}
          />
          <TabButton
            id="expenseSummary"
            label="Expense Summary"
            icon={<PieChart className="h-5 w-5" />}
          />
          <TabButton
            id="payrollStatus"
            label="Payroll Status"
            icon={<Users className="h-5 w-5" />}
          />
          {/* Add more tab buttons here for future reports */}
        </div>

        {/* Report Content */}
        <div>{renderContent()}</div>
      </div>
    </div>
  );
};

export default ReportsDashboard;
