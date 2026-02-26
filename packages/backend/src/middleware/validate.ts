/**
 * Zod Validation Middleware
 *
 * Responsible for: Validating request body, query, and params against Zod schemas.
 * NOT responsible for: Business-rule validation — that belongs in services.
 *
 * Key functions:
 *   - validateBody: Middleware factory that parses req.body with a Zod schema.
 *   - validateQuery: Middleware factory that parses req.query with a Zod schema.
 *   - validateParams: Middleware factory that parses req.params with a Zod schema.
 *   - validate: Standalone utility for manual schema validation outside middleware.
 *
 * Dependencies: (none — pure Zod utilities)
 *
 * Notes: Returns ADR-005 compliant { success: false, error: { code, message, details } }.
 */
import type { NextFunction } from "express";
import { ZodSchema, ZodError } from "zod";

/**
 * Error codes for validation failures
 */
export const ValidationErrorCodes = {
  INVALID_INPUT: "INVALID_INPUT",
  MISSING_REQUIRED_FIELD: "MISSING_REQUIRED_FIELD",
  INVALID_FORMAT: "INVALID_FORMAT",
  INVALID_TYPE: "INVALID_TYPE",
  VALUE_OUT_OF_RANGE: "VALUE_OUT_OF_RANGE",
  INVALID_ENUM_VALUE: "INVALID_ENUM_VALUE",
} as const;

/**
 * Structured error response for validation failures
 */
interface ValidationErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details: Array<{
      field: string;
      message: string;
      code: string;
    }>;
  };
}

/**
 * Maps Zod error codes to our custom error codes
 */
function mapZodErrorCode(zodCode: string): string {
  switch (zodCode) {
    case "invalid_type":
      return ValidationErrorCodes.INVALID_TYPE;
    case "invalid_string":
    case "invalid_date":
      return ValidationErrorCodes.INVALID_FORMAT;
    case "too_small":
    case "too_big":
      return ValidationErrorCodes.VALUE_OUT_OF_RANGE;
    case "invalid_enum_value":
      return ValidationErrorCodes.INVALID_ENUM_VALUE;
    default:
      return ValidationErrorCodes.INVALID_INPUT;
  }
}

/**
 * Formats Zod errors into a structured response
 */
function formatZodError(error: ZodError): ValidationErrorResponse {
  const details = error.errors.map((err) => ({
    field: err.path.join("."),
    message: err.message,
    code: mapZodErrorCode(err.code),
  }));

  return {
    success: false,
    error: {
      code: ValidationErrorCodes.INVALID_INPUT,
      message: `Validation failed: ${details.map((d) => d.message).join(", ")}`,
      details,
    },
  };
}

/**
 * Middleware factory that validates request body against a Zod schema
 *
 * @example
 * router.post('/users', validateBody(createUserSchema), (req, res) => {
 *   // req.body is now typed and validated
 * });
 */
export function validateBody<T>(schema: ZodSchema<T>) {
  return (req: any, res: any, next: NextFunction) => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      res.status(400).json(formatZodError(result.error));
      return;
    }

    // Replace body with parsed/transformed data
    req.body = result.data;
    next();
  };
}

/**
 * Middleware factory that validates request query parameters against a Zod schema
 *
 * @example
 * router.get('/users', validateQuery(listUsersQuerySchema), (req, res) => {
 *   // req.query is now typed and validated
 * });
 */
export function validateQuery<T>(schema: ZodSchema<T>) {
  return (req: any, res: any, next: NextFunction) => {
    const result = schema.safeParse(req.query);

    if (!result.success) {
      res.status(400).json(formatZodError(result.error));
      return;
    }

    // Replace query with parsed/transformed data
    req.validatedQuery = result.data;
    next();
  };
}

/**
 * Middleware factory that validates request params against a Zod schema
 *
 * @example
 * router.get('/users/:id', validateParams(userIdParamSchema), (req, res) => {
 *   // req.params is now typed and validated
 * });
 */
export function validateParams<T>(schema: ZodSchema<T>) {
  return (req: any, res: any, next: NextFunction) => {
    const result = schema.safeParse(req.params);

    if (!result.success) {
      res.status(400).json(formatZodError(result.error));
      return;
    }

    // Replace params with parsed/transformed data
    req.validatedParams = result.data;
    next();
  };
}

/**
 * Utility to validate data manually (for use in services or route handlers)
 *
 * @example
 * const result = validate(createUserSchema, userData);
 * if (!result.success) {
 *   return res.status(400).json(result.error);
 * }
 * const validatedData = result.data;
 */
export function validate<T>(
  schema: ZodSchema<T>,
  data: unknown
): { success: true; data: T } | { success: false; error: ValidationErrorResponse } {
  const result = schema.safeParse(data);

  if (!result.success) {
    return { success: false, error: formatZodError(result.error) };
  }

  return { success: true, data: result.data };
}
