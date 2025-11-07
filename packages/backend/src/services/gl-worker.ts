// services/gl-worker.ts
import { Worker, Job } from "bullmq";
import IORedis from "ioredis";
import { GLFileProcessor } from "./gl-processor/GLFileProcessor";

const redisConnection = new IORedis({
  host: "localhost",
  port: 6379,
  maxRetriesPerRequest: null,
});

const glFileProcessor = new GLFileProcessor();

console.log("🚀 GL Worker is running and waiting for jobs...");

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
    console.log(`Received job ${job.id} with name: ${name}`);

    try {
      // FIX: Check job.name to route to the correct logic.
      if (name === "process-new-upload") {
        const { filePath, fileName, companyId, uploadedBy, uploadBatchId } =
          data as GLJobData;
        console.log(`Processing batch ${uploadBatchId}...`);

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
        console.log(`Resuming processing for batch ${uploadBatchId}...`);
        await glFileProcessor.resumeGLFileProcessing(uploadBatchId);
      }
      console.log(`✅ Job ${job.id} completed successfully.`);
    } catch (error: any) {
      console.error(
        `❌ Job ${job.id} failed for batch ${data.uploadBatchId}:`,
        error
      );
      throw error;
    }
  },
  { connection: redisConnection }
);
