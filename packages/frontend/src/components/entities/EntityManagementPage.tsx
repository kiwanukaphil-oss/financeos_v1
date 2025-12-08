// FILE: packages/frontend/src/components/entities/EntityManagementPage.tsx
// Wrapper component with company selection for Entity Management

import React, { useState, useEffect } from "react";
import {
  Building,
  ArrowLeft,
  Users,
  ShoppingCart,
  Briefcase,
  Loader2,
} from "lucide-react";
import { API_URL, getAuthHeaders } from "../../services/api";
import EntityManagement from "./EntityManagement";

interface Company {
  id: string;
  name: string;
  functionalCurrency: string;
  code?: string;
}

const EntityManagementPage: React.FC = () => {
  const [view, setView] = useState<"company-selection" | "entity-workspace">(
    "company-selection"
  );
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>("");
  const [companies, setCompanies] = useState<Company[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchCompanies();
  }, []);

  const fetchCompanies = async () => {
    try {
      const response = await fetch(`${API_URL}/api/companies`, {
        headers: getAuthHeaders(),
      });
      const data = await response.json();
      if (data.companies) {
        setCompanies(data.companies);
      }
    } catch (err) {
      console.error("Error fetching companies:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleSelectCompany = (companyId: string) => {
    setSelectedCompanyId(companyId);
    setView("entity-workspace");
  };

  const selectedCompany = companies.find((c) => c.id === selectedCompanyId);

  // Company Selection View
  if (view === "company-selection") {
    return (
      <div className="min-h-screen bg-gray-50 p-6">
        <div className="max-w-6xl mx-auto">
          {/* Header */}
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center w-16 h-16 bg-blue-100 rounded-full mb-4">
              <Building className="w-8 h-8 text-blue-600" />
            </div>
            <h1 className="text-3xl font-bold text-gray-900">Entity Management</h1>
            <p className="text-gray-600 mt-2">
              Select a company to manage its vendors, customers, and counterparties
            </p>
          </div>

          {/* Loading State */}
          {loading ? (
            <div className="flex items-center justify-center h-64">
              <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
            </div>
          ) : companies.length === 0 ? (
            <div className="text-center py-12">
              <p className="text-gray-500">No companies available</p>
            </div>
          ) : (
            /* Company Grid */
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {companies.map((company) => (
                <button
                  key={company.id}
                  onClick={() => handleSelectCompany(company.id)}
                  className="group relative p-6 bg-white border-2 border-gray-200 rounded-xl hover:border-blue-500 hover:shadow-lg transition-all text-left"
                >
                  <div className="flex items-start gap-4">
                    <div className="p-3 bg-blue-100 rounded-lg group-hover:bg-blue-200 transition-colors">
                      <Building className="w-6 h-6 text-blue-600" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="text-lg font-semibold text-gray-900 truncate">
                        {company.name}
                      </h3>
                      {company.code && (
                        <span className="inline-block px-2 py-0.5 bg-gray-100 text-gray-600 text-xs rounded mt-1">
                          {company.code}
                        </span>
                      )}
                      <p className="text-sm text-gray-500 mt-2">
                        Currency: {company.functionalCurrency}
                      </p>
                    </div>
                  </div>

                  {/* Entity type indicators */}
                  <div className="mt-4 flex items-center gap-4 text-sm text-gray-500">
                    <span className="flex items-center gap-1">
                      <ShoppingCart className="w-4 h-4" />
                      Vendors
                    </span>
                    <span className="flex items-center gap-1">
                      <Users className="w-4 h-4" />
                      Customers
                    </span>
                    <span className="flex items-center gap-1">
                      <Briefcase className="w-4 h-4" />
                      Employees
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Entity Workspace View
  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header with back button */}
      <div className="bg-white border-b sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-4">
              <button
                onClick={() => setView("company-selection")}
                className="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div>
                <div className="flex items-center gap-2">
                  <Building className="w-5 h-5 text-blue-600" />
                  <h2 className="text-lg font-semibold text-gray-900">
                    {selectedCompany?.name}
                  </h2>
                  {selectedCompany?.code && (
                    <span className="px-2 py-0.5 bg-blue-100 text-blue-700 text-xs font-medium rounded">
                      {selectedCompany.code}
                    </span>
                  )}
                </div>
                <p className="text-sm text-gray-500">
                  Entity Management • {selectedCompany?.functionalCurrency}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Entity Management Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <EntityManagement
          companyId={selectedCompanyId}
          companyName={selectedCompany?.name}
        />
      </div>
    </div>
  );
};

export default EntityManagementPage;
