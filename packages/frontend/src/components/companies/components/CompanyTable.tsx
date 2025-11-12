// FILE: packages/frontend/src/components/companies/components/CompanyTable.tsx
// Table and card view components for company display

import React from "react";
import Portal from "../../common/Portal";
import {
  Building2,
  Globe,
  MoreHorizontal,
  CheckSquare,
  Square,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Edit,
  Trash2,
  Eye,
  Users,
  ToggleLeft,
  History,
  ExternalLink,
  // Add these new icons for relationships
  GitBranch,
  Crown,
  Link2,
  Home,
} from "lucide-react";
import { Company, SortField, SortDirection } from "../types/company.types";
import {
  getCompanyTypeColor,
  getStatusColor,
  getStatusIcon,
  getCompanyTypeDescription,
  formatDate,
  getStatusTextColor,
} from "../utils/companyUtils";

// Table View Component
interface CompanyTableProps {
  companies: Company[];
  selectedCompanies: Set<string>;
  sorting: { field: SortField; direction: SortDirection };
  onSelectAll: () => void;
  onSelectCompany: (id: string) => void;
  onSort: (field: SortField) => void;
  onEdit: (company: Company) => void;
  onDelete: (company: Company) => void;
  isAllSelected: boolean;
}

export const CompanyTable: React.FC<CompanyTableProps> = ({
  companies,
  selectedCompanies,
  sorting,
  onSelectAll,
  onSelectCompany,
  onSort,
  onEdit,
  onDelete,
  isAllSelected,
}) => {
  const getSortIcon = (field: SortField) => {
    if (sorting.field !== field)
      return <ArrowUpDown className="h-4 w-4 text-gray-400" />;
    return sorting.direction === "asc" ? (
      <ArrowUp className="h-4 w-4 text-blue-600" />
    ) : (
      <ArrowDown className="h-4 w-4 text-blue-600" />
    );
  };

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-x-auto">
      {/* Table Header */}
      <div className="px-6 py-3 bg-gray-50 border-b border-gray-200">
        <div className="grid grid-cols-12 gap-4 text-xs font-medium text-gray-500 uppercase tracking-wider">
          <div className="col-span-1 flex items-center">
            <button onClick={onSelectAll} className="mr-2">
              {isAllSelected ? (
                <CheckSquare className="h-4 w-4 text-blue-600" />
              ) : (
                <Square className="h-4 w-4 text-gray-400" />
              )}
            </button>
          </div>
          <div
            className="col-span-4 flex items-center cursor-pointer"
            onClick={() => onSort("name")}
          >
            Company {getSortIcon("name")}
          </div>
          <div
            className="col-span-2 flex items-center cursor-pointer"
            onClick={() => onSort("companyType")}
          >
            Type {getSortIcon("companyType")}
          </div>
          <div
            className="col-span-1 flex items-center cursor-pointer"
            onClick={() => onSort("functionalCurrency")}
          >
            Currency {getSortIcon("functionalCurrency")}
          </div>
          <div
            className="col-span-1 flex items-center cursor-pointer"
            onClick={() => onSort("countryCode")}
          >
            Country {getSortIcon("countryCode")}
          </div>
          <div
            className="col-span-2 flex items-center cursor-pointer"
            onClick={() => onSort("consolidationStatus")}
          >
            Status {getSortIcon("consolidationStatus")}
          </div>
          <div className="col-span-1">Actions</div>
        </div>
      </div>

      {/* Table Body */}
      <div className="divide-y divide-gray-200">
        {companies.map((company) => (
          <CompanyTableRow
            key={company.id}
            company={company}
            isSelected={selectedCompanies.has(company.id)}
            onSelect={() => onSelectCompany(company.id)}
            onEdit={() => onEdit(company)}
            onDelete={() => onDelete(company)}
          />
        ))}
      </div>
    </div>
  );
};

// Add this new component before CompanyTableRow
interface RelationshipTooltipProps {
  company: Company;
}

