export interface RegisterRequest {
  email: string;
  firstName: string;
  lastName: string;
  password: string;
  role?: "SUPER_ADMIN" | "ADMIN" | "MANAGER" | "ACCOUNTANT" | "VIEWER";
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface AuthResponse {
  user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    role: string;
  };
  token: string;
}

export interface JWTPayload {
  userId: string;
  email: string;
  role: string;
}
