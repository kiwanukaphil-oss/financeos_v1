# ADR-004: Logging

## Status
Accepted

## Context
A structured logging system exists (`utils/logger.ts`) using Pino with module-scoped child loggers, but adoption is below 5%. There are ~844 `console.log` / `console.error` calls across ~46 backend files. The frontend has no structured logging and uses `console.log` / `console.error` throughout.

## Decision

### Backend

**All logging uses the Pino loggers from `utils/logger.ts`.** No `console.log`, `console.warn`, or `console.error`.

```typescript
import { loggers } from '../utils/logger';

const log = loggers.payroll; // Use the module-appropriate logger

// Info-level: successful operations
log.info({ employeeId, period }, 'Payroll record created');

// Warn-level: recoverable issues
log.warn({ companyId, missingRate: 'USD/UGX' }, 'Exchange rate missing, using fallback');

// Error-level: failures
log.error({ error: err.message, stack: err.stack, companyId }, 'Payroll calculation failed');

// Debug-level: diagnostic detail (only shown when LOG_LEVEL=debug)
log.debug({ query, params, duration }, 'Database query executed');
```

**Available module loggers:**
| Logger | Use for |
|--------|---------|
| `loggers.route` | Route handler entry/exit, request-level logging |
| `loggers.service` | Service-layer operations |
| `loggers.database` | Database queries and connection events |
| `loggers.auth` | Authentication and authorization events |
| `loggers.payroll` | Payroll processing operations |
| `loggers.gl` | GL upload and processing operations |
| `loggers.api` | HTTP request/response logging (automatic via middleware) |
| `loggers.consolidation` | Consolidation engine operations |

If a new module area is needed, create a new child logger:
```typescript
import { createModuleLogger } from '../utils/logger';
const log = createModuleLogger('reporting');
```

### Frontend

**Frontend keeps `console.log`/`console.error` for now.** Structured logging on the frontend adds complexity without proportional benefit at this stage. However, all production-facing error surfaces should use toast notifications (ADR-001), not console output.

## Consequences
- ~844 `console.log`/`console.error` calls in ~46 backend files must be replaced with the appropriate Pino logger.
- Remove or convert all `console.log('DEBUG:...')` style diagnostic logs to `log.debug()`.
- Remove all `console.error(error)` calls and replace with `log.error({ error }, 'description')`.
- No new `console.log` calls may be added to backend code.

## What this replaces
- **Pattern J**: `console.log` / `console.error` in backend files → Pino structured loggers
