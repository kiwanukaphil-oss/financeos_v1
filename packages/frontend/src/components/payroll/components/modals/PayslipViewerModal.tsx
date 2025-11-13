// FILE: packages/frontend/src/components/payroll/components/modals/PayslipViewerModal.tsx
import React from "react";
import { X, Download, Printer } from "lucide-react";
import Payslip from "../Payslip";

interface PayrollRecord {
  id: string;
  period: string;
  payDate: string;
  grossSalary: number;
  nssf: number;
  paye: number;
  wht: number;
  savings: number;
  advanceRepayment: number;
  otherDeductions: number;
  netPay: number;
  employee: {
    employeeId: string;
    firstName: string;
    lastName: string;
    employmentType?: string;
  };
  employeeSnapshot?: {
    employeeId: string;
    firstName: string;
    lastName: string;
    jobTitle?: string;
    department?: string;
    employmentType: string;
  };
  taxRatesSnapshot?: {
    jurisdiction: string;
    nssfRate?: number;
    payeTaxConfig?: string;
  };
}

interface Company {
  id: string;
  name: string;
  code?: string;
  address?: string;
  city?: string;
  country?: string;
  phone?: string;
  email?: string;
}

interface PayslipViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  payrollRecord: PayrollRecord | null;
  company: Company | null;
  onExportPdf: () => Promise<void>;
  onPrint: () => void;
  isExporting: boolean;
}

const PayslipViewerModal: React.FC<PayslipViewerModalProps> = ({
  isOpen,
  onClose,
  payrollRecord,
  company,
  onExportPdf,
  onPrint,
  isExporting,
}) => {
  if (!isOpen || !payrollRecord || !company) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4 overflow-y-auto">
      <div className="bg-white rounded-lg shadow-xl max-w-5xl w-full my-8">
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-gray-900">Employee Payslip</h3>
          <div className="flex items-center gap-2">
            <button
              onClick={onExportPdf}
              disabled={isExporting}
              className="flex items-center px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isExporting ? (
                <>
                  <div className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full mr-2"></div>
                  Exporting...
                </>
              ) : (
                <>
                  <Download className="h-4 w-4 mr-2" />
                  Download PDF
                </>
              )}
            </button>
            <button
              onClick={onPrint}
              disabled={isExporting}
              className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
            >
              <Printer className="h-4 w-4 mr-2" />
              Print
            </button>
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600"
              disabled={isExporting}
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
        <div className="overflow-y-auto" style={{ maxHeight: "calc(100vh - 200px)" }}>
          <Payslip
            payrollRecord={{
              ...payrollRecord,
              employeeSnapshot: payrollRecord.employeeSnapshot || {
                employeeId: payrollRecord.employee.employeeId,
                firstName: payrollRecord.employee.firstName,
                lastName: payrollRecord.employee.lastName,
                jobTitle: undefined,
                department: undefined,
                employmentType: payrollRecord.employee.employmentType || 'FULL_TIME'
              }
            }}
            company={company}
          />
        </div>
      </div>
    </div>
  );
};

export default PayslipViewerModal;
