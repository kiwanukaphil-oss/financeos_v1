/**
 * Protected Layout
 *
 * Responsible for: Gating all authenticated routes behind a login check.
 * NOT responsible for: Rendering the actual UI — that is delegated to AppLayout.
 *
 * Notes: Per ADR-006, this wraps the root route so unauthenticated users
 *   are redirected to /login. AppLayout renders inside this as a child route.
 */

import { Navigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import AppLayout from './AppLayout';

export default function ProtectedLayout() {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <AppLayout />;
}
