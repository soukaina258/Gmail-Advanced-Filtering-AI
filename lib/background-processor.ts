// lib/background-processor.ts
// High-performance database-based background processing system for AI categorization and prioritization

import { prisma } from "@/lib/prisma"
import { categorizeByKeyword, categorizeEmail, prioritizeEmail } from "@/lib/ai-filter"
import { htmlToText } from "html-to-text"

interface EmailProcessingJob {
  id: string;
  emailId: string;
  userEmail: string;
  subject: string;
  sender: string;
  body: string;
  type: string; // matches existing 'type' column
  targetCategory?: string;
  targetTags?: string[];
  priority: number;
  status: string;
  attempts: number; // matches existing 'attempts' column
  maxAttempts: number; // matches existing 'maxAttempts' column
  createdAt: Date;
  processingStartedAt?: Date; // matches existing column name
  completedAt?: Date;
  lastError?: string; // matches existing 'lastError' column
}

export class BackgroundProcessor {
  private maxConcurrent = 10; // Process up to 10 emails concurrently (optimized for memory)
  private processingDelay = 1500; // 1.5 second delay between batches to avoid rate limits
  private maxDuration = 45000; // 45 seconds max processing time (safe for Vercel with buffer)
  private maxBatchesPerInvocation = 20; // Limit batches to preserve memory

  /**
   * Add email to database processing queue
   */
  async addToQueue(emailId: string, userEmail: string, subject: string, sender: string, body: string, priority = 1) {
    try {
      const job = await prisma.processingJob.create({
        data: {
          emailId,
          userEmail,
          subject,
          sender,
          body,
          type: 'normal',
          priority,
          status: 'queued',
          updatedAt: new Date()
        }
      });

      console.log(`📋 QUEUE: Added email ${emailId} to processing queue (priority: ${priority}, job ID: ${job.id})`);
      return job;
    } catch (error) {
      console.error(`❌ QUEUE: Failed to add email ${emailId} to queue:`, error);
      throw error;
    }
  }

  /**
   * Add email to reprocessing queue for a specific category
   */
  async addToReprocessingQueue(
    emailId: string,
    userEmail: string,
    subject: string,
    sender: string,
    body: string,
    targetCategory: string,
    targetTags: string[] = [],
    priority = 10
  ) {
    try {
      const job = await prisma.processingJob.create({
        data: {
          emailId,
          userEmail,
          subject,
          sender,
          body,
          type: 'reprocess',
          targetCategory,
          targetTags,
          priority,
          status: 'queued',
          updatedAt: new Date()
        }
      });

      console.log(`📋 REPROCESS: Added email ${emailId} to reprocessing queue for category "${targetCategory}" (priority: ${priority}, job ID: ${job.id})`);
      return job;
    } catch (error) {
      console.error(`❌ REPROCESS: Failed to add email ${emailId} to reprocessing queue:`, error);
      throw error;
    }
  }

  /**
   * Bulk add multiple emails to reprocessing queue (much faster for large batches)
   */
  async bulkAddToReprocessingQueue(
    emails: Array<{
      emailId: string;
      userEmail: string;
      subject: string;
      sender: string;
      body: string;
    }>,
    targetCategory: string,
    targetTags: string[] = [],
    priority = 10
  ) {
    try {
      const jobs = emails.map(email => ({
        emailId: email.emailId,
        userEmail: email.userEmail,
        subject: email.subject,
        sender: email.sender,
        body: email.body,
        type: 'reprocess',
        targetCategory,
        targetTags,
        priority,
        status: 'queued',
        updatedAt: new Date()
      }));

      const result = await prisma.processingJob.createMany({
        data: jobs,
        skipDuplicates: true // Skip if email already in queue
      });

      console.log(`📋 BULK-REPROCESS: Added ${result.count} emails to reprocessing queue for category "${targetCategory}" (priority: ${priority})`);
      return result;
    } catch (error) {
      console.error(`❌ BULK-REPROCESS: Failed to bulk add emails to reprocessing queue:`, error);
      throw error;
    }
  }

