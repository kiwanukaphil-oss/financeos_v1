// FILE: packages/frontend/src/components/groups/components/GroupModals.tsx
// Modal components for group management

import React, { useState, useEffect } from "react";
import {
  Plus,
  Save,
  X,
  AlertTriangle,
  Building2,
  Calendar,
  AlertCircle,
  Trash2,
  Edit,
  TrendingUp,
} from "lucide-react";
import {
  Company,
  ConsolidationGroup,
  GroupFormData,
  CompanyRelationship,
  CURRENCIES,
  EXIT_TYPES,
} from "../types/group.types";

// Create Group Modal Component
interface CreateGroupModalProps {
  isOpen: boolean;
  companies: Company[];
  formData: GroupFormData;
  onFormDataChange: (data: GroupFormData) => void;
  onSubmit: () => void;
  onClose: () => void;
  isSubmitting?: boolean;
}

export const CreateGroupModal: React.FC<CreateGroupModalProps> = ({
  isOpen,
  companies,
  formData,
  onFormDataChange,
  onSubmit,
  onClose,
  isSubmitting = false,
}) => {
  if (!isOpen) return null;

  const handleInputChange = (field: keyof GroupFormData, value: string) => {
    onFormDataChange({ ...formData, [field]: value });
  };

  const addSubsidiary = () => {
    onFormDataChange({
      ...formData,
      selectedSubsidiaries: [
        ...formData.selectedSubsidiaries,
        {
          companyId: "",
          ownershipPercentage: 100,
          joiningDate: "",
        },
      ],
    });
  };

  const removeSubsidiary = (index: number) => {
    onFormDataChange({
      ...formData,
      selectedSubsidiaries: formData.selectedSubsidiaries.filter(
        (_, i) => i !== index
      ),
    });
  };

  const updateSubsidiary = (index: number, field: string, value: any) => {
    onFormDataChange({
      ...formData,
      selectedSubsidiaries: formData.selectedSubsidiaries.map((sub, i) =>
        i === index ? { ...sub, [field]: value } : sub
      ),
    });
  };

  // MODIFIED FUNCTION START
  const getAvailableCompanies = (currentIndex?: number) => {
    const parentId = formData.parentCompanyId;
    // Get IDs of companies selected in OTHER rows, not the current one
    const selectedSubIds = formData.selectedSubsidiaries
      .filter((_, index) => index !== currentIndex)
      .map((s) => s.companyId);

    return companies.filter((company) => {
      // Filter out the parent company
      if (company.id === parentId) return false;
      // Filter out companies selected in other rows
      if (selectedSubIds.includes(company.id)) return false;
      return true;
    });
  };
  // MODIFIED FUNCTION END

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg p-6 w-full max-w-4xl max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center mb-6">
          <h3 className="text-xl font-semibold text-gray-900">
            Create Consolidation Group
          </h3>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600"
            disabled={isSubmitting}
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        <div className="space-y-6">
          {/* Step 1: Group Details */}
          <div className="bg-blue-50 rounded-lg p-4">
            <h4 className="text-sm font-medium text-blue-900 mb-3">
              Step 1: Group Information
            </h4>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Group Name
                </label>
                <input
                  type="text"
                  value={formData.groupName}
                  onChange={(e) =>
                    handleInputChange("groupName", e.target.value)
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="e.g., ACME Group"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Group Code
                </label>
                <input
                  type="text"
                  value={formData.groupCode}
                  onChange={(e) =>
                    handleInputChange("groupCode", e.target.value)
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="e.g., ACME_GRP"
                />
              </div>
            </div>
          </div>

          {/* Step 2: Parent Company */}
          <div className="bg-green-50 rounded-lg p-4">
            <h4 className="text-sm font-medium text-green-900 mb-3">
              Step 2: Select Parent Company
            </h4>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Parent Company
                </label>
                <select
                  value={formData.parentCompanyId}
                  onChange={(e) =>
                    handleInputChange("parentCompanyId", e.target.value)
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Select parent company...</option>
                  {companies.map((company) => (
                    <option key={company.id} value={company.id}>
                      {company.name} ({company.functionalCurrency})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Reporting Currency
                </label>
                <select
                  value={formData.consolidationCurrency}
                  onChange={(e) =>
                    handleInputChange("consolidationCurrency", e.target.value)
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {CURRENCIES.map((curr) => (
                    <option key={curr} value={curr}>
                      {curr}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Step 3: Add Subsidiaries */}
          <div className="bg-purple-50 rounded-lg p-4">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-sm font-medium text-purple-900">
                Step 3: Add Subsidiaries
              </h4>
              <button
                onClick={addSubsidiary}
                className="flex items-center px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                disabled={!formData.parentCompanyId || isSubmitting}
              >
                <Plus className="h-4 w-4 mr-2" />
                Add Subsidiary
              </button>
            </div>

            {formData.selectedSubsidiaries.length === 0 ? (
              <div className="text-center py-4 text-purple-600">
                <AlertCircle className="h-6 w-6 mx-auto mb-2" />
                <p className="text-sm">No subsidiaries added yet.</p>
                <p className="text-xs">
                  Click "Add Subsidiary" to start building your group.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {formData.selectedSubsidiaries.map((subsidiary, index) => (
                  <div
                    key={index}
                    className="flex items-center space-x-3 p-3 bg-white rounded border"
                  >
                    <div className="flex-1">
                      <select
                        value={subsidiary.companyId}
                        onChange={(e) =>
                          updateSubsidiary(index, "companyId", e.target.value)
                        }
                        className="w-full px-2 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                      >
                        <option value="">Select subsidiary...</option>
                        {/* MODIFIED: Pass the index to the function call */}
                        {getAvailableCompanies(index).map((company) => (
                          <option key={company.id} value={company.id}>
                            {company.name} ({company.functionalCurrency})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="w-20">
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.01"
                        value={subsidiary.ownershipPercentage}
                        onChange={(e) =>
                          updateSubsidiary(
                            index,
                            "ownershipPercentage",
                            parseFloat(e.target.value) || 0
                          )
                        }
                        className="w-full px-2 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                        placeholder="0"
                      />
                      <label className="text-xs text-gray-500">% Owned</label>
                    </div>
                    <div className="w-36">
                      <input
                        type="date"
                        value={subsidiary.joiningDate}
                        onChange={(e) =>
                          updateSubsidiary(index, "joiningDate", e.target.value)
                        }
                        className="w-full px-2 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                        required
                      />
                      <label className="text-xs text-gray-500">
                        Member Since
                      </label>
                    </div>
                    <button
                      onClick={() => removeSubsidiary(index)}
                      className="p-2 text-red-600 hover:bg-red-50 rounded-md"
                      disabled={isSubmitting}
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end space-x-3 pt-6 border-t border-gray-200">
            <button
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 border border-gray-300 rounded-md hover:bg-gray-200"
              disabled={isSubmitting}
            >
              Cancel
            </button>
            <button
              onClick={onSubmit}
              disabled={
                !formData.groupName ||
                !formData.groupCode ||
                !formData.parentCompanyId ||
                formData.selectedSubsidiaries.length === 0 ||
                formData.selectedSubsidiaries.some(
                  (sub) => !sub.companyId || !sub.joiningDate
                ) ||
                isSubmitting
              }
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 border border-transparent rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Save className="h-4 w-4 mr-2 inline" />
              {isSubmitting ? "Creating..." : "Create Group"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// Add Member Modal Component
interface AddMemberModalProps {
  isOpen: boolean;
  companies: Company[];
  onAdd: (
    subsidiaryId: string,
    ownershipPercentage: number,
    acquisitionDate: string
  ) => void;
  onClose: () => void;
  isSubmitting?: boolean;
}

export const AddMemberModal: React.FC<AddMemberModalProps> = ({
  isOpen,
  companies,
  onAdd,
  onClose,
  isSubmitting = false,
}) => {
  const [selectedCompany, setSelectedCompany] = useState("");
  const [ownershipPercentage, setOwnershipPercentage] = useState(100);
  const [acquisitionDate, setAcquisitionDate] = useState("");

  const handleSubmit = () => {
    if (selectedCompany && acquisitionDate) {
      onAdd(selectedCompany, ownershipPercentage, acquisitionDate);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg p-6 w-full max-w-md">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-lg font-semibold text-gray-900">
            Add Company to Group
          </h3>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600"
            disabled={isSubmitting}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Company to Add
            </label>
            <select
              value={selectedCompany}
              onChange={(e) => setSelectedCompany(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">Select company...</option>
              {companies.map((company) => (
                <option key={company.id} value={company.id}>
                  {company.name} ({company.functionalCurrency})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Ownership Percentage
            </label>
            <div className="relative">
              <input
                type="number"
                min="0"
                max="100"
                step="0.01"
                value={ownershipPercentage}
                onChange={(e) =>
                  setOwnershipPercentage(parseFloat(e.target.value) || 0)
                }
                className="w-full px-3 py-2 pr-8 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <span className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400">
                %
              </span>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Member of Group Since *
            </label>
            <input
              type="date"
              value={acquisitionDate}
              onChange={(e) => setAcquisitionDate(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
            />
            <p className="text-xs text-gray-500 mt-1">
              Actual acquisition/control date for consolidation purposes
            </p>
          </div>

          {/* Consolidation Impact Notice */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
            <div className="flex items-start">
              <AlertCircle className="h-4 w-4 text-blue-600 mt-0.5 mr-2 flex-shrink-0" />
              <div>
                <h4 className="text-xs font-medium text-blue-900 mb-1">
                  Consolidation Impact
                </h4>
                <p className="text-xs text-blue-800">
                  This date determines when consolidation begins for this
                  subsidiary. Historical data before this date will be excluded
                  from group consolidation.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="flex justify-end space-x-3 mt-6">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 border border-gray-300 rounded-md hover:bg-gray-200"
            disabled={isSubmitting}
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            disabled={!selectedCompany || !acquisitionDate || isSubmitting}
            className="px-4 py-2 text-sm font-medium text-white bg-blue-600 border border-transparent rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSubmitting ? "Adding..." : "Add to Group"}
          </button>
        </div>
      </div>
    </div>
  );
};

// Exit Member Modal Component
interface ExitMemberModalProps {
  isOpen: boolean;
  relationship: CompanyRelationship | null;
  onExit: (
    relationshipId: string,
    exitDate: string,
    exitType: string,
    exitNotes: string
  ) => void;
  onClose: () => void;
  isSubmitting?: boolean;
}

export const ExitMemberModal: React.FC<ExitMemberModalProps> = ({
  isOpen,
  relationship,
  onExit,
  onClose,
  isSubmitting = false,
}) => {
  const [exitDate, setExitDate] = useState(
    new Date().toISOString().split("T")[0]
  );
  const [exitType, setExitType] = useState("sale_to_third_party");
  const [exitNotes, setExitNotes] = useState("");

  const handleSubmit = () => {
    if (exitDate && exitType && relationship) {
      onExit(relationship.id, exitDate, exitType, exitNotes);
    }
  };

  if (!isOpen || !relationship) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg p-6 w-full max-w-2xl">
        <div className="flex justify-between items-center mb-6">
          <h3 className="text-xl font-semibold text-gray-900">
            Process Exit: {relationship.subsidiaryCompany.name}
          </h3>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600"
            disabled={isSubmitting}
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        <div className="space-y-6">
          {/* Company Info */}
          <div className="bg-blue-50 rounded-lg p-4">
            <h4 className="text-sm font-medium text-blue-900 mb-2">
              Company Information
            </h4>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <span className="font-medium">Company:</span>{" "}
                {relationship.subsidiaryCompany.name}
              </div>
              <div>
                <span className="font-medium">Current Ownership:</span>{" "}
                {relationship.ownershipPercentage}%
              </div>
              <div>
                <span className="font-medium">Joined Group:</span>{" "}
                {new Date(relationship.acquisitionDate).toLocaleDateString()}
              </div>
              <div>
                <span className="font-medium">Status:</span>{" "}
                {relationship.relationshipStatus}
              </div>
            </div>
          </div>

          {/* Exit Details */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Exit Date *
              </label>
              <input
                type="date"
                value={exitDate}
                onChange={(e) => setExitDate(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Exit Type *
              </label>
              <select
                value={exitType}
                onChange={(e) => setExitType(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {EXIT_TYPES.map((type) => (
                  <option key={type.value} value={type.value}>
                    {type.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Exit Notes */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Exit Notes
            </label>
            <textarea
              value={exitNotes}
              onChange={(e) => setExitNotes(e.target.value)}
              rows={4}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Provide context about the exit (e.g., sale price, buyer information, strategic reasons, regulatory approvals, etc.)"
            />
          </div>

          {/* Impact Notice */}
          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
            <div className="flex items-start">
              <AlertCircle className="h-5 w-5 text-yellow-600 mt-0.5 mr-3 flex-shrink-0" />
              <div>
                <h4 className="text-sm font-medium text-yellow-900 mb-1">
                  Consolidation Impact
                </h4>
                <p className="text-sm text-yellow-800">
                  This company will be included in group consolidation through{" "}
                  <strong>{new Date(exitDate).toLocaleDateString()}</strong> and
                  excluded from{" "}
                  <strong>
                    {new Date(
                      new Date(exitDate).getTime() + 24 * 60 * 60 * 1000
                    ).toLocaleDateString()}
                  </strong>{" "}
                  onwards. Historical consolidations remain valid.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="flex justify-end space-x-3 mt-8">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 border border-gray-300 rounded-md hover:bg-gray-200"
            disabled={isSubmitting}
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            disabled={!exitDate || !exitType || isSubmitting}
            className="px-4 py-2 text-sm font-medium text-white bg-orange-600 border border-transparent rounded-md hover:bg-orange-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Calendar className="h-4 w-4 mr-2 inline" />
            {isSubmitting ? "Processing..." : "Process Exit"}
          </button>
        </div>
      </div>
    </div>
  );
};

// Delete Confirmation Modal Component
interface DeleteConfirmModalProps {
  isOpen: boolean;
  relationship: CompanyRelationship | null;
  onDelete: (relationshipId: string) => void;
  onClose: () => void;
  isSubmitting?: boolean;
}

export const DeleteConfirmModal: React.FC<DeleteConfirmModalProps> = ({
  isOpen,
  relationship,
  onDelete,
  onClose,
  isSubmitting = false,
}) => {
  const handleDelete = () => {
    if (relationship) {
      onDelete(relationship.id);
    }
  };

  if (!isOpen || !relationship) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg p-6 w-full max-w-md">
        <div className="flex items-center mb-4">
          <AlertTriangle className="h-6 w-6 text-red-600 mr-3" />
          <h3 className="text-lg font-semibold text-gray-900">
            Delete Relationship
          </h3>
        </div>

        <div className="mb-6">
          <p className="text-gray-600 mb-4">
            Are you sure you want to permanently delete the relationship between
            the parent company and{" "}
            <strong>{relationship.subsidiaryCompany.name}</strong>?
          </p>

          <div className="bg-red-50 border border-red-200 rounded-lg p-3">
            <p className="text-sm text-red-800">
              <strong>Warning:</strong> This action cannot be undone and will
              permanently remove all historical data. Consider using "Process
              Exit" instead to maintain historical integrity.
            </p>
          </div>
        </div>

        <div className="flex justify-end space-x-3">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 border border-gray-300 rounded-md hover:bg-gray-200"
            disabled={isSubmitting}
          >
            Cancel
          </button>
          <button
            onClick={handleDelete}
            disabled={isSubmitting}
            className="px-4 py-2 text-sm font-medium text-white bg-red-600 border border-transparent rounded-md hover:bg-red-700 disabled:opacity-50"
          >
            <Trash2 className="h-4 w-4 mr-2 inline" />
            {isSubmitting ? "Deleting..." : "Delete Permanently"}
          </button>
        </div>
      </div>
    </div>
  );
};

// Edit Group Modal Component
interface EditGroupModalProps {
  isOpen: boolean;
  group: ConsolidationGroup | null;
  companies: Company[];
  onUpdate: (groupData: Partial<ConsolidationGroup>) => void;
  onClose: () => void;
  isSubmitting?: boolean;
}

export const EditGroupModal: React.FC<EditGroupModalProps> = ({
  isOpen,
  group,
  companies,
  onUpdate,
  onClose,
  isSubmitting = false,
}) => {
  const [formData, setFormData] = useState({
    groupName: "",
    groupCode: "",
    consolidationCurrency: "",
    parentCompanyId: "",
    isActive: true,
  });

  // Initialize form data when group changes
  useEffect(() => {
    if (group) {
      setFormData({
        groupName: group.groupName,
        groupCode: group.groupCode,
        consolidationCurrency: group.consolidationCurrency,
        parentCompanyId: group.parentCompanyId,
        isActive: group.isActive,
      });
    }
  }, [group]);

  const handleInputChange = (field: string, value: string | boolean) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = () => {
    if (formData.groupName && formData.groupCode && formData.parentCompanyId) {
      onUpdate(formData);
    }
  };

  if (!isOpen || !group) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg p-6 w-full max-w-lg">
        <div className="flex justify-between items-center mb-6">
          <h3 className="text-xl font-semibold text-gray-900">
            Edit Group: {group.groupName}
          </h3>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600"
            disabled={isSubmitting}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4">
          {/* Group Name */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Group Name *
            </label>
            <input
              type="text"
              value={formData.groupName}
              onChange={(e) => handleInputChange("groupName", e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Enter group name"
              disabled={isSubmitting}
            />
          </div>

          {/* Group Code */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Group Code *
            </label>
            <input
              type="text"
              value={formData.groupCode}
              onChange={(e) =>
                handleInputChange("groupCode", e.target.value.toUpperCase())
              }
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Enter group code"
              disabled={isSubmitting}
            />
          </div>

          {/* Parent Company */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Parent Company *
            </label>
            <select
              value={formData.parentCompanyId}
              onChange={(e) =>
                handleInputChange("parentCompanyId", e.target.value)
              }
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              disabled={isSubmitting}
            >
              <option value="">Select parent company</option>
              {companies.map((company) => (
                <option key={company.id} value={company.id}>
                  {company.name} ({company.functionalCurrency})
                </option>
              ))}
            </select>
          </div>

          {/* Consolidation Currency */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Consolidation Currency *
            </label>
            <select
              value={formData.consolidationCurrency}
              onChange={(e) =>
                handleInputChange("consolidationCurrency", e.target.value)
              }
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              disabled={isSubmitting}
            >
              <option value="">Select currency</option>
              {CURRENCIES.map((currency) => (
                <option key={currency} value={currency}>
                  {currency}
                </option>
              ))}
            </select>
          </div>

          {/* Status Toggle */}
          <div>
            <label className="flex items-center">
              <input
                type="checkbox"
                checked={formData.isActive}
                onChange={(e) =>
                  handleInputChange("isActive", e.target.checked)
                }
                className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                disabled={isSubmitting}
              />
              <span className="ml-2 text-sm text-gray-700">
                Group is active
              </span>
            </label>
          </div>
        </div>

        <div className="flex justify-end space-x-3 mt-6">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 border border-gray-300 rounded-md hover:bg-gray-200"
            disabled={isSubmitting}
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            disabled={
              !formData.groupName ||
              !formData.groupCode ||
              !formData.parentCompanyId ||
              !formData.consolidationCurrency ||
              isSubmitting
            }
            className="px-4 py-2 text-sm font-medium text-white bg-blue-600 border border-transparent rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Save className="h-4 w-4 mr-2 inline" />
            {isSubmitting ? "Updating..." : "Update Group"}
          </button>
        </div>
      </div>
    </div>
  );
};

// Run Consolidation Modal Component
interface RunConsolidationModalProps {
  isOpen: boolean;
  group: ConsolidationGroup | null;
  onRunConsolidation: (period: string, options: ConsolidationOptions) => void;
  onClose: () => void;
  isSubmitting?: boolean;
}

interface ConsolidationOptions {
  includeCurrencyTranslation: boolean;
  includeEliminations: boolean;
  asOfDate: string;
  reportingCurrency?: string;
}

export const RunConsolidationModal: React.FC<RunConsolidationModalProps> = ({
  isOpen,
  group,
  onRunConsolidation,
  onClose,
  isSubmitting = false,
}) => {
  const [period, setPeriod] = useState("");
  const [customPeriod, setCustomPeriod] = useState("");
  const [useCustomPeriod, setUseCustomPeriod] = useState(false);
  const [asOfDate, setAsOfDate] = useState(
    new Date().toISOString().split("T")[0]
  );
  const [includeCurrencyTranslation, setIncludeCurrencyTranslation] =
    useState(true);
  const [includeEliminations, setIncludeEliminations] = useState(true);

  // Compute and auto-fill As Of Date from selected period
  const getPeriodEndDate = (p: string): string => {
    // Format date as YYYY-MM-DD using local timezone (avoids UTC offset issues)
    const formatLocalDate = (date: Date): string => {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };

    if (!p) return formatLocalDate(new Date());
    if (/^\d{4}$/.test(p)) {
      const y = parseInt(p, 10);
      return formatLocalDate(new Date(y, 11, 31));
    }
    if (/^\d{4}-\d{2}$/.test(p)) {
      const [ys, ms] = p.split("-");
      const y = parseInt(ys, 10);
      const m = parseInt(ms, 10) - 1;
      const end = new Date(y, m + 1, 0);
      return formatLocalDate(end);
    }
    if (/^\d{4}-Q[1-4]$/.test(p)) {
      const [ys, qStr] = p.split("-");
      const y = parseInt(ys, 10);
      const q = parseInt(qStr.substring(1), 10);
      const endMonth = q * 3 - 1; // Q1=2, Q2=5, Q3=8, Q4=11
      const end = new Date(y, endMonth + 1, 0);
      return formatLocalDate(end);
    }
    return formatLocalDate(new Date());
  };

  useEffect(() => {
    const selected = useCustomPeriod ? customPeriod : period;
    if (selected) {
      setAsOfDate(getPeriodEndDate(selected));
    }
  }, [period, customPeriod, useCustomPeriod]);

  // Generate dynamic period options
  const generatePeriodOptions = () => {
    const options = [];
    const currentDate = new Date();
    const currentYear = currentDate.getFullYear();
    const currentMonth = currentDate.getMonth(); // 0-indexed

    // Add monthly periods for last 12 months
    for (let i = 0; i < 12; i++) {
      const date = new Date(currentYear, currentMonth - i, 1);
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, "0");
      const periodValue = `${year}-${month}`;
      const monthName = date.toLocaleDateString("en-US", { month: "long" });
      options.push({
        value: periodValue,
        label: `${monthName} ${year}`,
        type: "month",
      });
    }

    // Add quarterly periods for current and last year
    const quarters = ["Q1", "Q2", "Q3", "Q4"];
    for (let y = 0; y < 2; y++) {
      const year = currentYear - y;
      quarters.forEach((q) => {
        options.push({
          value: `${year}-${q}`,
          label: `${q} ${year}`,
          type: "quarter",
        });
      });
    }

    // Add yearly periods
    for (let y = 0; y < 3; y++) {
      const year = currentYear - y;
      options.push({
        value: `${year}`,
        label: `Year ${year}`,
        type: "year",
      });
    }

    return options;
  };

  const periodOptions = generatePeriodOptions();

  const handleSubmit = () => {
    const selectedPeriod = useCustomPeriod ? customPeriod : period;
    if (selectedPeriod && asOfDate) {
      const options: ConsolidationOptions = {
        includeCurrencyTranslation,
        includeEliminations,
        asOfDate,
        reportingCurrency: group?.consolidationCurrency,
      };
      onRunConsolidation(selectedPeriod, options);
    }
  };

  if (!isOpen || !group) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg p-6 w-full max-w-lg">
        <div className="flex justify-between items-center mb-6">
          <h3 className="text-xl font-semibold text-gray-900">
            Run Consolidation: {group.groupName}
          </h3>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600"
            disabled={isSubmitting}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Group Info */}
        <div className="mb-6 p-4 bg-blue-50 border border-blue-200 rounded-lg">
          <div className="flex items-start">
            <TrendingUp className="h-5 w-5 text-blue-600 mt-0.5 mr-3 flex-shrink-0" />
            <div>
              <h4 className="text-sm font-medium text-blue-900 mb-1">
                Consolidation Details
              </h4>
              <p className="text-sm text-blue-800">
                This will run a financial consolidation for all active members
                of this group. Reporting currency:{" "}
                <strong>{group.consolidationCurrency}</strong>
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-4">
          {/* Period Selection */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="block text-sm font-medium text-gray-700">
                Consolidation Period *
              </label>
              <label className="flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={useCustomPeriod}
                  onChange={(e) => setUseCustomPeriod(e.target.checked)}
                  className="rounded border-gray-300 text-blue-600 focus:ring-blue-500 mr-2"
                  disabled={isSubmitting}
                />
                <span className="text-xs text-gray-600">Custom period</span>
              </label>
            </div>

            {useCustomPeriod ? (
              <div>
                <input
                  type="text"
                  value={customPeriod}
                  onChange={(e) => setCustomPeriod(e.target.value)}
                  placeholder="e.g., 2023, 2023-11, 2023-Q1"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  disabled={isSubmitting}
                />
                <p className="mt-1 text-xs text-gray-500">
                  Enter period in format: YYYY (yearly), YYYY-MM (monthly), or YYYY-Q1 (quarterly)
                </p>
              </div>
            ) : (
              <div>
                <select
                  value={period}
                  onChange={(e) => setPeriod(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  disabled={isSubmitting}
                >
                  <option value="">Select period</option>
                  <optgroup label="Monthly">
                    {periodOptions
                      .filter((opt) => opt.type === "month")
                      .map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                  </optgroup>
                  <optgroup label="Quarterly">
                    {periodOptions
                      .filter((opt) => opt.type === "quarter")
                      .map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                  </optgroup>
                  <optgroup label="Yearly">
                    {periodOptions
                      .filter((opt) => opt.type === "year")
                      .map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                  </optgroup>
                </select>
                <p className="mt-1 text-xs text-gray-500">
                  Select the period for which to run consolidation
                </p>
              </div>
            )}
          </div>

          {/* As Of Date (auto-set to closing date of selected period; editable) */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              As Of Date *
            </label>
            <input
              type="date"
              value={asOfDate}
              onChange={(e) => setAsOfDate(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              disabled={isSubmitting}
            />
            <p className="text-xs text-gray-500 mt-1">
              Auto-filled from the selected period; you can override.
            </p>
          </div>

          {/* Consolidation Options */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Consolidation Options
            </label>
            <div className="space-y-2">
              <label className="flex items-center">
                <input
                  type="checkbox"
                  checked={includeCurrencyTranslation}
                  onChange={(e) =>
                    setIncludeCurrencyTranslation(e.target.checked)
                  }
                  className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  disabled={isSubmitting}
                />
                <span className="ml-2 text-sm text-gray-700">
                  Include currency translation
                </span>
              </label>
              <label className="flex items-center">
                <input
                  type="checkbox"
                  checked={includeEliminations}
                  onChange={(e) => setIncludeEliminations(e.target.checked)}
                  className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  disabled={isSubmitting}
                />
                <span className="ml-2 text-sm text-gray-700">
                  Include inter-company eliminations
                </span>
              </label>
            </div>
          </div>
        </div>

        <div className="flex justify-end space-x-3 mt-6">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 border border-gray-300 rounded-md hover:bg-gray-200"
            disabled={isSubmitting}
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            disabled={
              (!useCustomPeriod && !period) ||
              (useCustomPeriod && !customPeriod) ||
              !asOfDate ||
              isSubmitting
            }
            className="px-4 py-2 text-sm font-medium text-white bg-green-600 border border-transparent rounded-md hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center"
          >
            <TrendingUp className="h-4 w-4 mr-2" />
            {isSubmitting ? "Running Consolidation..." : "Run Consolidation"}
          </button>
        </div>
      </div>
    </div>
  );
};
