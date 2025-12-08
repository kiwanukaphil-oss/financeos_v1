// src/services/queue.ts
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
