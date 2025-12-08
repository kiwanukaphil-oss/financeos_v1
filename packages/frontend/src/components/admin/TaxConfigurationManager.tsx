// components/admin/TaxConfigurationManager.tsx
/**
 * Tax Configuration Management - Standalone Module
 * Complete tax configuration management without external UI library dependencies
 */

import React, { useState, useEffect } from 'react';
import { PlusCircle, Edit, Trash2, Eye, Filter } from 'lucide-react';

interface TaxBracket {
  min: number;
  max: number | null;
  rate: number;
  baseAmount: number;
  threshold: number;
}

interface TaxConfiguration {
  id: string;
  jurisdiction: string;
  taxType: string;
  configName: string;
  description: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  isActive: boolean;
  isDefault: boolean;
  calculationMethod: string;
  currency: string;
  regulatoryReference: string | null;
  taxBrackets: TaxBracket[];
  createdAt?: string;
  updatedAt?: string;
  createdBy?: string | null;
  updatedBy?: string | null;
}

type View = 'list' | 'detail' | 'create' | 'edit';

interface FormData {
  jurisdiction: string;
  taxType: string;
  configName: string;
  description: string;
  effectiveFrom: string;
  effectiveTo: string;
  currency: string;
  calculationMethod: string;
  regulatoryReference: string;
  isDefault: boolean;
}

interface Jurisdiction {
  id: string;
  code: string;
  name: string;
  flagEmoji?: string;
  isActive: boolean;
}

import { getAuthHeaders } from '../../services/api';