  /**
   * Process a single batch of jobs from the database
   * Uses atomic operations for concurrency safety
   */
  async processBatch(): Promise<number> {
    try {
      // Use a transaction to atomically select and update jobs
      const batch = await prisma.$transaction(async (tx) => {
        // Find queued jobs with highest priority first
        const queuedJobs = await tx.processingJob.findMany({
          where: {
            status: 'queued'
          },
          orderBy: [
            { priority: 'desc' },
            { createdAt: 'asc' }
          ],
          take: this.maxConcurrent
        });

        if (queuedJobs.length === 0) {
          return [];
        }

        // Mark them as processing atomically
        await tx.processingJob.updateMany({
          where: {
            id: {
              in: queuedJobs.map(job => job.id)
            }
          },
          data: {
            status: 'processing',
            processingStartedAt: new Date(),
            updatedAt: new Date()
          }
        });

        return queuedJobs;
      });

      if (batch.length === 0) {
        console.log('📭 BATCH: No queued jobs to process');
        return 0;
      }

      console.log(`🔄 BATCH: Processing ${batch.length} jobs concurrently`);

      // Process all jobs in the batch concurrently
      const results = await Promise.allSettled(
        batch.map(job => this.processEmailJob(job))
      );

      // Update job statuses based on results
      for (let i = 0; i < results.length; i++) {
        const result = results[i];
        const job = batch[i];

        if (result.status === 'fulfilled') {
          await prisma.processingJob.update({
            where: { id: job.id },
            data: {
              status: 'completed',
              completedAt: new Date(),
              updatedAt: new Date()
            }
          });
          console.log(`✅ COMPLETED: Job ${job.id} for email ${job.emailId}`);
        } else {
          const errorMessage = result.reason?.message || 'Unknown error';
          const newAttempts = job.attempts + 1;

          if (newAttempts <= job.maxAttempts) {
            // Retry the job
            await prisma.processingJob.update({
              where: { id: job.id },
              data: {
                status: 'queued',
                attempts: newAttempts,
                lastError: errorMessage,
                processingStartedAt: null,
                updatedAt: new Date()
              }
            });
            console.log(`🔄 RETRY: Job ${job.id} failed, retrying (${newAttempts}/${job.maxAttempts})`);
          } else {
            // Mark as failed
            await prisma.processingJob.update({
              where: { id: job.id },
              data: {
                status: 'failed',
                completedAt: new Date(),
                lastError: errorMessage,
                updatedAt: new Date()
              }
            });
            console.error(`❌ FAILED: Job ${job.id} failed permanently: ${errorMessage}`);
          }
        }
      }

      return batch.length;
    } catch (error) {
      console.error('❌ BATCH: Error processing batch:', error);
      throw error;
    }
  }

  /**
   * Process continuously in batches of 10 until queue is empty
   * This method will keep processing and re-triggering itself
   */
  async processContinuously(): Promise<{ batchesProcessed: number; jobsProcessed: number; timeElapsed: number; remainingJobs: number }> {
    const startTime = Date.now();
    let batchesProcessed = 0;
    let totalJobsProcessed = 0;

    console.log(`🔄 CONTINUOUS: Starting continuous processing in batches of 10`);

    try {
      // Get initial queue size
      const initialStatus = await this.getStatus();
      console.log(`📊 CONTINUOUS: ${initialStatus.queuedCount} jobs in queue`);

      if (initialStatus.queuedCount === 0) {
        return {
          batchesProcessed: 0,
          jobsProcessed: 0,
          timeElapsed: Date.now() - startTime,
          remainingJobs: 0
        };
      }

      // Process one batch of 10 emails
      const jobsInBatch = await this.processBatch();

      if (jobsInBatch > 0) {
        batchesProcessed = 1;
        totalJobsProcessed = jobsInBatch;
        console.log(`✅ CONTINUOUS: Processed batch 1 with ${jobsInBatch} jobs`);
      }

      // Check remaining jobs
      const finalStatus = await this.getStatus();
      const remainingJobs = finalStatus.queuedCount;

      const timeElapsed = Date.now() - startTime;
      console.log(`📊 CONTINUOUS: Completed 1 batch, ${totalJobsProcessed} jobs in ${timeElapsed}ms, ${remainingJobs} remaining`);

      // If there are more jobs, trigger another round via HTTP request
      if (remainingJobs > 0) {
        console.log(`🔄 CONTINUOUS: ${remainingJobs} jobs remaining, will trigger next batch via HTTP`);

        // Trigger next batch via HTTP request (more reliable in serverless)
        // Use setImmediate or Promise to continue processing without HTTP
        setImmediate(async () => {
          try {
            console.log(`🚀 CONTINUOUS: Auto-continuing processing for ${remainingJobs} remaining jobs`);
            await this.processContinuously();
          } catch (error) {
            console.error('❌ CONTINUOUS: Error in auto-continuation:', error);
          }
        });
      }

      return {
        batchesProcessed,
        jobsProcessed: totalJobsProcessed,
        timeElapsed,
        remainingJobs
      };
    } catch (error) {
      const timeElapsed = Date.now() - startTime;
      console.error(`❌ CONTINUOUS: Error after ${timeElapsed}ms:`, error);
      throw error;
    }
  }

