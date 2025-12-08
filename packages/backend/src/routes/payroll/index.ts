// FILE: packages/backend/src/routes/payroll/index.ts
/**
 * Payroll Routes - Modular Index
 *
 * This file combines all payroll sub-routers into a single router.
 * Each domain has its own dedicated route file for better maintainability.
 */

import { Router } from 'express';
import employeeRoutes from './employeeRoutes';
import payrollRecordRoutes from './payrollRecordRoutes';
import reconciliationRoutes from './reconciliationRoutes';
import taxCalculationRoutes from './taxCalculationRoutes';
import salaryAdvanceRoutes from './salaryAdvanceRoutes';
import bankFileRoutes from './bankFileRoutes';
import personalSavingsRoutes from './personalSavingsRoutes';
import payrollReportRoutes from './payrollReportRoutes';

const router = Router();

// Mount sub-routers
router.use('/', employeeRoutes);
router.use('/', payrollRecordRoutes);
router.use('/', reconciliationRoutes);
router.use('/', taxCalculationRoutes);
router.use('/', salaryAdvanceRoutes);
router.use('/', bankFileRoutes);
router.use('/', personalSavingsRoutes);
router.use('/', payrollReportRoutes);

export default router;
