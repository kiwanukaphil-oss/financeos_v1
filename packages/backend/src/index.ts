import app from "./app"; // Import the Express app configuration
import http from "http";
import { initializeCleanupService } from "./services/cleanup-service";
import { testDatabaseConnection } from "./config/database"; // Assuming this is the correct path
import logger from "./utils/logger";

/**
 * This is the main entry point for the backend application.
 * It orchestrates the startup sequence:
 * 1. Test the database connection.
 * 2. Start the HTTP server.
 * 3. Initialize any background services.
 */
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