const RelationshipTooltip: React.FC<RelationshipTooltipProps> = ({
  company,
}) => {
  if (company.companyType === "standalone") {
    return (
      <div className="absolute z-10 w-64 p-3 bg-white border border-gray-200 rounded-lg shadow-lg -top-2 left-8">
        <div className="text-sm">
          <p className="font-medium text-gray-900">{company.name}</p>
          <p className="text-gray-600 mt-1">
            Independent company with no parent-subsidiary relationships.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="absolute z-10 w-80 p-4 bg-white border border-gray-200 rounded-lg shadow-lg -top-2 left-8">
      <div className="text-sm">
        <p className="font-medium text-gray-900 mb-2">{company.name}</p>

        {company.companyType === "parent" && (
          <div className="space-y-2">
            <div className="flex items-center text-blue-700">
              <Crown className="h-4 w-4 mr-2" />
              <span className="font-medium">Parent Company</span>
            </div>
            <p className="text-gray-600">
              {company.subsidiaryCount === 1
                ? "Controls 1 subsidiary company"
                : `Controls ${
                    company.subsidiaryCount || 0
                  } subsidiary companies`}
            </p>
            <div className="text-xs text-gray-500 bg-blue-50 p-2 rounded">
              💡 This company consolidates financial data from its subsidiaries
            </div>
          </div>
        )}

        {company.companyType === "subsidiary" && (
          <div className="space-y-2">
            <div className="flex items-center text-green-700">
              <Link2 className="h-4 w-4 mr-2" />
              <span className="font-medium">Subsidiary Company</span>
            </div>
            {company.parentCompanyName && (
              <p className="text-gray-600">
                Owned by{" "}
                <span className="font-medium">{company.parentCompanyName}</span>
                {company.ownershipDetails && (
                  <span className="text-sm text-gray-500">
                    {" "}
                    ({company.ownershipDetails})
                  </span>
                )}
              </p>
            )}
            <div className="text-xs text-gray-500 bg-green-50 p-2 rounded">
              💡 Financial data is consolidated into parent company reports
            </div>
          </div>
        )}

        {company.companyType === "both" && (
          <div className="space-y-2">
            <div className="flex items-center text-orange-700">
              <GitBranch className="h-4 w-4 mr-2" />
              <span className="font-medium">Parent & Subsidiary</span>
            </div>
            <div className="space-y-1">
              {company.subsidiaryCount && company.subsidiaryCount > 0 && (
                <p className="text-gray-600">
                  • Parent of {company.subsidiaryCount}{" "}
                  {company.subsidiaryCount === 1 ? "company" : "companies"}
                </p>
              )}
              {company.parentCompanies && company.parentCompanies > 0 && (
                <p className="text-gray-600">
                  • Subsidiary of {company.parentCompanies}{" "}
                  {company.parentCompanies === 1 ? "company" : "companies"}
                </p>
              )}
            </div>
            <div className="text-xs text-gray-500 bg-orange-50 p-2 rounded">
              💡 Complex ownership structure - both consolidates and is
              consolidated
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

// Table Row Component
interface CompanyTableRowProps {
  company: Company;
  isSelected: boolean;
  onSelect: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

const CompanyTableRow: React.FC<CompanyTableRowProps> = ({
  company,
  isSelected,
  onSelect,
  onEdit,
  onDelete,
}) => {
  return (
    <div
      className={`px-6 py-4 hover:bg-gray-50 transition-colors ${
        isSelected ? "bg-blue-50" : ""
      }`}
    >
      <div className="grid grid-cols-12 gap-4 items-center">
        {/* Checkbox */}
        <div className="col-span-1">
          <button onClick={onSelect}>
            {isSelected ? (
              <CheckSquare className="h-4 w-4 text-blue-600" />
            ) : (
              <Square className="h-4 w-4 text-gray-400" />
            )}
          </button>
        </div>

        {/* Company Name & Details */}
        <div className="col-span-4">
          <div className="flex items-center">
            <Building2 className="h-5 w-5 text-blue-600 mr-3 flex-shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-medium text-gray-900 truncate">
                {company.name}
              </p>
              <p className="text-xs text-gray-500 truncate">
                {getCompanyTypeDescription(company)}
              </p>
            </div>
          </div>
        </div>

        {/* Type */}
        <div className="col-span-2">
          <span
            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getCompanyTypeColor(
              company.companyType
            )}`}
          >
            {company.companyType}
          </span>
        </div>

        {/* Currency */}
        <div className="col-span-1">
          <span className="text-sm font-medium text-gray-900">
            {company.functionalCurrency}
          </span>
        </div>

        {/* Country */}
        <div className="col-span-1">
          <span className="text-sm text-gray-900">{company.countryCode}</span>
        </div>

        {/* Status */}
        <div className="col-span-2">
          <div className="flex items-center">
            <span
              className={`text-sm mr-2 ${getStatusTextColor(
                company.consolidationStatus
              )}`}
            >
              {getStatusIcon(company.consolidationStatus)}
            </span>
            <span
              className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(
                company.consolidationStatus
              )}`}
            >
              {company.consolidationStatus}
            </span>
          </div>
        </div>

        {/* Actions */}
        <div className="col-span-1">
          <CompanyActionsMenu onEdit={onEdit} onDelete={onDelete} />
        </div>
      </div>
    </div>
  );
};

// Actions Menu Component
interface CompanyActionsMenuProps {
  onEdit: () => void;
  onDelete: () => void;
}

const CompanyActionsMenu: React.FC<CompanyActionsMenuProps> = ({
  onEdit,
  onDelete,
}) => {
  const [isOpen, setIsOpen] = React.useState(false);
  const menuRef = React.useRef<HTMLDivElement>(null);
  const menuPortalRef = React.useRef<HTMLDivElement>(null);
  const buttonRef = React.useRef<HTMLButtonElement>(null);
  const [coords, setCoords] = React.useState<{ top: number; left: number } | null>(null);

  // Close menu when clicking outside
  React.useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      const insideAnchor = menuRef.current?.contains(target);
      const insidePortal = menuPortalRef.current?.contains(target);
      if (!insideAnchor && !insidePortal) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      // Use 'click' so element onClick handlers run before this closes the menu
      document.addEventListener('click', handleClickOutside);
      return () => document.removeEventListener('click', handleClickOutside);
    }
  }, [isOpen]);

  // Position menu in a portal to avoid clipping by parent containers
  React.useEffect(() => {
    if (isOpen && buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      // Place menu below and right-aligned to button
      setCoords({ top: rect.bottom + 8, left: Math.max(8, rect.right - 224) }); // 224px ~ menu width
      const onScrollOrResize = () => {
        const r = buttonRef.current!.getBoundingClientRect();
        setCoords({ top: r.bottom + 8, left: Math.max(8, r.right - 224) });
      };
      window.addEventListener('scroll', onScrollOrResize, true);
      window.addEventListener('resize', onScrollOrResize);
      return () => {
        window.removeEventListener('scroll', onScrollOrResize, true);
        window.removeEventListener('resize', onScrollOrResize);
      };
    }
  }, [isOpen]);

  return (
    <div className="relative" ref={menuRef}>
      <button
        ref={buttonRef}
        onClick={() => setIsOpen(!isOpen)}
        className="p-1 text-gray-400 hover:text-gray-600 rounded hover:bg-gray-100"
      >
        <MoreHorizontal className="h-4 w-4" />
      </button>

      {isOpen && coords && (
        <Portal>
          <div
            ref={menuPortalRef}
            className="w-56 bg-white rounded-md shadow-xl border border-gray-200 py-1 z-[9999]"
            style={{ position: 'fixed', top: coords.top, left: coords.left }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => { onEdit(); setIsOpen(false); }}
              className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 flex items-center"
            >
              <Edit className="h-4 w-4 mr-2" />
              Edit Company
            </button>
            <button
              onClick={() => setIsOpen(false)}
              className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 flex items-center">
              <Eye className="h-4 w-4 mr-2" />
              View Relationships
            </button>
          <button
            onClick={() => setIsOpen(false)}
            className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 flex items-center">
            <Users className="h-4 w-4 mr-2" />
            Add to Group
          </button>
          <button
            onClick={() => setIsOpen(false)}
            className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 flex items-center">
            <ToggleLeft className="h-4 w-4 mr-2" />
            Change Status
          </button>
          <button
            onClick={() => setIsOpen(false)}
            className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 flex items-center">
            <History className="h-4 w-4 mr-2" />
            View History
          </button>
            <div className="border-t border-gray-100 my-1"></div>
            <button
              onClick={() => { onDelete(); setIsOpen(false); }}
              className="w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-red-50 flex items-center"
            >
              <Trash2 className="h-4 w-4 mr-2" />
              Delete
            </button>
          </div>
        </Portal>
      )}
    </div>
  );
};

// Card View Component
interface CompanyCardsProps {
  companies: Company[];
  selectedCompanies: Set<string>;
  onSelectCompany: (id: string) => void;
  onEdit: (company: Company) => void;
  onDelete: (company: Company) => void;
}

export const CompanyCards: React.FC<CompanyCardsProps> = ({
  companies,
  selectedCompanies,
  onSelectCompany,
  onEdit,
  onDelete,
}) => {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      {companies.map((company) => (
        <CompanyCard
          key={company.id}
          company={company}
          isSelected={selectedCompanies.has(company.id)}
          onSelect={() => onSelectCompany(company.id)}
          onEdit={() => onEdit(company)}
          onDelete={() => onDelete(company)}
        />
      ))}
    </div>
  );
};

