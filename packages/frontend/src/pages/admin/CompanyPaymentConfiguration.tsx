// FILE: packages/frontend/src/pages/admin/CompanyPaymentConfiguration.tsx
/**
 * Company Payment Configuration Page
 * Configure primary bank, investment account, and narration prefixes
 */

import React, { useState, useEffect } from "react";
import { Save, Building2, AlertCircle } from "lucide-react";
import { API_URL, getAuthHeaders } from "../../services/api";

interface Bank {
  id: string;
  bankName: string;
  sortCode: string;
  bankCode?: string;
  country: string;
  isActive: boolean;
}

interface PaymentConfig {
  id: string;
  companyId: string;
  primaryBankId: string;
  investmentAccountNumber: string;
  investmentAccountName: string;
  salaryNarrationPrefix: string;
  savingsNarrationPrefix: string;
  investmentNarrationPrefix: string;
  primaryBank?: Bank;
}

interface CompanyPaymentConfigurationProps {
  companyId: string;
}

const CompanyPaymentConfiguration: React.FC<CompanyPaymentConfigurationProps> = ({ companyId }) => {
  const [banks, setBanks] = useState<Bank[]>([]);
  const [config, setConfig] = useState<PaymentConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState({
    primaryBankId: "",
    investmentAccountNumber: "",
    investmentAccountName: "",
    salaryNarrationPrefix: "XENO SALARY",
    savingsNarrationPrefix: "Savings",
    investmentNarrationPrefix: "Investment",
  });

  useEffect(() => {
    fetchBanks();
    fetchConfig();
  }, [companyId]);

  const fetchBanks = async () => {
    try {
      const response = await fetch(`${API_URL}/api/payroll/banks`, {
        headers: getAuthHeaders()
      });
      if (response.ok) {
        const data = await response.json();
        setBanks(data.banks || []);
      }
    } catch (error) {
      console.error("Failed to fetch banks:", error);
    }
  };

  const fetchConfig = async () => {
    setLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/payroll/company-payment-config/${companyId}`, {
        headers: getAuthHeaders()
      });
      if (response.ok) {
        const data = await response.json();
        if (data.config) {
          setConfig(data.config);
          setFormData({
            primaryBankId: data.config.primaryBankId,
            investmentAccountNumber: data.config.investmentAccountNumber,
            investmentAccountName: data.config.investmentAccountName,
            salaryNarrationPrefix: data.config.salaryNarrationPrefix,
            savingsNarrationPrefix: data.config.savingsNarrationPrefix,
            investmentNarrationPrefix: data.config.investmentNarrationPrefix,
          });
        }
      }
    } catch (error) {
      console.error("Failed to fetch config:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!formData.primaryBankId || !formData.investmentAccountNumber || !formData.investmentAccountName) {
      alert("Primary bank, investment account number, and investment account name are required");
      return;
    }

    setSaving(true);
    try {
      const response = await fetch(`${API_URL}/api/payroll/company-payment-config`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          companyId,
          ...formData,
        }),
      });

      if (response.ok) {
        alert("Payment configuration saved successfully");
        fetchConfig();
      } else {
        const error = await response.json();
        alert(error.error || "Failed to save configuration");
      }
    } catch (error) {
      console.error("Failed to save configuration:", error);
      alert("Failed to save configuration");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">Loading configuration...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-xl font-bold text-gray-900">Company Payment Configuration</h2>
        <p className="text-sm text-gray-600 mt-1">
          Configure bank payment settings for payroll processing
        </p>
      </div>

      {/* Important Notice */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 flex items-start">
        <AlertCircle className="h-5 w-5 text-blue-600 mr-3 mt-0.5 flex-shrink-0" />
        <div className="text-sm text-blue-900">
          <p className="font-semibold mb-1">Important Information:</p>
          <ul className="list-disc list-inside space-y-1">
            <li>Primary bank employees receive salaries to their individual accounts</li>
            <li>All employee savings (regardless of salary bank) go to ONE company investment account</li>
            <li>Non-primary bank employees receive salaries in a separate file</li>
          </ul>
        </div>
      </div>

      {/* Configuration Form */}
      <div className="bg-white rounded-lg shadow p-6 space-y-6">
        {/* Primary Bank Selection */}
        <div>
          <h3 className="text-sm font-semibold text-gray-900 mb-4 flex items-center">
            <Building2 className="h-4 w-4 mr-2" />
            Primary Bank Configuration
          </h3>
          <div className="grid grid-cols-1 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Primary Bank <span className="text-red-500">*</span>
              </label>
              <select
                value={formData.primaryBankId}
                onChange={(e) => setFormData({ ...formData, primaryBankId: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Select Primary Bank</option>
                {banks.map((bank) => (
                  <option key={bank.id} value={bank.id}>
                    {bank.bankName} - {bank.sortCode}
                  </option>
                ))}
              </select>
              <p className="text-xs text-gray-500 mt-1">
                This bank will receive all employee savings and primary bank employee salaries
              </p>
            </div>
          </div>
        </div>

        {/* Investment Account Configuration */}
        <div className="pt-4 border-t border-gray-200">
          <h3 className="text-sm font-semibold text-gray-900 mb-4">
            Investment Account (for ALL Employee Savings)
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Account Number <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={formData.investmentAccountNumber}
                onChange={(e) => setFormData({ ...formData, investmentAccountNumber: e.target.value })}
                placeholder="e.g., 9030013821932"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Account Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={formData.investmentAccountName}
                onChange={(e) => setFormData({ ...formData, investmentAccountName: e.target.value })}
                placeholder="e.g., XENO Uganda Client Inflows Account"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
        </div>

        {/* Narration Prefixes */}
        <div className="pt-4 border-t border-gray-200">
          <h3 className="text-sm font-semibold text-gray-900 mb-4">
            Payment Narration Prefixes
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Salary Prefix
              </label>
              <input
                type="text"
                value={formData.salaryNarrationPrefix}
                onChange={(e) => setFormData({ ...formData, salaryNarrationPrefix: e.target.value })}
                placeholder="e.g., XENO SALARY"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <p className="text-xs text-gray-500 mt-1">
                Example: XENO SALARY John Doe
              </p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Savings Prefix
              </label>
              <input
                type="text"
                value={formData.savingsNarrationPrefix}
                onChange={(e) => setFormData({ ...formData, savingsNarrationPrefix: e.target.value })}
                placeholder="e.g., Savings"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <p className="text-xs text-gray-500 mt-1">
                Example: Savings John Doe 701_123
              </p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Investment Prefix
              </label>
              <input
                type="text"
                value={formData.investmentNarrationPrefix}
                onChange={(e) => setFormData({ ...formData, investmentNarrationPrefix: e.target.value })}
                placeholder="e.g., Investment"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <p className="text-xs text-gray-500 mt-1">
                Example: Investment John Doe
              </p>
            </div>
          </div>
        </div>

        {/* Save Button */}
        <div className="pt-4 border-t border-gray-200 flex justify-end">
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex items-center px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Save className="h-4 w-4 mr-2" />
            {saving ? "Saving..." : "Save Configuration"}
          </button>
        </div>
      </div>

      {/* Current Configuration Display */}
      {config && (
        <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
          <h3 className="text-sm font-semibold text-gray-900 mb-3">Current Configuration</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
            <div>
              <span className="text-gray-600">Primary Bank:</span>{" "}
              <span className="font-medium text-gray-900">
                {config.primaryBank?.bankName || "Not set"}
              </span>
            </div>
            <div>
              <span className="text-gray-600">Investment Account:</span>{" "}
              <span className="font-medium text-gray-900">
                {config.investmentAccountNumber}
              </span>
            </div>
            <div className="md:col-span-2">
              <span className="text-gray-600">Investment Account Name:</span>{" "}
              <span className="font-medium text-gray-900">
                {config.investmentAccountName}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CompanyPaymentConfiguration;
