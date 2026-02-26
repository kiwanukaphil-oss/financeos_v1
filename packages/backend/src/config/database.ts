/**
 * Database Configuration
 *
 * Responsible for: Creating and exporting the single shared PrismaClient instance.
 * NOT responsible for: Query logic — that lives in route handlers and services.
 *
 * Key functions:
 *   - createPrismaClient: Builds a PrismaClient with Pino event logging.
 *   - testDatabaseConnection: Verifies the DB is reachable at startup.
 *
 * Dependencies: utils/logger
 *
 * Notes: Uses global.__prisma__ to survive hot-reload in development (ADR-002).
 *        All files must import from this module — config/prisma.ts is a shim.
 */
import { PrismaClient } from "@prisma/client";
import { loggers } from "../utils/logger";

const dbLogger = loggers.database;

// Singleton: reuse in development to prevent connection exhaustion during hot reload.
// Merged from config/prisma.ts per ADR-002.
declare global {
  // eslint-disable-next-line no-var
  var __prisma__: PrismaClient | undefined;
}

function createPrismaClient(): PrismaClient {
  const client = new PrismaClient({
    log: [
      { level: "query", emit: "event" },
      { level: "info", emit: "event" },
      { level: "warn", emit: "event" },
      { level: "error", emit: "event" },
    ],
  });

  // Log Prisma events using structured logger (only in development)
  if (process.env.NODE_ENV !== "production") {
    client.$on("query", (e: any) => {
      dbLogger.debug({ query: e.query, duration: `${e.duration}ms` }, "Database query");
    });
  }

  client.$on("warn", (e: any) => {
    dbLogger.warn({ message: e.message }, "Prisma warning");
  });

  client.$on("error", (e: any) => {
    dbLogger.error({ message: e.message }, "Prisma error");
  });

  return client;
}

const prisma: PrismaClient =
  process.env.NODE_ENV === "production"
    ? createPrismaClient()
    : (global.__prisma__ ??= createPrismaClient());

// WARNING: Never call prisma.$disconnect() from service code.
// This singleton is shared across the entire app — disconnecting it
// kills the connection for all services. Only use $disconnect() in
// standalone scripts, seeds, and test teardowns.
export default prisma;

export async function testDatabaseConnection(): Promise<boolean> {
  try {
    await prisma.$connect();
    dbLogger.info("Database connected successfully");
    return true;
  } catch (error) {
    dbLogger.error({ error }, "Database connection failed");
    return false;
  }
}