  /**
   * Process multiple batches within serverless time limits
   * Maximizes throughput while staying under Vercel's timeout and memory constraints
   */
  async processMultipleBatches(): Promise<{ batchesProcessed: number; jobsProcessed: number; timeElapsed: number }> {
    const startTime = Date.now();
    let batchesProcessed = 0;
    let totalJobsProcessed = 0;

    console.log(`🚀 MULTI-BATCH: Starting processing (max duration: ${this.maxDuration}ms, max batches: ${this.maxBatchesPerInvocation})`);

    try {
      while (
        Date.now() - startTime < this.maxDuration &&
        batchesProcessed < this.maxBatchesPerInvocation
      ) {
        const jobsInBatch = await this.processBatch();

        if (jobsInBatch === 0) {
          console.log('📭 MULTI-BATCH: No more jobs to process');
          break;
        }

        batchesProcessed++;
        totalJobsProcessed += jobsInBatch;

        // Log progress for monitoring
        console.log(`📊 MULTI-BATCH: Batch ${batchesProcessed}/${this.maxBatchesPerInvocation} completed (${jobsInBatch} jobs)`);

        // Check if we have time for another batch
        const timeElapsed = Date.now() - startTime;
        const timeRemaining = this.maxDuration - timeElapsed;

        if (timeRemaining < this.processingDelay + 8000) { // Need at least 8s + delay for next batch
          console.log(`⏰ MULTI-BATCH: Time limit approaching, stopping (${timeElapsed}ms elapsed)`);
          break;
        }

        // Check if we've hit the batch limit
        if (batchesProcessed >= this.maxBatchesPerInvocation) {
          console.log(`🔢 MULTI-BATCH: Batch limit reached (${this.maxBatchesPerInvocation}), stopping to preserve memory`);
          break;
        }

        // Small delay between batches to avoid overwhelming the system and allow garbage collection
        await new Promise(resolve => setTimeout(resolve, this.processingDelay));

        // Force garbage collection hint (if available)
        if (global.gc) {
          global.gc();
        }
      }

      const timeElapsed = Date.now() - startTime;
      console.log(`✅ MULTI-BATCH: Completed ${batchesProcessed} batches, ${totalJobsProcessed} jobs in ${timeElapsed}ms`);

      return {
        batchesProcessed,
        jobsProcessed: totalJobsProcessed,
        timeElapsed
      };
    } catch (error) {
      const timeElapsed = Date.now() - startTime;
      console.error(`❌ MULTI-BATCH: Error after ${timeElapsed}ms:`, error);
      throw error;
    }
  }

