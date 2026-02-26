# ADR-001: Error Handling

## Status
Accepted

## Context
The codebase handles errors in 10+ different ways (see PATTERN_INVENTORY.md § Error Handling). The infrastructure for a consistent pattern already exists — `AppError`, `asyncHandler`, the global error handler, and Zod validation middleware — but adoption is less than 10%. The result is ~150 route handlers each duplicating try/catch blocks with inconsistent HTTP status codes and response shapes.

On the frontend, errors are surfaced via 5 competing mechanisms: React Query error states, `console.error`, toast notifications, inline `useState` error strings, and `alert()`.

## Decision

### Backend

**Services throw `AppError` (or let Prisma/Zod errors propagate naturally).**

```typescript
// In a service file
import { AppError, ErrorCodes } from '../middleware/errorHandler';

export class EmployeeService {
  async getEmployee(id: string) {
    const employee = await prisma.employee.findUnique({ where: { id } });
    if (!employee) {
      throw new AppError('Employee not found', 404, ErrorCodes.NOT_FOUND);
    }
    return employee;
  }
}
```

**Route handlers use `asyncHandler` — no manual try/catch.**

```typescript
import { asyncHandler } from '../middleware/errorHandler';

// The asyncHandler wrapper catches any thrown error (AppError, Prisma, Zod)
// and forwards it to the global error handler automatically.
router.get('/employees/:id', asyncHandler(async (req, res) => {
  const employee = await employeeService.getEmployee(req.params.id);
  res.json({ success: true, employee });
}));
```

**Input validation uses Zod middleware before the handler.**

```typescript
import { validateBody } from '../middleware/validate';
import { createEmployeeSchema } from '../validation/payrollSchemas';

router.post('/employees',
  validateBody(createEmployeeSchema),
  asyncHandler(async (req, res) => {
    // req.body is already validated and typed
    const employee = await employeeService.createEmployee(req.body);
    res.status(201).json({ success: true, employee });
  })
);
```

**The global error handler (`middleware/errorHandler.ts`) remains as-is.** It already correctly handles AppError, ZodError, PrismaClientKnownRequestError, MulterError, and generic errors.

### Frontend

**React Query for all server-state errors.** Errors thrown in `queryFn` / `mutationFn` are captured by React Query and available via `isError` / `error`.

**Toast notifications for user-facing feedback.** Success and error messages use `useToast().addToast()`.

```typescript
const mutation = useMutation({
  mutationFn: (data) => apiFetch('/api/employees', { method: 'POST', body: JSON.stringify(data) }),
  onSuccess: () => {
    addToast({ type: 'success', title: 'Employee created' });
    queryClient.invalidateQueries({ queryKey: queryKeys.employees.all });
  },
  onError: (error) => {
    addToast({ type: 'error', title: 'Failed to create employee', description: error.message });
  },
});
```

**Error boundaries for crash recovery.** Wrap major route sections so a component crash doesn't take down the entire page.

## Consequences
- All ~150 route handlers must be wrapped with `asyncHandler` and have their try/catch blocks removed.
- All services that throw `new Error()` must be updated to throw `AppError` with appropriate status codes.
- Manual inline validation (`if (!companyId) return res.status(400)...`) should be replaced with Zod schemas where possible.
- All `alert()` calls on the frontend must be replaced with toast notifications.
- Error boundaries should be added to major route-level components.

## What this replaces
- **Backend Pattern C**: Raw `throw new Error()` from services → use `AppError`
- **Backend Pattern D**: Manual try/catch in every route handler → use `asyncHandler`
- **Backend Pattern G**: Manual inline validation → use Zod middleware
- **Frontend Pattern B**: Try/catch with `console.error` → use React Query error states
- **Frontend Pattern E**: `alert()` for errors → use toast notifications
