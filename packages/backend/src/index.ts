/**
 * Server Entry Point
 *
 * Responsible for: Starting the HTTP server, verifying the DB connection, and launching background services.
 * NOT responsible for: Route definitions or middleware — see app.ts.
 *
 * Key functions:
 *   - startServer: Async bootstrap that connects DB, listens on PORT, and starts the cleanup cron.
 *
 * Dependencies: app, config/database, services/CleanupService, utils/logger
 *
 * Notes: Exits with code 1 if the database is unreachable. SIGTERM triggers graceful shutdown.
 *        The GL Worker runs as a separate process (npm run start:worker).
 */
import app from "./app";
import http from "http";
import { initializeCleanupService } from "./services/CleanupService";
import { testDatabaseConnection } from "./config/database";
import logger from "./utils/logger";
async function startServer() {
  const PORT = process.env.BACKEND_PORT || 3001;
  const server = http.createServer(app);

  try {
    // 1. Ensure the database is connected before starting the server
    logger.info("Attempting to connect to the database...");
    const isDbConnected = await testDatabaseConnection();
    if (!isDbConnected) {
      logger.fatal("Database connection failed. The application cannot start.");
      process.exit(1); // Exit the process with a failure code
    }
    logger.info("Database connection successful");

    // 2. Start listening for HTTP requests
    server.listen(PORT, () => {
      logger.info({
        port: PORT,
        environment: process.env.NODE_ENV || "development",
        url: `http://localhost:${PORT}`,
      }, "API Server started successfully");

      // 3. Initialize background services now that the server is running
      initializeCleanupService();

      // --- Important Note on Running the Application ---
      logger.info({
        note: "To run the full application, start the GL Worker separately",
        command: "npm run start:worker",
      }, "Application startup complete");
    });
  } catch (error) {
    logger.fatal({ error }, "An error occurred during server startup");
    process.exit(1);
  }

  // Graceful shutdown logic
  process.on("SIGTERM", () => {
    logger.info("SIGTERM signal received: closing HTTP server");
    server.close(() => {
      logger.info("HTTP server closed");
      // You can also add database disconnection logic here if needed
    });
  });
}

// Start the application
startServer();

