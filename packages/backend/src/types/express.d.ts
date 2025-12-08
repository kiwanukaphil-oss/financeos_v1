/**
 * Express type augmentation for authentication
 *
 * This file extends the Express Request type to include user information
 * attached by the authentication middleware.
 */

import { AuthUser } from "../middleware/auth";

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export {};
