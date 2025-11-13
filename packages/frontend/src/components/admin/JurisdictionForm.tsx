// FILE: packages/frontend/src/components/admin/JurisdictionForm.tsx
// Form for creating/editing jurisdictions

import React, { useState, useEffect } from "react";
import { X, Save, AlertCircle } from "lucide-react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Textarea } from "../ui/textarea";
import { useToast } from "../ui/toast";

interface Jurisdiction {
  id: string;
  code: string;
  name: string;
  description?: string;
  region?: string;
  defaultCurrency: string;
  currencySymbol?: string;
  currencyName?: string;
  currencyDecimalPlaces: number;
  taxAuthorityName?: string;
  taxAuthorityWebsite?: string;
  taxAuthorityContact?: string;
  flagEmoji?: string;
  displayOrder: number;
  isActive: boolean;
  isDefault: boolean;
}

interface JurisdictionFormProps {
  jurisdiction: Jurisdiction | null;
  onClose: () => void;
  onSuccess: () => void;
}

const JurisdictionForm: React.FC<JurisdictionFormProps> = ({
  jurisdiction,
  onClose,
  onSuccess,
}) => {
  const { addToast } = useToast();
  const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3001";

  const [submitting, setSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    code: jurisdiction?.code || "",
    name: jurisdiction?.name || "",
    description: jurisdiction?.description || "",
    region: jurisdiction?.region || "",
    defaultCurrency: jurisdiction?.defaultCurrency || "USD",
    currencySymbol: jurisdiction?.currencySymbol || "",
    currencyName: jurisdiction?.currencyName || "",
    currencyDecimalPlaces: jurisdiction?.currencyDecimalPlaces || 2,
    taxAuthorityName: jurisdiction?.taxAuthorityName || "",
    taxAuthorityWebsite: jurisdiction?.taxAuthorityWebsite || "",
    taxAuthorityContact: jurisdiction?.taxAuthorityContact || "",
    flagEmoji: jurisdiction?.flagEmoji || "",
    displayOrder: jurisdiction?.displayOrder || 0,
    isActive: jurisdiction?.isActive ?? true,
    isDefault: jurisdiction?.isDefault || false,
  });

  const handleChange = (field: string, value: any) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const validateForm = (): string | null => {
    if (!formData.code.trim()) {
      return "Jurisdiction code is required";
    }
    if (!/^[A-Z]{2}$/.test(formData.code.toUpperCase())) {
      return "Jurisdiction code must be a 2-letter ISO code (e.g., UG, KE, RW)";
    }
    if (!formData.name.trim()) {
      return "Jurisdiction name is required";
    }
    if (!formData.defaultCurrency.trim()) {
      return "Default currency is required";
    }
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const validationError = validateForm();
    if (validationError) {
      addToast({
        type: "warning",
        title: "Validation Error",
        description: validationError,
      });
      return;
    }

    setSubmitting(true);
    try {
      const url = jurisdiction
        ? `${API_URL}/api/admin/jurisdictions/${jurisdiction.id}`
        : `${API_URL}/api/admin/jurisdictions`;

      const method = jurisdiction ? "PUT" : "POST";

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...formData,
          code: formData.code.toUpperCase(),
        }),
      });

      const data = await response.json();

      if (data.success) {
        addToast({
          type: "success",
          title: jurisdiction ? "Jurisdiction Updated" : "Jurisdiction Created",
          description: data.message || "Jurisdiction saved successfully",
        });
        onSuccess();
      } else {
        addToast({
          type: "error",
          title: "Save Failed",
          description: data.error || "Failed to save jurisdiction",
        });
      }
    } catch (error) {
      addToast({
        type: "error",
        title: "Save Failed",
        description: error instanceof Error ? error.message : "An unexpected error occurred",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4 overflow-y-auto">
      <div className="bg-white rounded-lg shadow-xl max-w-3xl w-full my-8">
        <form onSubmit={handleSubmit}>
          {/* Header */}
          <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
            <h3 className="text-lg font-semibold text-gray-900">
              {jurisdiction ? "Edit Jurisdiction" : "New Jurisdiction"}
            </h3>
            <button
              type="button"
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600"
              disabled={submitting}
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Form Content */}
          <div className="px-6 py-4 max-h-[calc(100vh-300px)] overflow-y-auto">
            <div className="space-y-6">
              {/* Basic Information */}
              <div>
                <h4 className="text-sm font-semibold text-gray-700 mb-3">Basic Information</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="code">
                      Jurisdiction Code * <span className="text-xs text-gray-500">(2-letter ISO code)</span>
                    </Label>
                    <Input
                      id="code"
                      value={formData.code}
                      onChange={(e) => handleChange("code", e.target.value.toUpperCase())}
                      placeholder="UG, KE, RW, TZ"
                      maxLength={2}
                      disabled={!!jurisdiction}
                      className="mt-1 uppercase"
                      required
                    />
                  </div>

                  <div>
                    <Label htmlFor="name">Jurisdiction Name *</Label>
                    <Input
                      id="name"
                      value={formData.name}
                      onChange={(e) => handleChange("name", e.target.value)}
                      placeholder="Uganda, Kenya, Rwanda"
                      className="mt-1"
                      required
                    />
                  </div>

                  <div className="md:col-span-2">
                    <Label htmlFor="description">Description</Label>
                    <Textarea
                      id="description"
                      value={formData.description}
                      onChange={(e) => handleChange("description", e.target.value)}
                      placeholder="Brief description of this jurisdiction"
                      className="mt-1"
                      rows={2}
                    />
                  </div>

                  <div>
                    <Label htmlFor="region">Region</Label>
                    <Input
                      id="region"
                      value={formData.region}
                      onChange={(e) => handleChange("region", e.target.value)}
                      placeholder="East Africa, West Africa"
                      className="mt-1"
                    />
                  </div>

                  <div>
                    <Label htmlFor="flagEmoji">Flag Emoji</Label>
                    <Input
                      id="flagEmoji"
                      value={formData.flagEmoji}
                      onChange={(e) => handleChange("flagEmoji", e.target.value)}
                      placeholder="🇺🇬 🇰🇪 🇷🇼 🇹🇿"
                      className="mt-1"
                    />
                  </div>
                </div>
              </div>

              {/* Currency Settings */}
              <div>
                <h4 className="text-sm font-semibold text-gray-700 mb-3">Currency Settings</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="defaultCurrency">
                      Default Currency * <span className="text-xs text-gray-500">(ISO code)</span>
                    </Label>
                    <Input
                      id="defaultCurrency"
                      value={formData.defaultCurrency}
                      onChange={(e) => handleChange("defaultCurrency", e.target.value.toUpperCase())}
                      placeholder="USD, UGX, KES"
                      className="mt-1 uppercase"
                      required
                    />
                  </div>

                  <div>
                    <Label htmlFor="currencySymbol">Currency Symbol</Label>
                    <Input
                      id="currencySymbol"
                      value={formData.currencySymbol}
                      onChange={(e) => handleChange("currencySymbol", e.target.value)}
                      placeholder="UGX, KES, $"
                      className="mt-1"
                    />
                  </div>

                  <div>
                    <Label htmlFor="currencyName">Currency Name</Label>
                    <Input
                      id="currencyName"
                      value={formData.currencyName}
                      onChange={(e) => handleChange("currencyName", e.target.value)}
                      placeholder="Uganda Shilling, Kenyan Shilling"
                      className="mt-1"
                    />
                  </div>

                  <div>
                    <Label htmlFor="currencyDecimalPlaces">Decimal Places</Label>
                    <Input
                      id="currencyDecimalPlaces"
                      type="number"
                      value={formData.currencyDecimalPlaces}
                      onChange={(e) => handleChange("currencyDecimalPlaces", parseInt(e.target.value) || 0)}
                      min={0}
                      max={4}
                      className="mt-1"
                    />
                  </div>
                </div>
              </div>

              {/* Tax Authority Information */}
              <div>
                <h4 className="text-sm font-semibold text-gray-700 mb-3">Tax Authority Information</h4>
                <div className="grid grid-cols-1 gap-4">
                  <div>
                    <Label htmlFor="taxAuthorityName">Tax Authority Name</Label>
                    <Input
                      id="taxAuthorityName"
                      value={formData.taxAuthorityName}
                      onChange={(e) => handleChange("taxAuthorityName", e.target.value)}
                      placeholder="Uganda Revenue Authority (URA)"
                      className="mt-1"
                    />
                  </div>

                  <div>
                    <Label htmlFor="taxAuthorityWebsite">Tax Authority Website</Label>
                    <Input
                      id="taxAuthorityWebsite"
                      type="url"
                      value={formData.taxAuthorityWebsite}
                      onChange={(e) => handleChange("taxAuthorityWebsite", e.target.value)}
                      placeholder="https://www.ura.go.ug"
                      className="mt-1"
                    />
                  </div>

                  <div>
                    <Label htmlFor="taxAuthorityContact">Tax Authority Contact</Label>
                    <Input
                      id="taxAuthorityContact"
                      value={formData.taxAuthorityContact}
                      onChange={(e) => handleChange("taxAuthorityContact", e.target.value)}
                      placeholder="+256 417 123456"
                      className="mt-1"
                    />
                  </div>
                </div>
              </div>

              {/* Display & Status */}
              <div>
                <h4 className="text-sm font-semibold text-gray-700 mb-3">Display & Status</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="displayOrder">Display Order</Label>
                    <Input
                      id="displayOrder"
                      type="number"
                      value={formData.displayOrder}
                      onChange={(e) => handleChange("displayOrder", parseInt(e.target.value) || 0)}
                      className="mt-1"
                      min={0}
                    />
                    <p className="text-xs text-gray-500 mt-1">Lower numbers appear first</p>
                  </div>

                  <div className="space-y-3">
                    <div className="flex items-center">
                      <input
                        type="checkbox"
                        id="isActive"
                        checked={formData.isActive}
                        onChange={(e) => handleChange("isActive", e.target.checked)}
                        className="h-4 w-4 text-blue-600 rounded border-gray-300"
                      />
                      <Label htmlFor="isActive" className="ml-2 mb-0">
                        Active (visible in system)
                      </Label>
                    </div>

                    <div className="flex items-center">
                      <input
                        type="checkbox"
                        id="isDefault"
                        checked={formData.isDefault}
                        onChange={(e) => handleChange("isDefault", e.target.checked)}
                        className="h-4 w-4 text-blue-600 rounded border-gray-300"
                      />
                      <Label htmlFor="isDefault" className="ml-2 mb-0">
                        Default jurisdiction for new companies
                      </Label>
                    </div>
                  </div>
                </div>
              </div>

              {/* Info Box */}
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <div className="flex items-start gap-2">
                  <AlertCircle className="h-5 w-5 text-blue-600 flex-shrink-0 mt-0.5" />
                  <div className="text-sm text-blue-800">
                    <p className="font-medium mb-1">Important Notes:</p>
                    <ul className="list-disc list-inside space-y-1 text-xs">
                      <li>Jurisdiction code cannot be changed after creation</li>
                      <li>Use standard ISO 3166-1 alpha-2 codes (2 letters)</li>
                      <li>Setting as default will unset other default jurisdictions</li>
                      <li>Deactivated jurisdictions are hidden from new configurations</li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="px-6 py-4 border-t border-gray-200 flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? (
                <>
                  <div className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full mr-2"></div>
                  Saving...
                </>
              ) : (
                <>
                  <Save className="h-4 w-4 mr-2" />
                  {jurisdiction ? "Update" : "Create"} Jurisdiction
                </>
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default JurisdictionForm;