export default function TaxConfigurationManager() {
  const [view, setView] = useState<View>('list');
  const [selectedConfig, setSelectedConfig] = useState<TaxConfiguration | null>(null);
  const [configs, setConfigs] = useState<TaxConfiguration[]>([]);
  const [jurisdictions, setJurisdictions] = useState<Jurisdiction[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState({ jurisdiction: 'all', taxType: 'all' });

  // Form state
  const [formData, setFormData] = useState<FormData>({
    jurisdiction: '',
    taxType: 'income_tax',
    configName: '',
    description: '',
    effectiveFrom: new Date().toISOString().split('T')[0],
    effectiveTo: '',
    currency: 'UGX',
    calculationMethod: 'progressive',
    regulatoryReference: '',
    isDefault: false,
  });

  const [brackets, setBrackets] = useState<TaxBracket[]>([
    { min: 0, max: 235000, rate: 0, baseAmount: 0, threshold: 0 },
  ]);

  useEffect(() => {
    fetchJurisdictions();
  }, []);

  useEffect(() => {
    if (view === 'list') {
      fetchConfigs();
    }
  }, [view, filter]);

  const fetchJurisdictions = async () => {
    try {
      const response = await fetch('/api/admin/jurisdictions/active', {
        headers: getAuthHeaders()
      });
      const data = await response.json();

      if (data.success) {
        setJurisdictions(data.jurisdictions || []);
      }
    } catch (error) {
      console.error('Error fetching jurisdictions:', error);
    }
  };

  const fetchConfigs = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filter.jurisdiction !== 'all') params.append('jurisdiction', filter.jurisdiction);
      if (filter.taxType !== 'all') params.append('taxType', filter.taxType);
      // Only fetch active configurations by default
      params.append('isActive', 'true');

      const response = await fetch(`/api/admin/tax-configurations?${params}`, {
        headers: getAuthHeaders()
      });
      const data = await response.json();

      if (data.success) {
        setConfigs(data.data);
      }
    } catch (error) {
      console.error('Error fetching tax configurations:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleView = (config: TaxConfiguration) => {
    setSelectedConfig(config);
    setView('detail');
  };

  const handleBack = () => {
    setSelectedConfig(null);
    setView('list');
  };

  const handleDelete = async (id: string, configName: string) => {
    if (!confirm(`Are you sure you want to deactivate "${configName}"?`)) return;

    try {
      const response = await fetch(`/api/admin/tax-configurations/${id}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });

      if (response.ok) {
        alert('Configuration deactivated successfully');
        fetchConfigs();
        if (view === 'detail') {
          handleBack();
        }
      }
    } catch (error) {
      console.error('Error deleting configuration:', error);
      alert('Failed to deactivate configuration');
    }
  };

  const handleCreate = () => {
    // Reset form
    setFormData({
      jurisdiction: '',
      taxType: 'income_tax',
      configName: '',
      description: '',
      effectiveFrom: new Date().toISOString().split('T')[0],
      effectiveTo: '',
      currency: 'UGX',
      calculationMethod: 'progressive',
      regulatoryReference: '',
      isDefault: false,
    });
    setBrackets([{ min: 0, max: 235000, rate: 0, baseAmount: 0, threshold: 0 }]);
    setView('create');
  };

  const handleInputChange = (field: keyof FormData, value: string | boolean) => {
    setFormData({ ...formData, [field]: value });
  };

  const addBracket = () => {
    const lastBracket = brackets[brackets.length - 1];
    const newMin = lastBracket.max ? lastBracket.max + 1 : 0;
    setBrackets([
      ...brackets,
      { min: newMin, max: null, rate: 0, baseAmount: 0, threshold: newMin },
    ]);
  };

  const removeBracket = (index: number) => {
    if (brackets.length === 1) {
      alert('You must have at least one tax bracket');
      return;
    }
    setBrackets(brackets.filter((_, i) => i !== index));
  };

  const updateBracket = (index: number, field: keyof TaxBracket, value: number | null) => {
    const newBrackets = [...brackets];
    newBrackets[index] = { ...newBrackets[index], [field]: value };
    setBrackets(newBrackets);
  };

  const validateForm = (): boolean => {
    if (!formData.jurisdiction) {
      alert('Please select a jurisdiction');
      return false;
    }
    if (!formData.configName.trim()) {
      alert('Please enter a configuration name');
      return false;
    }
    if (!formData.effectiveFrom) {
      alert('Please select an effective from date');
      return false;
    }
    if (brackets.length === 0) {
      alert('Please add at least one tax bracket');
      return false;
    }
    for (let i = 0; i < brackets.length; i++) {
      const bracket = brackets[i];
      if (bracket.rate < 0 || bracket.rate > 1) {
        alert(`Bracket ${i + 1}: Tax rate must be between 0 and 1 (0% to 100%)`);
        return false;
      }
      if (bracket.max !== null && bracket.min >= bracket.max) {
        alert(`Bracket ${i + 1}: Min amount must be less than max amount`);
        return false;
      }
    }
    return true;
  };

  const handleSubmit = async () => {
    if (!validateForm()) return;

    setSaving(true);
    try {
      const payload = {
        ...formData,
        taxBrackets: brackets,
        effectiveFrom: new Date(formData.effectiveFrom).toISOString(),
        effectiveTo: formData.effectiveTo ? new Date(formData.effectiveTo).toISOString() : null,
      };

      const response = await fetch('/api/admin/tax-configurations', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(payload),
      });

      const result = await response.json();

      if (result.success) {
        alert('Configuration created successfully!');
        setView('list');
        fetchConfigs();
      } else {
        alert(result.error || 'Failed to create configuration');
      }
    } catch (error) {
      console.error('Error creating configuration:', error);
      alert('Failed to create configuration');
    } finally {
      setSaving(false);
    }
  };

  // Detail View
  if (view === 'detail' && selectedConfig) {
    return (
      <div className="p-6">
        {/* Header */}
        <div className="mb-6">
          <button
            onClick={handleBack}
            className="mb-4 flex items-center text-blue-600 hover:text-blue-700"
          >
            <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            Back to List
          </button>
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center gap-3">
                <h1 className="text-3xl font-bold text-gray-900">{selectedConfig.configName}</h1>
                {selectedConfig.isDefault && (
                  <span className="px-3 py-1 bg-blue-100 text-blue-800 text-sm font-semibold rounded">
                    Default
                  </span>
                )}
                {!selectedConfig.isActive && (
                  <span className="px-3 py-1 bg-red-100 text-red-800 text-sm font-semibold rounded">
                    Inactive
                  </span>
                )}
              </div>
              <p className="text-gray-600 mt-2">{selectedConfig.description || 'No description'}</p>
            </div>
            <button
              onClick={() => handleDelete(selectedConfig.id, selectedConfig.configName)}
              className="px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700 flex items-center"
            >
              <Trash2 className="w-4 h-4 mr-2" />
              Deactivate
            </button>
          </div>
        </div>

        {/* Overview Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          <div className="bg-white p-6 rounded-lg shadow">
            <p className="text-sm text-gray-500 mb-1">Jurisdiction</p>
            <p className="text-2xl font-bold text-gray-900">{selectedConfig.jurisdiction}</p>
          </div>
          <div className="bg-white p-6 rounded-lg shadow">
            <p className="text-sm text-gray-500 mb-1">Tax Type</p>
            <p className="text-2xl font-bold text-gray-900 capitalize">
              {selectedConfig.taxType.replace('_', ' ')}
            </p>
          </div>
          <div className="bg-white p-6 rounded-lg shadow">
            <p className="text-sm text-gray-500 mb-1">Status</p>
            <p className="text-2xl font-bold text-gray-900">
              {selectedConfig.isActive ? 'Active' : 'Inactive'}
            </p>
          </div>
        </div>

        {/* Configuration Details */}
        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <h2 className="text-xl font-semibold mb-4">Configuration Details</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <p className="text-sm text-gray-500 mb-1">Currency</p>
              <p className="font-semibold">{selectedConfig.currency}</p>
            </div>
            <div>
              <p className="text-sm text-gray-500 mb-1">Calculation Method</p>
              <p className="font-semibold capitalize">{selectedConfig.calculationMethod}</p>
            </div>
            <div>
              <p className="text-sm text-gray-500 mb-1">Effective From</p>
              <p className="font-semibold">
                {new Date(selectedConfig.effectiveFrom).toLocaleDateString()}
              </p>
            </div>
            <div>
              <p className="text-sm text-gray-500 mb-1">Effective To</p>
              <p className="font-semibold">
                {selectedConfig.effectiveTo
                  ? new Date(selectedConfig.effectiveTo).toLocaleDateString()
                  : 'Currently Active'}
              </p>
            </div>
            {selectedConfig.regulatoryReference && (
              <div className="md:col-span-2">
                <p className="text-sm text-gray-500 mb-1">Regulatory Reference</p>
                <p className="font-semibold">{selectedConfig.regulatoryReference}</p>
              </div>
            )}
          </div>
        </div>

        {/* Tax Brackets */}
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-xl font-semibold mb-4">
            Tax Brackets ({selectedConfig.taxBrackets?.length || 0})
          </h2>
          <div className="space-y-4">
            {selectedConfig.taxBrackets?.map((bracket, index) => (
              <div key={index} className="border-2 border-gray-200 rounded-lg p-4">
                <div className="flex justify-between items-start mb-3">
                  <h4 className="font-semibold text-lg">Bracket {index + 1}</h4>
                  <span className="px-3 py-1 bg-blue-100 text-blue-800 text-sm font-semibold rounded">
                    {(bracket.rate * 100).toFixed(1)}% Tax Rate
                  </span>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-3">
                  <div>
                    <p className="text-xs text-gray-500 mb-1">Min Amount</p>
                    <p className="font-semibold">
                      {selectedConfig.currency} {bracket.min.toLocaleString()}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500 mb-1">Max Amount</p>
                    <p className="font-semibold">
                      {bracket.max !== null
                        ? `${selectedConfig.currency} ${bracket.max.toLocaleString()}`
                        : '∞ (No Limit)'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500 mb-1">Tax Rate</p>
                    <p className="font-semibold">{(bracket.rate * 100).toFixed(2)}%</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500 mb-1">Base Amount</p>
                    <p className="font-semibold">
                      {selectedConfig.currency} {bracket.baseAmount.toLocaleString()}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500 mb-1">Threshold</p>
                    <p className="font-semibold">
                      {selectedConfig.currency} {bracket.threshold.toLocaleString()}
                    </p>
                  </div>
                </div>

                <div className="p-3 bg-blue-50 rounded border border-blue-200">
                  <p className="text-sm">
                    <strong>Formula:</strong> If income is between{' '}
                    {selectedConfig.currency} {bracket.min.toLocaleString()} and{' '}
                    {bracket.max !== null
                      ? `${selectedConfig.currency} ${bracket.max.toLocaleString()}`
                      : '∞'}
                    , tax = {selectedConfig.currency} {bracket.baseAmount.toLocaleString()} +{' '}
                    {(bracket.rate * 100).toFixed(1)}% × (income - {selectedConfig.currency}{' '}
                    {bracket.threshold.toLocaleString()})
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Create/Edit Form View
  if (view === 'create' || view === 'edit') {
    return (
      <div className="p-6 max-w-6xl mx-auto">
        <button
          onClick={handleBack}
          className="mb-4 flex items-center text-blue-600 hover:text-blue-700"
        >
          <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          Back to List
        </button>

        <h1 className="text-3xl font-bold text-gray-900 mb-8">
          {view === 'create' ? 'Create New Tax Configuration' : 'Edit Tax Configuration'}
        </h1>

        {/* Basic Information */}
        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <h2 className="text-xl font-semibold mb-4">Basic Information</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Jurisdiction *
              </label>
              <select
                value={formData.jurisdiction}
                onChange={(e) => handleInputChange('jurisdiction', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
                required
              >
                <option value="">Select jurisdiction</option>
                {jurisdictions.map((jurisdiction) => (
                  <option key={jurisdiction.id} value={jurisdiction.code}>
                    {jurisdiction.flagEmoji ? `${jurisdiction.flagEmoji} ` : ''}{jurisdiction.name} ({jurisdiction.code})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Tax Type *</label>
              <select
                value={formData.taxType}
                onChange={(e) => handleInputChange('taxType', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="income_tax">Income Tax (PAYE)</option>
                <option value="social_security">Social Security</option>
                <option value="withholding_tax">Withholding Tax</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Configuration Name *
              </label>
              <input
                type="text"
                value={formData.configName}
                onChange={(e) => handleInputChange('configName', e.target.value)}
                placeholder="e.g., Uganda PAYE (2025)"
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
                required
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-2">Description</label>
              <textarea
                value={formData.description}
                onChange={(e) => handleInputChange('description', e.target.value)}
                placeholder="Describe this tax configuration..."
                rows={3}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Effective From *
              </label>
              <input
                type="date"
                value={formData.effectiveFrom}
                onChange={(e) => handleInputChange('effectiveFrom', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Effective To
              </label>
              <input
                type="date"
                value={formData.effectiveTo}
                onChange={(e) => handleInputChange('effectiveTo', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
              />
              <p className="text-xs text-gray-500 mt-1">Leave empty for current configuration</p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Currency *</label>
              <select
                value={formData.currency}
                onChange={(e) => handleInputChange('currency', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="UGX">UGX (Uganda Shilling)</option>
                <option value="KES">KES (Kenyan Shilling)</option>
                <option value="RWF">RWF (Rwandan Franc)</option>
                <option value="TZS">TZS (Tanzanian Shilling)</option>
                <option value="NGN">NGN (Nigerian Naira)</option>
                <option value="GHS">GHS (Ghanaian Cedi)</option>
                <option value="USD">USD</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Calculation Method *
              </label>
              <select
                value={formData.calculationMethod}
                onChange={(e) => handleInputChange('calculationMethod', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="progressive">Progressive</option>
                <option value="flat">Flat Rate</option>
                <option value="tiered">Tiered</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Regulatory Reference
              </label>
              <input
                type="text"
                value={formData.regulatoryReference}
                onChange={(e) => handleInputChange('regulatoryReference', e.target.value)}
                placeholder="e.g., URA Notice 2024/01"
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
              />
            </div>

            <div className="md:col-span-2">
              <label className="flex items-center">
                <input
                  type="checkbox"
                  checked={formData.isDefault}
                  onChange={(e) => handleInputChange('isDefault', e.target.checked)}
                  className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                />
                <span className="ml-2 text-sm text-gray-700">
                  Set as default configuration for this jurisdiction
                </span>
              </label>
            </div>
          </div>
        </div>

        {/* Tax Brackets */}
        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-xl font-semibold">Tax Brackets</h2>
            <button
              onClick={addBracket}
              className="px-3 py-2 bg-green-600 text-white rounded hover:bg-green-700 flex items-center text-sm"
            >
              <PlusCircle className="w-4 h-4 mr-1" />
              Add Bracket
            </button>
          </div>
          <p className="text-sm text-gray-600 mb-4">
            Define progressive tax brackets. Rates should be in decimal format (e.g., 0.1 for 10%)
          </p>

          <div className="space-y-4">
            {brackets.map((bracket, index) => (
              <div key={index} className="border-2 border-gray-200 rounded-lg p-4">
                <div className="flex justify-between items-start mb-3">
                  <h4 className="font-semibold">Bracket {index + 1}</h4>
                  {brackets.length > 1 && (
                    <button
                      onClick={() => removeBracket(index)}
                      className="text-red-600 hover:text-red-700 flex items-center text-sm"
                    >
                      <Trash2 className="w-4 h-4 mr-1" />
                      Remove
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
                  <div>
                    <label className="block text-xs text-gray-600 mb-1">Min Amount</label>
                    <input
                      type="number"
                      value={bracket.min}
                      onChange={(e) => updateBracket(index, 'min', parseFloat(e.target.value) || 0)}
                      className="w-full px-2 py-1 text-sm border border-gray-300 rounded"
                      min="0"
                      step="1"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-600 mb-1">
                      Max Amount (blank = ∞)
                    </label>
                    <input
                      type="number"
                      value={bracket.max ?? ''}
                      onChange={(e) =>
                        updateBracket(index, 'max', e.target.value ? parseFloat(e.target.value) : null)
                      }
                      placeholder="∞"
                      className="w-full px-2 py-1 text-sm border border-gray-300 rounded"
                      min="0"
                      step="1"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-600 mb-1">Rate (0-1)</label>
                    <input
                      type="number"
                      value={bracket.rate}
                      onChange={(e) => updateBracket(index, 'rate', parseFloat(e.target.value) || 0)}
                      className="w-full px-2 py-1 text-sm border border-gray-300 rounded"
                      min="0"
                      max="1"
                      step="0.01"
                    />
                    <p className="text-xs text-gray-500 mt-1">{(bracket.rate * 100).toFixed(1)}%</p>
                  </div>
                  <div>
                    <label className="block text-xs text-gray-600 mb-1">Base Amount</label>
                    <input
                      type="number"
                      value={bracket.baseAmount}
                      onChange={(e) => updateBracket(index, 'baseAmount', parseFloat(e.target.value) || 0)}
                      className="w-full px-2 py-1 text-sm border border-gray-300 rounded"
                      min="0"
                      step="1"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-600 mb-1">Threshold</label>
                    <input
                      type="number"
                      value={bracket.threshold}
                      onChange={(e) => updateBracket(index, 'threshold', parseFloat(e.target.value) || 0)}
                      className="w-full px-2 py-1 text-sm border border-gray-300 rounded"
                      min="0"
                      step="1"
                    />
                  </div>
                </div>

                <div className="mt-3 p-3 bg-gray-50 rounded text-xs">
                  <strong>Formula:</strong> Tax = {formData.currency} {bracket.baseAmount.toLocaleString()} +{' '}
                  {(bracket.rate * 100).toFixed(1)}% × (income - {formData.currency}{' '}
                  {bracket.threshold.toLocaleString()})
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex justify-end gap-4">
          <button
            onClick={handleBack}
            className="px-6 py-2 border border-gray-300 rounded hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            disabled={saving}
            className="px-6 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:bg-gray-400 flex items-center"
          >
            {saving ? (
              <>
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                Saving...
              </>
            ) : (
              <>
                <PlusCircle className="w-4 h-4 mr-2" />
                {view === 'create' ? 'Create Configuration' : 'Update Configuration'}
              </>
            )}
          </button>
        </div>
      </div>
    );
  }

  // List View
  return (
    <div className="p-6">
      {/* Header */}
      <div className="flex justify-between items-center mb-8">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Tax Configurations</h1>
          <p className="text-gray-600 mt-2">
            Manage PAYE, NSSF, and WHT configurations for different jurisdictions
          </p>
        </div>
        <button
          onClick={handleCreate}
          className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 flex items-center"
        >
          <PlusCircle className="w-4 h-4 mr-2" />
          New Configuration
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg shadow p-6 mb-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Jurisdiction</label>
            <select
              value={filter.jurisdiction}
              onChange={(e) => setFilter({ ...filter, jurisdiction: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="all">All Jurisdictions</option>
              {jurisdictions.map((jurisdiction) => (
                <option key={jurisdiction.id} value={jurisdiction.code}>
                  {jurisdiction.flagEmoji ? `${jurisdiction.flagEmoji} ` : ''}{jurisdiction.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Tax Type</label>
            <select
              value={filter.taxType}
              onChange={(e) => setFilter({ ...filter, taxType: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="all">All Types</option>
              <option value="income_tax">Income Tax (PAYE)</option>
              <option value="social_security">Social Security</option>
              <option value="withholding_tax">Withholding Tax</option>
            </select>
          </div>
          <div className="flex items-end">
            <button
              onClick={fetchConfigs}
              className="w-full px-4 py-2 bg-gray-100 text-gray-700 rounded hover:bg-gray-200 flex items-center justify-center"
            >
              <Filter className="w-4 h-4 mr-2" />
              Apply Filters
            </button>
          </div>
        </div>
      </div>

      {/* Configurations List */}
      {loading ? (
        <div className="text-center py-12">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
          <p className="text-gray-500 mt-4">Loading configurations...</p>
        </div>
      ) : configs.length === 0 ? (
        <div className="bg-white rounded-lg shadow p-12 text-center">
          <p className="text-gray-500 mb-4">No configurations found</p>
          <p className="text-sm text-gray-400">
            Try adjusting filters or run the seed script to populate initial data
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {configs.map((config) => (
            <div key={config.id} className="bg-white rounded-lg shadow hover:shadow-lg transition-shadow">
              <div className="p-6">
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <h3 className="text-xl font-semibold text-gray-900">{config.configName}</h3>
                      {config.isDefault && (
                        <span className="px-2 py-1 bg-blue-100 text-blue-800 text-xs font-semibold rounded">
                          Default
                        </span>
                      )}
                      {!config.isActive && (
                        <span className="px-2 py-1 bg-red-100 text-red-800 text-xs font-semibold rounded">
                          Inactive
                        </span>
                      )}
                    </div>
                    <p className="text-gray-600 text-sm">
                      {config.description || 'No description provided'}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleView(config)}
                      className="px-3 py-1 bg-blue-600 text-white rounded hover:bg-blue-700 flex items-center text-sm"
                    >
                      <Eye className="w-3 h-3 mr-1" />
                      View
                    </button>
                    <button
                      onClick={() => handleDelete(config.id, config.configName)}
                      className="px-3 py-1 bg-red-600 text-white rounded hover:bg-red-700 flex items-center text-sm"
                    >
                      <Trash2 className="w-3 h-3 mr-1" />
                      Delete
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                  <div>
                    <p className="text-gray-500">Jurisdiction</p>
                    <p className="font-semibold">{config.jurisdiction}</p>
                  </div>
                  <div>
                    <p className="text-gray-500">Type</p>
                    <p className="font-semibold capitalize">{config.taxType.replace('_', ' ')}</p>
                  </div>
                  <div>
                    <p className="text-gray-500">Currency</p>
                    <p className="font-semibold">{config.currency}</p>
                  </div>
                  <div>
                    <p className="text-gray-500">Method</p>
                    <p className="font-semibold capitalize">{config.calculationMethod}</p>
                  </div>
                  <div>
                    <p className="text-gray-500">Effective From</p>
                    <p className="font-semibold">
                      {new Date(config.effectiveFrom).toLocaleDateString()}
                    </p>
                  </div>
                  <div>
                    <p className="text-gray-500">Effective To</p>
                    <p className="font-semibold">
                      {config.effectiveTo
                        ? new Date(config.effectiveTo).toLocaleDateString()
                        : 'Active'}
                    </p>
                  </div>
                  <div>
                    <p className="text-gray-500">Tax Brackets</p>
                    <p className="font-semibold">{config.taxBrackets?.length || 0} brackets</p>
                  </div>
                  <div>
                    <p className="text-gray-500">Status</p>
                    <span
                      className={`inline-block px-2 py-1 text-xs font-semibold rounded ${
                        config.isActive
                          ? 'bg-green-100 text-green-800'
                          : 'bg-gray-100 text-gray-800'
                      }`}
                    >
                      {config.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
