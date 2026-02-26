# ADR-005: API Response Format

## Status
Accepted

## Context
API responses are mostly consistent (~80% include `success: boolean`) but ~15 endpoints in `entityRoutes.ts` and a few elsewhere omit the `success` field or use inconsistent error shapes. Pagination metadata varies between route files. The global error handler already produces the correct format — the inconsistency is in hand-written success responses and inline error responses.

## Decision

**All API responses follow this envelope structure:**

### Success Response
```typescript
// Single resource
res.json({
  success: true,
  employee: { id: '...', name: '...' }
});

// Collection with pagination
res.json({
  success: true,
  employees: [...],
  pagination: {
    total: 100,
    page: 1,
    pageSize: 50,
    totalPages: 2,
  }
});

// Action confirmation
res.status(201).json({
  success: true,
  message: 'Employee created successfully',
  employee: { id: '...' }
});
```

### Error Response (produced by global error handler)
```typescript
// Already handled correctly by middleware/errorHandler.ts:
{
  success: false,
  error: {
    code: 'NOT_FOUND',          // Machine-readable error code
    message: 'Employee not found', // Human-readable message
    details?: [...]             // Optional: validation field errors, etc.
  }
}
```

### Response Helper (new utility)

Create a shared response helper to enforce consistency:

```typescript
// FILE: packages/backend/src/utils/response.ts

export function sendSuccess(res: any, data: Record<string, any>, statusCode = 200) {
  res.status(statusCode).json({ success: true, ...data });
}

export function sendCreated(res: any, data: Record<string, any>) {
  sendSuccess(res, data, 201);
}

export function sendPaginated(
  res: any,
  items: { key: string; data: any[] },
  pagination: { total: number; page: number; pageSize: number }
) {
  res.json({
    success: true,
    [items.key]: items.data,
    pagination: {
      ...pagination,
      totalPages: Math.ceil(pagination.total / pagination.pageSize),
    },
  });
}
```

### Pagination Standard

All paginated endpoints use the same query parameters and response shape:

```typescript
// Request: GET /api/employees?page=1&pageSize=50
// Defaults: page=1, pageSize=50, max pageSize=200

// Response:
{
  success: true,
  employees: [...],
  pagination: {
    total: 100,
    page: 1,
    pageSize: 50,
    totalPages: 2
  }
}
```

## Consequences
- ~15 endpoints in `entityRoutes.ts` must add the `success` field.
- Scattered error responses that use `{ error: "string" }` instead of `{ success: false, error: { code, message } }` must be updated.
- Pagination metadata shape must be standardized across all list endpoints.
- The `sendSuccess` / `sendPaginated` helpers are optional but recommended to reduce boilerplate.

## What this replaces
- **Pattern C**: Responses without `success` field → always include `success: boolean`
- **Pattern D**: Inconsistent pagination metadata → standardized `pagination` object
