// FILE: packages/frontend/src/components/payroll/components/modals/EmployeeFormModal.tsx
import React, { useState, useEffect } from "react";
import { X, AlertCircle } from "lucide-react";
import { employeeSchema } from "../../validation/schemas";
import { useToast } from "../../../ui/toast";
import type { z } from "zod";
import { API_URL, getAuthHeaders } from "../../../../services/api";

interface Bank {
  id: string;
  bankName: string;
  sortCode: string;
  bankCode?: string;
  country: string;
  isActive: boolean;
}

interface Employee {
  id: string;
  employeeId: string;
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string;
  tin?: string;
  nssfNumber?: string;
  gender?: string;
  jobTitle?: string;
  department?: string;
  employmentType: "full_time" | "contractor";
  expenseClassification: "R&D" | "S&M" | "G&A";
  baseSalary?: number;
  salaryType?: "monthly" | "hourly" | "fixed_contract";
  currency?: string;
  hireDate: string;
  contractStartDate?: string;
  contractEndDate?: string;
  bankId?: string;
  bankName?: string;
  bankBranch?: string;
  bankAccountNumber?: string;
  bankAccountName?: string;
  mobileMoneyNumber?: string;
  mobileMoneyName?: string;
}

interface EmployeeFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: any) => Promise<void>;
  employee: Employee | null;
  companyDefaultCurrency: string;
  companyJurisdiction?: string;
}