  /**
   * Process emails with memory-conscious chunking for very large queues
   * This method is optimized for category creation with hundreds of emails
   */
  async processLargeQueue(): Promise<{ batchesProcessed: number; jobsProcessed: number; timeElapsed: number; remainingJobs: number }> {
    const startTime = Date.now();
    let batchesProcessed = 0;
    let totalJobsProcessed = 0;

    console.log(`🚀 LARGE-QUEUE: Starting memory-optimized processing`);

    try {
      // Get initial queue size
      const initialStatus = await this.getStatus();
      const initialQueueSize = initialStatus.queuedCount;

      console.log(`📊 LARGE-QUEUE: Processing ${initialQueueSize} queued jobs`);

      // Process in smaller chunks with more conservative limits
      const conservativeMaxConcurrent = Math.min(this.maxConcurrent, 8); // Even smaller batches
      const conservativeMaxBatches = Math.min(this.maxBatchesPerInvocation, 15); // Fewer batches
      const conservativeMaxDuration = Math.min(this.maxDuration, 40000); // Shorter time limit

      let consecutiveEmptyBatches = 0;
      const maxEmptyBatches = 3;

      while (
        Date.now() - startTime < conservativeMaxDuration &&
        batchesProcessed < conservativeMaxBatches &&
        consecutiveEmptyBatches < maxEmptyBatches
      ) {
        // Override maxConcurrent temporarily for this batch
        const originalMaxConcurrent = this.maxConcurrent;
        this.maxConcurrent = conservativeMaxConcurrent;

        const jobsInBatch = await this.processBatch();

        // Restore original maxConcurrent
        this.maxConcurrent = originalMaxConcurrent;

        if (jobsInBatch === 0) {
          consecutiveEmptyBatches++;
          console.log(`📭 LARGE-QUEUE: Empty batch ${consecutiveEmptyBatches}/${maxEmptyBatches}`);

          if (consecutiveEmptyBatches >= maxEmptyBatches) {
            console.log('📭 LARGE-QUEUE: No more jobs to process');
            break;
          }

          // Short delay before checking again
          await new Promise(resolve => setTimeout(resolve, 1000));
          continue;
        }

        consecutiveEmptyBatches = 0; // Reset counter on successful batch
        batchesProcessed++;
        totalJobsProcessed += jobsInBatch;

        // More frequent progress logging for large queues
        const progress = Math.round((totalJobsProcessed / initialQueueSize) * 100);
        console.log(`📊 LARGE-QUEUE: Batch ${batchesProcessed} completed (${jobsInBatch} jobs, ${progress}% total progress)`);

        // Longer delay between batches for memory management
        await new Promise(resolve => setTimeout(resolve, this.processingDelay + 500));

        // Force garbage collection more aggressively
        if (global.gc) {
          global.gc();
        }
      }

      // Get final status
      const finalStatus = await this.getStatus();
      const remainingJobs = finalStatus.queuedCount;

      const timeElapsed = Date.now() - startTime;
      console.log(`✅ LARGE-QUEUE: Completed ${batchesProcessed} batches, ${totalJobsProcessed} jobs in ${timeElapsed}ms`);
      console.log(`📊 LARGE-QUEUE: ${remainingJobs} jobs remaining in queue`);

      return {
        batchesProcessed,
        jobsProcessed: totalJobsProcessed,
        timeElapsed,
        remainingJobs
      };
    } catch (error) {
      const timeElapsed = Date.now() - startTime;
      console.error(`❌ LARGE-QUEUE: Error after ${timeElapsed}ms:`, error);
      throw error;
    }
  }

