/**
 * Authentication Middleware
 *
 * Responsible for: JWT token verification, role-based access control, token generation.
 * NOT responsible for: User management or login logic — that lives in authRoutes.
 *
 * Key functions:
 *   - authenticateToken: Express middleware that validates Bearer JWT and attaches user to req.
 *   - requireRole: Middleware factory that restricts access to specified roles.
 *   - optionalAuth: Attaches user if token present, continues regardless.
 *   - generateToken: Creates a signed JWT for a user.
 *   - verifyToken: Stateless token verification without middleware context.
 *
 * Dependencies: utils/logger
 *
 * Notes: In development, auth can be bypassed via X-Dev-Bypass-Auth header (see app.ts).
 *        JWT_SECRET must be ≥32 chars; the middleware warns on weak secrets outside production.
 */
import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { loggers } from "../utils/logger";

// User info attached to requests
export interface AuthUser {
  id: string;
  email: string;
  role: string;
  companyId?: string;
}

// Request with authenticated user (use type assertion when accessing)
export type AuthenticatedRequest = Request & {
  user?: AuthUser;
};

// JWT payload structure
interface JWTPayload {
  id: string;
  email: string;
  role: string;
  companyId?: string;
  iat?: number;
  exp?: number;
}

/**
 * Get JWT secret from environment
 * Throws error if not configured (prevents running with insecure defaults)
 */
const getJWTSecret = (): string => {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("JWT_SECRET environment variable is not set");
  }
  if (secret.includes("change-this") || secret.length < 32) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("JWT_SECRET must be changed from default in production");
    }
    loggers.auth.warn("Using default JWT_SECRET. Change this before production!");
  }
  return secret;
};

/**
 * Middleware to authenticate JWT tokens
 * Extracts token from Authorization header (Bearer scheme)
 * Attaches decoded user to request if valid
 */
export const authenticateToken = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.split(" ")[1]; // Bearer TOKEN

  if (!token) {
    res.status(401).json({
      success: false,
      error: "Authentication required",
      message: "No token provided. Please log in.",
    });
    return;
  }

  try {
    const secret = getJWTSecret();
    const decoded = jwt.verify(token, secret) as JWTPayload;

    // Use any to avoid type conflicts with existing type definitions
    (req as any).user = {
      id: decoded.id,
      email: decoded.email,
      role: decoded.role,
      companyId: decoded.companyId,
    };

    next();
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      res.status(401).json({
        success: false,
        error: "Token expired",
        message: "Your session has expired. Please log in again.",
      });
      return;
    }
    if (error instanceof jwt.JsonWebTokenError) {
      res.status(401).json({
        success: false,
        error: "Invalid token",
        message: "Invalid authentication token.",
      });
      return;
    }
    res.status(500).json({
      success: false,
      error: "Authentication error",
      message: "An error occurred during authentication.",
    });
  }
};

/**
 * Middleware to require specific roles
 * Must be used after authenticateToken
 */
export const requireRole = (...allowedRoles: string[]) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    const user = (req as any).user as AuthUser | undefined;

    if (!user) {
      res.status(401).json({
        success: false,
        error: "Not authenticated",
        message: "Please log in first.",
      });
      return;
    }

    if (!allowedRoles.includes(user.role)) {
      res.status(403).json({
        success: false,
        error: "Insufficient permissions",
        message: `This action requires one of these roles: ${allowedRoles.join(", ")}`,
      });
      return;
    }

    next();
  };
};

/**
 * Middleware to optionally authenticate
 * Doesn't fail if no token, but attaches user if valid token present
 * Useful for routes that work for both authenticated and anonymous users
 */
export const optionalAuth = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.split(" ")[1];

  if (!token) {
    next();
    return;
  }

  try {
    const secret = getJWTSecret();
    const decoded = jwt.verify(token, secret) as JWTPayload;

    (req as any).user = {
      id: decoded.id,
      email: decoded.email,
      role: decoded.role,
      companyId: decoded.companyId,
    };
  } catch (error) {
    // Token invalid, but we continue without user
    // Don't fail the request for optional auth
  }

  next();
};

/**
 * Generate a JWT token for a user
 */
export const generateToken = (user: {
  id: string;
  email: string;
  role: string;
  companyId?: string;
}): string => {
  const secret = getJWTSecret();
  const expiresIn = process.env.JWT_EXPIRES_IN || "24h";

  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.role,
      companyId: user.companyId,
    },
    secret,
    { expiresIn } as jwt.SignOptions
  );
};

/**
 * Verify a token and return the payload (without middleware context)
 */
export const verifyToken = (token: string): JWTPayload | null => {
  try {
    const secret = getJWTSecret();
    return jwt.verify(token, secret) as JWTPayload;
  } catch {
    return null;
  }
};