const EmployeeFormModal: React.FC<EmployeeFormModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  employee,
  companyDefaultCurrency,
  companyJurisdiction,
}) => {
  const { addToast } = useToast();
  const [banks, setBanks] = useState<Bank[]>([]);
  const [loadingBanks, setLoadingBanks] = useState(false);
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});

  // Fetch banks when modal opens or jurisdiction changes
  useEffect(() => {
    if (isOpen) {
      fetchBanks();
    }
  }, [isOpen, companyJurisdiction]);

  const fetchBanks = async () => {
    setLoadingBanks(true);
    try {
      // Filter banks by company jurisdiction if available
      const url = companyJurisdiction
        ? `${API_URL}/api/payroll/banks?country=${encodeURIComponent(companyJurisdiction)}`
        : `${API_URL}/api/payroll/banks`;

      const response = await fetch(url, { headers: getAuthHeaders() });
      if (response.ok) {
        const data = await response.json();
        setBanks(data.banks || []);
      }
    } catch (error) {
      console.error("Failed to fetch banks:", error);
    } finally {
      setLoadingBanks(false);
    }
  };

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setValidationErrors({}); // Clear previous errors

    const formData = new FormData(e.currentTarget);

    // Prepare data for validation
    const rawData = {
      employeeId: formData.get("employeeId") as string,
      firstName: formData.get("firstName") as string,
      lastName: formData.get("lastName") as string,
      email: formData.get("email") as string || '',
      phone: formData.get("phone") as string || '',
      tin: formData.get("tin") as string || '',
      nssfNumber: formData.get("nssfNumber") as string || '',
      gender: formData.get("gender") as string || '',
      hireDate: formData.get("hireDate") ? new Date(formData.get("hireDate") as string) : new Date(),
      jobTitle: formData.get("jobTitle") as string || '',
      department: formData.get("department") as string || '',
      employmentType: formData.get("employmentType") as string,
      expenseClassification: formData.get("expenseClassification") as string,
      salaryType: formData.get("salaryType") as string || '',
      baseSalary: formData.get("baseSalary") ? Number((formData.get("baseSalary") as string).replace(/,/g, '')) : NaN,
      currency: formData.get("currency") as string || companyDefaultCurrency,
      contractStartDate: formData.get("contractStartDate") ? new Date(formData.get("contractStartDate") as string) : undefined,
      contractEndDate: formData.get("contractEndDate") ? new Date(formData.get("contractEndDate") as string) : undefined,
      bankId: formData.get("bankId") as string || '',
      bankBranch: formData.get("bankBranch") as string || '',
      bankAccountNumber: formData.get("bankAccountNumber") as string || '',
      bankAccountName: formData.get("bankAccountName") as string || '',
      mobileMoneyNumber: formData.get("mobileMoneyNumber") as string || '',
      mobileMoneyName: formData.get("mobileMoneyName") as string || '',
    };

    // Validate with Zod
    const validation = employeeSchema.safeParse(rawData);

    if (!validation.success) {
      // Format and display validation errors
      const errors: Record<string, string> = {};
      validation.error.issues.forEach((issue) => {
        const path = issue.path.join('.');
        errors[path] = issue.message;
      });

      setValidationErrors(errors);

      // Show toast notification
      addToast({
        type: 'error',
        title: 'Validation Error',
        description: `Please fix ${validation.error.issues.length} error(s) in the form`,
        duration: 5000,
      });

      // Scroll to first error
      const firstErrorField = document.querySelector('[data-error="true"]');
      if (firstErrorField) {
        firstErrorField.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }

      return; // Stop submission
    }

    // Validation passed, prepare data for API
    const validatedData = validation.data;
    const submitData = {
      ...validatedData,
      email: validatedData.email || undefined,
      phone: validatedData.phone || undefined,
      tin: validatedData.tin || undefined,
      nssfNumber: validatedData.nssfNumber || undefined,
      gender: validatedData.gender || undefined,
      jobTitle: validatedData.jobTitle || undefined,
      department: validatedData.department || undefined,
      salaryType: validatedData.salaryType || undefined,
      baseSalary: isNaN(validatedData.baseSalary || NaN) ? undefined : validatedData.baseSalary,
      bankBranch: validatedData.bankBranch || undefined,
      bankAccountNumber: validatedData.bankAccountNumber || undefined,
      bankAccountName: validatedData.bankAccountName || undefined,
      mobileMoneyNumber: validatedData.mobileMoneyNumber || undefined,
      mobileMoneyName: validatedData.mobileMoneyName || undefined,
    };

    await onSubmit(submitData);
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between sticky top-0 bg-white">
          <h3 className="text-lg font-semibold text-gray-900">
            {employee ? "Edit Employee" : "Add New Employee"}
          </h3>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="px-6 py-4">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Employee ID <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  name="employeeId"
                  defaultValue={employee?.employeeId}
                  required
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="EMP-001"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  First Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  name="firstName"
                  defaultValue={employee?.firstName}
                  required
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Last Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  name="lastName"
                  defaultValue={employee?.lastName}
                  required
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                <input
                  type="email"
                  name="email"
                  defaultValue={employee?.email || ""}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
                <input
                  type="tel"
                  name="phone"
                  defaultValue={employee?.phone || ""}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  TIN (Tax Identification Number)
                </label>
                <input
                  type="text"
                  name="tin"
                  defaultValue={employee?.tin || ""}
                  placeholder="e.g., 1000123456"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  NSSF Number
                </label>
                <input
                  type="text"
                  name="nssfNumber"
                  defaultValue={employee?.nssfNumber || ""}
                  placeholder="e.g., SF123456789"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Gender</label>
                <select
                  name="gender"
                  defaultValue={employee?.gender || ""}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Select Gender</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Hire Date <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  name="hireDate"
                  defaultValue={employee?.hireDate ? new Date(employee.hireDate).toISOString().split('T')[0] : ""}
                  required
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Job Title</label>
                <input
                  type="text"
                  name="jobTitle"
                  defaultValue={employee?.jobTitle || ""}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Department</label>
                <input
                  type="text"
                  name="department"
                  defaultValue={employee?.department || ""}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Employment Type <span className="text-red-500">*</span>
                </label>
                <select
                  name="employmentType"
                  defaultValue={employee?.employmentType || "full_time"}
                  required
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="full_time">Full Time</option>
                  <option value="contractor">Contractor</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Expense Classification <span className="text-red-500">*</span>
                </label>
                <select
                  name="expenseClassification"
                  defaultValue={employee?.expenseClassification || "G&A"}
                  required
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="R&D">R&D (Research & Development)</option>
                  <option value="S&M">S&M (Sales & Marketing)</option>
                  <option value="G&A">G&A (General & Administrative)</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Salary Type
                </label>
                <select
                  name="salaryType"
                  defaultValue={employee?.salaryType || ""}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Select Type</option>
                  <option value="monthly">Monthly</option>
                  <option value="hourly">Hourly</option>
                  <option value="fixed_contract">Fixed Contract</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Base Salary
                </label>
                <input
                  type="number"
                  name="baseSalary"
                  defaultValue={employee?.baseSalary || ""}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  step="0.01"
                  placeholder="0.00"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Currency</label>
                <input
                  type="text"
                  name="currency"
                  defaultValue={employee?.currency || companyDefaultCurrency}
                  placeholder={`Default: ${companyDefaultCurrency}`}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <p className="text-xs text-gray-500 mt-1">Company default: {companyDefaultCurrency} (can be changed per employee)</p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Contract Start Date
                </label>
                <input
                  type="date"
                  name="contractStartDate"
                  defaultValue={employee?.contractStartDate ? new Date(employee.contractStartDate).toISOString().split('T')[0] : ""}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Contract End Date
                </label>
                <input
                  type="date"
                  name="contractEndDate"
                  defaultValue={employee?.contractEndDate ? new Date(employee.contractEndDate).toISOString().split('T')[0] : ""}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            {/* Bank Details Section */}
            <div className="pt-4 border-t border-gray-200">
              <h4 className="text-sm font-semibold text-gray-900 mb-3">Bank Details</h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Bank <span className="text-red-500">*</span>
                  </label>
                  <select
                    name="bankId"
                    defaultValue={employee?.bankId || ""}
                    required
                    disabled={loadingBanks}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100"
                  >
                    <option value="">Select Bank</option>
                    {banks.map((bank) => (
                      <option key={bank.id} value={bank.id}>
                        {bank.bankName} - {bank.sortCode}
                      </option>
                    ))}
                  </select>
                  {loadingBanks && (
                    <p className="text-xs text-gray-500 mt-1">Loading banks...</p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Bank Branch
                  </label>
                  <input
                    type="text"
                    name="bankBranch"
                    defaultValue={employee?.bankBranch || ""}
                    placeholder="e.g., Kampala Road"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Account Number
                  </label>
                  <input
                    type="text"
                    name="bankAccountNumber"
                    defaultValue={employee?.bankAccountNumber || ""}
                    placeholder="e.g., 9030012345678"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Account Name
                  </label>
                  <input
                    type="text"
                    name="bankAccountName"
                    defaultValue={employee?.bankAccountName || ""}
                    placeholder="As registered with bank"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Mobile Money Number
                  </label>
                  <input
                    type="text"
                    name="mobileMoneyNumber"
                    defaultValue={employee?.mobileMoneyNumber || ""}
                    placeholder="e.g., 256700123456"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Mobile Money Provider
                  </label>
                  <select
                    name="mobileMoneyName"
                    defaultValue={employee?.mobileMoneyName || ""}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">Select Provider</option>
                    <option value="MTN">MTN Mobile Money</option>
                    <option value="Airtel">Airtel Money</option>
                    <option value="M-Pesa">M-Pesa (Vodafone)</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="flex justify-end space-x-2 pt-4 border-t border-gray-200">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
              >
                {employee ? "Update Employee" : "Create Employee"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default EmployeeFormModal;
