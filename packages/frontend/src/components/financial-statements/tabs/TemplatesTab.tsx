// FILE: packages/frontend/src/components/financial-statements/tabs/TemplatesTab.tsx
// Templates Tab - Wraps the existing FS Designer functionality

import React, { useState, useEffect } from "react";
import {
  LayoutTemplate,
  Plus,
  ChevronRight,
  FileSpreadsheet,
  TrendingUp,
  Wallet,
  PieChart,
  CheckCircle,
  Clock,
  Trash2,
  Copy,
  AlertTriangle,
} from "lucide-react";
import { API_URL, getAuthHeaders } from "../../../services/api";

// Import the TemplateEditor and CreateTemplateModal from the existing components
import { TemplateEditor } from "../components/TemplateEditor";
import { CreateTemplateModal } from "../components/CreateTemplateModal";
import { FSTemplate } from "../types/fsTypes";

const TemplatesTab: React.FC = () => {
  const [templates, setTemplates] = useState<FSTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedTemplate, setSelectedTemplate] = useState<FSTemplate | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [filterType, setFilterType] = useState<string>("");
  const [filterStatus, setFilterStatus] = useState<string>("");

  // Load templates
  const loadTemplates = async () => {
    setLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams({ isActive: "true" });
      if (filterType) params.append("templateType", filterType);

      const response = await fetch(`${API_URL}/api/fs-templates?${params}`, {
        headers: getAuthHeaders(),
      });
      const data = await response.json();
      if (data.success) {
        let filteredTemplates = data.templates || [];
        if (filterStatus) {
          filteredTemplates = filteredTemplates.filter(
            (t: FSTemplate) => t.status === filterStatus
          );
        }
        setTemplates(filteredTemplates);
      } else {
        throw new Error(data.message || "Failed to load templates");
      }
    } catch (err: any) {
      setError(err.message || "Failed to load templates");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTemplates();
  }, [filterType, filterStatus]);

  // Handle template selection for editing
  const handleEditTemplate = async (template: FSTemplate) => {
    try {
      const response = await fetch(`${API_URL}/api/fs-templates/${template.id}`, {
        headers: getAuthHeaders(),
      });
      const data = await response.json();
      if (data.success) {
        setSelectedTemplate(data.template);
      }
    } catch (err) {
      console.error("Failed to load template:", err);
    }
  };

  // Handle template creation
  const handleCreateTemplate = async (templateData: any) => {
    try {
      const response = await fetch(`${API_URL}/api/fs-templates`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify(templateData),
      });
      const data = await response.json();
      if (data.success) {
        setShowCreateModal(false);
        // Load the new template for editing
        const detailResponse = await fetch(`${API_URL}/api/fs-templates/${data.template.id}`, {
          headers: getAuthHeaders(),
        });
        const detailData = await detailResponse.json();
        if (detailData.success) {
          setSelectedTemplate(detailData.template);
        }
      } else {
        throw new Error(data.message || "Failed to create template");
      }
    } catch (err: any) {
      alert(err.message || "Failed to create template");
    }
  };

  // Handle template deletion
  const handleDeleteTemplate = async (template: FSTemplate) => {
    if (!confirm(`Are you sure you want to delete "${template.name}"?`)) return;

    try {
      const response = await fetch(`${API_URL}/api/fs-templates/${template.id}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });
      const data = await response.json();
      if (data.success) {
        loadTemplates();
      }
    } catch (err) {
      console.error("Failed to delete template:", err);
    }
  };

  // Handle template cloning
  const handleCloneTemplate = async (template: FSTemplate) => {
    const newName = prompt("Enter name for the cloned template:", `${template.name} (Copy)`);
    if (!newName) return;

    try {
      const response = await fetch(`${API_URL}/api/fs-templates/${template.id}/clone`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({ newName }),
      });
      const data = await response.json();
      if (data.success) {
        loadTemplates();
        // Open the cloned template for editing
        handleEditTemplate(data.template);
      }
    } catch (err) {
      console.error("Failed to clone template:", err);
    }
  };

  // Get icon for template type
  const getTemplateIcon = (type: string) => {
    switch (type) {
      case "SOFP":
        return <FileSpreadsheet className="h-5 w-5 text-blue-600" />;
      case "PL":
        return <TrendingUp className="h-5 w-5 text-green-600" />;
      case "CASH_FLOW":
        return <Wallet className="h-5 w-5 text-purple-600" />;
      case "EQUITY":
        return <PieChart className="h-5 w-5 text-amber-600" />;
      default:
        return <LayoutTemplate className="h-5 w-5 text-gray-600" />;
    }
  };

  // Get label for template type
  const getTemplateTypeLabel = (type: string) => {
    switch (type) {
      case "SOFP":
        return "Balance Sheet";
      case "PL":
        return "Income Statement";
      case "CASH_FLOW":
        return "Cash Flow";
      case "EQUITY":
        return "Equity Statement";
      default:
        return type;
    }
  };

  // If a template is selected, show the editor
  if (selectedTemplate) {
    return (
      <div className="space-y-4">
        <button
          onClick={() => {
            setSelectedTemplate(null);
            loadTemplates();
          }}
          className="flex items-center text-gray-600 hover:text-gray-900"
        >
          <ChevronRight className="h-4 w-4 rotate-180 mr-1" />
          Back to Templates
        </button>
        <TemplateEditor
          template={selectedTemplate}
          onBack={() => {
            setSelectedTemplate(null);
            loadTemplates();
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <LayoutTemplate className="h-6 w-6 text-gray-600" />
          <div>
            <h3 className="text-lg font-semibold text-gray-900">Statement Templates</h3>
            <p className="text-sm text-gray-500">
              Create and manage financial statement templates
            </p>
          </div>
        </div>

        <button
          onClick={() => setShowCreateModal(true)}
          className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 flex items-center gap-2"
        >
          <Plus className="h-4 w-4" />
          New Template
        </button>
      </div>

      {/* Filters */}
      <div className="bg-gray-50 rounded-lg p-4">
        <div className="flex flex-wrap gap-4">
          <div className="w-48">
            <label className="block text-sm font-medium text-gray-700 mb-1">Type</label>
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
            >
              <option value="">All Types</option>
              <option value="SOFP">Balance Sheet</option>
              <option value="PL">Income Statement</option>
              <option value="CASH_FLOW">Cash Flow</option>
              <option value="EQUITY">Equity Statement</option>
            </select>
          </div>

          <div className="w-48">
            <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
            >
              <option value="">All Status</option>
              <option value="DRAFT">Draft</option>
              <option value="COMPLETED">Completed</option>
            </select>
          </div>
        </div>
      </div>

      {/* Error Display */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-center gap-3">
          <AlertTriangle className="h-5 w-5 text-red-600" />
          <span className="text-red-700">{error}</span>
        </div>
      )}

      {/* Loading State */}
      {loading && (
        <div className="text-center py-12">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
          <p className="text-gray-500 mt-4">Loading templates...</p>
        </div>
      )}

      {/* Templates Grid */}
      {!loading && templates.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {templates.map((template) => (
            <div
              key={template.id}
              className="bg-white rounded-lg border border-gray-200 p-4 hover:shadow-md transition-shadow"
            >
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-3">
                  {getTemplateIcon(template.templateType)}
                  <div>
                    <h4 className="font-medium text-gray-900">{template.name}</h4>
                    <p className="text-xs text-gray-500">
                      {getTemplateTypeLabel(template.templateType)}
                    </p>
                  </div>
                </div>
                <span
                  className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${
                    template.status === "COMPLETED"
                      ? "bg-green-100 text-green-800"
                      : "bg-amber-100 text-amber-800"
                  }`}
                >
                  {template.status === "COMPLETED" ? (
                    <CheckCircle className="h-3 w-3 mr-1" />
                  ) : (
                    <Clock className="h-3 w-3 mr-1" />
                  )}
                  {template.status}
                </span>
              </div>

              {template.description && (
                <p className="text-sm text-gray-600 mb-3 line-clamp-2">{template.description}</p>
              )}

              <div className="flex items-center justify-between pt-3 border-t">
                <span className="text-xs text-gray-400">
                  Updated {new Date(template.updatedAt).toLocaleDateString()}
                </span>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => handleCloneTemplate(template)}
                    className="p-1.5 text-gray-400 hover:text-blue-600 rounded"
                    title="Clone template"
                  >
                    <Copy className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => handleDeleteTemplate(template)}
                    className="p-1.5 text-gray-400 hover:text-red-600 rounded"
                    title="Delete template"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => handleEditTemplate(template)}
                    className="px-3 py-1 bg-blue-600 text-white text-sm rounded hover:bg-blue-700"
                  >
                    Edit
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Empty State */}
      {!loading && templates.length === 0 && (
        <div className="text-center py-12 bg-gray-50 rounded-lg">
          <LayoutTemplate className="h-12 w-12 text-gray-400 mx-auto mb-4" />
          <p className="text-gray-500">No templates found</p>
          <p className="text-sm text-gray-400 mt-1">
            Create a new template to get started
          </p>
          <button
            onClick={() => setShowCreateModal(true)}
            className="mt-4 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
          >
            Create Template
          </button>
        </div>
      )}

      {/* Create Template Modal */}
      {showCreateModal && (
        <CreateTemplateModal
          onClose={() => setShowCreateModal(false)}
          onCreate={handleCreateTemplate}
        />
      )}
    </div>
  );
};

export default TemplatesTab;
