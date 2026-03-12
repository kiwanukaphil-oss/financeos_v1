/**
 * Payroll Routes — Barrel Module
 *
 * Responsible for: Mounting all payroll sub-routers onto a single Express router.
 * NOT responsible for: Route handler logic (delegated to individual route modules).
 *
 * Key functions: Re-exports a composed router that app.ts mounts at /api/payroll.
 *
 * Dependencies: All payroll sub-route modules.
 *
 * Notes: This barrel replaces the former monolithic payrollRoutes.ts (3155 lines).
 *   Route ordering matters — sub-routers with path-parameter conflicts (e.g.,
 *   /employees/export before /employees/:id) handle ordering internally.
 */

import { Router } from 'express';
import employeeRoutes from './employeeRoutes';
import recordRoutes from './recordRoutes';
import reconciliationRoutes from './reconciliationRoutes';
import taxRoutes from './taxRoutes';
import advanceRoutes from './advanceRoutes';
import savingsRoutes from './savingsRoutes';
import bankRoutes from './bankRoutes';
import reportingRoutes from './reportingRoutes';

const router = Router();

router.use(employeeRoutes);
router.use(recordRoutes);
router.use(reconciliationRoutes);
router.use(taxRoutes);
router.use(advanceRoutes);
router.use(savingsRoutes);
router.use(bankRoutes);
router.use(reportingRoutes);

export default router;
