import { Request, Response } from "express";
import { authService } from "../services/authService";
import { RegisterRequest, LoginRequest } from "../types/auth";

export class AuthController {
  // Register new user
  public async register(req: Request, res: Response) {
    try {
      const userData: RegisterRequest = req.body;

      // Basic validation
      if (
        !userData.email ||
        !userData.password ||
        !userData.firstName ||
        !userData.lastName
      ) {
        return res.status(400).json({
          error: "Missing required fields",
          required: ["email", "password", "firstName", "lastName"],
        });
      }

      // Email validation
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(userData.email)) {
        return res.status(400).json({
          error: "Invalid email format",
        });
      }

      // Password validation
      if (userData.password.length < 6) {
        return res.status(400).json({
          error: "Password must be at least 6 characters long",
        });
      }

      // Register user
      const result = await authService.register(userData);

      res.status(201).json({
        success: true,
        message: "User registered successfully",
        data: result,
      });
    } catch (error: any) {
      console.error("Registration error:", error);

      if (error.message === "User with this email already exists") {
        return res.status(409).json({
          error: error.message,
        });
      }

      res.status(500).json({
        error: "Failed to register user",
        message:
          process.env.NODE_ENV === "development"
            ? error.message
            : "Internal server error",
      });
    }
  }

  // Login user
  public async login(req: Request, res: Response) {
    try {
      const loginData: LoginRequest = req.body;

      // Basic validation
      if (!loginData.email || !loginData.password) {
        return res.status(400).json({
          error: "Email and password are required",
        });
      }

      // Login user
      const result = await authService.login(loginData);

      res.json({
        success: true,
        message: "Login successful",
        data: result,
      });
    } catch (error: any) {
      console.error("Login error:", error);

      if (
        error.message === "Invalid email or password" ||
        error.message === "Account is deactivated"
      ) {
        return res.status(401).json({
          error: error.message,
        });
      }

      res.status(500).json({
        error: "Failed to login",
        message:
          process.env.NODE_ENV === "development"
            ? error.message
            : "Internal server error",
      });
    }
  }

  // Get current user profile
  public async getProfile(req: Request, res: Response) {
    try {
      if (!req.user) {
        return res.status(401).json({
          error: "Authentication required",
        });
      }

      const user = await authService.getUserById(req.user.userId);

      res.json({
        success: true,
        data: user,
      });
    } catch (error: any) {
      console.error("Get profile error:", error);
      res.status(500).json({
        error: "Failed to get user profile",
        message:
          process.env.NODE_ENV === "development"
            ? error.message
            : "Internal server error",
      });
    }
  }

  // Logout (client-side token removal, but we can track it)
  public async logout(req: Request, res: Response) {
    // In a JWT system, logout is typically handled client-side by removing the token
    // But we can log the logout event or implement token blacklisting if needed

    res.json({
      success: true,
      message: "Logout successful",
    });
  }
}

export const authController = new AuthController();
