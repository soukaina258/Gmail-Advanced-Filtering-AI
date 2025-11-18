// scripts/recover-stuck-jobs.ts
// Script to manually recover stuck processing jobs

import { recoverStuckJobs, getProcessingStatus, clearCompletedJobs } from "../lib/background-processor"

async function recoverStuckProcessingJobs() {
  console.log("🔧 Recovering Stuck Processing Jobs\n");

  try {
    // 1. Check initial status
    console.log("1. Checking current queue status...");
    const initialStatus = await getProcessingStatus();
    console.log(`📊 Initial Status:
   - Queued: ${initialStatus.queuedCount}
   - Processing: ${initialStatus.processingCount}
   - Completed: ${initialStatus.completedCount}
   - Failed: ${initialStatus.failedCount}`);
    console.log("");

    if (initialStatus.processingCount === 0) {
      console.log("✅ No jobs currently in processing state");
    } else {
      console.log(`⚠️ Found ${initialStatus.processingCount} jobs in processing state`);
    }

    // 2. Recover stuck jobs (jobs processing for more than 5 minutes)
    console.log("2. Recovering stuck jobs (timeout: 5 minutes)...");
    const recoveredCount = await recoverStuckJobs(5);
    
    if (recoveredCount > 0) {
      console.log(`✅ Recovered ${recoveredCount} stuck jobs`);
    } else {
      console.log("✅ No stuck jobs found to recover");
    }
    console.log("");

    // 3. Check status after recovery
    console.log("3. Checking status after recovery...");
    const finalStatus = await getProcessingStatus();
    console.log(`📊 Final Status:
   - Queued: ${finalStatus.queuedCount}
   - Processing: ${finalStatus.processingCount}
   - Completed: ${finalStatus.completedCount}
   - Failed: ${finalStatus.failedCount}`);
    console.log("");

    // 4. Optional: Clean up old completed/failed jobs
    console.log("4. Cleaning up old completed/failed jobs (older than 1 day)...");
    const cleanedCount = await clearCompletedJobs(1);
    console.log(`🗑️ Cleaned up ${cleanedCount} old jobs`);
    console.log("");

    // 5. Final status check
    console.log("5. Final status check...");
    const cleanStatus = await getProcessingStatus();
    console.log(`📊 Clean Status:
   - Queued: ${cleanStatus.queuedCount}
   - Processing: ${cleanStatus.processingCount}
   - Completed: ${cleanStatus.completedCount}
   - Failed: ${cleanStatus.failedCount}`);

    if (cleanStatus.processingCount === 0) {
      console.log("\n🎉 All processing jobs have been recovered or completed!");
      console.log("The 'Processing emails for new category...' message should now disappear.");
    } else {
      console.log(`\n⚠️ Warning: ${cleanStatus.processingCount} jobs still in processing state`);
      console.log("You may need to investigate these jobs manually.");
    }

  } catch (error) {
    console.error("❌ Error during recovery:", error);
  }
}

// Run the recovery
recoverStuckProcessingJobs()
  .then(() => {
    console.log("\n✅ Recovery script completed");
    process.exit(0);
  })
  .catch((error) => {
    console.error("❌ Recovery script failed:", error);
    process.exit(1);
  });
