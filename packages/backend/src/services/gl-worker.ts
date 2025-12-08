// services/gl-worker.ts
import { Worker, Job } from "bullmq";
import IORedis from "ioredis";
import { GLFileProcessor } from "./gl-processor/GLFileProcessor";
import { loggers } from "../utils/logger";

const workerLogger = loggers.gl.child({ component: 'worker' });

const redisConnection = new IORedis({
  host: "localhost",
  port: 6379,
  maxRetriesPerRequest: null,
});

const glFileProcessor = new GLFileProcessor();

workerLogger.info("GL Worker is running and waiting for jobs");

interface GLJobData {
  uploadBatchId: string;
  filePath: string;
  fileName: string;
  companyId: string;
  uploadedBy?: string;
}

new Worker(
  "gl-processing",
  async (job: Job<GLJobData | { uploadBatchId: string }>) => {
    // FIX: Destructure 'name' instead of 'type' from the job object.
    const { name, data } = job;
    workerLogger.info({ jobId: job.id, jobName: name }, "Received job");

    try {
      // FIX: Check job.name to route to the correct logic.
      if (name === "process-new-upload") {
        const { filePath, fileName, companyId, uploadedBy, uploadBatchId } =
          data as GLJobData;
        workerLogger.info({ uploadBatchId }, "Processing batch");

        await glFileProcessor.processGLFile(
          filePath,
          fileName,
          companyId,
          uploadedBy,
          uploadBatchId
        );
        // FIX: Check job.name to route to the correct logic.
      } else if (name === "resume-after-approval") {
        const { uploadBatchId } = data;
        workerLogger.info({ uploadBatchId }, "Resuming processing for batch");
        await glFileProcessor.resumeGLFileProcessing(uploadBatchId);
      }
      workerLogger.info({ jobId: job.id }, "Job completed successfully");
    } catch (error: any) {
      workerLogger.error({ jobId: job.id, uploadBatchId: data.uploadBatchId, error }, "Job failed");
      throw error;
    }
  },
  { connection: redisConnection }
);
