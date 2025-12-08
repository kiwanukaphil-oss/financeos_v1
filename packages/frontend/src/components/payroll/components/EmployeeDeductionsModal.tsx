// FILE: packages/frontend/src/components/payroll/components/EmployeeDeductionsModal.tsx
/**
 * Employee Deductions Modal
 *
 * Modal for managing deductions assigned to a specific employee
 */

import React, { useState, useEffect } from 'react';
import { X, Plus, Trash2, Pause, Play } from 'lucide-react';
import { useToast } from '../../ui/toast';
import { API_URL, getAuthHeaders } from '../../../services/api';

interface DeductionTemplate {
  id: string;
  deductionCode: string;
  deductionName: string;
  calculationType: 'fixed' | 'percentage';
  defaultAmount?: number;
  defaultRate?: number;
}

interface EmployeeDeduction {
  id: string;
  templateId: string;
  deductionAmount?: number;
  deductionRate?: number;
  startDate: string;
  endDate?: string;
  status: string;
  isActive: boolean;
  notes?: string;
  template: DeductionTemplate;
}

interface Employee {
  id: string;
  employeeId: string;
  firstName: string;
  lastName: string;
}

interface EmployeeDeductionsModalProps {
  employee: Employee;
  companyId: string;
  onClose: () => void;
}

