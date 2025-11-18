// scripts/trigger-processing.ts
// Script to manually trigger email processing

import { processMultipleBatches, getProcessingStatus } from "../lib/background-processor"

async function triggerProcessing() {
  console.log("🚀 Manually triggering email processing...\n");

  try {
    // 1. Check initial status
    console.log("1. Checking initial queue status...");
    const initialStatus = await getProcessingStatus();
    console.log(`📊 Initial Status:
   - Queued: ${initialStatus.queuedCount}
   - Processing: ${initialStatus.processingCount}
   - Completed: ${initialStatus.completedCount}
   - Failed: ${initialStatus.failedCount}
   - Next Jobs: ${initialStatus.nextJobs.length}`);
    
    if (initialStatus.nextJobs.length > 0) {
      console.log("📋 Next jobs in queue:");
      initialStatus.nextJobs.forEach(job => {
        console.log(`   - ${job.emailId}: ${job.subject} (priority: ${job.priority})`);
      });
    }
    console.log("");

    if (initialStatus.queuedCount === 0) {
      console.log("📭 No jobs in queue to process");
      return;
    }

    // 2. Process multiple batches
    console.log("2. Starting batch processing...");
    const startTime = Date.now();
    
    const result = await processMultipleBatches();
    
    const totalTime = Date.now() - startTime;
    console.log(`✅ Processing completed in ${totalTime}ms`);
    console.log(`📊 Results:
   - Batches processed: ${result.batchesProcessed}
   - Jobs processed: ${result.jobsProcessed}
   - Processing time: ${result.timeElapsed}ms`);
    console.log("");

    // 3. Check final status
    console.log("3. Checking final queue status...");
    const finalStatus = await getProcessingStatus();
    console.log(`📊 Final Status:
   - Queued: ${finalStatus.queuedCount}
   - Processing: ${finalStatus.processingCount}
   - Completed: ${finalStatus.completedCount}
   - Failed: ${finalStatus.failedCount}`);

    const processed = initialStatus.queuedCount - finalStatus.queuedCount;
    console.log(`\n🎯 Summary: Processed ${processed} jobs out of ${initialStatus.queuedCount} queued`);

    if (finalStatus.queuedCount > 0) {
      console.log(`⏳ ${finalStatus.queuedCount} jobs remaining in queue`);
      console.log("💡 Run this script again to process more jobs");
    } else {
      console.log("🎉 All jobs processed!");
    }

  } catch (error) {
    console.error("❌ Error during processing:", error);
  }
}

// Run the processing
triggerProcessing().catch(console.error);
