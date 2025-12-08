// FILE: packages/frontend/src/pages/admin/BankConfigurations.tsx
/**
 * Bank Configurations Admin Page
 * Manages bank master data (bank names, sort codes, etc.)
 */

import React, { useState, useEffect } from "react";
import { Building2, Plus, Edit, Trash2, Check, X } from "lucide-react";
import { API_URL, getAuthHeaders } from "../../services/api";

interface Bank {
  id: string;
  bankName: string;
  sortCode: string;
  bankCode?: string;
  country: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

const BankConfigurations: React.FC = () => {
  const [banks, setBanks] = useState<Bank[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingBank, setEditingBank] = useState<Bank | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [formData, setFormData] = useState({
    bankName: "",
    sortCode: "",
    bankCode: "",
    country: "Uganda",
  });

  useEffect(() => {
    fetchBanks();
  }, []);

  const fetchBanks = async () => {
    setLoading(true);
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
      alert("Failed to load banks");
    } finally {
      setLoading(false);
    }
  };

  const handleAddBank = async () => {
    if (!formData.bankName || !formData.sortCode) {
      alert("Bank name and sort code are required");
      return;
    }

    try {
      const response = await fetch(`${API_URL}/api/payroll/banks`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify(formData),
      });

      if (response.ok) {
        alert("Bank added successfully");
        setShowAddModal(false);
        setFormData({ bankName: "", sortCode: "", bankCode: "", country: "Uganda" });
        fetchBanks();
      } else {
        const error = await response.json();
        alert(error.error || "Failed to add bank");
      }
    } catch (error) {
      console.error("Failed to add bank:", error);
      alert("Failed to add bank");
    }
  };

  const handleUpdateBank = async (bankId: string, updates: Partial<Bank>) => {
    try {
      const response = await fetch(`${API_URL}/api/payroll/banks/${bankId}`, {
        method: "PUT",
        headers: getAuthHeaders(),
        body: JSON.stringify(updates),
      });

      if (response.ok) {
        alert("Bank updated successfully");
        setEditingBank(null);
        fetchBanks();
      } else {
        const error = await response.json();
        alert(error.error || "Failed to update bank");
      }
    } catch (error) {
      console.error("Failed to update bank:", error);
      alert("Failed to update bank");
    }
  };

  const handleDeleteBank = async (bankId: string, bankName: string) => {
    if (!confirm(`Are you sure you want to deactivate ${bankName}?`)) {
      return;
    }

    try {
      const response = await fetch(`${API_URL}/api/payroll/banks/${bankId}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });

      if (response.ok) {
        alert("Bank deactivated successfully");
        fetchBanks();
      } else {
        const error = await response.json();
        alert(error.error || "Failed to deactivate bank");
      }
    } catch (error) {
      console.error("Failed to deactivate bank:", error);
      alert("Failed to deactivate bank");
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Bank Configurations</h1>
          <p className="text-sm text-gray-600 mt-1">
            Manage bank master data for payroll processing
          </p>
        </div>
        <button
          onClick={() => setShowAddModal(true)}
          className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
        >
          <Plus className="h-4 w-4 mr-2" />
          Add Bank
        </button>
      </div>

      {/* Banks Table */}
      <div className="bg-white rounded-lg shadow">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Bank Name
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Sort Code
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Bank Code (SWIFT)
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Country
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Status
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-gray-500">
                    Loading banks...
                  </td>
                </tr>
              ) : banks.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-gray-500">
                    No banks found. Click "Add Bank" to create one.
                  </td>
                </tr>
              ) : (
                banks.map((bank) => {
                  const isEditing = editingBank?.id === bank.id;

                  if (isEditing) {
                    return (
                      <tr key={bank.id} className="bg-blue-50">
                        <td className="px-6 py-4">
                          <input
                            type="text"
                            value={editingBank.bankName}
                            onChange={(e) => setEditingBank({ ...editingBank, bankName: e.target.value })}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                            placeholder="Bank Name"
                          />
                        </td>
                        <td className="px-6 py-4">
                          <input
                            type="text"
                            value={editingBank.sortCode}
                            onChange={(e) => setEditingBank({ ...editingBank, sortCode: e.target.value })}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                            placeholder="Sort Code"
                          />
                        </td>
                        <td className="px-6 py-4">
                          <input
                            type="text"
                            value={editingBank.bankCode || ""}
                            onChange={(e) => setEditingBank({ ...editingBank, bankCode: e.target.value })}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                            placeholder="SWIFT Code"
                          />
                        </td>
                        <td className="px-6 py-4">
                          <input
                            type="text"
                            value={editingBank.country}
                            onChange={(e) => setEditingBank({ ...editingBank, country: e.target.value })}
                            className="w-full px-2 py-1 border border-gray-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                            placeholder="Country"
                          />
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          {bank.isActive ? (
                            <span className="px-2 py-1 text-xs font-semibold text-green-800 bg-green-100 rounded-full">
                              Active
                            </span>
                          ) : (
                            <span className="px-2 py-1 text-xs font-semibold text-gray-800 bg-gray-100 rounded-full">
                              Inactive
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                          <button
                            onClick={() => handleUpdateBank(bank.id, {
                              bankName: editingBank.bankName,
                              sortCode: editingBank.sortCode,
                              bankCode: editingBank.bankCode,
                              country: editingBank.country,
                            })}
                            className="text-green-600 hover:text-green-900"
                            title="Save changes"
                          >
                            <Check className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => setEditingBank(null)}
                            className="text-gray-600 hover:text-gray-900 ml-4"
                            title="Cancel"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  }

                  return (
                    <tr key={bank.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center">
                          <Building2 className="h-5 w-5 text-gray-400 mr-3" />
                          <div className="text-sm font-medium text-gray-900">{bank.bankName}</div>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {bank.sortCode}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {bank.bankCode || "-"}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {bank.country}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        {bank.isActive ? (
                          <span className="px-2 py-1 text-xs font-semibold text-green-800 bg-green-100 rounded-full">
                            Active
                          </span>
                        ) : (
                          <span className="px-2 py-1 text-xs font-semibold text-gray-800 bg-gray-100 rounded-full">
                            Inactive
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                        <button
                          onClick={() => setEditingBank(bank)}
                          className="text-blue-600 hover:text-blue-900"
                          title="Edit bank"
                        >
                          <Edit className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteBank(bank.id, bank.bankName)}
                          className="text-red-600 hover:text-red-900 ml-4"
                          title="Deactivate bank"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Bank Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-900">Add New Bank</h3>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="px-6 py-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Bank Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.bankName}
                  onChange={(e) => setFormData({ ...formData, bankName: e.target.value })}
                  placeholder="e.g., Stanbic Bank Uganda"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Sort Code <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.sortCode}
                  onChange={(e) => setFormData({ ...formData, sortCode: e.target.value })}
                  placeholder="e.g., 040147"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Bank Code (SWIFT)
                </label>
                <input
                  type="text"
                  value={formData.bankCode}
                  onChange={(e) => setFormData({ ...formData, bankCode: e.target.value })}
                  placeholder="e.g., SBICUGKXXXX"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Country
                </label>
                <input
                  type="text"
                  value={formData.country}
                  onChange={(e) => setFormData({ ...formData, country: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
            <div className="px-6 py-4 border-t border-gray-200 flex justify-end space-x-3">
              <button
                onClick={() => setShowAddModal(false)}
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleAddBank}
                className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
              >
                Add Bank
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default BankConfigurations;