// Individual Card Component
interface CompanyCardProps {
  company: Company;
  isSelected: boolean;
  onSelect: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

const CompanyCard: React.FC<CompanyCardProps> = ({
  company,
  isSelected,
  onSelect,
  onEdit,
  onDelete,
}) => {
  const [isMenuOpen, setIsMenuOpen] = React.useState(false);
  const cardMenuRef = React.useRef<HTMLDivElement>(null);

  // Close menu when clicking outside
  React.useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (cardMenuRef.current && !cardMenuRef.current.contains(event.target as Node)) {
        setIsMenuOpen(false);
      }
    };

    if (isMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [isMenuOpen]);

  return (
    <div
      className={`bg-white rounded-lg shadow-sm border p-6 hover:shadow-md transition-all ${
        isSelected ? "border-blue-500 bg-blue-50" : "border-gray-200"
      }`}
    >
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center flex-1">
          <button onClick={onSelect} className="mr-3 mt-1">
            {isSelected ? (
              <CheckSquare className="h-4 w-4 text-blue-600" />
            ) : (
              <Square className="h-4 w-4 text-gray-400" />
            )}
          </button>
          <Building2 className="h-8 w-8 text-blue-600 mr-3" />
          <div className="min-w-0 flex-1">
            <h3 className="font-semibold text-gray-900 text-lg truncate">
              {company.name}
            </h3>
            <span
              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium mt-1 ${getCompanyTypeColor(
                company.companyType
              )}`}
            >
              {company.companyType}
            </span>
          </div>
        </div>
        <div className="relative" ref={cardMenuRef}>
          <button
            onClick={() => setIsMenuOpen(!isMenuOpen)}
            className="p-1.5 text-gray-400 hover:text-gray-600 rounded hover:bg-gray-100"
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>

          {/* Card Dropdown Menu */}
          {isMenuOpen && (
            <div className="absolute right-0 bottom-full mb-1 w-56 bg-white rounded-md shadow-xl border border-gray-200 py-1 z-50">
              <button
                onClick={() => { onEdit(); setIsMenuOpen(false); }}
                className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 flex items-center"
              >
                <Edit className="h-4 w-4 mr-2" />
                Edit Company
              </button>
              <button
                onClick={() => { onDelete(); setIsMenuOpen(false); }}
                className="w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-red-50 flex items-center"
              >
                <Trash2 className="h-4 w-4 mr-2" />
                Delete Company
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Company Details */}
      <div className="space-y-3">
        <div className="text-xs text-gray-600 mb-2">
          {getCompanyTypeDescription(company)}
        </div>

        <div className="flex items-center justify-between">
          <span className="text-sm text-gray-600">Currency:</span>
          <span className="text-sm font-medium text-gray-900">
            {company.functionalCurrency}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-sm text-gray-600">Country:</span>
          <div className="flex items-center">
            <Globe className="h-4 w-4 text-gray-400 mr-1" />
            <span className="text-sm font-medium text-gray-900">
              {company.countryCode}
            </span>
          </div>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-sm text-gray-600">Status:</span>
          <div className="flex items-center">
            <span
              className={`text-sm mr-2 ${getStatusTextColor(
                company.consolidationStatus
              )}`}
            >
              {getStatusIcon(company.consolidationStatus)}
            </span>
            <span
              className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(
                company.consolidationStatus
              )}`}
            >
              {company.consolidationStatus}
            </span>
          </div>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-sm text-gray-600">Created:</span>
          <span className="text-sm text-gray-900">
            {formatDate(company.createdAt)}
          </span>
        </div>
      </div>

      {/* View Details Button */}
      <div className="mt-4 pt-4 border-t border-gray-100">
        <button className="w-full flex items-center justify-center px-4 py-2 text-sm font-medium text-blue-600 bg-blue-50 rounded-lg hover:bg-blue-100 transition-colors">
          View Details
          <ExternalLink className="h-4 w-4 ml-1" />
        </button>
      </div>
    </div>
  );
};