  /**
   * Process a single email job
   */
  private async processEmailJob(job: EmailProcessingJob): Promise<void> {
    try {
      const jobType = job.type || 'normal';
      console.log(`🔄 PROCESSING: ${job.emailId} (${job.subject}) - Type: ${jobType}`);

      // For reprocessing jobs, we skip the normal checks
      if (jobType === 'normal') {
        // Check if email is already processed (has a categoryId) or recently updated
        const existingEmail = await prisma.email.findUnique({
          where: { id: job.emailId },
          select: { categoryId: true, priority: true, updatedAt: true }
        });

        if (existingEmail?.categoryId) {
          console.log(`⏭️ SKIPPING: Email ${job.emailId} already processed (category: ${existingEmail.categoryId})`);
          return; // Skip processing if already has a category
        }

        // Also skip if email was updated very recently (within last 30 seconds) - likely by fast processing
        if (existingEmail?.updatedAt) {
          const timeSinceUpdate = Date.now() - existingEmail.updatedAt.getTime();
          if (timeSinceUpdate < 30000) { // 30 seconds
            console.log(`⏭️ SKIPPING: Email ${job.emailId} was updated ${timeSinceUpdate}ms ago (likely by fast processing)`);
            return;
          }
        }
      }

      // Clean the body
      const cleanedBody = this.cleanHtmlFromBody(job.body);
      const combinedText = `${job.sender} ${job.subject} ${cleanedBody}`;

      // Step 1: Categorization
      let categoryId: string | null = null;

      try {
        let categoryName = "Autre";

        if (jobType === 'reprocess' && job.targetCategory && job.targetTags) {
          // For reprocessing: test if email matches the specific new category
          console.log(`🔄 REPROCESS: Testing email ${job.emailId} against category "${job.targetCategory}"`);

          // First check if any of the target category's keywords match
          const lowerContent = combinedText.toLowerCase();
          const matchesKeyword = job.targetTags.some(tag =>
            lowerContent.includes(tag.toLowerCase())
          );

          if (matchesKeyword) {
            categoryName = job.targetCategory;
            console.log(`✅ REPROCESS: Email ${job.emailId} matches keyword for category "${job.targetCategory}"`);
          } else {
            // Use Gemini directly for AI categorization
            console.log(`🔮 REPROCESS: Using Gemini for email ${job.emailId} against "${job.targetCategory}"`);

            try {
              // Get all categories for the user
              const categories = await prisma.category.findMany({
                where: { userEmail: job.userEmail },
                select: { name: true, description: true }
              });

              console.log(`🔍 REPROCESS: Found ${categories.length} categories for user ${job.userEmail}`);
              console.log(`📋 REPROCESS: Available categories:`, categories.map(c => `${c.name}${c.description ? ` (${c.description})` : ''}`));

              if (categories.length > 0) {
                console.log(`🔮 REPROCESS: Importing Gemini client for email ${job.emailId}`);
                const { geminiClient } = await import("@/lib/gemini-client");

                const geminiRequest = {
                  id: `reprocess_${job.emailId}`,
                  type: 'email_categorization' as const,
                  payload: {
                    email: {
                      id: job.emailId,
                      subject: job.subject,
                      sender: job.sender,
                      body: cleanedBody
                    },
                    userEmail: job.userEmail,
                    categories
                  }
                };

                console.log(`🚀 REPROCESS: Sending request to Gemini for email ${job.emailId}`);
                console.log(`📧 REPROCESS: Email content - Subject: "${job.subject}", Sender: "${job.sender}", Body preview: "${cleanedBody.substring(0, 100)}..."`);
                console.log(`🎯 REPROCESS: Target category: "${job.targetCategory}"`);

                const result = await geminiClient.sendSingleRequest(geminiRequest);
                console.log(`📥 REPROCESS: Gemini response for email ${job.emailId}:`, result);

                if (!result.error && result.result) {
                  console.log(`🔍 REPROCESS: Comparing Gemini result "${result.result}" with target "${job.targetCategory}"`);

                  // Only use the AI result if it matches our target category (case-insensitive)
                  if (result.result.toLowerCase() === job.targetCategory.toLowerCase()) {
                    categoryName = job.targetCategory;
                    console.log(`✅ REPROCESS: Email ${job.emailId} Gemini-matched to category "${job.targetCategory}"`);
                  } else {
                    // Also check if Gemini returned any other valid category
                    console.log(`❌ REPROCESS: Email ${job.emailId} Gemini result "${result.result}" does not match target "${job.targetCategory}"`);
                    console.log(`🔄 REPROCESS: Will use Gemini's result "${result.result}" instead of forcing "Autre"`);
                    categoryName = result.result;
                  }
                } else {
                  console.error(`❌ REPROCESS: Gemini error for email ${job.emailId}:`, result.error);
                }
              } else {
                console.log(`⚠️ REPROCESS: No categories found for user ${job.userEmail}`);
              }
            } catch (error) {
              console.error(`❌ REPROCESS: Error in Gemini categorization for email ${job.emailId}:`, error);
            }
          }
        } else {
          // Normal processing: Use Gemini directly for categorization
          console.log(`🔮 NORMAL: Using Gemini for email ${job.emailId} categorization`);

          try {
            // Get all categories for the user
            const categories = await prisma.category.findMany({
              where: { userEmail: job.userEmail },
              select: { name: true, description: true }
            });

            console.log(`🔍 NORMAL: Found ${categories.length} categories for user ${job.userEmail}`);
            console.log(`📋 NORMAL: Available categories:`, categories.map(c => `${c.name}${c.description ? ` (${c.description})` : ''}`));

            if (categories.length > 0) {
              console.log(`🔮 NORMAL: Importing Gemini client for email ${job.emailId}`);
              const { geminiClient } = await import("@/lib/gemini-client");

              const geminiRequest = {
                id: `normal_${job.emailId}`,
                type: 'email_categorization' as const,
                payload: {
                  email: {
                    id: job.emailId,
                    subject: job.subject,
                    sender: job.sender,
                    body: cleanedBody
                  },
                  userEmail: job.userEmail,
                  categories
                }
              };

              console.log(`🚀 NORMAL: Sending request to Gemini for email ${job.emailId}`);
              console.log(`📧 NORMAL: Email content - Subject: "${job.subject}", Sender: "${job.sender}", Body preview: "${cleanedBody.substring(0, 100)}..."`);

              const result = await geminiClient.sendSingleRequest(geminiRequest);
              console.log(`📥 NORMAL: Gemini response for email ${job.emailId}:`, result);

              if (!result.error && result.result) {
                categoryName = result.result;
                console.log(`✅ NORMAL: Email ${job.emailId} Gemini categorized as: ${categoryName}`);
              } else {
                console.error(`❌ NORMAL: Gemini error for email ${job.emailId}:`, result.error);
                categoryName = "Autre";
              }
            } else {
              console.log(`⚠️ NORMAL: No categories found for user ${job.userEmail}, using "Autre"`);
              categoryName = "Autre";
            }
          } catch (error) {
            console.error(`❌ NORMAL: Error in Gemini categorization for email ${job.emailId}:`, error);
            categoryName = "Autre";
          }
        }

        // Find category ID (case-insensitive search)
        console.log(`🔍 DB: Looking for category "${categoryName}" for user ${job.userEmail}`);
        const category = await prisma.category.findFirst({
          where: {
            name: { equals: categoryName, mode: "insensitive" },
            userEmail: job.userEmail
          },
          select: { id: true }
        });

        if (category) {
          categoryId = category.id;
          console.log(`✅ DB: Found category "${categoryName}" with ID: ${categoryId}`);
        } else {
          console.log(`❌ DB: Category "${categoryName}" not found, falling back to "Autre"`);
          // Fallback to "Autre"
          const autreCategory = await prisma.category.findFirst({
            where: { name: "Autre", userEmail: job.userEmail },
            select: { id: true }
          });
          categoryId = autreCategory?.id || null;
          console.log(`🔄 DB: Fallback "Autre" category ID: ${categoryId}`);
        }
      } catch (error) {
        console.error(`Error categorizing email ${job.id}:`, error);
      }

      // Step 2: Prioritization
      let priority = "normal";
      try {
        const priorityResult = await prioritizeEmail({
          subject: job.subject,
          sender: job.sender,
        }).catch(() => "normal");

        // Map the priority to a valid value
        if (priorityResult === "high" || priorityResult === "urgent") {
          priority = "urgent";
        } else if (priorityResult === "low") {
          priority = "low";
        } else if (priorityResult === "important") {
          priority = "important";
        } else {
          priority = "normal";
        }
      } catch (error) {
        console.error(`Error prioritizing email ${job.id}:`, error);
      }

      // Step 3: Update database
      await prisma.email.update({
        where: { id: job.emailId },
        data: {
          categoryId,
          priority,
          // Mark as processed
          updatedAt: new Date()
        }
      });

      console.log(`✅ PROCESSED: ${job.emailId} -> category: ${categoryId}, priority: ${priority}`);

      // Dispatch real-time event for this specific email completion
      this.dispatchEmailProcessedEvent(job.emailId, categoryId, priority, jobType);

    } catch (error) {
      console.error(`Error processing email job ${job.emailId}:`, error);
      throw error; // Re-throw to be handled by the batch processor
    }
  }

