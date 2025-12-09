// FILE: packages/frontend/src/components/financial-statements/components/AccountMapper.tsx
// Component for mapping accounts to line items

import React, { useState, useEffect } from 'react';
import {
  X,
  Link2,
  Search,
  Plus,
  Trash2,
  AlertCircle,
  CheckCircle,
  Loader2,
} from 'lucide-react';
import { FSLineItem, FSAccountMapping, FSTemplate } from '../types/fsTypes';
import { useFSTemplates } from '../hooks/useFSTemplates';
import { API_URL, getAuthHeaders } from '../../../services/api';

interface AccountMapperProps {
  template: FSTemplate;
  lineItem: FSLineItem;
  onClose: () => void;
}

interface Account {
  id: string;
  accountCode: string;
  accountName: string;
  accountType: string;
  normalBalance?: string;
  eliminateIntercompany?: boolean;
  isIntercompany?: boolean;
  parentOnlyAccount?: boolean;  // Accounts where only parent values are kept in consolidation
}

export const AccountMapper: React.FC<AccountMapperProps> = ({
  template,
  lineItem,
  onClose,
}) => {
  const { createAccountMapping, deleteAccountMapping, getUnmappedAccounts, fetchTemplate } =
    useFSTemplates();

  const [availableAccounts, setAvailableAccounts] = useState<Account[]>([]);
  const [unmappedAccounts, setUnmappedAccounts] = useState<Account[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showUnmappedOnly, setShowUnmappedOnly] = useState(true);
  const [hideEliminatedAccounts, setHideEliminatedAccounts] = useState(true);

  // Current mappings for this line item
  const [mappings, setMappings] = useState<FSAccountMapping[]>(lineItem.accountMappings || []);

  // Sync mappings when lineItem.accountMappings changes (e.g., after fetchTemplate)
  useEffect(() => {
    setMappings(lineItem.accountMappings || []);
  }, [lineItem.accountMappings]);

  // Fetch accounts on mount and when hideEliminatedAccounts changes
  useEffect(() => {
    const fetchAccounts = async () => {
      setLoading(true);
      try {
        // Fetch all accounts based on template scope
        let accountsUrl: string;
        if (template.scope === 'COMPANY' && template.companyId) {
          accountsUrl = `${API_URL}/api/companies/${template.companyId}/accounts`;
        } else if (template.scope === 'GROUP' && template.consolidationGroupId) {
          accountsUrl = `${API_URL}/api/companies/consolidation-groups/${template.consolidationGroupId}/chart-of-accounts`;
        } else {
          throw new Error('Invalid template scope configuration');
        }

        const response = await fetch(accountsUrl, {
          headers: getAuthHeaders(),
        });
        const data = await response.json();

        if (data.success) {
          setAvailableAccounts(data.accounts || data.coa || []);
        }

        // Fetch unmapped accounts - use backend filtering for GROUP scope
        const shouldExcludeEliminated = template.scope === 'GROUP' && hideEliminatedAccounts;
        const unmapped = await getUnmappedAccounts(template.id, { excludeEliminated: shouldExcludeEliminated });
        setUnmappedAccounts(unmapped);
      } catch (err) {
        console.error('Error fetching accounts:', err);
        setError('Failed to load accounts');
      } finally {
        setLoading(false);
      }
    };

    fetchAccounts();
  }, [template, getUnmappedAccounts, hideEliminatedAccounts]);

  // Filter accounts
  const filteredAccounts = (showUnmappedOnly ? unmappedAccounts : availableAccounts).filter(
    (account) => {
      // Search filter
      const matchesSearch =
        account.accountCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
        account.accountName.toLowerCase().includes(searchTerm.toLowerCase());

      // For GROUP scope, optionally filter out intercompany eliminated accounts
      // BUT keep parentOnlyAccount=true (e.g., share capital - parent values are kept)
      if (template.scope === 'GROUP' && hideEliminatedAccounts) {
        if ((account.eliminateIntercompany || account.isIntercompany) && !account.parentOnlyAccount) {
          return false;
        }
      }

      return matchesSearch;
    }
  );

  // Check if account is already mapped to this line item
  const isAccountMapped = (accountId: string) =>
    mappings.some(
      (m) => m.accountId === accountId || m.consolidatedAccountId === accountId
    );

  // Handle adding a mapping
  const handleAddMapping = async (account: Account) => {
    setSaving(true);
    setError(null);
    try {
      const mappingData =
        template.scope === 'COMPANY'
          ? { accountId: account.id }
          : { consolidatedAccountId: account.id };

      const success = await createAccountMapping(lineItem.id, mappingData);
      if (success) {
        // Update local mappings
        const newMapping: FSAccountMapping = {
          id: `temp-${Date.now()}`, // Will be replaced on refresh
          lineItemId: lineItem.id,
          aggregationWeight: 1,
          ...mappingData,
        };
        setMappings((prev) => [...prev, newMapping]);

        // Remove from unmapped list
        setUnmappedAccounts((prev) => prev.filter((a) => a.id !== account.id));

        // Refresh template to get actual mapping ID
        await fetchTemplate(template.id);
      }
    } catch (err) {
      setError('Failed to add mapping');
    } finally {
      setSaving(false);
    }
  };

  // Handle removing a mapping
  const handleRemoveMapping = async (mapping: FSAccountMapping) => {
    setSaving(true);
    setError(null);
    try {
      const success = await deleteAccountMapping(mapping.id);
      if (success) {
        setMappings((prev) => prev.filter((m) => m.id !== mapping.id));

        // Add back to unmapped list
        const accountId = mapping.accountId || mapping.consolidatedAccountId;
        const account = availableAccounts.find((a) => a.id === accountId);
        if (account) {
          setUnmappedAccounts((prev) =>
            [...prev, account].sort((a, b) => a.accountCode.localeCompare(b.accountCode))
          );
        }
      }
    } catch (err) {
      setError('Failed to remove mapping');
    } finally {
      setSaving(false);
    }
  };

  // Get account details by ID
  const getAccountById = (id: string | undefined) =>
    availableAccounts.find((a) => a.id === id);

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl max-w-3xl w-full mx-4 max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
          <div className="flex items-center gap-3">
            <Link2 className="w-5 h-5 text-blue-600" />
            <div>
              <h2 className="text-lg font-semibold text-gray-900">Map Accounts</h2>
              <p className="text-sm text-gray-500">{lineItem.label}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-gray-400 hover:text-gray-600 rounded"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Error Display */}
        {error && (
          <div className="mx-6 mt-4 p-3 bg-red-50 border border-red-200 rounded-lg flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-600" />
            <span className="text-red-700 text-sm">{error}</span>
          </div>
        )}

        {/* Content */}
        <div className="flex-1 overflow-hidden flex">
          {/* Left Panel - Current Mappings */}
          <div className="w-1/2 border-r border-gray-200 flex flex-col">
            <div className="px-4 py-3 bg-gray-50 border-b border-gray-200">
              <h3 className="font-medium text-gray-700">
                Mapped Accounts ({mappings.length})
              </h3>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {mappings.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  <Link2 className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                  <p>No accounts mapped yet</p>
                  <p className="text-sm">Select accounts from the right panel</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {mappings.map((mapping) => {
                    const account = getAccountById(
                      mapping.accountId || mapping.consolidatedAccountId
                    );
                    return (
                      <div
                        key={mapping.id}
                        className="flex items-center gap-3 p-3 bg-green-50 border border-green-200 rounded-lg"
                      >
                        <CheckCircle className="w-4 h-4 text-green-600 flex-shrink-0" />
                        <div className="flex-1 min-w-0">
                          <div className="font-medium text-gray-900 truncate">
                            {account?.accountCode || 'Unknown'}
                          </div>
                          <div className="text-sm text-gray-500 truncate">
                            {account?.accountName || 'Unknown account'}
                          </div>
                        </div>
                        <button
                          onClick={() => handleRemoveMapping(mapping)}
                          disabled={saving}
                          className="p-1 text-red-500 hover:bg-red-100 rounded disabled:opacity-50"
                          title="Remove mapping"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right Panel - Available Accounts */}
          <div className="w-1/2 flex flex-col">
            <div className="px-4 py-3 bg-gray-50 border-b border-gray-200 space-y-2">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h3 className="font-medium text-gray-700">Available Accounts</h3>
                <div className="flex items-center gap-4">
                  {template.scope === 'GROUP' && (
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={hideEliminatedAccounts}
                        onChange={(e) => setHideEliminatedAccounts(e.target.checked)}
                        className="rounded border-gray-300 text-orange-600"
                      />
                      <span className="text-gray-600">Hide intercompany</span>
                    </label>
                  )}
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={showUnmappedOnly}
                      onChange={(e) => setShowUnmappedOnly(e.target.checked)}
                      className="rounded border-gray-300 text-blue-600"
                    />
                    <span className="text-gray-600">Unmapped only</span>
                  </label>
                </div>
              </div>

              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search accounts..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {loading ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
                  <span className="ml-2 text-gray-500">Loading accounts...</span>
                </div>
              ) : filteredAccounts.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  <p>No accounts found</p>
                  {searchTerm && (
                    <button
                      onClick={() => setSearchTerm('')}
                      className="text-blue-600 text-sm mt-1"
                    >
                      Clear search
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-1">
                  {filteredAccounts.map((account) => {
                    const isMapped = isAccountMapped(account.id);
                    return (
                      <div
                        key={account.id}
                        className={`flex items-center gap-3 p-2 rounded-lg transition-colors ${
                          isMapped
                            ? 'bg-gray-100 opacity-50'
                            : 'hover:bg-blue-50 cursor-pointer'
                        }`}
                        onClick={() => !isMapped && !saving && handleAddMapping(account)}
                      >
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-sm text-gray-900">
                              {account.accountCode}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 text-xs rounded ${
                                account.accountType === 'asset'
                                  ? 'bg-blue-100 text-blue-700'
                                  : account.accountType === 'liability'
                                  ? 'bg-red-100 text-red-700'
                                  : account.accountType === 'equity'
                                  ? 'bg-purple-100 text-purple-700'
                                  : account.accountType === 'revenue'
                                  ? 'bg-green-100 text-green-700'
                                  : 'bg-orange-100 text-orange-700'
                              }`}
                            >
                              {account.accountType}
                            </span>
                          </div>
                          <div className="text-sm text-gray-500 truncate">
                            {account.accountName}
                          </div>
                        </div>
                        {!isMapped && (
                          <Plus className="w-4 h-4 text-blue-600 flex-shrink-0" />
                        )}
                        {isMapped && (
                          <CheckCircle className="w-4 h-4 text-green-500 flex-shrink-0" />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-gray-50 border-t border-gray-200 flex justify-between items-center">
          <div className="text-sm text-gray-500">
            {mappings.length} account{mappings.length !== 1 ? 's' : ''} mapped
          </div>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
