import { Router } from "express";
import { authController } from "../controllers/authController";
import { authenticateToken } from "../middleware/auth";

const router = Router();

// Debug logging
console.log("🔍 Setting up auth routes...");

// Public routes (no authentication required)
router.post("/register", authController.register);
router.post("/login", authController.login);

// Protected routes (authentication required)
router.get("/profile", authenticateToken, authController.getProfile);
router.post("/logout", authenticateToken, authController.logout);

// Debug: Add a test route
router.get("/test", (req, res) => {
  res.json({ message: "Auth routes are working!" });
});

console.log("✅ Auth routes configured");

export default router;