  /**
   * Dispatch event for individual email processing completion
   */
  private dispatchEmailProcessedEvent(emailId: string, categoryId: string | null, priority: string, jobType: string = 'normal') {
    // Only dispatch on client side
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('email-processed', {
        detail: {
          emailId,
          categoryId,
          priority,
          jobType,
          timestamp: new Date().toISOString()
        }
      }));
      console.log(`📡 EVENT: Dispatched email-processed event for ${emailId} (type: ${jobType})`);
    }
  }

  /**
   * Clean HTML from email body
   */
  private cleanHtmlFromBody(body: string): string {
    return htmlToText(body, {
      wordwrap: false,
      tables: true,
      ignoreHref: true,
      ignoreImage: true,
    })
      .replace(/\s+/g, " ")
      .trim();
  }

  /**
   * Get queue status from database
   */
  async getStatus() {
    try {
      // First, automatically recover any stuck jobs (processing > 5 minutes)
      // This prevents the UI from showing persistent "Processing..." messages
      await this.recoverStuckJobs(5);

      const [queuedCount, processingCount, completedCount, failedCount] = await Promise.all([
        prisma.processingJob.count({ where: { status: 'queued' } }),
        prisma.processingJob.count({ where: { status: 'processing' } }),
        prisma.processingJob.count({ where: { status: 'completed' } }),
        prisma.processingJob.count({ where: { status: 'failed' } })
      ]);

      const nextJobs = await prisma.processingJob.findMany({
        where: { status: 'queued' },
        orderBy: [
          { priority: 'desc' },
          { createdAt: 'asc' }
        ],
        take: 5,
        select: {
          id: true,
          emailId: true,
          subject: true,
          priority: true,
          type: true,
          createdAt: true
        }
      });

      return {
        queueSize: queuedCount,
        isProcessing: processingCount > 0,
        queuedCount,
        processingCount,
        completedCount,
        failedCount,
        nextJobs: nextJobs.map(job => ({
          id: job.id,
          emailId: job.emailId,
          subject: job.subject,
          priority: job.priority,
          type: job.type,
          createdAt: job.createdAt
        }))
      };
    } catch (error) {
      console.error('❌ STATUS: Error getting queue status:', error);
      return {
        queueSize: 0,
        isProcessing: false,
        queuedCount: 0,
        processingCount: 0,
        completedCount: 0,
        failedCount: 0,
        nextJobs: []
      };
    }
  }

  /**
   * Check if an email is currently being processed
   */
  async isEmailBeingProcessed(emailId: string): Promise<boolean> {
    try {
      const job = await prisma.processingJob.findFirst({
        where: {
          emailId,
          status: { in: ['queued', 'processing'] }
        }
      });
      return !!job;
    } catch (error) {
      console.error(`❌ CHECK: Error checking if email ${emailId} is being processed:`, error);
      return false;
    }
  }

  /**
   * Remove a specific email from the processing queue
   */
  async removeFromQueue(emailId: string) {
    try {
      const deletedJobs = await prisma.processingJob.deleteMany({
        where: {
          emailId,
          status: { in: ['queued', 'processing'] }
        }
      });

      if (deletedJobs.count > 0) {
        console.log(`🗑️ QUEUE: Removed ${deletedJobs.count} jobs for email ${emailId} from processing queue`);
      }

      return deletedJobs.count > 0;
    } catch (error) {
      console.error(`❌ REMOVE: Error removing email ${emailId} from queue:`, error);
      return false;
    }
  }

  /**
   * Clear completed and failed jobs (for maintenance)
   */
  async clearCompletedJobs(olderThanDays = 7) {
    try {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - olderThanDays);

      const deletedJobs = await prisma.processingJob.deleteMany({
        where: {
          status: { in: ['completed', 'failed'] },
          completedAt: {
            lt: cutoffDate
          }
        }
      });

      console.log(`🗑️ CLEANUP: Removed ${deletedJobs.count} old completed/failed jobs`);
      return deletedJobs.count;
    } catch (error) {
      console.error('❌ CLEANUP: Error clearing completed jobs:', error);
      return 0;
    }
  }

  /**
   * Recover stuck processing jobs that have been in 'processing' state too long
   * This handles cases where serverless functions timeout or crash during processing
   */
  async recoverStuckJobs(timeoutMinutes = 5) {
    try {
      const timeoutDate = new Date();
      timeoutDate.setMinutes(timeoutDate.getMinutes() - timeoutMinutes);

      // Find jobs that have been processing for too long
      const stuckJobs = await prisma.processingJob.findMany({
        where: {
          status: 'processing',
          processingStartedAt: {
            lt: timeoutDate
          }
        }
      });

      if (stuckJobs.length === 0) {
        // Only log when jobs are actually recovered to reduce noise
        return 0;
      }

      console.log(`🔧 RECOVERY: Found ${stuckJobs.length} stuck jobs (processing > ${timeoutMinutes} minutes)`);

      // Reset stuck jobs back to queued status for retry
      const updatedJobs = await prisma.processingJob.updateMany({
        where: {
          id: {
            in: stuckJobs.map(job => job.id)
          }
        },
        data: {
          status: 'queued',
          processingStartedAt: null,
          attempts: {
            increment: 1
          },
          lastError: `Recovered from stuck processing state after ${timeoutMinutes} minutes`,
          updatedAt: new Date()
        }
      });

      console.log(`🔧 RECOVERY: Reset ${updatedJobs.count} stuck jobs back to queued status`);

      // Check if any jobs have exceeded max attempts and mark them as failed
      const failedJobs = await prisma.processingJob.updateMany({
        where: {
          id: {
            in: stuckJobs.filter(job => job.attempts >= job.maxAttempts).map(job => job.id)
          }
        },
        data: {
          status: 'failed',
          completedAt: new Date(),
          lastError: `Failed after ${timeoutMinutes} minutes timeout and max retry attempts`,
          updatedAt: new Date()
        }
      });

      if (failedJobs.count > 0) {
        console.log(`❌ RECOVERY: Marked ${failedJobs.count} jobs as failed (exceeded max attempts)`);
      }

      return updatedJobs.count;
    } catch (error) {
      console.error('❌ RECOVERY: Error recovering stuck jobs:', error);
      return 0;
    }
  }
}

