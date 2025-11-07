import app from "./app"; // Import the Express app configuration
import http from "http";
import { initializeCleanupService } from "./services/cleanup-service";
import { testDatabaseConnection } from "./config/database"; // Assuming this is the correct path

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
    console.log("Attempting to connect to the database...");
    const isDbConnected = await testDatabaseConnection();
    if (!isDbConnected) {
      console.error(
        "❌ Database connection failed. The application cannot start."
      );
      process.exit(1); // Exit the process with a failure code
    }
    console.log("✅ Database connection successful.");

    // 2. Start listening for HTTP requests
    server.listen(PORT, () => {
      console.log(`🚀 API Server is running on http://localhost:${PORT}`);
      console.log(`   Environment: ${process.env.NODE_ENV || "development"}`);

      // 3. Initialize background services now that the server is running
      initializeCleanupService();

      // --- Important Note on Running the Application ---
      console.log("\n---");
      console.log(
        "✅ To run the full application, you need to start TWO processes:"
      );
      console.log("   1. The API Server (this process)");
      console.log(
        "   2. The GL Worker (run 'npm run start:worker' in a separate terminal)"
      );
      console.log("---\n");
    });
  } catch (error) {
    console.error("❌ An error occurred during server startup:", error);
    process.exit(1);
  }

  // Graceful shutdown logic
  process.on("SIGTERM", () => {
    console.log("SIGTERM signal received: closing HTTP server");
    server.close(() => {
      console.log("HTTP server closed");
      // You can also add database disconnection logic here if needed
    });
  });
}

// Start the application
startServer();
