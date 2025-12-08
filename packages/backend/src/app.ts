import express from "express";
import cors from "cors";
import helmet from "helmet";
import dotenv from "dotenv";
import uploadRoutes from "./routes/upload";
import companyRoutes from "./routes/company";
import glUploadRoutes from "./routes/glUploadRoutes";
import journalEntryRoutes from "./routes/journalEntryRoutes";
import recurringTemplateRoutes from "./routes/recurringTemplateRoutes";
import payrollRoutes from "./routes/payrollRoutes";
import deductionRoutes from "./routes/deductionRoutes";
import taxConfigRoutes from "./routes/admin/taxConfigRoutes";
import jurisdictionRoutes from "./routes/admin/jurisdictionRoutes";
import entityRoutes from "./routes/entityRoutes";
import bulkEditorRoutes from "./routes/bulkEditorRoutes";
import fsTemplateRoutes from "./routes/fsTemplateRoutes";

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

// Upload routes - keep your existing upload routes
app.use("/api/upload", uploadRoutes);

// Company routes - but GL-related company endpoints will come from glUploadRoutes
app.use("/api/companies", companyRoutes);

// GL Upload routes - mount at /api/gl-upload
app.use("/api/gl-upload", glUploadRoutes);

// Journal Entry routes - mount at /api/journal-entries
app.use("/api/journal-entries", journalEntryRoutes);

// Recurring Template routes - mount at /api/recurring-templates
app.use("/api/recurring-templates", recurringTemplateRoutes);

// Payroll routes - mount at /api/payroll
app.use("/api/payroll", payrollRoutes);

// Deduction management routes - mount at /api/deductions
app.use("/api/deductions", deductionRoutes);

// Jurisdiction management routes - mount at /api/admin/jurisdictions
// IMPORTANT: Must come BEFORE /api/admin to avoid route conflicts
app.use("/api/admin/jurisdictions", jurisdictionRoutes);

// Tax configuration admin routes - mount at /api/admin
app.use("/api/admin", taxConfigRoutes);

// Entity management routes - mount at /api/entities
app.use("/api/entities", entityRoutes);

// Bulk Data Editor routes - mount at /api/admin/bulk-editor
app.use("/api/admin/bulk-editor", bulkEditorRoutes);

// Financial Statement Template Designer routes - mount at /api/fs-templates
app.use("/api/fs-templates", fsTemplateRoutes);

export default app;
