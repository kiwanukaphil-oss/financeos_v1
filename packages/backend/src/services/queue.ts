/**
 * Queue
 *
 * Responsible for: Configuring and exporting the BullMQ queue instance used for asynchronous GL file processing.
 * NOT responsible for: Processing jobs (handled by gl-worker.ts) or adding jobs to the queue
 *                      (handled by glUploadRoutes).
 *
 * Key functions:
 *   - glProcessingQueue: The shared BullMQ Queue instance for the "gl-processing" queue.
 *
 * Dependencies: (none -- infrastructure module using bullmq and ioredis)
 *
 * Notes: Redis connection is hardcoded to localhost:6379. In production, this should be
 *        configured via environment variables (REDIS_URL).
 */
import { Queue } from "bullmq";
import IORedis from "ioredis";
import { loggers } from "../utils/logger";

// Create a reusable Redis connection.
// In a production environment, these connection details should come from
// environment variables for security and flexibility.
const redisConnection = new IORedis({
  host: "localhost",
  port: 6379,
  maxRetriesPerRequest: null,
});

// Define and export the queue for processing GL uploads.
// This instance will be used by the API to add jobs and by the worker
// to process them.
export const glProcessingQueue = new Queue("gl-processing", {
  connection: redisConnection,
});

loggers.service.info({ queue: "gl-processing" }, "BullMQ queue service initialized and connected to Redis");
