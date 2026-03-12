/**
 * Express Application Configuration
 *
 * Responsible for: Assembling middleware, mounting route modules, and registering error handlers.
 * NOT responsible for: Starting the HTTP server — that is done in index.ts.
 *
 * Key functions:
 *   - devAuthBypass: Development-only middleware that skips JWT when X-Dev-Bypass-Auth is set.
 *
 * Dependencies: All route modules, middleware/auth, middleware/errorHandler, utils/logger
 *
 * Notes: Route order matters — public routes before devAuthBypass, error handlers last.
 *        Jurisdiction routes must be mounted before /api/admin to avoid path conflicts.
 */
import express from "express";
import cors from "cors";
import helmet from "helmet";
import dotenv from "dotenv";
import authRoutes from "./routes/authRoutes";
import companyRoutes from "./routes/companyRoutes";
import glUploadRoutes from "./routes/glUploadRoutes";
import journalEntryRoutes from "./routes/journalEntryRoutes";
import payrollRoutes from "./routes/payroll";
import deductionRoutes from "./routes/deductionRoutes";
import taxConfigRoutes from "./routes/admin/taxConfigRoutes";
import jurisdictionRoutes from "./routes/admin/jurisdictionRoutes";
import entityRoutes from "./routes/entityRoutes";
import bulkEditorRoutes from "./routes/bulkEditorRoutes";
import fsTemplateRoutes from "./routes/fsTemplateRoutes";
import dimensionRoutes from "./routes/dimensionRoutes";
import groupLedgerRoutes from "./routes/groupLedgerRoutes";
import companyLedgerRoutes from "./routes/companyLedgerRoutes";
import { authenticateToken, requireRole } from "./middleware/auth";
import logger, { requestLogger } from "./utils/logger";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler";

// Load environment variables
dotenv.config({ path: "../../.env" });

const app = express();

// Security middleware
app.use(helmet());

// CORS configuration
app.use(
  cors({
    origin:
      process.env.NODE_ENV === "development"
        ? true // Allow all origins in development
        : [`http://localhost:${process.env.FRONTEND_PORT || 3000}`],
    credentials: true,
  })
);

// Body parsing middleware
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));

// Request logging middleware (structured logging for all requests)
app.use(requestLogger);

// Health check route
app.get("/health", (req, res) => {
  res.json({
    status: "ok",
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV,
  });
});

// API routes
app.get("/api/test", (req, res) => {
  res.json({
    message: "FinanceOS Backend API is running!",
    version: "1.0.0",
  });
});

// ============================================================================
// PUBLIC ROUTES (No authentication required)
// ============================================================================

// Authentication routes - login, register, etc.
app.use("/api/auth", authRoutes);

// ============================================================================
// PROTECTED ROUTES (Authentication required)
// ============================================================================
// Dev bypass is only active when BOTH NODE_ENV=development AND
// ENABLE_DEV_AUTH_BYPASS=true are set. This prevents accidental bypass
// in any deployed environment. (ADR-006)

const isDevBypassEnabled =
  process.env.NODE_ENV === "development" &&
  process.env.ENABLE_DEV_AUTH_BYPASS === "true";

// Development auth bypass middleware — gated behind explicit env var (ADR-006)
const devAuthBypass = (req: any, res: any, next: any) => {
  if (
    isDevBypassEnabled &&
    req.headers["x-dev-bypass-auth"] === "true"
  ) {
    // Set a mock user for development
    req.user = {
      id: "dev-user-001",
      email: "dev@financeos.local",
      role: "admin",
      companyId: req.headers["x-dev-company-id"] || undefined,
    };
    return next();
  }
  // Otherwise, require real authentication
  return authenticateToken(req, res, next);
};

// Company routes
app.use("/api/companies", devAuthBypass, companyRoutes);

// GL Upload routes
app.use("/api/gl-upload", devAuthBypass, glUploadRoutes);

// Journal Entry routes
app.use("/api/journal-entries", devAuthBypass, journalEntryRoutes);

// Payroll routes
app.use("/api/payroll", devAuthBypass, payrollRoutes);

// Deduction management routes
app.use("/api/deductions", devAuthBypass, deductionRoutes);

// Jurisdiction management routes — admin only (ADR-006)
// IMPORTANT: Must come BEFORE /api/admin to avoid route conflicts
app.use("/api/admin/jurisdictions", devAuthBypass, requireRole("admin"), jurisdictionRoutes);

// Tax configuration admin routes — admin only (ADR-006)
app.use("/api/admin", devAuthBypass, requireRole("admin"), taxConfigRoutes);

// Entity management routes
app.use("/api/entities", devAuthBypass, entityRoutes);

// Bulk Data Editor routes — admin or manager (ADR-006)
app.use("/api/admin/bulk-editor", devAuthBypass, requireRole("admin", "manager"), bulkEditorRoutes);

// Dimension Value Management routes
app.use("/api/dimensions", devAuthBypass, dimensionRoutes);

// Financial Statement Reports routes (Trial Balance, Dimensional P&L, Dimensional BS)
app.use("/api/fs-templates", devAuthBypass, fsTemplateRoutes);

// Group Ledger routes (RE and CTA ledgers)
app.use("/api/group-ledger", devAuthBypass, groupLedgerRoutes);

// Company Ledger routes (RE ledger for individual companies)
app.use("/api/company-ledger", devAuthBypass, companyLedgerRoutes);

// ============================================================================
// ERROR HANDLING (Must be registered last)
// ============================================================================

// 404 handler for undefined routes
app.use(notFoundHandler);

// Global error handler
app.use(errorHandler);

export default app;
