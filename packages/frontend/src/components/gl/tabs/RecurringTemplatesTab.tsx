// FILE: packages/frontend/src/components/gl/tabs/RecurringTemplatesTab.tsx
// Recurring Journal Entry Templates management

import React, { useState, useEffect } from "react";
import {
  RefreshCw,
  Plus,
  Play,
  Pause,
  Eye,
  Edit,
  Trash2,
  Calendar,
  PlayCircle,
} from "lucide-react";
import { API_URL, getAuthHeaders } from "../../../services/api";
import { formatCurrency } from "../../../utils/currencyUtils";
import { formatDate } from "../../../utils/dateUtils";
import { RecurringTemplate, FREQUENCY_OPTIONS } from "../recurring-templates/types";
import { CreateTemplateModal } from "../recurring-templates/modals/CreateTemplateModal";
import { EditTemplateModal } from "../recurring-templates/modals/EditTemplateModal";
import { ViewTemplateModal } from "../recurring-templates/modals/ViewTemplateModal";

interface Account {
  id: string;
  accountCode: string;
  accountName: string;
  accountType: string;
  normalBalance: string;
}

interface RecurringTemplatesTabProps {
  selectedCompanyId: string;
  companyCurrency: string;
}

const API_BASE = `${API_URL}/api`;

