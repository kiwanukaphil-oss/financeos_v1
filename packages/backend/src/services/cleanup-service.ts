// services/cleanup-service.ts
import cron from "node-cron";
import fs from "fs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const TEMP_FILE_RETENTION_DAYS = 7;
const UPLOAD_DIRECTORY = "uploads/temp/"; // As configured in multer

/**
 * Finds and deletes old temporary files from completed or failed upload batches.
 */
const cleanupOldTempFiles = async () => {
  console.log("🧹 Running scheduled cleanup job for old temporary files...");

  try {
    // 1. Calculate the cutoff date for deletion
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - TEMP_FILE_RETENTION_DAYS);

    // 2. Find all upload batches that are older than the retention period
    //    and are in a terminal state (completed or failed).
    const batchesToDelete = await prisma.uploadBatch.findMany({
      where: {
        processingStatus: {
          in: ["completed", "failed"],
        },
        // Use processingCompletedAt as it marks the end of the file's utility
        processingCompletedAt: {
          lt: cutoffDate, // 'lt' means less than
        },
      },
    });

    if (batchesToDelete.length === 0) {
      console.log("🧹 Cleanup complete. No old files to delete.");
      return;
    }

    console.log(
      `🔍 Found ${batchesToDelete.length} batches with files eligible for deletion.`
    );

    let deletedCount = 0;
    // 3. Iterate over the batches and delete their associated files
    for (const batch of batchesToDelete) {
      if (batch.filePath) {
        // Security check to ensure we only delete files within our temp directory
        if (!batch.filePath.startsWith(UPLOAD_DIRECTORY)) {
          console.warn(
            `⚠️ Skipping file with suspicious path: ${batch.filePath}`
          );
          continue;
        }

        if (fs.existsSync(batch.filePath)) {
          try {
            fs.unlinkSync(batch.filePath);
            console.log(`✅ Deleted temporary file: ${batch.filePath}`);
            deletedCount++;
          } catch (unlinkError) {
            console.error(
              `❌ Error deleting file ${batch.filePath}:`,
              unlinkError
            );
          }
        }
      }
    }

    console.log(
      `🧹 Cleanup complete. Successfully deleted ${deletedCount} old temporary files.`
    );
  } catch (error) {
    console.error("❌ An error occurred during the cleanup job:", error);
  }
};

/**
 * Initializes the cron job to run the cleanup task daily.
 */
export const initializeCleanupService = () => {
  // Schedule the job to run once a day at 3:00 AM.
  // FIX: Removed the invalid 'scheduled: true' property.
  cron.schedule("0 3 * * *", cleanupOldTempFiles, {
    timezone: "Africa/Kampala",
  });

  console.log(
    "Scheduled cleanup service to run daily at 3:00 AM (Africa/Kampala)."
  );
};
