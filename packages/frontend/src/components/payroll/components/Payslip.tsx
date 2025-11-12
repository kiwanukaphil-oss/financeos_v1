// FILE: packages/frontend/src/components/payroll/components/Payslip.tsx
import React from "react";
import { Building2, Calendar, User, DollarSign, FileText } from "lucide-react";

interface PayslipProps {
  payrollRecord: {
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
    employeeSnapshot: {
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
  };
  company: {
    name: string;
    code?: string;
    address?: string;
    city?: string;
    country?: string;
    phone?: string;
    email?: string;
  };
}

const Payslip: React.FC<PayslipProps> = ({ payrollRecord, company }) => {
  const formatCurrency = (amount: number): string => {
    return new Intl.NumberFormat("en-US", {
      style: "decimal",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  };

  const formatDate = (dateString: string): string => {
    return new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  };

  const formatPeriod = (period: string): string => {
    const [year, month] = period.split("-");
    const date = new Date(parseInt(year), parseInt(month) - 1);
    return date.toLocaleDateString("en-US", { year: "numeric", month: "long" });
  };

  const totalDeductions =
    Number(payrollRecord.nssf) +
    Number(payrollRecord.paye) +
    Number(payrollRecord.wht) +
    Number(payrollRecord.savings) +
    Number(payrollRecord.advanceRepayment) +
    Number(payrollRecord.otherDeductions);

  return (
    <div className="bg-white p-8 max-w-4xl mx-auto" id="payslip-content">
      {/* Header */}
      <div className="border-b-4 border-blue-600 pb-6 mb-6">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 mb-2">{company.name}</h1>
            {company.address && (
              <div className="text-sm text-gray-600 space-y-1">
                <p>{company.address}</p>
                {company.city && company.country && (
                  <p>
                    {company.city}, {company.country}
                  </p>
                )}
                {company.phone && <p>Tel: {company.phone}</p>}
                {company.email && <p>Email: {company.email}</p>}
              </div>
            )}
          </div>
          <div className="text-right">
            <div className="bg-blue-600 text-white px-6 py-3 rounded-lg inline-block">
              <p className="text-xs font-semibold uppercase tracking-wider mb-1">
                Payslip
              </p>
              <p className="text-xl font-bold">{formatPeriod(payrollRecord.period)}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Employee Information */}
      <div className="grid grid-cols-2 gap-8 mb-8">
        <div>
          <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-3 flex items-center gap-2">
            <User className="h-4 w-4" />
            Employee Information
          </h2>
          <div className="space-y-2">
            <div className="flex justify-between">
              <span className="text-gray-600">Name:</span>
              <span className="font-semibold text-gray-900">
                {payrollRecord.employeeSnapshot.firstName}{" "}
                {payrollRecord.employeeSnapshot.lastName}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">Employee ID:</span>
              <span className="font-semibold text-gray-900">
                {payrollRecord.employeeSnapshot.employeeId}
              </span>
            </div>
            {payrollRecord.employeeSnapshot.jobTitle && (
              <div className="flex justify-between">
                <span className="text-gray-600">Position:</span>
                <span className="font-semibold text-gray-900">
                  {payrollRecord.employeeSnapshot.jobTitle}
                </span>
              </div>
            )}
            {payrollRecord.employeeSnapshot.department && (
              <div className="flex justify-between">
                <span className="text-gray-600">Department:</span>
                <span className="font-semibold text-gray-900">
                  {payrollRecord.employeeSnapshot.department}
                </span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-gray-600">Employment Type:</span>
              <span className="font-semibold text-gray-900">
                {payrollRecord.employeeSnapshot.employmentType === "full_time"
                  ? "Full Time"
                  : "Contractor"}
              </span>
            </div>
          </div>
        </div>

        <div>
          <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-3 flex items-center gap-2">
            <Calendar className="h-4 w-4" />
            Payment Details
          </h2>
          <div className="space-y-2">
            <div className="flex justify-between">
              <span className="text-gray-600">Pay Period:</span>
              <span className="font-semibold text-gray-900">
                {formatPeriod(payrollRecord.period)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">Pay Date:</span>
              <span className="font-semibold text-gray-900">
                {formatDate(payrollRecord.payDate)}
              </span>
            </div>
            {payrollRecord.taxRatesSnapshot?.jurisdiction && (
              <div className="flex justify-between">
                <span className="text-gray-600">Tax Jurisdiction:</span>
                <span className="font-semibold text-gray-900">
                  {payrollRecord.taxRatesSnapshot.jurisdiction}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Earnings and Deductions */}
      <div className="grid grid-cols-2 gap-8 mb-8">
        {/* Earnings Section */}
        <div>
          <div className="bg-green-50 border-2 border-green-200 rounded-lg p-4 mb-4">
            <h2 className="text-sm font-semibold text-green-800 uppercase tracking-wider mb-3">
              Earnings
            </h2>
            <div className="space-y-3">
              <div className="flex justify-between items-center pb-3 border-b border-green-200">
                <span className="text-gray-700">Gross Salary</span>
                <span className="text-lg font-bold text-green-900">
                  {formatCurrency(Number(payrollRecord.grossSalary))}
                </span>
              </div>
              <div className="flex justify-between items-center pt-2">
                <span className="text-sm font-semibold text-green-800">
                  Total Earnings
                </span>
                <span className="text-xl font-bold text-green-900">
                  {formatCurrency(Number(payrollRecord.grossSalary))}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Deductions Section */}
        <div>
          <div className="bg-red-50 border-2 border-red-200 rounded-lg p-4 mb-4">
            <h2 className="text-sm font-semibold text-red-800 uppercase tracking-wider mb-3">
              Deductions
            </h2>
            <div className="space-y-2">
              {payrollRecord.employeeSnapshot.employmentType === "full_time" && (
                <>
                  <div className="flex justify-between">
                    <span className="text-gray-700">NSSF</span>
                    <span className="font-semibold text-gray-900">
                      {formatCurrency(Number(payrollRecord.nssf))}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-700">PAYE</span>
                    <span className="font-semibold text-gray-900">
                      {formatCurrency(Number(payrollRecord.paye))}
                    </span>
                  </div>
                </>
              )}

              {payrollRecord.employeeSnapshot.employmentType === "contractor" && (
                <div className="flex justify-between">
                  <span className="text-gray-700">WHT</span>
                  <span className="font-semibold text-gray-900">
                    {formatCurrency(Number(payrollRecord.wht))}
                  </span>
                </div>
              )}

              {Number(payrollRecord.savings) > 0 && (
                <div className="flex justify-between">
                  <span className="text-gray-700">Savings</span>
                  <span className="font-semibold text-gray-900">
                    {formatCurrency(Number(payrollRecord.savings))}
                  </span>
                </div>
              )}

              {Number(payrollRecord.advanceRepayment) > 0 && (
                <div className="flex justify-between">
                  <span className="text-gray-700">Advance Repayment</span>
                  <span className="font-semibold text-gray-900">
                    {formatCurrency(Number(payrollRecord.advanceRepayment))}
                  </span>
                </div>
              )}

              {Number(payrollRecord.otherDeductions) > 0 && (
                <div className="flex justify-between">
                  <span className="text-gray-700">Other Deductions</span>
                  <span className="font-semibold text-gray-900">
                    {formatCurrency(Number(payrollRecord.otherDeductions))}
                  </span>
                </div>
              )}

              <div className="flex justify-between items-center pt-3 border-t-2 border-red-300">
                <span className="text-sm font-semibold text-red-800">
                  Total Deductions
                </span>
                <span className="text-xl font-bold text-red-900">
                  {formatCurrency(totalDeductions)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Net Pay - Highlighted */}
      <div className="bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-lg p-6 mb-8">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-white bg-opacity-20 rounded-full p-3">
              <DollarSign className="h-8 w-8" />
            </div>
            <div>
              <p className="text-sm font-medium opacity-90 uppercase tracking-wider">
                Net Pay
              </p>
              <p className="text-xs opacity-75">Amount to be paid</p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-4xl font-bold">
              {formatCurrency(Number(payrollRecord.netPay))}
            </p>
            <p className="text-sm opacity-75 mt-1">
              {((Number(payrollRecord.netPay) / Number(payrollRecord.grossSalary)) * 100).toFixed(
                1
              )}
              % of gross
            </p>
          </div>
        </div>
      </div>

      {/* Summary Table */}
      <div className="border-2 border-gray-200 rounded-lg overflow-hidden mb-8">
        <table className="w-full">
          <thead className="bg-gray-100">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                Description
              </th>
              <th className="px-4 py-3 text-right text-xs font-semibold text-gray-700 uppercase tracking-wider">
                Amount
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            <tr className="bg-green-50">
              <td className="px-4 py-3 font-semibold text-gray-900">Gross Salary</td>
              <td className="px-4 py-3 text-right font-semibold text-gray-900">
                {formatCurrency(Number(payrollRecord.grossSalary))}
              </td>
            </tr>
            <tr>
              <td className="px-4 py-3 text-gray-700 pl-8">
                Less: {payrollRecord.employeeSnapshot.employmentType === "full_time" ? "NSSF" : ""}
              </td>
              <td className="px-4 py-3 text-right text-gray-700">
                {payrollRecord.employeeSnapshot.employmentType === "full_time"
                  ? formatCurrency(Number(payrollRecord.nssf))
                  : "-"}
              </td>
            </tr>
            <tr>
              <td className="px-4 py-3 text-gray-700 pl-8">
                Less:{" "}
                {payrollRecord.employeeSnapshot.employmentType === "full_time" ? "PAYE" : "WHT"}
              </td>
              <td className="px-4 py-3 text-right text-gray-700">
                {formatCurrency(
                  Number(
                    payrollRecord.employeeSnapshot.employmentType === "full_time"
                      ? payrollRecord.paye
                      : payrollRecord.wht
                  )
                )}
              </td>
            </tr>
            {Number(payrollRecord.savings) > 0 && (
              <tr>
                <td className="px-4 py-3 text-gray-700 pl-8">Less: Savings</td>
                <td className="px-4 py-3 text-right text-gray-700">
                  {formatCurrency(Number(payrollRecord.savings))}
                </td>
              </tr>
            )}
            {Number(payrollRecord.advanceRepayment) > 0 && (
              <tr>
                <td className="px-4 py-3 text-gray-700 pl-8">Less: Advance Repayment</td>
                <td className="px-4 py-3 text-right text-gray-700">
                  {formatCurrency(Number(payrollRecord.advanceRepayment))}
                </td>
              </tr>
            )}
            {Number(payrollRecord.otherDeductions) > 0 && (
              <tr>
                <td className="px-4 py-3 text-gray-700 pl-8">Less: Other Deductions</td>
                <td className="px-4 py-3 text-right text-gray-700">
                  {formatCurrency(Number(payrollRecord.otherDeductions))}
                </td>
              </tr>
            )}
            <tr className="bg-blue-50 font-bold">
              <td className="px-4 py-4 text-blue-900">NET PAY</td>
              <td className="px-4 py-4 text-right text-blue-900 text-lg">
                {formatCurrency(Number(payrollRecord.netPay))}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Footer */}
      <div className="border-t-2 border-gray-200 pt-6 mt-8">
        <div className="flex items-start justify-between">
          <div className="text-xs text-gray-500 space-y-1">
            <p>This is a computer-generated payslip and does not require a signature.</p>
            <p>Payslip ID: {payrollRecord.id}</p>
            {payrollRecord.taxRatesSnapshot?.payeTaxConfig && (
              <p>Tax Config: {payrollRecord.taxRatesSnapshot.payeTaxConfig}</p>
            )}
          </div>
          <div className="text-right text-xs text-gray-500">
            <p>Generated: {new Date().toLocaleDateString()}</p>
            <p className="mt-2 text-gray-400">
              <FileText className="h-3 w-3 inline mr-1" />
              Official Payslip
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Payslip;
