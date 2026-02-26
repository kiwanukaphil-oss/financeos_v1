/**
 * Authentication Routes
 *
 * Responsible for: User registration, login, session management, and password changes
 * NOT responsible for: Authorization/permission checks on other routes (delegated to auth middleware)
 *
 * Key functions:
 *   - POST /register: Create a new user account with hashed password
 *   - POST /login: Authenticate user credentials and return a JWT token
 *   - GET /me: Retrieve the currently authenticated user's profile
 *   - POST /change-password: Update the authenticated user's password
 *   - POST /refresh: Refresh an existing JWT token
 *
 * Dependencies: config/database, middleware/auth, middleware/errorHandler, middleware/validate, validation/authSchemas, utils/logger
 *
 * Notes: Passwords are hashed with bcrypt (12 salt rounds). Role validation is inline with a hardcoded allowlist.
 */

import { Router, Request, Response } from "express";
import bcrypt from "bcryptjs";
import prisma from "../config/database";
import {
  generateToken,
  authenticateToken,
  AuthenticatedRequest,
} from "../middleware/auth";
import { asyncHandler } from "../middleware/errorHandler";
import { validateBody } from "../middleware/validate";
import {
  registerSchema,
  loginSchema,
  changePasswordSchema,
} from "../validation/authSchemas";
import { loggers } from "../utils/logger";

const router = Router();
const log = loggers.auth;

// Password requirements
const SALT_ROUNDS = 12;

/**
 * POST /api/auth/register
 * Register a new user
 */
router.post("/register", validateBody(registerSchema), asyncHandler(async (req: Request, res: Response) => {
  const { email, password, name } = req.body;
  const { role, companyId } = req.body; // Optional fields not in schema

  // Check if user already exists
  const existingUser = await prisma.user.findUnique({
    where: { email: email.toLowerCase() },
  });

  if (existingUser) {
    return res.status(409).json({
      success: false,
      error: "User exists",
      message: "An account with this email already exists.",
    });
  }

  // Validate role if provided
  const validRoles = ["admin", "manager", "user", "viewer"];
  const userRole = role && validRoles.includes(role) ? role : "user";

  // Hash password
  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

  // Create user
  const user = await prisma.user.create({
    data: {
      email: email.toLowerCase(),
      passwordHash,
      name,
      role: userRole,
      companyId: companyId || null,
    },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      companyId: true,
      createdAt: true,
    },
  });

  // Generate token
  const token = generateToken({
    id: user.id,
    email: user.email,
    role: user.role,
    companyId: user.companyId || undefined,
  });

  res.status(201).json({
    success: true,
    message: "Account created successfully.",
    user,
    token,
  });
}));

/**
 * POST /api/auth/login
 * Authenticate user and return token
 */
router.post("/login", validateBody(loginSchema), asyncHandler(async (req: Request, res: Response) => {
  const { email, password } = req.body;

  // Find user
  const user = await prisma.user.findUnique({
    where: { email: email.toLowerCase() },
    include: {
      company: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  });

  if (!user) {
    return res.status(401).json({
      success: false,
      error: "Invalid credentials",
      message: "Invalid email or password.",
    });
  }

  // Check if user is active
  if (!user.isActive) {
    return res.status(403).json({
      success: false,
      error: "Account disabled",
      message: "Your account has been disabled. Please contact support.",
    });
  }

  // Verify password
  const isValidPassword = await bcrypt.compare(password, user.passwordHash);

  if (!isValidPassword) {
    return res.status(401).json({
      success: false,
      error: "Invalid credentials",
      message: "Invalid email or password.",
    });
  }

  // Update last login
  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });

  // Generate token
  const token = generateToken({
    id: user.id,
    email: user.email,
    role: user.role,
    companyId: user.companyId || undefined,
  });

  res.json({
    success: true,
    message: "Login successful.",
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      companyId: user.companyId,
      company: user.company,
    },
    token,
  });
}));

/**
 * GET /api/auth/me
 * Get current user information
 */
router.get(
  "/me",
  authenticateToken,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        companyId: true,
        isActive: true,
        createdAt: true,
        lastLoginAt: true,
        company: {
          select: {
            id: true,
            name: true,
            currency: true,
          },
        },
      },
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        error: "User not found",
        message: "User account no longer exists.",
      });
    }

    res.json({
      success: true,
      user,
    });
  })
);

/**
 * POST /api/auth/change-password
 * Change user password
 */
router.post(
  "/change-password",
  authenticateToken,
  validateBody(changePasswordSchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { currentPassword, newPassword } = req.body;

    // Get user with password hash
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        error: "User not found",
      });
    }

    // Verify current password
    const isValid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!isValid) {
      return res.status(401).json({
        success: false,
        error: "Invalid password",
        message: "Current password is incorrect.",
      });
    }

    // Hash new password
    const newPasswordHash = await bcrypt.hash(newPassword, SALT_ROUNDS);

    // Update password
    await prisma.user.update({
      where: { id: req.user!.id },
      data: { passwordHash: newPasswordHash },
    });

    res.json({
      success: true,
      message: "Password changed successfully.",
    });
  })
);

/**
 * POST /api/auth/logout
 * Logout (client-side token removal, but we can track it server-side if needed)
 */
router.post(
  "/logout",
  authenticateToken,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    // In a more sophisticated setup, we could:
    // - Blacklist the token in Redis
    // - Update user's logout timestamp
    // For now, logout is handled client-side by removing the token

    res.json({
      success: true,
      message: "Logged out successfully.",
    });
  })
);

export default router;
