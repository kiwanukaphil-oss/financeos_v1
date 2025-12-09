// FILE: packages/frontend/src/components/financial-statements/components/CreateTemplateModal.tsx
// Modal for creating new financial statement templates

import React, { useState, useEffect } from 'react';
import { X, FileSpreadsheet, Building2, Users, Loader2 } from 'lucide-react';
import { API_URL, getAuthHeaders } from '../../../services/api';

import {
  FSTemplateType,
  FSTemplateScope,
  FSTemplateCreateInput,
  TEMPLATE_TYPE_LABELS,
} from '../types/fsTypes';

interface CreateTemplateModalProps {
  onClose: () => void;
  onCreate: (data: FSTemplateCreateInput) => Promise<void>;
}

interface Company {
  id: string;
  name: string;
  code: string;
}

interface ConsolidationGroup {
  id: string;
  groupName: string;
  groupCode: string;
}

export const CreateTemplateModal: React.FC<CreateTemplateModalProps> = ({
  onClose,
  onCreate,
}) => {
  const [formData, setFormData] = useState<FSTemplateCreateInput>({
    name: '',
    description: '',
    templateType: 'SOFP',
    scope: 'COMPANY',
    reportingStandard: 'IFRS',
  });

  const [companies, setCompanies] = useState<Company[]>([]);
  const [groups, setGroups] = useState<ConsolidationGroup[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Fetch companies and groups on mount
  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        // Fetch companies
        const companiesRes = await fetch(`${API_URL}/api/companies`, {
          headers: getAuthHeaders(),
        });
        const companiesData = await companiesRes.json();
        if (companiesData.success) {
          setCompanies(companiesData.companies || []);
        }

        // Fetch consolidation groups
        const groupsRes = await fetch(`${API_URL}/api/companies/consolidation-groups`, {
          headers: getAuthHeaders(),
        });
        const groupsData = await groupsRes.json();
        if (groupsData.success) {
          setGroups(groupsData.consolidationGroups || []);
        }
      } catch (err) {
        console.error('Error fetching data:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    // Validation
    if (!formData.name.trim()) {
      setError('Template name is required');
      return;
    }

    if (formData.scope === 'COMPANY' && !formData.companyId) {
      setError('Please select a company');
      return;
    }

    if (formData.scope === 'GROUP' && !formData.consolidationGroupId) {
      setError('Please select a consolidation group');
      return;
    }

    setSubmitting(true);
    try {
      await onCreate(formData);
    } catch (err) {
      setError('Failed to create template');
    } finally {
      setSubmitting(false);
    }
  };

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => {
      const updated = { ...prev, [name]: value };

      // Clear company/group selection when scope changes
      if (name === 'scope') {
        updated.companyId = undefined;
        updated.consolidationGroupId = undefined;
      }

      return updated;
    });
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl max-w-lg w-full mx-4 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
          <div className="flex items-center gap-3">
            <FileSpreadsheet className="w-6 h-6 text-blue-600" />
            <h2 className="text-lg font-semibold text-gray-900">Create New Template</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-gray-400 hover:text-gray-600 rounded"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
              {error}
            </div>
          )}

          {/* Template Name */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Template Name *
            </label>
            <input
              type="text"
              name="name"
              value={formData.name}
              onChange={handleChange}
              placeholder="e.g., IFRS Balance Sheet 2024"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>

          {/* Description */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Description
            </label>
            <textarea
              name="description"
              value={formData.description || ''}
              onChange={handleChange}
              rows={2}
              placeholder="Optional description..."
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>

          {/* Template Type */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Statement Type *
            </label>
            <select
              name="templateType"
              value={formData.templateType}
              onChange={handleChange}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            >
              {(Object.entries(TEMPLATE_TYPE_LABELS) as [FSTemplateType, string][]).map(
                ([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                )
              )}
            </select>
          </div>

          {/* Scope */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Template Scope *
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() =>
                  setFormData((prev) => ({
                    ...prev,
                    scope: 'COMPANY',
                    companyId: undefined,
                    consolidationGroupId: undefined,
                  }))
                }
                className={`p-3 border rounded-lg flex items-center gap-3 transition-colors ${
                  formData.scope === 'COMPANY'
                    ? 'border-blue-500 bg-blue-50'
                    : 'border-gray-300 hover:border-gray-400'
                }`}
              >
                <Building2
                  className={`w-5 h-5 ${
                    formData.scope === 'COMPANY' ? 'text-blue-600' : 'text-gray-400'
                  }`}
                />
                <div className="text-left">
                  <div
                    className={`font-medium ${
                      formData.scope === 'COMPANY' ? 'text-blue-900' : 'text-gray-700'
                    }`}
                  >
                    Company
                  </div>
                  <div className="text-xs text-gray-500">Single entity</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() =>
                  setFormData((prev) => ({
                    ...prev,
                    scope: 'GROUP',
                    companyId: undefined,
                    consolidationGroupId: undefined,
                  }))
                }
                className={`p-3 border rounded-lg flex items-center gap-3 transition-colors ${
                  formData.scope === 'GROUP'
                    ? 'border-blue-500 bg-blue-50'
                    : 'border-gray-300 hover:border-gray-400'
                }`}
              >
                <Users
                  className={`w-5 h-5 ${
                    formData.scope === 'GROUP' ? 'text-blue-600' : 'text-gray-400'
                  }`}
                />
                <div className="text-left">
                  <div
                    className={`font-medium ${
                      formData.scope === 'GROUP' ? 'text-blue-900' : 'text-gray-700'
                    }`}
                  >
                    Group
                  </div>
                  <div className="text-xs text-gray-500">Consolidated</div>
                </div>
              </button>
            </div>
          </div>

          {/* Company Selector */}
          {formData.scope === 'COMPANY' && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Select Company *
              </label>
              {loading ? (
                <div className="flex items-center gap-2 text-gray-500 py-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Loading companies...
                </div>
              ) : (
                <select
                  name="companyId"
                  value={formData.companyId || ''}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="">-- Select Company --</option>
                  {companies.map((company) => (
                    <option key={company.id} value={company.id}>
                      {company.name} ({company.code})
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          {/* Group Selector */}
          {formData.scope === 'GROUP' && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Select Consolidation Group *
              </label>
              {loading ? (
                <div className="flex items-center gap-2 text-gray-500 py-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Loading groups...
                </div>
              ) : (
                <select
                  name="consolidationGroupId"
                  value={formData.consolidationGroupId || ''}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="">-- Select Group --</option>
                  {groups.map((group) => (
                    <option key={group.id} value={group.id}>
                      {group.groupName} ({group.groupCode})
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          {/* Reporting Standard */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Reporting Standard
            </label>
            <select
              name="reportingStandard"
              value={formData.reportingStandard || 'IFRS'}
              onChange={handleChange}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="IFRS">IFRS</option>
              <option value="US_GAAP">US GAAP</option>
              <option value="LOCAL">Local GAAP</option>
              <option value="CUSTOM">Custom</option>
            </select>
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-3 pt-4 border-t border-gray-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 flex items-center gap-2"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              Create Template
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