// Helper function to add emails to background processing
export async function queueEmailForProcessing(
  emailId: string,
  userEmail: string,
  subject: string,
  sender: string,
  body: string,
  priority = 1
) {
  const processor = new BackgroundProcessor();
  return await processor.addToQueue(emailId, userEmail, subject, sender, body, priority);
}

// Helper function to get processing status
export async function getProcessingStatus() {
  const processor = new BackgroundProcessor();
  return await processor.getStatus();
}

// Helper function to remove email from processing queue
export async function removeEmailFromProcessingQueue(emailId: string) {
  const processor = new BackgroundProcessor();
  return await processor.removeFromQueue(emailId);
}

// Helper function to add emails to reprocessing queue
export async function queueEmailForReprocessing(
  emailId: string,
  userEmail: string,
  subject: string,
  sender: string,
  body: string,
  targetCategory: string,
  targetTags: string[] = [],
  priority = 10
) {
  const processor = new BackgroundProcessor();
  return await processor.addToReprocessingQueue(emailId, userEmail, subject, sender, body, targetCategory, targetTags, priority);
}

// Helper function to check if email is being processed
export async function isEmailBeingProcessed(emailId: string) {
  const processor = new BackgroundProcessor();
  return await processor.isEmailBeingProcessed(emailId);
}

