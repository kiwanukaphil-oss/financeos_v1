// FILE: packages/frontend/src/components/payroll/components/DeductionsManagement.tsx
/**
 * Deductions Management Component
 *
 * Manages deduction templates and employee-specific deductions
 * Provides the interface for "Other Deductions" management
 */

import React, { useState } from 'react';
import { Plus, Edit, Trash2, Save, X, Percent, DollarSign, Building2, UserPlus } from 'lucide-react';
import BulkAssignDeductionModal from './modals/BulkAssignDeductionModal';
import { useToast } from '../../ui/toast';
import { DeductionTableSkeleton } from './skeletons/PayrollSkeletons';
import {
  useDeductionTemplates,
  useCreateDeductionTemplate,
  useUpdateDeductionTemplate,
  useDeleteDeductionTemplate,
  type DeductionTemplate,
} from '../../../hooks';

interface DeductionsManagementProps {
  selectedCompanyId: string;
}

const DeductionsManagement: React.FC<DeductionsManagementProps> = ({
  selectedCompanyId,
}) => {
  const { addToast } = useToast();

  // React Query hooks - automatic caching and refetching!
  const { data: templates = [], isLoading: loading } = useDeductionTemplates(selectedCompanyId);
  const createMutation = useCreateDeductionTemplate();
  const updateMutation = useUpdateDeductionTemplate();
  const deleteMutation = useDeleteDeductionTemplate();

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<DeductionTemplate | null>(null);
  const [showBulkAssignModal, setShowBulkAssignModal] = useState(false);

  const [formData, setFormData] = useState({
    deductionCode: '',
    deductionName: '',
    description: '',
    calculationType: 'fixed' as 'fixed' | 'percentage',
    defaultAmount: '',
    defaultRate: '',
    glAccountCode: '',
    glAccountName: '',
  });

  const resetForm = () => {
    setFormData({
      deductionCode: '',
      deductionName: '',
      description: '',
      calculationType: 'fixed',
      defaultAmount: '',
      defaultRate: '',
      glAccountCode: '',
      glAccountName: '',
    });
    setEditingTemplate(null);
  };

  // Create handler using React Query mutation
  const handleCreate = async () => {
    createMutation.mutate(
      {
        companyId: selectedCompanyId,
        ...formData,
        defaultAmount: formData.defaultAmount
          ? parseFloat(formData.defaultAmount.replace(/,/g, ''))
          : undefined,
        defaultRate: formData.defaultRate ? parseFloat(formData.defaultRate) : undefined,
      },
      {
        onSuccess: () => {
          addToast({
            type: 'success',
            title: 'Template Created',
            description: 'Deduction template created successfully',
          });
          setShowCreateModal(false);
          resetForm();
          // No need to manually reload - React Query does this automatically!
        },
        onError: (error: Error) => {
          addToast({
            type: 'error',
            title: 'Creation Failed',
            description: error.message || 'Failed to create template',
          });
        },
      }
    );
  };

  // Update handler using React Query mutation
  const handleUpdate = async () => {
    if (!editingTemplate) return;

    updateMutation.mutate(
      {
        id: editingTemplate.id,
        companyId: selectedCompanyId,
        ...formData,
        defaultAmount: formData.defaultAmount
          ? parseFloat(formData.defaultAmount.replace(/,/g, ''))
          : undefined,
        defaultRate: formData.defaultRate ? parseFloat(formData.defaultRate) : undefined,
      },
      {
        onSuccess: () => {
          addToast({
            type: 'success',
            title: 'Template Updated',
            description: 'Deduction template updated successfully',
          });
          setShowCreateModal(false);
          resetForm();
          // Automatic cache update!
        },
        onError: (error: Error) => {
          addToast({
            type: 'error',
            title: 'Update Failed',
            description: error.message || 'Failed to update template',
          });
        },
      }
    );
  };

  // Delete handler using React Query mutation
  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this deduction template?')) {
      return;
    }

    deleteMutation.mutate(
      { id, companyId: selectedCompanyId },
      {
        onSuccess: () => {
          addToast({
            type: 'success',
            title: 'Template Deleted',
            description: 'Deduction template deleted successfully',
          });
          // Automatic cache update and re-render!
        },
        onError: (error: Error) => {
          addToast({
            type: 'error',
            title: 'Delete Failed',
            description: error.message || 'Failed to delete template',
          });
        },
      }
    );
  };

  const openEditModal = (template: DeductionTemplate) => {
    setEditingTemplate(template);
    setFormData({
      deductionCode: template.deductionCode,
      deductionName: template.deductionName,
      description: template.description || '',
      calculationType: template.calculationType,
      defaultAmount: template.defaultAmount ? template.defaultAmount.toLocaleString() : '',
      defaultRate: template.defaultRate?.toString() || '',
      glAccountCode: template.glAccountCode || '',
      glAccountName: template.glAccountName || '',
    });
    setShowCreateModal(true);
  };

  if (!selectedCompanyId) {
    return (
      <div className="p-6">
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
          <p className="text-yellow-800">Please select a company to manage deductions.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6">
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-gray-800 mb-2">Deduction Management</h2>
        <p className="text-gray-600">
          Create and manage deduction templates for "Other Deductions" in payroll processing.
        </p>
      </div>

      {/* Action Buttons */}
      <div className="mb-6 flex gap-3">
        <button
          onClick={() => {
            resetForm();
            setShowCreateModal(true);
          }}
          className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 flex items-center gap-2"
        >
          <Plus className="w-4 h-4" />
          Create Deduction Template
        </button>
        {templates.length > 0 && (
          <button
            onClick={() => setShowBulkAssignModal(true)}
            className="bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700 flex items-center gap-2"
          >
            <UserPlus className="w-4 h-4" />
            Bulk Assign to Employees
          </button>
        )}
      </div>

      {/* Templates List */}
      {loading ? (
        <DeductionTableSkeleton />
      ) : templates.length === 0 ? (
        <div className="bg-gray-50 border border-gray-200 rounded-lg p-8 text-center">
          <Building2 className="w-16 h-16 text-gray-400 mx-auto mb-4" />
          <p className="text-gray-600 mb-2">No deduction templates found</p>
          <p className="text-sm text-gray-500">
            Create your first deduction template to start managing other deductions
          </p>
        </div>
      ) : (
        <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Code
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Name
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Type
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Default Value
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  GL Account
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {templates.map((template) => (
                <tr key={template.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className="font-mono text-sm font-medium text-gray-900">
                      {template.deductionCode}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <div>
                      <div className="text-sm font-medium text-gray-900">
                        {template.deductionName}
                      </div>
                      {template.description && (
                        <div className="text-sm text-gray-500">{template.description}</div>
                      )}
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1 text-sm text-gray-700">
                      {template.calculationType === 'fixed' ? (
                        <>
                          <DollarSign className="w-4 h-4" />
                          Fixed
                        </>
                      ) : (
                        <>
                          <Percent className="w-4 h-4" />
                          Percentage
                        </>
                      )}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                    {template.calculationType === 'fixed'
                      ? template.defaultAmount
                        ? `UGX ${template.defaultAmount.toLocaleString()}`
                        : '-'
                      : template.defaultRate
                      ? `${template.defaultRate}%`
                      : '-'}
                  </td>
                  <td className="px-6 py-4">
                    {template.glAccountCode ? (
                      <div className="text-sm">
                        <div className="font-medium text-gray-900">{template.glAccountCode}</div>
                        {template.glAccountName && (
                          <div className="text-gray-500">{template.glAccountName}</div>
                        )}
                      </div>
                    ) : (
                      <span className="text-gray-400">-</span>
                    )}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                    <button
                      onClick={() => openEditModal(template)}
                      className="text-blue-600 hover:text-blue-900 mr-4"
                    >
                      <Edit className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(template.id)}
                      className="text-red-600 hover:text-red-900"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create/Edit Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-xl font-bold text-gray-800">
                {editingTemplate ? 'Edit Deduction Template' : 'Create Deduction Template'}
              </h3>
              <button
                onClick={() => {
                  setShowCreateModal(false);
                  resetForm();
                }}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="space-y-4">
              {/* Deduction Code */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Deduction Code *
                </label>
                <input
                  type="text"
                  value={formData.deductionCode}
                  onChange={(e) =>
                    setFormData({ ...formData, deductionCode: e.target.value.toUpperCase() })
                  }
                  disabled={!!editingTemplate}
                  className="w-full border border-gray-300 rounded px-3 py-2 disabled:bg-gray-100"
                  placeholder="e.g., UNION_DUES, LOAN_REPAY"
                />
              </div>

              {/* Deduction Name */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Deduction Name *
                </label>
                <input
                  type="text"
                  value={formData.deductionName}
                  onChange={(e) => setFormData({ ...formData, deductionName: e.target.value })}
                  className="w-full border border-gray-300 rounded px-3 py-2"
                  placeholder="e.g., Union Membership Dues"
                />
              </div>

              {/* Description */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Description
                </label>
                <textarea
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="w-full border border-gray-300 rounded px-3 py-2"
                  rows={2}
                  placeholder="Optional description"
                />
              </div>

              {/* Calculation Type */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Calculation Type *
                </label>
                <select
                  value={formData.calculationType}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      calculationType: e.target.value as 'fixed' | 'percentage',
                    })
                  }
                  className="w-full border border-gray-300 rounded px-3 py-2"
                >
                  <option value="fixed">Fixed Amount</option>
                  <option value="percentage">Percentage of Gross Salary</option>
                </select>
              </div>

              {/* Default Value */}
              {formData.calculationType === 'fixed' ? (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Default Amount
                  </label>
                  <input
                    type="text"
                    value={formData.defaultAmount}
                    onChange={(e) => {
                      // Remove commas for validation
                      const value = e.target.value.replace(/,/g, '');
                      if (value && isNaN(Number(value))) {
                        // Invalid number, revert to previous value
                        return;
                      }
                      // Format with commas
                      const formatted = value ? Number(value).toLocaleString() : '';
                      setFormData({ ...formData, defaultAmount: formatted });
                    }}
                    className="w-full border border-gray-300 rounded px-3 py-2"
                    placeholder="e.g., 50,000"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Default Rate (%)
                  </label>
                  <input
                    type="number"
                    value={formData.defaultRate}
                    onChange={(e) => setFormData({ ...formData, defaultRate: e.target.value })}
                    className="w-full border border-gray-300 rounded px-3 py-2"
                    placeholder="0.00"
                    step="0.01"
                  />
                </div>
              )}

              {/* GL Account Code */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  GL Account Code
                </label>
                <input
                  type="text"
                  value={formData.glAccountCode}
                  onChange={(e) => setFormData({ ...formData, glAccountCode: e.target.value })}
                  className="w-full border border-gray-300 rounded px-3 py-2"
                  placeholder="e.g., 2100"
                />
              </div>

              {/* GL Account Name */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  GL Account Name
                </label>
                <input
                  type="text"
                  value={formData.glAccountName}
                  onChange={(e) => setFormData({ ...formData, glAccountName: e.target.value })}
                  className="w-full border border-gray-300 rounded px-3 py-2"
                  placeholder="e.g., Other Payables"
                />
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex justify-end gap-3 mt-6">
              <button
                onClick={() => {
                  setShowCreateModal(false);
                  resetForm();
                }}
                className="px-4 py-2 border border-gray-300 rounded text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={editingTemplate ? handleUpdate : handleCreate}
                className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 flex items-center gap-2"
              >
                <Save className="w-4 h-4" />
                {editingTemplate ? 'Update' : 'Create'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Assign Modal */}
      <BulkAssignDeductionModal
        isOpen={showBulkAssignModal}
        onClose={() => setShowBulkAssignModal(false)}
        onSuccess={() => {
          setShowBulkAssignModal(false);
          // No manual refresh needed - React Query handles cache invalidation automatically!
        }}
        companyId={selectedCompanyId}
        templates={templates}
      />
    </div>
  );
};

export default DeductionsManagement;
