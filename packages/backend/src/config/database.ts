import { PrismaClient } from "@prisma/client";
import { loggers } from "../utils/logger";

const dbLogger = loggers.database;

const prisma = new PrismaClient({
  log: [
    { level: "query", emit: "event" },
    { level: "info", emit: "event" },
    { level: "warn", emit: "event" },
    { level: "error", emit: "event" },
  ],
});

// Log Prisma events using structured logger (only in development)
if (process.env.NODE_ENV !== "production") {
  prisma.$on("query", (e: any) => {
    dbLogger.debug({ query: e.query, duration: `${e.duration}ms` }, "Database query");
  });
}

prisma.$on("warn", (e: any) => {
  dbLogger.warn({ message: e.message }, "Prisma warning");
});

prisma.$on("error", (e: any) => {
  dbLogger.error({ message: e.message }, "Prisma error");
});

export default prisma;

export async function testDatabaseConnection() {
  try {
    await prisma.$connect();
    dbLogger.info("Database connected successfully");
    return true;
  } catch (error) {
    dbLogger.error({ error }, "Database connection failed");
    return false;
  }
}
