/**
 * Company Scope Middleware
 *
 * Responsible for: Enforcing multi-tenant isolation by verifying that the
 *   authenticated user has access to the requested company's data.
 * NOT responsible for: Authentication itself — that is handled by auth.ts / devAuthBypass.
 *
 * Key functions:
 *   - requireCompanyAccess: Checks companyId from params/query/body against the user's
 *     assigned company. Admins may access any company.
 *
 * Dependencies: middleware/errorHandler (AppError, asyncHandler)
 *
 * Notes: Per ADR-006. Must be applied after authentication middleware so req.user exists.
 */

import { Request, Response, NextFunction } from 'express';
import { AppError, ErrorCodes, asyncHandler } from './errorHandler';
import type { AuthUser } from './auth';

/**
 * Extracts companyId from the request, checking params first, then query, then body.
 * Returns undefined if no companyId is present in any location.
 */
function extractCompanyId(req: Request): string | undefined {
  return (
    req.params.companyId ||
    (req.query.companyId as string | undefined) ||
    req.body?.companyId
  );
}

/**
 * Middleware that enforces company-level tenant isolation.
 * - If no companyId is present in the request, passes through (route is not company-scoped).
 * - If the user has role 'admin', passes through (admins can access any company).
 * - Otherwise, verifies the user's companyId matches the requested companyId.
 *
 * Must be used after authentication middleware (req.user must be set).
 */
export const requireCompanyAccess = asyncHandler(
  async (req: Request, _res: Response, next: NextFunction) => {
    const user = (req as any).user as AuthUser | undefined;

    if (!user) {
      throw new AppError('Not authenticated', 401, ErrorCodes.UNAUTHORIZED);
    }

    const companyId = extractCompanyId(req);

    if (!companyId) {
      // No company context required for this route
      return next();
    }

    // Admins can access any company
    if (user.role === 'admin') {
      return next();
    }

    // Non-admin users can only access their assigned company
    if (user.companyId && user.companyId !== companyId) {
      throw new AppError(
        'Access denied to this company',
        403,
        ErrorCodes.FORBIDDEN
      );
    }

    next();
  }
);