const EmployeeDeductionsModal: React.FC<EmployeeDeductionsModalProps> = ({
  employee,
  companyId,
  onClose,
}) => {
  const { addToast } = useToast();
  const [deductions, setDeductions] = useState<EmployeeDeduction[]>([]);
  const [templates, setTemplates] = useState<DeductionTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddForm, setShowAddForm] = useState(false);
  const [formData, setFormData] = useState({
    templateId: '',
    deductionAmount: '',
    deductionRate: '',
    startDate: new Date().toISOString().split('T')[0],
    endDate: '',
    notes: '',
  });

  useEffect(() => {
    loadDeductions();
    loadTemplates();
  }, []);

  const loadDeductions = async () => {
    try {
      const response = await fetch(
        `${API_URL}/api/deductions/employee/${employee.id}?activeOnly=false`,
        { headers: getAuthHeaders() }
      );
      const data = await response.json();
      if (data.success) {
        setDeductions(data.deductions);
      }
    } catch (error) {
      console.error('Failed to load deductions:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadTemplates = async () => {
    try {
      const response = await fetch(`${API_URL}/api/deductions/templates/${companyId}`, {
        headers: getAuthHeaders()
      });
      const data = await response.json();
      if (data.success) {
        setTemplates(data.templates);
      }
    } catch (error) {
      console.error('Failed to load templates:', error);
    }
  };

  const handleAdd = async () => {
    if (!formData.templateId || !formData.startDate) {
      addToast({
        type: 'warning',
        title: 'Missing Information',
        description: 'Please select a deduction template and start date',
      });
      return;
    }

    try {
      const response = await fetch(`${API_URL}/api/deductions/employee`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          employeeId: employee.id,
          templateId: formData.templateId,
          deductionAmount: formData.deductionAmount ? parseFloat(formData.deductionAmount) : undefined,
          deductionRate: formData.deductionRate ? parseFloat(formData.deductionRate) : undefined,
          startDate: formData.startDate,
          endDate: formData.endDate || undefined,
          notes: formData.notes || undefined,
        }),
      });

      const data = await response.json();

      if (data.success) {
        addToast({
          type: 'success',
          title: 'Deduction Assigned',
          description: 'Deduction assigned successfully',
        });
        setShowAddForm(false);
        setFormData({
          templateId: '',
          deductionAmount: '',
          deductionRate: '',
          startDate: new Date().toISOString().split('T')[0],
          endDate: '',
          notes: '',
        });
        loadDeductions();
      } else {
        addToast({
          type: 'error',
          title: 'Assignment Failed',
          description: data.error || 'Failed to assign deduction',
        });
      }
    } catch (error) {
      console.error('Failed to assign deduction:', error);
      addToast({
        type: 'error',
        title: 'Assignment Failed',
        description: 'An unexpected error occurred',
      });
    }
  };

  const handlePause = async (deductionId: string) => {
    try {
      const response = await fetch(
        `${API_URL}/api/deductions/employee-deduction/${deductionId}/pause`,
        {
          method: 'POST',
          headers: getAuthHeaders()
        }
      );

      const data = await response.json();
      if (data.success) {
        loadDeductions();
      }
    } catch (error) {
      console.error('Failed to pause deduction:', error);
    }
  };

  const handleResume = async (deductionId: string) => {
    try {
      const response = await fetch(
        `${API_URL}/api/deductions/employee-deduction/${deductionId}/resume`,
        {
          method: 'POST',
          headers: getAuthHeaders()
        }
      );

      const data = await response.json();
      if (data.success) {
        loadDeductions();
      }
    } catch (error) {
      console.error('Failed to resume deduction:', error);
    }
  };

  const handleDelete = async (deductionId: string) => {
    if (!confirm('Are you sure you want to remove this deduction?')) {
      return;
    }

    try {
      const response = await fetch(
        `${API_URL}/api/deductions/employee-deduction/${deductionId}`,
        {
          method: 'DELETE',
          headers: getAuthHeaders()
        }
      );

      const data = await response.json();
      if (data.success) {
        loadDeductions();
      }
    } catch (error) {
      console.error('Failed to delete deduction:', error);
    }
  };

  const selectedTemplate = templates.find((t) => t.id === formData.templateId);

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-white px-6 py-4 border-b border-gray-200 flex items-center justify-between">
          <div>
            <h3 className="text-lg font-semibold text-gray-900">
              Manage Deductions - {employee.firstName} {employee.lastName}
            </h3>
            <p className="text-sm text-gray-600">{employee.employeeId}</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X className="h-6 w-6" />
          </button>
        </div>

        <div className="p-6">
          {/* Add Deduction Button */}
          {!showAddForm && (
            <button
              onClick={() => setShowAddForm(true)}
              className="mb-4 bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              Assign Deduction
            </button>
          )}

          {/* Add Deduction Form */}
          {showAddForm && (
            <div className="mb-6 bg-gray-50 border border-gray-200 rounded-lg p-4">
              <h4 className="font-medium text-gray-900 mb-4">Assign New Deduction</h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Deduction Type *
                  </label>
                  <select
                    value={formData.templateId}
                    onChange={(e) => setFormData({ ...formData, templateId: e.target.value })}
                    className="w-full border border-gray-300 rounded px-3 py-2"
                  >
                    <option value="">Select Deduction</option>
                    {templates.map((template) => (
                      <option key={template.id} value={template.id}>
                        {template.deductionName} ({template.deductionCode})
                      </option>
                    ))}
                  </select>
                </div>

                {selectedTemplate && selectedTemplate.calculationType === 'fixed' && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Amount (UGX) {selectedTemplate.defaultAmount && `(Default: ${selectedTemplate.defaultAmount.toLocaleString()})`}
                    </label>
                    <input
                      type="number"
                      value={formData.deductionAmount}
                      onChange={(e) => setFormData({ ...formData, deductionAmount: e.target.value })}
                      className="w-full border border-gray-300 rounded px-3 py-2"
                      placeholder={selectedTemplate.defaultAmount?.toString()}
                    />
                  </div>
                )}

                {selectedTemplate && selectedTemplate.calculationType === 'percentage' && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Rate (%) {selectedTemplate.defaultRate && `(Default: ${selectedTemplate.defaultRate}%)`}
                    </label>
                    <input
                      type="number"
                      value={formData.deductionRate}
                      onChange={(e) => setFormData({ ...formData, deductionRate: e.target.value })}
                      className="w-full border border-gray-300 rounded px-3 py-2"
                      step="0.01"
                      placeholder={selectedTemplate.defaultRate?.toString()}
                    />
                  </div>
                )}

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Start Date *
                  </label>
                  <input
                    type="date"
                    value={formData.startDate}
                    onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                    className="w-full border border-gray-300 rounded px-3 py-2"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    End Date (Optional)
                  </label>
                  <input
                    type="date"
                    value={formData.endDate}
                    onChange={(e) => setFormData({ ...formData, endDate: e.target.value })}
                    className="w-full border border-gray-300 rounded px-3 py-2"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Notes
                  </label>
                  <textarea
                    value={formData.notes}
                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                    className="w-full border border-gray-300 rounded px-3 py-2"
                    rows={2}
                    placeholder="Optional notes"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 mt-4">
                <button
                  onClick={() => setShowAddForm(false)}
                  className="px-4 py-2 border border-gray-300 rounded text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAdd}
                  className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
                >
                  Assign
                </button>
              </div>
            </div>
          )}

          {/* Deductions List */}
          {loading ? (
            <div className="text-center py-8">
              <p className="text-gray-600">Loading deductions...</p>
            </div>
          ) : deductions.length === 0 ? (
            <div className="text-center py-8 bg-gray-50 rounded-lg border border-gray-200">
              <p className="text-gray-600">No deductions assigned to this employee</p>
            </div>
          ) : (
            <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      Deduction
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      Amount/Rate
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      Period
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      Status
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {deductions.map((deduction) => (
                    <tr key={deduction.id} className="hover:bg-gray-50">
                      <td className="px-4 py-4">
                        <div className="text-sm font-medium text-gray-900">
                          {deduction.template.deductionName}
                        </div>
                        <div className="text-xs text-gray-500">{deduction.template.deductionCode}</div>
                      </td>
                      <td className="px-4 py-4 text-sm text-gray-900">
                        {deduction.template.calculationType === 'fixed'
                          ? `UGX ${(deduction.deductionAmount || deduction.template.defaultAmount || 0).toLocaleString()}`
                          : `${deduction.deductionRate || deduction.template.defaultRate || 0}%`}
                      </td>
                      <td className="px-4 py-4 text-sm text-gray-900">
                        <div>{new Date(deduction.startDate).toLocaleDateString()}</div>
                        {deduction.endDate && (
                          <div className="text-xs text-gray-500">
                            to {new Date(deduction.endDate).toLocaleDateString()}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-4">
                        <span
                          className={`inline-flex px-2 py-1 text-xs font-medium rounded-full ${
                            deduction.status === 'active'
                              ? 'bg-green-100 text-green-800'
                              : deduction.status === 'paused'
                              ? 'bg-yellow-100 text-yellow-800'
                              : 'bg-gray-100 text-gray-800'
                          }`}
                        >
                          {deduction.status}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-right text-sm font-medium">
                        {deduction.status === 'active' ? (
                          <button
                            onClick={() => handlePause(deduction.id)}
                            className="text-yellow-600 hover:text-yellow-900 mr-3"
                            title="Pause"
                          >
                            <Pause className="w-4 h-4" />
                          </button>
                        ) : deduction.status === 'paused' ? (
                          <button
                            onClick={() => handleResume(deduction.id)}
                            className="text-green-600 hover:text-green-900 mr-3"
                            title="Resume"
                          >
                            <Play className="w-4 h-4" />
                          </button>
                        ) : null}
                        <button
                          onClick={() => handleDelete(deduction.id)}
                          className="text-red-600 hover:text-red-900"
                          title="Remove"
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
        </div>
      </div>
    </div>
  );
};

export default EmployeeDeductionsModal;
