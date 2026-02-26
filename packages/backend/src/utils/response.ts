/**
 * API Response Helpers
 *
 * Responsible for: Sending standardised { success, ...data } JSON envelopes from route handlers.
 * NOT responsible for: Error responses — those are handled by middleware/errorHandler.ts.
 *
 * Key functions:
 *   - sendSuccess: Send a 200 (or custom status) success response.
 *   - sendCreated: Shorthand for 201 Created responses.
 *   - sendPaginated: Send a paginated list with totalPages calculated automatically.
 *   - parsePagination: Parse page/pageSize from query params with safe defaults.
 *
 * Dependencies: (none — pure Express helpers)
 *
 * Notes: Adoption is optional and incremental; routes can use these or inline res.json (ADR-005).
 */
import type { Response } from "express";

/**
 * Send a success response with the standard envelope.
 *
 * @example
 *   sendSuccess(res, { employee });
 *   sendSuccess(res, { message: 'Created', employee }, 201);
 */
export function sendSuccess(res: Response, data: Record<string, unknown>, statusCode = 200): void {
  res.status(statusCode).json({ success: true, ...data });
}

/**
 * Send a 201 Created response.
 *
 * @example
 *   sendCreated(res, { message: 'Employee created', employee });
 */
export function sendCreated(res: Response, data: Record<string, unknown>): void {
  sendSuccess(res, data, 201);
}

/**
 * Send a paginated list response with standardized pagination metadata.
 *
 * @example
 *   sendPaginated(res, 'employees', employees, { total: 100, page: 1, pageSize: 50 });
 */
export function sendPaginated(
  res: Response,
  key: string,
  items: unknown[],
  pagination: { total: number; page: number; pageSize: number }
): void {
  res.json({
    success: true,
    [key]: items,
    pagination: {
      ...pagination,
      totalPages: Math.ceil(pagination.total / pagination.pageSize),
    },
  });
}

/**
 * Parse pagination query parameters with safe defaults.
 * Returns { page, pageSize, skip } for use with Prisma.
 *
 * @example
 *   const { page, pageSize, skip } = parsePagination(req.query);
 *   const items = await prisma.employee.findMany({ skip, take: pageSize });
 */
export function parsePagination(query: Record<string, any>): {
  page: number;
  pageSize: number;
  skip: number;
} {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const pageSize = Math.min(200, Math.max(1, parseInt(query.pageSize, 10) || 50));
  const skip = (page - 1) * pageSize;
  return { page, pageSize, skip };
}