export const RecurringTemplatesTab: React.FC<RecurringTemplatesTabProps> = ({
  selectedCompanyId,
  companyCurrency,
}) => {
  const [templates, setTemplates] = useState<RecurringTemplate[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(false);
  const [filterStatus, setFilterStatus] = useState<"all" | "active" | "inactive">("active");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showViewModal, setShowViewModal] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<RecurringTemplate | null>(null);

  useEffect(() => {
    if (selectedCompanyId) {
      fetchTemplates();
      fetchAccounts();
    }
  }, [selectedCompanyId, filterStatus]);

  const fetchTemplates = async () => {
    setLoading(true);
    try {
      const statusParam = filterStatus === "all" ? "" : `&status=${filterStatus}`;
      const response = await fetch(
        `${API_BASE}/recurring-templates?companyId=${selectedCompanyId}${statusParam}`,
        {
          headers: getAuthHeaders(),
        }
      );
      const data = await response.json();
      if (data.success) {
        setTemplates(data.templates);
      }
    } catch (error) {
      console.error("Error fetching templates:", error);
      alert("Failed to fetch recurring templates");
    } finally {
      setLoading(false);
    }
  };

  const fetchAccounts = async () => {
    try {
      const response = await fetch(
        `${API_BASE}/companies/${selectedCompanyId}/accounts`,
        {
          headers: getAuthHeaders(),
        }
      );
      const data = await response.json();
      if (data.success) {
        setAccounts(data.accounts);
      }
    } catch (error) {
      console.error("Error fetching accounts:", error);
    }
  };

  const handlePauseTemplate = async (id: string) => {
    try {
      const response = await fetch(`${API_BASE}/recurring-templates/${id}/pause`, {
        method: "POST",
        headers: getAuthHeaders(),
      });
      const data = await response.json();
      if (data.success) {
        fetchTemplates();
      }
    } catch (error) {
      console.error("Error pausing template:", error);
      alert("Failed to pause template");
    }
  };

  const handleResumeTemplate = async (id: string) => {
    try {
      const response = await fetch(`${API_BASE}/recurring-templates/${id}/resume`, {
        method: "POST",
        headers: getAuthHeaders(),
      });
      const data = await response.json();
      if (data.success) {
        fetchTemplates();
      }
    } catch (error) {
      console.error("Error resuming template:", error);
      alert("Failed to resume template");
    }
  };

  const handleGenerateNow = async (id: string) => {
    if (!confirm("Generate the next journal entry from this template?")) return;

    try {
      const response = await fetch(`${API_BASE}/recurring-templates/${id}/generate`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({}), // No date = uses nextRunDate from template
      });
      const data = await response.json();
      if (data.success) {
        alert(`Journal entry generated: ${data.entry.referenceNumber}`);
        fetchTemplates();
      } else {
        alert(data.message || "Failed to generate entry");
      }
    } catch (error) {
      console.error("Error generating entry:", error);
      alert("Failed to generate entry");
    }
  };

  const handleCatchUp = async (id: string, templateName: string) => {
    if (
      !confirm(
        `Generate all overdue entries for "${templateName}"?\n\nThis will create multiple journal entries (up to 12 months) to catch up to today.`
      )
    )
      return;

    try {
      const response = await fetch(`${API_BASE}/recurring-templates/${id}/generate-overdue`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({ maxEntries: 12 }),
      });
      const data = await response.json();
      if (data.success) {
        alert(
          `Successfully generated ${data.count} entries!\n\nPlease review them in the Journal Entries tab.`
        );
        fetchTemplates();
      } else {
        alert(data.message || "Failed to generate overdue entries");
      }
    } catch (error) {
      console.error("Error generating overdue entries:", error);
      alert("Failed to generate overdue entries");
    }
  };

  const handleDeleteTemplate = async (id: string, templateName: string) => {
    if (
      !confirm(
        `Delete template "${templateName}"? This can only be done if no entries have been generated.`
      )
    )
      return;

    try {
      const response = await fetch(`${API_BASE}/recurring-templates/${id}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });
      const data = await response.json();
      if (data.success) {
        alert("Template deleted successfully");
        fetchTemplates();
      } else {
        alert(data.message || "Failed to delete template");
      }
    } catch (error: any) {
      console.error("Error deleting template:", error);
      alert("Failed to delete template");
    }
  };

  const getFrequencyLabel = (frequency: string) => {
    const option = FREQUENCY_OPTIONS.find((opt) => opt.value === frequency);
    return option?.label || frequency;
  };

  const getTotalAmount = (templateLines: any[]) => {
    return templateLines.reduce((sum, line) => sum + (parseFloat(line.debit) || 0), 0);
  };

  const isOverdue = (template: RecurringTemplate) => {
    if (!template.nextRunDate || !template.isActive) return false;
    const nextDate = new Date(template.nextRunDate);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return nextDate < today;
  };

  const getDaysOverdue = (template: RecurringTemplate) => {
    if (!isOverdue(template)) return 0;
    const nextDate = new Date(template.nextRunDate);
    const today = new Date();
    const diffTime = Math.abs(today.getTime() - nextDate.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900 flex items-center">
            <RefreshCw className="h-6 w-6 mr-2 text-blue-600" />
            Recurring Journal Templates
          </h2>
          <p className="text-sm text-gray-500 mt-1">
            Automate recurring journal entries with templates
          </p>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 flex items-center"
        >
          <Plus className="h-5 w-5 mr-2" />
          New Template
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex space-x-2 border-b border-gray-200">
        <button
          onClick={() => setFilterStatus("all")}
          className={`px-4 py-2 text-sm font-medium border-b-2 ${
            filterStatus === "all"
              ? "border-blue-600 text-blue-600"
              : "border-transparent text-gray-500 hover:text-gray-700"
          }`}
        >
          All Templates
        </button>
        <button
          onClick={() => setFilterStatus("active")}
          className={`px-4 py-2 text-sm font-medium border-b-2 ${
            filterStatus === "active"
              ? "border-blue-600 text-blue-600"
              : "border-transparent text-gray-500 hover:text-gray-700"
          }`}
        >
          Active
        </button>
        <button
          onClick={() => setFilterStatus("inactive")}
          className={`px-4 py-2 text-sm font-medium border-b-2 ${
            filterStatus === "inactive"
              ? "border-blue-600 text-blue-600"
              : "border-transparent text-gray-500 hover:text-gray-700"
          }`}
        >
          Paused
        </button>
      </div>

      {/* Templates Grid */}
      {templates.length === 0 ? (
        <div className="text-center py-12 bg-gray-50 rounded-lg">
          <RefreshCw className="h-12 w-12 text-gray-400 mx-auto mb-4" />
          <p className="text-gray-500">No recurring templates found</p>
          <button
            onClick={() => setShowCreateModal(true)}
            className="mt-4 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
          >
            Create Your First Template
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {templates.map((template) => (
            <div
              key={template.id}
              className="bg-white border border-gray-200 rounded-lg p-6 hover:shadow-md transition-shadow"
            >
              {/* Header */}
              <div className="flex items-start justify-between mb-4">
                <div className="flex-1">
                  <h3 className="text-lg font-semibold text-gray-900">
                    {template.templateName}
                  </h3>
                  {template.description && (
                    <p className="text-sm text-gray-500 mt-1">{template.description}</p>
                  )}
                </div>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-medium ${
                    template.isActive
                      ? "bg-green-100 text-green-800"
                      : "bg-gray-100 text-gray-800"
                  }`}
                >
                  {template.isActive ? "Active" : "Paused"}
                </span>
              </div>

              {/* Template Details */}
              <div className="grid grid-cols-2 gap-4 mb-4 text-sm">
                <div>
                  <span className="text-gray-500">Frequency:</span>
                  <span className="ml-2 font-medium text-gray-900">
                    {getFrequencyLabel(template.frequency)}
                  </span>
                </div>
                <div>
                  <span className="text-gray-500">Reference:</span>
                  <span className="ml-2 font-medium text-gray-900">
                    {template.referencePrefix}-*
                  </span>
                </div>
                <div>
                  <span className="text-gray-500">Amount:</span>
                  <span className="ml-2 font-medium text-gray-900">
                    {formatCurrency(getTotalAmount(template.templateLines), companyCurrency)}
                  </span>
                </div>
                <div>
                  <span className="text-gray-500">Lines:</span>
                  <span className="ml-2 font-medium text-gray-900">
                    {template.templateLines.length}
                  </span>
                </div>
              </div>

              {/* Schedule Info */}
              <div className={`rounded-lg p-3 mb-4 text-sm ${
                isOverdue(template) ? "bg-red-50 border border-red-200" : "bg-gray-50"
              }`}>
                <div className="flex items-center text-gray-600 mb-1">
                  <Calendar className="h-4 w-4 mr-2" />
                  <span className="font-medium">Schedule</span>
                  {isOverdue(template) && (
                    <span className="ml-2 px-2 py-0.5 bg-red-100 text-red-700 text-xs font-semibold rounded">
                      {getDaysOverdue(template)} days overdue
                    </span>
                  )}
                </div>
                <div className="ml-6 space-y-1 text-gray-700">
                  <div>
                    Start: {formatDate(template.startDate)}
                  </div>
                  {template.endDate && (
                    <div>
                      End: {formatDate(template.endDate)}
                    </div>
                  )}
                  {template.nextRunDate && (
                    <div className={`font-medium ${
                      isOverdue(template) ? "text-red-600" : "text-blue-600"
                    }`}>
                      Next: {formatDate(template.nextRunDate)}
                    </div>
                  )}
                  {template.lastGeneratedAt && (
                    <div className="text-gray-500">
                      Last: {formatDate(template.lastGeneratedAt)}
                    </div>
                  )}
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center justify-between pt-4 border-t border-gray-200">
                <div className="flex space-x-2">
                  <button
                    onClick={async () => {
                      // Fetch full template details with generated entries
                      try {
                        const response = await fetch(`${API_BASE}/recurring-templates/${template.id}`, {
                          headers: getAuthHeaders(),
                        });
                        const data = await response.json();
                        if (data.success) {
                          setSelectedTemplate(data.template);
                          setShowViewModal(true);
                        }
                      } catch (error) {
                        console.error("Error fetching template:", error);
                      }
                    }}
                    className="text-blue-600 hover:text-blue-900"
                    title="View Details"
                  >
                    <Eye className="h-5 w-5" />
                  </button>
                  <button
                    onClick={() => {
                      setSelectedTemplate(template);
                      setShowEditModal(true);
                    }}
                    className="text-gray-600 hover:text-gray-900"
                    title="Edit Template"
                  >
                    <Edit className="h-5 w-5" />
                  </button>
                  <button
                    onClick={() => handleDeleteTemplate(template.id, template.templateName)}
                    className="text-red-600 hover:text-red-900"
                    title="Delete Template"
                  >
                    <Trash2 className="h-5 w-5" />
                  </button>
                </div>
                <div className="flex space-x-2 flex-wrap gap-y-2">
                  {template.isActive ? (
                    <>
                      {isOverdue(template) ? (
                        <button
                          onClick={() => handleCatchUp(template.id, template.templateName)}
                          className="px-3 py-1 bg-orange-600 text-white rounded hover:bg-orange-700 text-sm flex items-center"
                          title="Generate All Overdue Entries"
                        >
                          <RefreshCw className="h-4 w-4 mr-1" />
                          Catch Up
                        </button>
                      ) : (
                        <button
                          onClick={() => handleGenerateNow(template.id)}
                          className="px-3 py-1 bg-green-600 text-white rounded hover:bg-green-700 text-sm flex items-center"
                          title="Generate Next Entry"
                        >
                          <PlayCircle className="h-4 w-4 mr-1" />
                          Generate
                        </button>
                      )}
                      <button
                        onClick={() => handlePauseTemplate(template.id)}
                        className="px-3 py-1 bg-gray-600 text-white rounded hover:bg-gray-700 text-sm flex items-center"
                        title="Pause Template"
                      >
                        <Pause className="h-4 w-4 mr-1" />
                        Pause
                      </button>
                    </>
                  ) : (
                    <button
                      onClick={() => handleResumeTemplate(template.id)}
                      className="px-3 py-1 bg-blue-600 text-white rounded hover:bg-blue-700 text-sm flex items-center"
                      title="Resume Template"
                    >
                      <Play className="h-4 w-4 mr-1" />
                      Resume
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modals */}
      {showCreateModal && (
        <CreateTemplateModal
          companyId={selectedCompanyId}
          accounts={accounts}
          companyCurrency={companyCurrency}
          onClose={() => setShowCreateModal(false)}
          onSuccess={() => {
            setShowCreateModal(false);
            fetchTemplates();
          }}
        />
      )}

      {showEditModal && selectedTemplate && (
        <EditTemplateModal
          template={selectedTemplate}
          accounts={accounts}
          companyCurrency={companyCurrency}
          onClose={() => {
            setShowEditModal(false);
            setSelectedTemplate(null);
          }}
          onSuccess={() => {
            setShowEditModal(false);
            setSelectedTemplate(null);
            fetchTemplates();
          }}
        />
      )}

      {showViewModal && selectedTemplate && (
        <ViewTemplateModal
          template={selectedTemplate}
          companyCurrency={companyCurrency}
          onClose={() => {
            setShowViewModal(false);
            setSelectedTemplate(null);
          }}
          onGenerate={handleGenerateNow}
        />
      )}
    </div>
  );
};
