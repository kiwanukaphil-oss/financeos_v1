# ADR-002: Data Access Layer (Prisma Client)

## Status
Accepted

## Context
The backend instantiates Prisma in three different ways (see PATTERN_INVENTORY.md § Data Fetching — Backend):

1. Import from `config/database.ts` — has Pino logging (~30 files)
2. Import from `config/prisma.ts` — has singleton pattern, no logging (~11 files)
3. `new PrismaClient()` inline — no sharing, no logging (~15 files)

This risks database connection pool exhaustion (each `new PrismaClient()` opens its own pool) and means query logging only works for ~30 of ~56 files that use Prisma.

## Decision

**All files import the single shared Prisma instance from `config/database.ts`.**

The singleton logic from `config/prisma.ts` must be merged into `config/database.ts`:

```typescript
// FILE: packages/backend/src/config/database.ts
import { PrismaClient } from '@prisma/client';
import { loggers } from '../utils/logger';

const dbLogger = loggers.database;

declare global {
  var __prisma__: PrismaClient | undefined;
}

function createPrismaClient(): PrismaClient {
  const client = new PrismaClient({
    log: [
      { level: 'query', emit: 'event' },
      { level: 'info', emit: 'event' },
      { level: 'warn', emit: 'event' },
      { level: 'error', emit: 'event' },
    ],
  });

  if (process.env.NODE_ENV !== 'production') {
    client.$on('query', (e: any) => {
      dbLogger.debug({ query: e.query, duration: `${e.duration}ms` }, 'Database query');
    });
  }

  client.$on('warn', (e: any) => {
    dbLogger.warn({ message: e.message }, 'Prisma warning');
  });

  client.$on('error', (e: any) => {
    dbLogger.error({ message: e.message }, 'Prisma error');
  });

  return client;
}

// Singleton: reuse in development to prevent connection exhaustion during hot reload
const prisma: PrismaClient =
  process.env.NODE_ENV === 'production'
    ? createPrismaClient()
    : (global.__prisma__ ??= createPrismaClient());

export default prisma;

export async function testDatabaseConnection(): Promise<boolean> {
  try {
    await prisma.$connect();
    dbLogger.info('Database connected successfully');
    return true;
  } catch (error) {
    dbLogger.error({ error }, 'Database connection failed');
    return false;
  }
}
```

**Usage in any file:**

```typescript
import prisma from '../config/database';

const employees = await prisma.employee.findMany({ where: { companyId } });
```

**`config/prisma.ts` is deleted** after migration is complete.

## Consequences
- ~26 files must update their import from `config/prisma.ts` or inline `new PrismaClient()` to `config/database.ts`.
- `config/prisma.ts` will be deleted.
- All database queries will share a single connection pool.
- All queries will have structured Pino logging in development.

## What this replaces
- **Pattern B**: Import from `config/prisma.ts` → import from `config/database.ts`
- **Pattern C**: Inline `new PrismaClient()` → import from `config/database.ts`
