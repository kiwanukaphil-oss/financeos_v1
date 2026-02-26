/**
 * EmployeeService
 *
 * Responsible for: CRUD operations on employees, contract lifecycle management, and workforce statistics
 * NOT responsible for: Payroll calculations or tax computations (delegated to PayrollService and TaxConfigurationService)
 *
 * Key functions:
 *   - createEmployee: Creates a new employee with validation (unique ID, contractor end-date requirement)
 *   - listEmployees: Paginated employee listing with search and filters
 *   - terminateEmployee: Soft-terminates an employee by setting status and termination date
 *   - getExpiringContracts: Finds contractor contracts expiring within a given window
 *   - getEmployeeStatsByFunction: Aggregates headcount by expense classification, type, and status
 *
 * Dependencies: config/database (Prisma client)
 *
 * Notes: deleteEmployee is a soft delete (sets status to inactive). Use hardDeleteEmployee for permanent removal.
 *        Contract expiry monitoring (updateExpiringContractStatuses) is designed to be called by a scheduled job.
 */

import { Employee, Prisma } from '@prisma/client';
import prisma from '../../config/database';

export interface CreateEmployeeData {
  companyId: string;
  employeeId: string;
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string;
  tin?: string;
  nssfNumber?: string;
  gender?: string;
  hireDate: Date;
  jobTitle?: string;
  department?: string;
  employmentType: 'full_time' | 'contractor';
  expenseClassification: 'R&D' | 'S&M' | 'G&A';
  salaryType?: 'monthly' | 'hourly' | 'fixed_contract';
  baseSalary?: number;
  currency?: string;
  hasSavings?: boolean;
  savingsAmount?: number;
  savingsRate?: number;
  savingsType?: string;
  unitTrustFund?: string;
  unitTrustAccountNo?: string;
  bankName?: string;
  bankBranch?: string;
  bankAccountNumber?: string;
  bankAccountName?: string;
  mobileMoneyNumber?: string;
  mobileMoneyName?: string;
  contractStartDate?: Date;
  contractEndDate?: Date;
  contractWarningDays?: number;
}

export interface UpdateEmployeeData extends Partial<CreateEmployeeData> {
  status?: 'active' | 'inactive' | 'terminated' | 'expiring_soon';
  terminationDate?: Date;
}

export interface EmployeeFilters {
  status?: string;
  employmentType?: string;
  expenseClassification?: string;
  department?: string;
  search?: string; // Search by name, employeeId, email
}

export class EmployeeService {
  /**
   * Create a new employee
   */
  async createEmployee(data: CreateEmployeeData): Promise<Employee> {
    // Validate unique employeeId
    const existing = await prisma.employee.findUnique({
      where: { employeeId: data.employeeId },
    });

    if (existing) {
      throw new Error(`Employee ID ${data.employeeId} already exists`);
    }

    // Check if contractor with no end date
    if (data.employmentType === 'contractor' && !data.contractEndDate) {
      throw new Error('Contractors must have a contract end date');
    }

    return await prisma.employee.create({
      data: {
        companyId: data.companyId,
        employeeId: data.employeeId,
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email,
        phone: data.phone,
        hireDate: data.hireDate,
        jobTitle: data.jobTitle,
        department: data.department,
        employmentType: data.employmentType,
        expenseClassification: data.expenseClassification,
        salaryType: data.salaryType || 'monthly',
        baseSalary: data.baseSalary ? new Prisma.Decimal(data.baseSalary) : null,
        currency: data.currency || 'UGX',
        contractStartDate: data.contractStartDate,
        contractEndDate: data.contractEndDate,
        contractWarningDays: data.contractWarningDays || 30,
        status: 'active',
      },
    });
  }

  /**
   * Update an employee
   */
  async updateEmployee(id: string, data: UpdateEmployeeData): Promise<Employee> {
    const employee = await prisma.employee.findUnique({ where: { id } });

    if (!employee) {
      throw new Error(`Employee ${id} not found`);
    }

    // If changing employeeId, check uniqueness
    if (data.employeeId && data.employeeId !== employee.employeeId) {
      const existing = await prisma.employee.findUnique({
        where: { employeeId: data.employeeId },
      });
      if (existing) {
        throw new Error(`Employee ID ${data.employeeId} already exists`);
      }
    }

    const updateData: any = { ...data };
    if (data.baseSalary !== undefined) {
      updateData.baseSalary = new Prisma.Decimal(data.baseSalary);
    }

    return await prisma.employee.update({
      where: { id },
      data: updateData,
    });
  }

  /**
   * Get employee by ID
   */
  async getEmployeeById(id: string): Promise<Employee | null> {
    return await prisma.employee.findUnique({
      where: { id },
      include: {
        company: true,
        payrollRecords: {
          orderBy: { period: 'desc' },
          take: 6, // Last 6 months
        },
      },
    });
  }

