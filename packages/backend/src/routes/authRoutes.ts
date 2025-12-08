/**
 * Authentication Routes
 *
 * Handles user registration, login, and session management.
 */

import { Router, Request, Response } from "express";
import bcrypt from "bcryptjs";
import prisma from "../config/database";
import {
  generateToken,
  authenticateToken,
  AuthenticatedRequest,
} from "../middleware/auth";

const router = Router();

// Password requirements
const PASSWORD_MIN_LENGTH = 8;
const SALT_ROUNDS = 12;

/**
 * POST /api/auth/register
 * Register a new user
 */
router.post("/register", async (req: Request, res: Response) => {
  try {
    const { email, password, name, role, companyId } = req.body;

    // Validate required fields
    if (!email || !password || !name) {
      return res.status(400).json({
        success: false,
        error: "Missing required fields",
        message: "Email, password, and name are required.",
      });
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({
        success: false,
        error: "Invalid email",
        message: "Please provide a valid email address.",
      });
    }

    // Validate password strength
    if (password.length < PASSWORD_MIN_LENGTH) {
      return res.status(400).json({
        success: false,
        error: "Weak password",
        message: `Password must be at least ${PASSWORD_MIN_LENGTH} characters long.`,
      });
    }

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
  } catch (error: any) {
    console.error("Registration error:", error);
    res.status(500).json({
      success: false,
      error: "Registration failed",
      message: "An error occurred during registration. Please try again.",
    });
  }
});

/**
 * POST /api/auth/login
 * Authenticate user and return token
 */
router.post("/login", async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;

    // Validate required fields
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        error: "Missing credentials",
        message: "Email and password are required.",
      });
    }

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
  } catch (error: any) {
    console.error("Login error:", error);
    res.status(500).json({
      success: false,
      error: "Login failed",
      message: "An error occurred during login. Please try again.",
    });
  }
});

/**
 * GET /api/auth/me
 * Get current user information
 */
router.get(
  "/me",
  authenticateToken,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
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
    } catch (error: any) {
      console.error("Get user error:", error);
      res.status(500).json({
        success: false,
        error: "Request failed",
        message: "An error occurred. Please try again.",
      });
    }
  }
);

/**
 * POST /api/auth/change-password
 * Change user password
 */
router.post(
  "/change-password",
  authenticateToken,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { currentPassword, newPassword } = req.body;

      if (!currentPassword || !newPassword) {
        return res.status(400).json({
          success: false,
          error: "Missing fields",
          message: "Current password and new password are required.",
        });
      }

      if (newPassword.length < PASSWORD_MIN_LENGTH) {
        return res.status(400).json({
          success: false,
          error: "Weak password",
          message: `New password must be at least ${PASSWORD_MIN_LENGTH} characters long.`,
        });
      }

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
    } catch (error: any) {
      console.error("Change password error:", error);
      res.status(500).json({
        success: false,
        error: "Request failed",
        message: "An error occurred. Please try again.",
      });
    }
  }
);

/**
 * POST /api/auth/logout
 * Logout (client-side token removal, but we can track it server-side if needed)
 */
router.post(
  "/logout",
  authenticateToken,
  async (req: AuthenticatedRequest, res: Response) => {
    // In a more sophisticated setup, we could:
    // - Blacklist the token in Redis
    // - Update user's logout timestamp
    // For now, logout is handled client-side by removing the token

    res.json({
      success: true,
      message: "Logged out successfully.",
    });
  }
);

export default router;
