/**
 * Virtualized Payroll Records Table
 *
 * High-performance table for payroll records using react-window
 * Handles 1000+ rows smoothly with 60fps scrolling
 */

import React from 'react';
import { Eye, Trash2 } from 'lucide-react';
import { VirtualizedTable, Column, useVirtualization } from '../../ui/VirtualizedTable';

interface PayrollRecord {
  id: string;
  employeeId: string;
  employee: {
    employeeId: string;
    firstName: string;
    lastName: string;
    expenseClassification: string;
    employmentType?: string;
  };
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
  status: string;
}

interface PayrollVirtualizedTableProps {
  records: PayrollRecord[];
  onViewPayslip: (record: PayrollRecord) => void;
  onDelete: (id: string) => void;
  formatCurrency: (amount: number) => string;
  getStatusBadge: (status: string) => React.ReactNode;
  loading?: boolean;
}

const PayrollVirtualizedTable: React.FC<PayrollVirtualizedTableProps> = ({
  records,
  onViewPayslip,
  onDelete,
  formatCurrency,
  getStatusBadge,
  loading = false,
}) => {
  // Determine if we should use virtualization (100+ records)
  const shouldVirtualize = useVirtualization(records.length, 100);

  // Column definitions
  const columns: Column<PayrollRecord>[] = [
    {
      key: 'employee',
      header: 'Employee',
      width: 220,
      render: (record) => (
        <div>
          <div className="text-sm font-medium text-gray-900">
            {record.employee.firstName} {record.employee.lastName}
          </div>
          <div className="text-xs text-gray-500">{record.employee.employeeId}</div>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      width: 140,
      render: (record) => getStatusBadge(record.status || 'draft'),
    },
    {
      key: 'function',
      header: 'Function',
      width: 100,
      className: 'text-sm text-gray-900',
      render: (record) => record.employee.expenseClassification,
    },
    {
      key: 'gross',
      header: 'Gross',
      width: 120,
      className: 'text-sm text-right font-medium text-gray-900',
      render: (record) => formatCurrency(Number(record.grossSalary)),
    },
    {
      key: 'paye',
      header: 'PAYE',
      width: 120,
      className: 'text-sm text-right text-red-600',
      render: (record) =>
        Number(record.paye) > 0 ? `-${formatCurrency(Number(record.paye))}` : '-',
    },
    {
      key: 'nssf',
      header: 'NSSF',
      width: 120,
      className: 'text-sm text-right text-red-600',
      render: (record) =>
        Number(record.nssf) > 0 ? `-${formatCurrency(Number(record.nssf))}` : '-',
    },
    {
      key: 'wht',
      header: 'WHT',
      width: 120,
      className: 'text-sm text-right text-red-600',
      render: (record) =>
        Number(record.wht) > 0 ? `-${formatCurrency(Number(record.wht))}` : '-',
    },
    {
      key: 'savings',
      header: 'Personal Savings',
      width: 140,
      className: 'text-sm text-right text-red-600',
      render: (record) =>
        Number(record.savings) > 0 ? `-${formatCurrency(Number(record.savings))}` : '-',
    },
    {
      key: 'advance',
      header: 'Advance',
      width: 120,
      className: 'text-sm text-right text-orange-600',
      render: (record) =>
        Number(record.advanceRepayment) > 0
          ? `-${formatCurrency(Number(record.advanceRepayment))}`
          : '-',
    },
    {
      key: 'other',
      header: 'Other',
      width: 120,
      className: 'text-sm text-right text-red-600',
      render: (record) =>
        Number(record.otherDeductions) > 0
          ? `-${formatCurrency(Number(record.otherDeductions))}`
          : '-',
    },
    {
      key: 'netPay',
      header: 'Net Pay',
      width: 140,
      className: 'text-sm text-right font-semibold text-blue-600',
      render: (record) => formatCurrency(Number(record.netPay)),
    },
    {
      key: 'actions',
      header: 'Actions',
      width: 120,
      className: 'justify-center',
      render: (record) => (
        <div className="flex items-center justify-center gap-2">
          <button
            onClick={(e) => {
              e.stopPropagation();
              onViewPayslip(record);
            }}
            className="text-blue-600 hover:text-blue-900"
            title="View payslip"
          >
            <Eye className="h-4 w-4" />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onDelete(record.id);
            }}
            className="text-red-600 hover:text-red-900"
            title="Delete record"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      ),
    },
  ];

  if (loading) {
    return (
      <div className="bg-white rounded-lg border border-gray-200 p-8 text-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
        <p className="text-gray-600">Loading payroll records...</p>
      </div>
    );
  }

  // Use virtualization only for large datasets
  if (shouldVirtualize) {
    return (
      <div>
        <div className="mb-2 text-sm text-green-600 font-medium">
          ⚡ Virtual scrolling enabled for optimal performance ({records.length} records)
        </div>
        <VirtualizedTable
          data={records}
          columns={columns}
          rowHeight={60}
          height={600}
          emptyMessage="No payroll records found for this period"
        />
      </div>
    );
  }

  // Use regular table for small datasets (< 100 records)
  return (
    <div className="bg-white rounded-lg shadow overflow-hidden">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              {columns.map((column) => (
                <th
                  key={column.key}
                  className={`px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider ${column.className || 'text-left'}`}
                  style={{ width: column.width }}
                >
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {records.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-6 py-12 text-center text-gray-500">
                  No payroll records found for this period
                </td>
              </tr>
            ) : (
              records.map((record, index) => (
                <tr key={record.id} className="hover:bg-gray-50">
                  {columns.map((column) => (
                    <td
                      key={column.key}
                      className={`px-4 py-4 whitespace-nowrap ${column.className || ''}`}
                      style={{ width: column.width }}
                    >
                      {column.render(record, index)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default PayrollVirtualizedTable;
