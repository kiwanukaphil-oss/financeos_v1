/**
 * Error Handling Middleware
 *
 * Responsible for: Catching all unhandled errors and returning structured JSON responses.
 * NOT responsible for: Business-logic validation — services throw AppError, this formats the response.
 *
 * Key functions:
 *   - errorHandler: Global Express error handler (registered last in middleware chain).
 *   - asyncHandler: Wraps async route handlers so rejected promises reach errorHandler.
 *   - notFoundHandler: Returns 404 for undefined routes.
 *   - AppError: Custom error class with statusCode, code, and optional details.
 *
 * Dependencies: utils/logger
 *
 * Notes: Handles ZodError, Prisma errors, MulterError, and AppError with specific formatting.
 *        In production, generic 500 errors suppress stack traces (ADR-001).
 */
import type { NextFunction } from "express";
import { ZodError } from "zod";
import { Prisma } from "@prisma/client";
import logger from "../utils/logger";

/**
 * Standard error response structure
 */
interface ErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

/**
 * Keys whose values must never appear in logs. Matched case-insensitively
 * against top-level keys of request bodies, params, and query strings.
 */
const SENSITIVE_KEYS = [
  'password', 'token', 'secret', 'jwt', 'authorization',
  'bankAccountNumber', 'accountNumber', 'sortCode',
  'nssf', 'tin', 'nationalId', 'creditCard', 'ssn',
];

/**
 * Returns a shallow copy of obj with sensitive fields replaced by '[REDACTED]'.
 * Only checks top-level keys to avoid performance overhead on deeply nested bodies.
 */
function redactSensitiveFields(obj: Record<string, unknown> | undefined): Record<string, unknown> | undefined {
  if (!obj || typeof obj !== 'object') return obj;
  const redacted = { ...obj };
  for (const key of Object.keys(redacted)) {
    if (SENSITIVE_KEYS.some(s => key.toLowerCase().includes(s.toLowerCase()))) {
      redacted[key] = '[REDACTED]';
    }
  }
  return redacted;
}

/**
 * Application error codes
 */
export const ErrorCodes = {
  // Validation errors (400)
  VALIDATION_ERROR: "VALIDATION_ERROR",
  INVALID_INPUT: "INVALID_INPUT",
  MISSING_REQUIRED_FIELD: "MISSING_REQUIRED_FIELD",

  // Authentication/Authorization errors (401/403)
  UNAUTHORIZED: "UNAUTHORIZED",
  FORBIDDEN: "FORBIDDEN",
  INVALID_TOKEN: "INVALID_TOKEN",

  // Not found errors (404)
  NOT_FOUND: "NOT_FOUND",
  RESOURCE_NOT_FOUND: "RESOURCE_NOT_FOUND",

  // Conflict errors (409)
  CONFLICT: "CONFLICT",
  DUPLICATE_ENTRY: "DUPLICATE_ENTRY",

  // Server errors (500)
  INTERNAL_ERROR: "INTERNAL_ERROR",
  DATABASE_ERROR: "DATABASE_ERROR",
} as const;

/**
 * Custom application error class
 */
export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;
  public readonly isOperational: boolean;

  constructor(
    message: string,
    statusCode: number = 500,
    code: string = ErrorCodes.INTERNAL_ERROR,
    details?: unknown
  ) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;

    Error.captureStackTrace(this, this.constructor);
  }
}

/**
 * Format Zod validation errors
 */
function formatZodError(error: ZodError): ErrorResponse {
  const details = error.errors.map((err) => ({
    field: err.path.join("."),
    message: err.message,
    code: err.code,
  }));

  return {
    success: false,
    error: {
      code: ErrorCodes.VALIDATION_ERROR,
      message: `Validation failed: ${details.map((d) => d.message).join(", ")}`,
      details,
    },
  };
}

/**
 * Format Prisma errors
 */
function formatPrismaError(error: Prisma.PrismaClientKnownRequestError): ErrorResponse {
  switch (error.code) {
    case "P2002":
      // Unique constraint violation
      const target = (error.meta?.target as string[]) || [];
      return {
        success: false,
        error: {
          code: ErrorCodes.DUPLICATE_ENTRY,
          message: `A record with this ${target.join(", ")} already exists`,
          details: { fields: target },
        },
      };

    case "P2025":
      // Record not found
      return {
        success: false,
        error: {
          code: ErrorCodes.NOT_FOUND,
          message: "The requested record was not found",
        },
      };

    case "P2003":
      // Foreign key constraint violation
      return {
        success: false,
        error: {
          code: ErrorCodes.INVALID_INPUT,
          message: "Referenced record does not exist",
          details: { field: error.meta?.field_name },
        },
      };

    default:
      return {
        success: false,
        error: {
          code: ErrorCodes.DATABASE_ERROR,
          message: "A database error occurred",
        },
      };
  }
}

/**
 * Global error handler middleware
 *
 * This should be registered LAST in the middleware chain:
 * app.use(errorHandler);
 */
export const errorHandler = (
  err: Error,
  req: any,
  res: any,
  _next: NextFunction
): void => {
  // Log the error
  logger.error({
    error: {
      name: err.name,
      message: err.message,
      stack: err.stack,
    },
    request: {
      method: req.method,
      url: req.originalUrl,
      body: redactSensitiveFields(req.body),
      params: req.params,
      query: redactSensitiveFields(req.query),
    },
  }, "Request error");

  // Handle Zod validation errors
  if (err instanceof ZodError) {
    res.status(400).json(formatZodError(err));
    return;
  }

  // Handle Prisma errors
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    const statusCode = err.code === "P2025" ? 404 : 400;
    res.status(statusCode).json(formatPrismaError(err));
    return;
  }

  // Handle custom application errors
  if (err instanceof AppError) {
    const response: ErrorResponse = {
      success: false,
      error: {
        code: err.code,
        message: err.message,
      },
    };

    if (err.details) {
      response.error.details = err.details;
    }

    res.status(err.statusCode).json(response);
    return;
  }

  // Handle multer errors (file upload)
  if (err.name === "MulterError") {
    res.status(400).json({
      success: false,
      error: {
        code: ErrorCodes.VALIDATION_ERROR,
        message: err.message,
      },
    });
    return;
  }

  // Handle generic errors (don't leak details in production)
  const isProduction = process.env.NODE_ENV === "production";

  res.status(500).json({
    success: false,
    error: {
      code: ErrorCodes.INTERNAL_ERROR,
      message: isProduction ? "An unexpected error occurred" : err.message,
      ...(isProduction ? {} : { stack: err.stack }),
    },
  });
};

/**
 * Async handler wrapper to catch errors in async route handlers
 * Use this to wrap async handlers so errors are passed to the error handler
 *
 * @example
 * router.get('/users', asyncHandler(async (req, res) => {
 *   const users = await prisma.user.findMany();
 *   res.json(users);
 * }));
 */
export function asyncHandler(
  fn: (req: any, res: any, next: NextFunction) => Promise<unknown>
) {
  return (req: any, res: any, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

/**
 * 404 handler for undefined routes
 * Register this BEFORE the error handler
 */
export const notFoundHandler = (req: any, res: any) => {
  res.status(404).json({
    success: false,
    error: {
      code: ErrorCodes.NOT_FOUND,
      message: `Route ${req.method} ${req.originalUrl} not found`,
    },
  });
};
