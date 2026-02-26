/**
 * CleanupService
 *
 * Responsible for: Scheduled background cleanup of old temporary files from completed or failed GL upload batches.
 * NOT responsible for: Deleting upload batch database records or managing active uploads (handled by UploadBatchManager).
 *
 * Key functions:
 *   - initializeCleanupService: Starts a daily cron job to delete stale temp files.
 *   - cleanupOldTempFiles: Finds and removes files older than the retention period.
 *
 * Dependencies: config/database (Prisma), utils/logger
 *
 * Notes: Runs daily at 03:00 Africa/Kampala. Only deletes files within the uploads/temp/ directory
 *        as a safety measure. Retention period is 7 days.
 */
import cron from "node-cron";
import fs from "fs";
import prisma from '../config/database';
import { loggers } from "../utils/logger";
const cleanupLogger = loggers.service.child({ service: 'cleanup' });

const TEMP_FILE_RETENTION_DAYS = 7;
const UPLOAD_DIRECTORY = "uploads/temp/"; // As configured in multer

/**
 * Finds and deletes old temporary files from completed or failed upload batches.
 */
const cleanupOldTempFiles = async () => {
  cleanupLogger.info("Running scheduled cleanup job for old temporary files");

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
      cleanupLogger.info("Cleanup complete. No old files to delete.");
      return;
    }

    cleanupLogger.info({ batchCount: batchesToDelete.length }, "Found batches with files eligible for deletion");

    let deletedCount = 0;
    // 3. Iterate over the batches and delete their associated files
    for (const batch of batchesToDelete) {
      if (batch.filePath) {
        // Security check to ensure we only delete files within our temp directory
        if (!batch.filePath.startsWith(UPLOAD_DIRECTORY)) {
          cleanupLogger.warn({ filePath: batch.filePath }, "Skipping file with suspicious path");
          continue;
        }

        if (fs.existsSync(batch.filePath)) {
          try {
            fs.unlinkSync(batch.filePath);
            cleanupLogger.debug({ filePath: batch.filePath }, "Deleted temporary file");
            deletedCount++;
          } catch (unlinkError) {
            cleanupLogger.error({ filePath: batch.filePath, error: unlinkError }, "Error deleting file");
          }
        }
      }
    }

    cleanupLogger.info({ deletedCount }, "Cleanup complete");
  } catch (error) {
    cleanupLogger.error({ error }, "An error occurred during the cleanup job");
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

  cleanupLogger.info({ schedule: "0 3 * * *", timezone: "Africa/Kampala" }, "Scheduled cleanup service initialized");
};
