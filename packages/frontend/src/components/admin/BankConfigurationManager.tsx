// FILE: packages/frontend/src/components/admin/BankConfigurationManager.tsx
/**
 * Bank Configuration Manager
 * Wrapper component with company selection for bank configuration
 */

import React, { useState, useEffect } from "react";
import { Building2, ArrowLeft, Globe, Settings } from "lucide-react";
import BankConfigurations from "../../pages/admin/BankConfigurations";
import CompanyPaymentConfiguration from "../../pages/admin/CompanyPaymentConfiguration";
import { API_URL, getAuthHeaders } from "../../services/api";

interface Company {
  id: string;
  code?: string;
  name: string;
  currency?: string;
}

type View = "company-selection" | "bank-config";
type Tab = "global" | "company";

const BankConfigurationManager: React.FC = () => {
  const [view, setView] = useState<View>("company-selection");
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>("");
  const [companies, setCompanies] = useState<Company[]>([]);
  const [loadingCompanies, setLoadingCompanies] = useState(true);
  const [activeTab, setActiveTab] = useState<Tab>("global");

  // Load companies
  useEffect(() => {
    const loadCompanies = async () => {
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

    loadCompanies();
  }, []);

  const handleCompanySelect = (companyId: string) => {
    setSelectedCompanyId(companyId);
    setView("bank-config");
  };

  const handleBackToSelection = () => {
    setView("company-selection");
    setSelectedCompanyId("");
  };

  const selectedCompany = companies.find((c) => c.id === selectedCompanyId);

  if (view === "company-selection") {
    return (
      <div className="p-6">
        <div className="max-w-4xl mx-auto">
          <div className="mb-8">
            <h1 className="text-3xl font-bold text-gray-900">Bank Configuration</h1>
            <p className="text-gray-600 mt-2">
              Select a company to configure bank payment settings
            </p>
          </div>

          {loadingCompanies ? (
            <div className="text-center py-12">
              <div className="text-gray-500">Loading companies...</div>
            </div>
          ) : companies.length === 0 ? (
            <div className="text-center py-12">
              <Building2 className="h-12 w-12 text-gray-400 mx-auto mb-4" />
              <p className="text-gray-500">No companies found</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {companies.map((company) => (
                <button
                  key={company.id}
                  onClick={() => handleCompanySelect(company.id)}
                  className="p-6 bg-white rounded-lg shadow hover:shadow-lg transition-shadow border border-gray-200 text-left"
                >
                  <div className="flex items-start">
                    <Building2 className="h-8 w-8 text-blue-600 mr-3 flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <h3 className="text-lg font-semibold text-gray-900 truncate">
                        {company.name}
                      </h3>
                      {company.code && (
                        <p className="text-sm text-gray-500 mt-1">Code: {company.code}</p>
                      )}
                      {company.currency && (
                        <p className="text-sm text-gray-500">Currency: {company.currency}</p>
                      )}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="p-6">
      <div className="max-w-7xl mx-auto">
        {/* Header with back button */}
        <div className="mb-6">
          <button
            onClick={handleBackToSelection}
            className="flex items-center text-blue-600 hover:text-blue-700 mb-4"
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Company Selection
          </button>
          <div className="flex items-center">
            <Building2 className="h-8 w-8 text-gray-400 mr-3" />
            <div>
              <h1 className="text-2xl font-bold text-gray-900">
                {selectedCompany?.name || "Company"}
              </h1>
              <p className="text-sm text-gray-600">Bank Payment Configuration</p>
            </div>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="mb-6 border-b border-gray-200">
          <div className="flex space-x-8">
            <button
              onClick={() => setActiveTab("global")}
              className={`pb-4 px-1 border-b-2 font-medium text-sm transition-colors ${
                activeTab === "global"
                  ? "border-blue-600 text-blue-600"
                  : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
              }`}
            >
              <div className="flex items-center">
                <Globe className="h-4 w-4 mr-2" />
                Global Banks
              </div>
            </button>
            <button
              onClick={() => setActiveTab("company")}
              className={`pb-4 px-1 border-b-2 font-medium text-sm transition-colors ${
                activeTab === "company"
                  ? "border-blue-600 text-blue-600"
                  : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
              }`}
            >
              <div className="flex items-center">
                <Settings className="h-4 w-4 mr-2" />
                Company Payment Settings
              </div>
            </button>
          </div>
        </div>

        {/* Tab Content */}
        <div>
          {activeTab === "global" ? (
            <BankConfigurations />
          ) : (
            <CompanyPaymentConfiguration companyId={selectedCompanyId} />
          )}
        </div>
      </div>
    </div>
  );
};

export default BankConfigurationManager;
