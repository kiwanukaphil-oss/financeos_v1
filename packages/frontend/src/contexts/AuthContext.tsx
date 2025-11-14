/**
 * Authentication Context
 *
 * Provides user authentication state and user information throughout the app
 * Replaces hardcoded userId references with actual authenticated user data
 */

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';

// User interface
export interface User {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'payroll_manager' | 'accountant' | 'viewer';
  permissions?: string[];
}

// Auth context interface
interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  setUser: (user: User | null) => void;
}

// Create context
const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Auth provider props
interface AuthProviderProps {
  children: ReactNode;
}

/**
 * Authentication Provider Component
 *
 * Manages user authentication state and provides auth methods
 *
 * @example
 * ```tsx
 * <AuthProvider>
 *   <App />
 * </AuthProvider>
 * ```
 */
export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Initialize auth state from localStorage or session
  useEffect(() => {
    initializeAuth();
  }, []);

  const initializeAuth = async () => {
    try {
      // Check for stored user data
      const storedUser = localStorage.getItem('user');
      const storedToken = localStorage.getItem('authToken');

      if (storedUser && storedToken) {
        const parsedUser = JSON.parse(storedUser);

        // TODO: Validate token with backend
        // const isValid = await validateToken(storedToken);
        // if (isValid) {
        //   setUser(parsedUser);
        // }

        // For now, set user directly
        setUser(parsedUser);
      } else {
        // Development fallback - create a default user
        // TODO: Remove in production
        if (process.env.NODE_ENV === 'development') {
          const defaultUser: User = {
            id: 'dev-user-001',
            name: 'Development User',
            email: 'dev@example.com',
            role: 'admin',
            permissions: ['*'],
          };
          setUser(defaultUser);
          localStorage.setItem('user', JSON.stringify(defaultUser));
        }
      }
    } catch (error) {
      console.error('Failed to initialize auth:', error);
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  };

  const login = async (email: string, password: string) => {
    try {
      setIsLoading(true);

      // TODO: Implement actual API call
      // const response = await fetch(`${API_URL}/auth/login`, {
      //   method: 'POST',
      //   headers: { 'Content-Type': 'application/json' },
      //   body: JSON.stringify({ email, password }),
      // });
      //
      // if (!response.ok) {
      //   throw new Error('Login failed');
      // }
      //
      // const data = await response.json();

      // Mock login for development
      const mockUser: User = {
        id: `user-${Date.now()}`,
        name: email.split('@')[0],
        email,
        role: 'admin',
        permissions: ['*'],
      };

      setUser(mockUser);
      localStorage.setItem('user', JSON.stringify(mockUser));
      localStorage.setItem('authToken', 'mock-token-123');
    } catch (error) {
      console.error('Login failed:', error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem('user');
    localStorage.removeItem('authToken');
    // TODO: Call logout API endpoint
    // await fetch(`${API_URL}/auth/logout`, { method: 'POST' });
  };

  const value: AuthContextType = {
    user,
    isAuthenticated: !!user,
    isLoading,
    login,
    logout,
    setUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

/**
 * Hook to use authentication context
 *
 * @throws Error if used outside AuthProvider
 *
 * @example
 * ```tsx
 * const { user, isAuthenticated } = useAuth();
 *
 * if (user) {
 *   console.log('Logged in as:', user.name);
 * }
 * ```
 */
export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);

  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }

  return context;
};

/**
 * Hook to get current user ID (convenience wrapper)
 *
 * @returns Current user ID or null if not authenticated
 *
 * @example
 * ```tsx
 * const userId = useUserId();
 *
 * const createPayroll = async () => {
 *   await api.post('/payroll', {
 *     userId,
 *     // ... other data
 *   });
 * };
 * ```
 */
export const useUserId = (): string | null => {
  const { user } = useAuth();
  return user?.id || null;
};

/**
 * Higher-order component to protect routes that require authentication
 *
 * @example
 * ```tsx
 * const ProtectedPayroll = withAuth(PayrollManagement);
 * ```
 */
export function withAuth<P extends object>(
  Component: React.ComponentType<P>
): React.FC<P> {
  return (props: P) => {
    const { isAuthenticated, isLoading } = useAuth();

    if (isLoading) {
      return (
        <div className="flex items-center justify-center min-h-screen">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
        </div>
      );
    }

    if (!isAuthenticated) {
      // TODO: Redirect to login page
      return (
        <div className="flex items-center justify-center min-h-screen">
          <div className="text-center">
            <h2 className="text-2xl font-bold text-gray-900 mb-2">
              Authentication Required
            </h2>
            <p className="text-gray-600">
              Please log in to access this page
            </p>
          </div>
        </div>
      );
    }

    return <Component {...props} />;
  };
}

/**
 * Hook to check if user has specific permission
 *
 * @param permission - Permission to check
 * @returns true if user has permission
 *
 * @example
 * ```tsx
 * const canApprovePayroll = usePermission('payroll:approve');
 *
 * {canApprovePayroll && (
 *   <button onClick={handleApprove}>Approve Payroll</button>
 * )}
 * ```
 */
export const usePermission = (permission: string): boolean => {
  const { user } = useAuth();

  if (!user || !user.permissions) {
    return false;
  }

  // Wildcard permission grants all access
  if (user.permissions.includes('*')) {
    return true;
  }

  return user.permissions.includes(permission);
};
