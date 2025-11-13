// FILE: packages/frontend/src/components/companies/components/CompanyModals.tsx
// Extracted modal components for create, edit, and delete

import React from "react";
import { Save, X, AlertTriangle, Building2, Trash2 } from "lucide-react";
import {
  Company,
  CompanyFormData,
  CURRENCIES,
  COUNTRIES,
} from "../types/company.types";

// Create/Edit Modal Component
interface CompanyFormModalProps {
  isOpen: boolean;
  isEdit: boolean;
  formData: CompanyFormData;
  onFormDataChange: (data: CompanyFormData) => void;
  onSubmit: () => void;
  onClose: () => void;
  isSubmitting?: boolean;
}

export const CompanyFormModal: React.FC<CompanyFormModalProps> = ({
  isOpen,
  isEdit,
  formData,
  onFormDataChange,
  onSubmit,
  onClose,
  isSubmitting = false,
}) => {
  if (!isOpen) return null;

  const handleInputChange = (field: keyof CompanyFormData, value: string) => {
    onFormDataChange({ ...formData, [field]: value });
  };

  const handleCurrencyChange = (currency: string) => {
    onFormDataChange({
      ...formData,
      functionalCurrency: currency,
      presentationCurrency: currency, // Auto-sync
      defaultPayrollCurrency: currency, // Auto-sync payroll currency
    });
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center mb-6">
          <h3 className="text-xl font-semibold text-gray-900">
            {isEdit ? "Edit" : "Create"} Company
          </h3>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Helpful Note */}
        <div className="mb-6 p-4 bg-blue-50 border border-blue-200 rounded-lg">
          <div className="flex items-start">
            <Building2 className="h-5 w-5 text-blue-600 mt-0.5 mr-3 flex-shrink-0" />
            <div>
              <h4 className="text-sm font-medium text-blue-900 mb-1">
                Company Role
              </h4>
              <p className="text-sm text-blue-800">
                You don't need to specify if this is a parent or subsidiary
                company. The system will automatically determine the role based
                on relationships you create later.
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-6">
          {/* Company Name */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Company Name *
            </label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => handleInputChange("name", e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Enter company name"
              required
            />
          </div>

          {/* Currency Settings */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Functional Currency
              </label>
              <select
                value={formData.functionalCurrency}
                onChange={(e) => handleCurrencyChange(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {CURRENCIES.map((curr) => (
                  <option key={curr} value={curr}>
                    {curr}
                  </option>
                ))}
              </select>
              <p className="text-xs text-gray-500 mt-1">For financial reporting</p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Default Payroll Currency
              </label>
              <select
                value={formData.defaultPayrollCurrency}
                onChange={(e) =>
                  handleInputChange("defaultPayrollCurrency", e.target.value)
                }
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {CURRENCIES.map((curr) => (
                  <option key={curr} value={curr}>
                    {curr}
                  </option>
                ))}
              </select>
              <p className="text-xs text-gray-500 mt-1">For employee salaries</p>
            </div>
          </div>

          {/* Country and Reporting Standard */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Country
              </label>
              <select
                value={formData.countryCode}
                onChange={(e) =>
                  handleInputChange("countryCode", e.target.value)
                }
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {COUNTRIES.map((country) => (
                  <option key={country.code} value={country.code}>
                    {country.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Reporting Standard
              </label>
              <select
                value={formData.reportingStandard}
                onChange={(e) =>
                  handleInputChange("reportingStandard", e.target.value)
                }
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="IFRS">IFRS</option>
                <option value="GAAP">US GAAP</option>
                <option value="LOCAL">Local GAAP</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end space-x-3 pt-6 border-t border-gray-200">
            <button
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 border border-gray-300 rounded-md hover:bg-gray-200"
              disabled={isSubmitting}
            >
              Cancel
            </button>
            <button
              onClick={onSubmit}
              disabled={!formData.name.trim() || isSubmitting}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 border border-transparent rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Save className="h-4 w-4 mr-2 inline" />
              {isSubmitting ? "Saving..." : isEdit ? "Update" : "Create"}{" "}
              Company
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// Delete Confirmation Modal Component
interface DeleteConfirmModalProps {
  isOpen: boolean;
  company: Company | null;
  onConfirm: () => void;
  onCancel: () => void;
  isDeleting?: boolean;
}

export const DeleteConfirmModal: React.FC<DeleteConfirmModalProps> = ({
  isOpen,
  company,
  onConfirm,
  onCancel,
  isDeleting = false,
}) => {
  if (!isOpen || !company) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg p-6 w-full max-w-md">
        <div className="flex items-center mb-4">
          <AlertTriangle className="h-6 w-6 text-red-600 mr-3" />
          <h3 className="text-lg font-semibold text-gray-900">
            Delete Company
          </h3>
        </div>
        <p className="text-gray-600 mb-6">
          Are you sure you want to delete "{company.name}"? This action cannot
          be undone and will remove all associated relationships.
        </p>
        <div className="flex justify-end space-x-3">
          <button
            onClick={onCancel}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 border border-gray-300 rounded-md hover:bg-gray-200"
            disabled={isDeleting}
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={isDeleting}
            className="px-4 py-2 text-sm font-medium text-white bg-red-600 border border-transparent rounded-md hover:bg-red-700 disabled:opacity-50"
          >
            <Trash2 className="h-4 w-4 mr-2 inline" />
            {isDeleting ? "Deleting..." : "Delete"}
          </button>
        </div>
      </div>
    </div>
  );
};