  /**
   * Get employee by employeeId (unique identifier)
   */
  async getEmployeeByEmployeeId(employeeId: string): Promise<Employee | null> {
    return await prisma.employee.findUnique({
      where: { employeeId },
      include: {
        company: true,
      },
    });
  }

  /**
   * List employees with filters
   */
  async listEmployees(
    companyId: string,
    filters?: EmployeeFilters,
    page: number = 1,
    pageSize: number = 50
  ): Promise<{ employees: Employee[]; total: number; page: number; pageSize: number }> {
    const where: any = { companyId };

    if (filters?.status) {
      where.status = filters.status;
    }

    if (filters?.employmentType) {
      where.employmentType = filters.employmentType;
    }

    if (filters?.expenseClassification) {
      where.expenseClassification = filters.expenseClassification;
    }

    if (filters?.department) {
      where.department = filters.department;
    }

    if (filters?.search) {
      where.OR = [
        { firstName: { contains: filters.search, mode: 'insensitive' } },
        { lastName: { contains: filters.search, mode: 'insensitive' } },
        { employeeId: { contains: filters.search, mode: 'insensitive' } },
        { email: { contains: filters.search, mode: 'insensitive' } },
      ];
    }

    const [employees, total] = await Promise.all([
      prisma.employee.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.employee.count({ where }),
    ]);

    return {
      employees,
      total,
      page,
      pageSize,
    };
  }

  /**
   * Terminate an employee
   */
  async terminateEmployee(id: string, terminationDate: Date): Promise<Employee> {
    return await prisma.employee.update({
      where: { id },
      data: {
        status: 'terminated',
        terminationDate,
      },
    });
  }

  /**
   * Reactivate an employee
   */
  async reactivateEmployee(id: string): Promise<Employee> {
    return await prisma.employee.update({
      where: { id },
      data: {
        status: 'active',
        terminationDate: null,
      },
    });
  }

  /**
   * Get expiring contracts (within specified days)
   */
  async getExpiringContracts(
    companyId: string,
    withinDays: number = 30
  ): Promise<Employee[]> {
    const today = new Date();
    const futureDate = new Date();
    futureDate.setDate(today.getDate() + withinDays);

    return await prisma.employee.findMany({
      where: {
        companyId,
        employmentType: 'contractor',
        status: 'active',
        contractEndDate: {
          gte: today,
          lte: futureDate,
        },
      },
      orderBy: { contractEndDate: 'asc' },
    });
  }

  /**
   * Mark contracts as expiring soon
   * (Should be run by scheduled job)
   */
  async updateExpiringContractStatuses(companyId: string): Promise<number> {
    const expiringContracts = await this.getExpiringContracts(companyId);

    let updated = 0;
    for (const employee of expiringContracts) {
      if (employee.status !== 'expiring_soon') {
        await prisma.employee.update({
          where: { id: employee.id },
          data: { status: 'expiring_soon' },
        });
        updated++;
      }
    }

    return updated;
  }

  /**
   * Get employee statistics by function
   */
  async getEmployeeStatsByFunction(companyId: string): Promise<{
    total: number;
    byFunction: { function: string; count: number; active: number }[];
    byType: { type: string; count: number }[];
    byStatus: { status: string; count: number }[];
  }> {
    const [
      total,
      byFunction,
      byType,
      byStatus,
    ] = await Promise.all([
      prisma.employee.count({ where: { companyId } }),
      prisma.employee.groupBy({
        by: ['expenseClassification'],
        where: { companyId },
        _count: true,
      }),
      prisma.employee.groupBy({
        by: ['employmentType'],
        where: { companyId },
        _count: true,
      }),
      prisma.employee.groupBy({
        by: ['status'],
        where: { companyId },
        _count: true,
      }),
    ]);

    return {
      total,
      byFunction: await Promise.all(
        byFunction.map(async (item) => ({
          function: item.expenseClassification,
          count: item._count,
          active: await prisma.employee.count({
            where: {
              companyId,
              expenseClassification: item.expenseClassification,
              status: 'active',
            },
          }),
        }))
      ),
      byType: byType.map((item) => ({
        type: item.employmentType,
        count: item._count,
      })),
      byStatus: byStatus.map((item) => ({
        status: item.status,
        count: item._count,
      })),
    };
  }

  /**
   * Delete an employee (soft delete - sets to inactive)
   */
  async deleteEmployee(id: string): Promise<Employee> {
    return await prisma.employee.update({
      where: { id },
      data: { status: 'inactive' },
    });
  }

  /**
   * Hard delete an employee (permanent - use with caution)
   */
  async hardDeleteEmployee(id: string): Promise<void> {
    await prisma.employee.delete({ where: { id } });
  }
}

export const employeeService = new EmployeeService();
