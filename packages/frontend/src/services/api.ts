// FILE: packages/frontend/src/services/api.ts
import { useToast } from "../components/ui/toast";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3001";

const handleResponse = async (response: Response) => {
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || "An unknown error occurred");
  }
  return data;
};

export const fetchCompanyDetails = async (companyId: string) => {
  const response = await fetch(`${API_URL}/api/companies/${companyId}`);
  return handleResponse(response);
};

export const fetchProcessedPeriods = async (companyId: string) => {
  const response = await fetch(`${API_URL}/api/payroll/periods/processed/${companyId}`);
  return handleResponse(response);
};

export const fetchEmployees = async (companyId: string, params: URLSearchParams) => {
  const response = await fetch(`${API_URL}/api/payroll/employees?${params}`);
  return handleResponse(response);
};

export const fetchEmployeeStats = async (companyId: string) => {
  const response = await fetch(`${API_URL}/api/payroll/employees/stats/${companyId}`);
  return handleResponse(response);
};

export const processIndividualPayroll = async (payload: {
  companyId: string;
  employeeId: string;
  period: string;
  payDate: string;
  grossSalary: number;
}) => {
  const response = await fetch(`${API_URL}/api/payroll/records`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleResponse(response);
};

export const processBulkPayroll = async (payload: {
  companyId: string;
  employeeId: string;
  period: string;
  payDate: string;
  grossSalary: number | undefined;
}) => {
  const response = await fetch(`${API_URL}/api/payroll/records`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleResponse(response);
};

export const terminateEmployee = async (employeeId: string, payload: { status: string; contractEndDate: string }) => {
  const response = await fetch(`${API_URL}/api/payroll/employees/${employeeId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleResponse(response);
};

export const deleteEmployee = async (employeeId: string) => {
  const response = await fetch(`${API_URL}/api/payroll/employees/${employeeId}`, {
    method: "DELETE",
  });
  return handleResponse(response);
};

export const downloadEmployeeTemplate = async (companyId: string) => {
  const response = await fetch(`${API_URL}/api/payroll/employees/template/${companyId}`);
  if (!response.ok) {
    throw new Error("Failed to download template");
  }
  return response.blob();
};

export const uploadEmployees = async (formData: FormData) => {
  const response = await fetch(`${API_URL}/api/payroll/employees/bulk-upload`, {
    method: "POST",
    body: formData,
  });
  return handleResponse(response);
};

export const saveEmployee = async (employeeData: any, employeeId?: string) => {
  const url = employeeId
    ? `${API_URL}/api/payroll/employees/${employeeId}`
    : `${API_URL}/api/payroll/employees`;
  const method = employeeId ? "PUT" : "POST";

  const response = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(employeeData),
  });
  return handleResponse(response);
};
