// scripts/clear-processing-jobs.ts
// Script to clear all processing jobs from the database

import { prisma } from "../lib/prisma"

async function clearProcessingJobs() {
  console.log("🗑️ Clearing all processing jobs from database...\n");

  try {
    // Get current count
    const currentCount = await prisma.processingJob.count();
    console.log(`📊 Current processing jobs in database: ${currentCount}`);

    if (currentCount === 0) {
      console.log("✅ No processing jobs to clear");
      return;
    }

    // Delete all processing jobs
    const deleteResult = await prisma.processingJob.deleteMany({});
    
    console.log(`✅ Deleted ${deleteResult.count} processing jobs`);
    
    // Verify deletion
    const finalCount = await prisma.processingJob.count();
    console.log(`📊 Final processing jobs count: ${finalCount}`);
    
    if (finalCount === 0) {
      console.log("🎉 All processing jobs cleared successfully!");
    } else {
      console.log(`⚠️ Warning: ${finalCount} jobs still remain`);
    }

  } catch (error) {
    console.error("❌ Error clearing processing jobs:", error);
  } finally {
    await prisma.$disconnect();
  }
}

// Run the script
clearProcessingJobs().catch(console.error);