// Helper function to process multiple batches (for API routes)
export async function processMultipleBatches() {
  const processor = new BackgroundProcessor();
  return await processor.processMultipleBatches();
}

// Helper function to process a single batch (for testing/manual triggers)
export async function processSingleBatch() {
  const processor = new BackgroundProcessor();
  return await processor.processBatch();
}

// Helper function to process large queues with memory optimization
export async function processLargeQueue() {
  const processor = new BackgroundProcessor();
  return await processor.processLargeQueue();
}

// Helper function to process continuously in batches of 10
export async function processContinuously() {
  const processor = new BackgroundProcessor();
  return await processor.processContinuously();
}

// Helper function to bulk add emails to reprocessing queue
export async function bulkQueueEmailsForReprocessing(
  emails: Array<{
    emailId: string;
    userEmail: string;
    subject: string;
    sender: string;
    body: string;
  }>,
  targetCategory: string,
  targetTags: string[] = [],
  priority = 10
) {
  const processor = new BackgroundProcessor();
  return await processor.bulkAddToReprocessingQueue(emails, targetCategory, targetTags, priority);
}

// Helper function to recover stuck processing jobs
export async function recoverStuckJobs(timeoutMinutes = 5) {
  const processor = new BackgroundProcessor();
  return await processor.recoverStuckJobs(timeoutMinutes);
}

// Helper function to clear completed jobs
export async function clearCompletedJobs(olderThanDays = 7) {
  const processor = new BackgroundProcessor();
  return await processor.clearCompletedJobs(olderThanDays);
}


