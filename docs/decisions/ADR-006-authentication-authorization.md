# ADR-006: Authentication & Authorization

## Status
Accepted

## Context
JWT authentication middleware exists and is applied to all protected routes, but authorization is absent (see PATTERN_INVENTORY.md § Authentication / Authorization):

- `requireRole()` is defined but used by 0 of ~140 routes.
- All authenticated users can access any endpoint regardless of role.
- No company-scoping — users can query data for any company.
- The dev bypass (`X-Dev-Bypass-Auth`) is hardcoded to `NODE_ENV=development` with no separate flag.
- On the frontend, `withAuth()` HOC and `useHasRole()` hook are defined but unused. All 49 routes are unprotected.
- 10+ API functions in `api.ts` omit auth headers entirely.

## Decision

### Backend — Authentication

**`authenticateToken` middleware remains the canonical authentication method.** Already applied to all protected routes via `app.ts`. No changes needed.

**Dev bypass gets a dedicated flag:**
```typescript
// Only enable dev bypass when BOTH conditions are true
const isDevBypassEnabled =
  process.env.NODE_ENV === 'development' &&
  process.env.ENABLE_DEV_AUTH_BYPASS === 'true';
```

### Backend — Authorization

**Apply `requireRole()` to admin-only routes:**
```typescript
// Admin routes require admin role
router.delete('/employees/:id',
  requireRole('admin', 'manager'),
  asyncHandler(async (req, res) => { ... })
);

// Tax config is admin-only
app.use('/api/admin', devAuthBypass, requireRole('admin'), taxConfigRoutes);
app.use('/api/admin/jurisdictions', devAuthBypass, requireRole('admin'), jurisdictionRoutes);
app.use('/api/admin/bulk-editor', devAuthBypass, requireRole('admin', 'manager'), bulkEditorRoutes);
```

**Add company-scoping middleware for multi-tenant isolation:**
```typescript
// FILE: packages/backend/src/middleware/companyScope.ts
export const requireCompanyAccess = asyncHandler(async (req, res, next) => {
  const user = (req as any).user;
  const companyId = req.params.companyId || req.query.companyId || req.body?.companyId;

  if (!companyId) {
    return next(); // No company context required for this route
  }

  // Admins can access any company
  if (user.role === 'admin') {
    return next();
  }

  // Other users can only access their assigned company
  if (user.companyId && user.companyId !== companyId) {
    throw new AppError('Access denied to this company', 403, ErrorCodes.FORBIDDEN);
  }

  next();
});
```

### Frontend — Route Protection

**Wrap the root layout with an auth guard:**
```typescript
// In router.tsx
function ProtectedLayout() {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) return <LoadingSpinner />;
  if (!isAuthenticated) return <Navigate to="/login" />;

  return <AppLayout />;
}

// Use ProtectedLayout as the parent route element
```

**All API calls use `apiFetch()` with auth headers** (covered by ADR-003).

**`useHasRole()` for conditional UI rendering:**
```typescript
const isAdmin = useHasRole('admin');

return (
  <>
    {isAdmin && <AdminSettingsButton />}
  </>
);
```

## Consequences
- `requireRole()` must be applied to admin routes (`/api/admin/*`, delete operations, approval workflows).
- A `requireCompanyAccess` middleware must be created and applied to company-scoped routes.
- The dev auth bypass must be gated behind `ENABLE_DEV_AUTH_BYPASS=true` env var.
- Frontend `router.tsx` must wrap all authenticated routes in a `ProtectedLayout`.
- `useHasRole()` should be used to conditionally show admin-only UI elements.

## What this replaces
- **Backend Pattern C**: `requireRole()` defined but unused → applied to admin routes
- **Backend Pattern E**: No route-level authorization → company-scoping + role checks
- **Frontend Pattern B**: `withAuth()` HOC unused → auth guard on root layout
- **Frontend Pattern C**: `useHasRole()` unused → applied for conditional rendering
- **Frontend Pattern F**: No frontend route protection → `ProtectedLayout` wrapper
