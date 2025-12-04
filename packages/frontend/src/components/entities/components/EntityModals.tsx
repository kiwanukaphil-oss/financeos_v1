// FILE: packages/frontend/src/components/entities/components/EntityModals.tsx
// Entity form modal for create/edit operations

import React, { useState, useEffect } from "react";
import { X, Building, User, Mail, Phone, Globe, MapPin, CreditCard, Loader2 } from "lucide-react";
import {
  Entity,
  EntityFormData,
  ENTITY_TYPES,
  ENTITY_STATUSES,
  PAYMENT_TERMS,
  DEFAULT_ENTITY_FORM,
} from "../types/entity.types";

interface EntityFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: EntityFormData) => Promise<void>;
  entity?: Entity | null;
  accounts?: { id: string; accountCode: string; accountName: string }[];
  companies?: { id: string; name: string }[];
  isSubmitting?: boolean;
}

export const EntityFormModal: React.FC<EntityFormModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  entity,
  accounts = [],
  companies = [],
  isSubmitting = false,
}) => {
  const [formData, setFormData] = useState<EntityFormData>(DEFAULT_ENTITY_FORM);
  const [activeTab, setActiveTab] = useState<"basic" | "contact" | "financial">("basic");
  const [errors, setErrors] = useState<Record<string, string>>({});

  const isEdit = !!entity;

  useEffect(() => {
    if (entity) {
      setFormData({
        entityCode: entity.entityCode,
        entityName: entity.entityName,
        entityType: entity.entityType,
        category: entity.category || "",
        status: entity.status,
        contactName: entity.contactName || "",
        email: entity.email || "",
        phone: entity.phone || "",
        website: entity.website || "",
        addressLine1: entity.addressLine1 || "",
        addressLine2: entity.addressLine2 || "",
        city: entity.city || "",
        state: entity.state || "",
        postalCode: entity.postalCode || "",
        country: entity.country || "",
        taxId: entity.taxId || "",
        currency: entity.currency || "",
        paymentTerms: entity.paymentTerms || "",
        creditLimit: entity.creditLimit?.toString() || "",
        bankName: entity.bankName || "",
        bankAccountNumber: entity.bankAccountNumber || "",
        bankRoutingNumber: entity.bankRoutingNumber || "",
        bankSwiftCode: entity.bankSwiftCode || "",
        relatedCompanyId: entity.relatedCompanyId || "",
        defaultAccountId: entity.defaultAccountId || "",
        notes: entity.notes || "",
      });
    } else {
      setFormData(DEFAULT_ENTITY_FORM);
    }
    setErrors({});
    setActiveTab("basic");
  }, [entity, isOpen]);

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!formData.entityCode?.trim()) {
      newErrors.entityCode = "Entity code is required";
    }
    if (!formData.entityName?.trim()) {
      newErrors.entityName = "Entity name is required";
    }
    if (!formData.entityType) {
      newErrors.entityType = "Entity type is required";
    }
    if (formData.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      newErrors.email = "Invalid email format";
    }
    if (formData.creditLimit && isNaN(Number(formData.creditLimit))) {
      newErrors.creditLimit = "Credit limit must be a number";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;
    await onSubmit(formData);
  };

  const handleChange = (field: keyof EntityFormData, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: "" }));
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-3xl max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b bg-gray-50">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-100 rounded-lg">
              <Building className="w-5 h-5 text-blue-600" />
            </div>
            <h2 className="text-lg font-semibold">
              {isEdit ? "Edit Entity" : "Create New Entity"}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-200 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b bg-gray-50 px-4">
          {[
            { id: "basic", label: "Basic Info" },
            { id: "contact", label: "Contact & Address" },
            { id: "financial", label: "Financial" },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
                activeTab === tab.id
                  ? "border-blue-500 text-blue-600"
                  : "border-transparent text-gray-500 hover:text-gray-700"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto max-h-[calc(90vh-200px)]">
          {/* Basic Info Tab */}
          {activeTab === "basic" && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Entity Code *
                  </label>
                  <input
                    type="text"
                    value={formData.entityCode}
                    onChange={(e) => handleChange("entityCode", e.target.value)}
                    className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${
                      errors.entityCode ? "border-red-500" : "border-gray-300"
                    }`}
                    placeholder="e.g., VEND-001"
                    disabled={isEdit}
                  />
                  {errors.entityCode && (
                    <p className="text-sm text-red-500 mt-1">{errors.entityCode}</p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Entity Type *
                  </label>
                  <select
                    value={formData.entityType}
                    onChange={(e) => handleChange("entityType", e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  >
                    {ENTITY_TYPES.map((type) => (
                      <option key={type.value} value={type.value}>
                        {type.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Entity Name *
                </label>
                <input
                  type="text"
                  value={formData.entityName}
                  onChange={(e) => handleChange("entityName", e.target.value)}
                  className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 ${
                    errors.entityName ? "border-red-500" : "border-gray-300"
                  }`}
                  placeholder="e.g., ABC Consulting Ltd"
                />
                {errors.entityName && (
                  <p className="text-sm text-red-500 mt-1">{errors.entityName}</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Category
                  </label>
                  <input
                    type="text"
                    value={formData.category || ""}
                    onChange={(e) => handleChange("category", e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                    placeholder="e.g., Professional Services"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Status
                  </label>
                  <select
                    value={formData.status}
                    onChange={(e) => handleChange("status", e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  >
                    {ENTITY_STATUSES.map((status) => (
                      <option key={status.value} value={status.value}>
                        {status.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {formData.entityType === "INTERCOMPANY" && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Related Company
                  </label>
                  <select
                    value={formData.relatedCompanyId || ""}
                    onChange={(e) => handleChange("relatedCompanyId", e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">Select related company...</option>
                    {companies.map((company) => (
                      <option key={company.id} value={company.id}>
                        {company.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Default GL Account
                </label>
                <select
                  value={formData.defaultAccountId || ""}
                  onChange={(e) => handleChange("defaultAccountId", e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Select default account...</option>
                  {accounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.accountCode} - {account.accountName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Notes
                </label>
                <textarea
                  value={formData.notes || ""}
                  onChange={(e) => handleChange("notes", e.target.value)}
                  rows={3}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  placeholder="Additional notes..."
                />
              </div>
            </div>
          )}

          {/* Contact & Address Tab */}
          {activeTab === "contact" && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    <User className="w-4 h-4 inline mr-1" />
                    Contact Name
                  </label>
                  <input
                    type="text"
                    value={formData.contactName || ""}
                    onChange={(e) => handleChange("contactName", e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    <Mail className="w-4 h-4 inline mr-1" />
                    Email
                  </label>
                  <input
                    type="email"
                    value={formData.email || ""}
                    onChange={(e) => handleChange("email", e.target.value)}
                    className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 ${
                      errors.email ? "border-red-500" : "border-gray-300"
                    }`}
                  />
                  {errors.email && (
                    <p className="text-sm text-red-500 mt-1">{errors.email}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    <Phone className="w-4 h-4 inline mr-1" />
                    Phone
                  </label>
                  <input
                    type="tel"
                    value={formData.phone || ""}
                    onChange={(e) => handleChange("phone", e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    <Globe className="w-4 h-4 inline mr-1" />
                    Website
                  </label>
                  <input
                    type="url"
                    value={formData.website || ""}
                    onChange={(e) => handleChange("website", e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                    placeholder="https://"
                  />
                </div>
              </div>

              <div className="border-t pt-4 mt-4">
                <h3 className="text-sm font-medium text-gray-700 mb-3 flex items-center gap-2">
                  <MapPin className="w-4 h-4" />
                  Address
                </h3>

                <div className="space-y-3">
                  <input
                    type="text"
                    value={formData.addressLine1 || ""}
                    onChange={(e) => handleChange("addressLine1", e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                    placeholder="Address Line 1"
                  />
                  <input
                    type="text"
                    value={formData.addressLine2 || ""}
                    onChange={(e) => handleChange("addressLine2", e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                    placeholder="Address Line 2"
                  />

                  <div className="grid grid-cols-3 gap-3">
                    <input
                      type="text"
                      value={formData.city || ""}
                      onChange={(e) => handleChange("city", e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                      placeholder="City"
                    />
                    <input
                      type="text"
                      value={formData.state || ""}
                      onChange={(e) => handleChange("state", e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                      placeholder="State/Province"
                    />
                    <input
                      type="text"
                      value={formData.postalCode || ""}
                      onChange={(e) => handleChange("postalCode", e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                      placeholder="Postal Code"
                    />
                  </div>

                  <input
                    type="text"
                    value={formData.country || ""}
                    onChange={(e) => handleChange("country", e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                    placeholder="Country"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Financial Tab */}
          {activeTab === "financial" && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Tax ID / VAT Number
                  </label>
                  <input
                    type="text"
                    value={formData.taxId || ""}
                    onChange={(e) => handleChange("taxId", e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Currency
                  </label>
                  <input
                    type="text"
                    value={formData.currency || ""}
                    onChange={(e) => handleChange("currency", e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                    placeholder="e.g., USD"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Payment Terms
                  </label>
                  <select
                    value={formData.paymentTerms || ""}
                    onChange={(e) => handleChange("paymentTerms", e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">Select...</option>
                    {PAYMENT_TERMS.map((term) => (
                      <option key={term} value={term}>
                        {term}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    <CreditCard className="w-4 h-4 inline mr-1" />
                    Credit Limit
                  </label>
                  <input
                    type="text"
                    value={formData.creditLimit || ""}
                    onChange={(e) => handleChange("creditLimit", e.target.value)}
                    className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 ${
                      errors.creditLimit ? "border-red-500" : "border-gray-300"
                    }`}
                    placeholder="0.00"
                  />
                  {errors.creditLimit && (
                    <p className="text-sm text-red-500 mt-1">{errors.creditLimit}</p>
                  )}
                </div>
              </div>

              <div className="border-t pt-4 mt-4">
                <h3 className="text-sm font-medium text-gray-700 mb-3">
                  Banking Information
                </h3>

                <div className="space-y-3">
                  <input
                    type="text"
                    value={formData.bankName || ""}
                    onChange={(e) => handleChange("bankName", e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                    placeholder="Bank Name"
                  />

                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={formData.bankAccountNumber || ""}
                      onChange={(e) => handleChange("bankAccountNumber", e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                      placeholder="Account Number"
                    />
                    <input
                      type="text"
                      value={formData.bankRoutingNumber || ""}
                      onChange={(e) => handleChange("bankRoutingNumber", e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                      placeholder="Routing Number"
                    />
                  </div>

                  <input
                    type="text"
                    value={formData.bankSwiftCode || ""}
                    onChange={(e) => handleChange("bankSwiftCode", e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                    placeholder="SWIFT/BIC Code"
                  />
                </div>
              </div>
            </div>
          )}
        </form>

        {/* Footer */}
        <div className="flex justify-end gap-3 p-4 border-t bg-gray-50">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50"
            disabled={isSubmitting}
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            disabled={isSubmitting}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 flex items-center gap-2"
          >
            {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
            {isEdit ? "Save Changes" : "Create Entity"}
          </button>
        </div>
      </div>
    </div>
  );
};

// Delete confirmation modal
interface DeleteConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
  entityName: string;
  hasTransactions: boolean;
  isDeleting?: boolean;
}

export const DeleteConfirmModal: React.FC<DeleteConfirmModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  entityName,
  hasTransactions,
  isDeleting = false,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-2">
          {hasTransactions ? "Deactivate Entity" : "Delete Entity"}
        </h3>
        <p className="text-gray-600 mb-4">
          {hasTransactions
            ? `"${entityName}" has associated transactions and cannot be permanently deleted. It will be deactivated instead.`
            : `Are you sure you want to delete "${entityName}"? This action cannot be undone.`}
        </p>
        <div className="flex justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50"
            disabled={isDeleting}
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={isDeleting}
            className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 flex items-center gap-2"
          >
            {isDeleting && <Loader2 className="w-4 h-4 animate-spin" />}
            {hasTransactions ? "Deactivate" : "Delete"}
          </button>
        </div>
      </div>
    </div>
  );
};
