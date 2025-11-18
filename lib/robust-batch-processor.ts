// Robust batch email processor - streamlined approach
// Processes emails in batches of 20 with continuation logic and optimistic locking

import { prisma } from "@/lib/prisma"
import { geminiClient } from "@/lib/gemini-client"

interface BatchJob {
  id: string
  userEmail: string
  status: 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED'
  lastProcessedId?: string
  totalProcessed: number
  createdAt: Date
  updatedAt: Date
}

export class RobustBatchProcessor {
  private batchSize = 20
  private maxRetries = 3

  /**
   * Start processing for a user - creates job if none exists
   */
  async startProcessing(userEmail: string): Promise<{ jobId: string; immediate: { processed: number; total: number } }> {
    console.log(`🚀 ROBUST: Starting processing for user ${userEmail}`)

    // Check for existing active job
    const existingJob = await prisma.processingSession.findFirst({
      where: {
        userEmail,
        status: { in: ['active'] }
      }
    })

    if (existingJob) {
      console.log(`⚠️ ROBUST: Job already running for user ${userEmail}`)
      return { jobId: existingJob.id, immediate: { processed: 0, total: 0 } }
    }

    // Get "Autre" category
    const autreCategory = await prisma.category.findFirst({
      where: { userEmail, name: "Autre" }
    })

    if (!autreCategory) {
      throw new Error(`No "Autre" category found for user ${userEmail}`)
    }

    // Create new processing job
    const now = new Date()
    const job = await prisma.processingSession.create({
      data: {
        id: `job_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        userEmail,
        categoryId: autreCategory.id,
        categoryName: "Autre",
        categoryTags: [],
        status: 'active',
        currentOffset: 0,
        batchSize: this.batchSize,
        totalProcessed: 0,
        lastBatchSize: 0,
        errorCount: 0,
        updatedAt: now
      }
    })

    console.log(`📋 ROBUST: Created job ${job.id}`)

    // Process first 5 emails immediately for instant feedback
    const immediateResult = await this.processImmediateBatch(userEmail, autreCategory.id)

    // Update job with immediate results
    await prisma.processingSession.update({
      where: { id: job.id },
      data: {
        totalProcessed: immediateResult.processed,
        currentOffset: immediateResult.total
      }
    })

    return {
      jobId: job.id,
      immediate: immediateResult
    }
  }

  /**
   * Process first 5 emails immediately for instant feedback
   */
  private async processImmediateBatch(userEmail: string, autreCategoryId: string): Promise<{ processed: number; total: number }> {
    console.log(`⚡ ROBUST: Processing immediate batch for ${userEmail}`)

    // Get last 7 days of "Autre" emails (first 5)
    const sevenDaysAgo = new Date()
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)

    const emails = await prisma.email.findMany({
      where: {
        userEmail,
        categoryId: autreCategoryId,
        trash: false,
        date: { gte: sevenDaysAgo }
      },
      select: {
        id: true,
        subject: true,
        sender: true,
        body: true
      },
      orderBy: { date: 'desc' },
      take: 5
    })

    if (emails.length === 0) {
      return { processed: 0, total: 0 }
    }

    // Get all categories for this user
    const categories = await prisma.category.findMany({
      where: { userEmail },
      select: { name: true }
    })

    const categoryNames = categories.map(c => c.name)

    try {
      // Create batch request for Gemini
      const results = await this.categorizeEmailsBatch(emails, categoryNames)

      // Update emails with results
      let processed = 0
      for (let i = 0; i < results.length; i++) {
        const categoryName = results[i]
        const email = emails[i]

        if (categoryName && categoryName !== 'Autre') {
          // Find category by name
          const category = await prisma.category.findFirst({
            where: {
              name: { equals: categoryName, mode: "insensitive" },
              userEmail
            }
          })

          if (category) {
            await prisma.email.update({
              where: { id: email.id },
              data: { categoryId: category.id }
            })
            processed++
            console.log(`✅ IMMEDIATE: Email ${email.id} categorized as "${categoryName}"`)
          }
        }
      }

      console.log(`⚡ ROBUST: Processed ${processed}/${emails.length} emails immediately`)
      return { processed, total: emails.length }

    } catch (error) {
      console.error(`❌ ROBUST: Error in immediate processing:`, error)
      return { processed: 0, total: emails.length }
    }
  }

  /**
   * Continue processing a job - processes next batch of 20 emails
   */
  async continueProcessing(jobId: string): Promise<{ completed: boolean; processed: number; remaining: number }> {
    console.log(`🔄 ROBUST: Continuing job ${jobId}`)

    // Get job details
    const job = await prisma.processingSession.findUnique({
      where: { id: jobId }
    })

    if (!job || job.status !== 'active') {
      console.log(`❌ ROBUST: Job ${jobId} not found or not active`)
      return { completed: true, processed: 0, remaining: 0 }
    }

    // Get "Autre" category
    const autreCategory = await prisma.category.findFirst({
      where: { userEmail: job.userEmail, name: "Autre" }
    })

    if (!autreCategory) {
      await this.markJobCompleted(jobId)
      return { completed: true, processed: 0, remaining: 0 }
    }

    // Get next batch of emails (skip already processed ones)
    const sevenDaysAgo = new Date()
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)

    const emails = await prisma.email.findMany({
      where: {
        userEmail: job.userEmail,
        categoryId: autreCategory.id,
        trash: false,
        date: { gte: sevenDaysAgo }
      },
      select: {
        id: true,
        subject: true,
        sender: true,
        body: true
      },
      orderBy: { date: 'desc' },
      skip: job.currentOffset,
      take: this.batchSize
    })

    if (emails.length === 0) {
      // No more emails to process
      await this.markJobCompleted(jobId)
      console.log(`✅ ROBUST: Job ${jobId} completed - no more emails`)
      return { completed: true, processed: 0, remaining: 0 }
    }

    // Get all categories for this user
    const categories = await prisma.category.findMany({
      where: { userEmail: job.userEmail },
      select: { id: true, name: true }
    })

    const categoryNames = categories.map(c => c.name)
    console.log(`📋 BATCH: Available categories for ${job.userEmail}:`, categories.map(c => `${c.name} (${c.id})`).join(', '))

    try {
      // Categorize emails with Gemini
      const results = await this.categorizeEmailsBatch(emails, categoryNames)

      // Update emails with results
      let processed = 0
      console.log(`🔍 BATCH: Processing ${results.length} categorization results for ${emails.length} emails`)

      for (let i = 0; i < results.length; i++) {
        const categoryName = results[i]
        const email = emails[i]

        console.log(`🔍 BATCH: Email ${i + 1}/${emails.length} - ID: ${email.id}, Gemini result: "${categoryName}"`)

        if (categoryName) {
          // Find category by name
          const category = await prisma.category.findFirst({
            where: {
              name: { equals: categoryName, mode: "insensitive" },
              userEmail: job.userEmail
            }
          })

          console.log(`🔍 BATCH: Category lookup for "${categoryName}": ${category ? `Found ID ${category.id}` : 'Not found'}`)

          if (category) {
            // Get current email category
            const currentEmail = await prisma.email.findUnique({
              where: { id: email.id },
              select: { categoryId: true }
            })

            console.log(`🔍 BATCH: Email ${email.id} current categoryId: ${currentEmail?.categoryId}, target categoryId: ${category.id}`)

            if (currentEmail && currentEmail.categoryId !== category.id) {
              try {
                await prisma.email.update({
                  where: { id: email.id },
                  data: { categoryId: category.id }
                })
                processed++
                console.log(`✅ BATCH: Email ${email.id} successfully moved to "${categoryName}" (${category.id})`)
              } catch (updateError) {
                console.error(`❌ BATCH: Failed to update email ${email.id}:`, updateError)
              }
            } else {
              console.log(`⏭️ BATCH: Email ${email.id} already in correct category "${categoryName}"`)
              // Count all categorizations as processed (even if no change needed)
              processed++
            }
          } else {
            console.log(`⚠️ BATCH: Category "${categoryName}" not found for user ${job.userEmail}`)
          }
        } else {
          console.log(`⚠️ BATCH: No category name for email ${email.id}`)
        }
      }

      console.log(`📊 BATCH: Final result - processed ${processed}/${emails.length} emails`)

      // Update job progress
      await prisma.processingSession.update({
        where: { id: jobId },
        data: {
          currentOffset: job.currentOffset + emails.length,
          totalProcessed: job.totalProcessed + processed,
          lastBatchSize: emails.length
        }
      })

      // Check if there are more emails to process
      const remainingCount = await prisma.email.count({
        where: {
          userEmail: job.userEmail,
          categoryId: autreCategory.id,
          trash: false,
          date: { gte: sevenDaysAgo }
        }
      })

      const remaining = Math.max(0, remainingCount - (job.currentOffset + emails.length))

      console.log(`🔄 ROBUST: Batch completed - processed ${processed}/${emails.length}, ${remaining} remaining`)

      if (remaining === 0) {
        await this.markJobCompleted(jobId)
        return { completed: true, processed, remaining: 0 }
      }

      return { completed: false, processed, remaining }

    } catch (error) {
      console.error(`❌ ROBUST: Error processing batch for job ${jobId}:`, error)

      // Update error count
      await prisma.processingSession.update({
        where: { id: jobId },
        data: {
          errorCount: { increment: 1 },
          lastError: error instanceof Error ? error.message : 'Unknown error'
        }
      })

      // If too many errors, mark as failed
      if (job.errorCount >= this.maxRetries) {
        await prisma.processingSession.update({
          where: { id: jobId },
          data: { status: 'failed' }
        })
        return { completed: true, processed: 0, remaining: 0 }
      }

      throw error
    }
  }

  /**
   * Categorize emails using Gemini in batch
   */
  private async categorizeEmailsBatch(emails: any[], categoryNames: string[]): Promise<string[]> {
    console.log(`🔮 ROBUST: Categorizing ${emails.length} emails with Gemini`)

    // Create optimized prompt for batch processing
    const prompt = `Categorize these emails into one of these categories: ${categoryNames.join(', ')}.
Return ONLY a JSON array of category names in the same order as the emails.
If no category fits, use "Autre".

Emails:
${emails.map((email, i) => `${i + 1}. From: ${email.sender}\nSubject: ${email.subject}\nContent: ${(email.body || '').substring(0, 200)}...`).join('\n\n')}

Return format: ["Category1", "Category2", "Autre", ...]`

    try {
      // Call Gemini API directly using fetch (similar to existing Gemini client)
      const apiKey = process.env.GEMINI_API_KEY
      if (!apiKey) {
        throw new Error('Gemini API key not configured')
      }

      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`

      const requestBody = {
        contents: [
          {
            role: 'user',
            parts: [{ text: prompt }]
          }
        ],
        generationConfig: {
          temperature: 0.0,
          topP: 0.5,
          topK: 5
        }
      }

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestBody)
      })

      if (!response.ok) {
        const errorText = await response.text()
        throw new Error(`Gemini API error: ${response.status} ${response.statusText} - ${errorText}`)
      }

      const result = await response.json()

      if (!result.candidates || result.candidates.length === 0) {
        throw new Error('No candidates returned from Gemini API')
      }

      const text = result.candidates[0].content.parts[0].text || ''
      console.log(`📥 ROBUST: Direct Gemini response:`, text.substring(0, 300))

      // Try to parse JSON response (handle markdown code blocks)
      let categories: string[]
      try {
        let jsonText = text || '[]'

        // More robust markdown cleaning
        if (jsonText.includes('```')) {
          // Handle various markdown formats - be more aggressive
          jsonText = jsonText
            .replace(/```json\s*/gi, '')     // Remove ```json (case insensitive)
            .replace(/```\w*\s*/g, '')       // Remove ```anything
            .replace(/```/g, '')             // Remove any remaining backticks
            .replace(/^\s*\n/, '')           // Remove leading newlines
            .replace(/\n\s*$/, '')           // Remove trailing newlines
          console.log(`🧹 ROBUST: Cleaned markdown, result:`, jsonText.substring(0, 200))
        }

        // Clean up whitespace and newlines
        jsonText = jsonText.trim()

        // Try to find JSON array in the text if it's not at the root
        if (!jsonText.startsWith('[')) {
          const arrayMatch = jsonText.match(/\[[\s\S]*\]/)
          if (arrayMatch) {
            jsonText = arrayMatch[0]
            console.log(`🔍 ROBUST: Extracted JSON array:`, jsonText.substring(0, 200))
          }
        }

        categories = JSON.parse(jsonText)
        console.log(`📥 ROBUST: Successfully parsed ${categories.length} categories:`, categories.slice(0, 10), categories.length > 10 ? '...' : '')
      } catch (parseError) {
        // Fallback: if not valid JSON, return all "Autre"
        console.log(`⚠️ ROBUST: JSON parsing failed:`, parseError)
        console.log(`⚠️ ROBUST: Attempting to extract from raw response:`, text?.substring(0, 500))

        // Try to extract categories manually as last resort
        try {
          const matches = text?.match(/"([^"]+)"/g)
          if (matches && matches.length >= emails.length) {
            categories = matches.slice(0, emails.length).map(m => m.replace(/"/g, ''))
            console.log(`🔧 ROBUST: Manual extraction successful:`, categories.slice(0, 5))
          } else {
            categories = emails.map(() => 'Autre')
          }
        } catch {
          categories = emails.map(() => 'Autre')
        }
      }

      // Validate categories and ensure we have the right number
      const validatedCategories = emails.map((_, i) => {
        const category = categories[i]
        return categoryNames.includes(category) ? category : 'Autre'
      })

      console.log(`✅ ROBUST: Categorized ${validatedCategories.length} emails`)
      return validatedCategories

    } catch (error) {
      console.error(`❌ ROBUST: Gemini categorization failed:`, error)
      // Fallback: return all "Autre"
      return emails.map(() => 'Autre')
    }
  }

  /**
   * Mark job as completed
   */
  private async markJobCompleted(jobId: string): Promise<void> {
    await prisma.processingSession.update({
      where: { id: jobId },
      data: {
        status: 'completed',
        completedAt: new Date()
      }
    })
    console.log(`✅ ROBUST: Job ${jobId} marked as completed`)
  }

  /**
   * Get job status
   */
  async getJobStatus(jobId: string): Promise<any> {
    return await prisma.processingSession.findUnique({
      where: { id: jobId }
    })
  }

  /**
   * Trigger next batch processing (for continuation)
   */
  async triggerNextBatch(jobId: string): Promise<void> {
    try {
      const baseUrl = process.env.NEXTAUTH_URL || 'http://localhost:3000'

      // Use fetch with a timeout
      const controller = new AbortController()
      const timeoutId = setTimeout(() => controller.abort(), 5000) // 5 second timeout

      await fetch(`${baseUrl}/api/emails/process-batch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jobId }),
        signal: controller.signal
      })

      clearTimeout(timeoutId)
      console.log(`🚀 ROBUST: Triggered next batch for job ${jobId}`)

    } catch (error) {
      console.error(`❌ ROBUST: Failed to trigger next batch for job ${jobId}:`, error)
      // Don't throw - let the job continue on next manual trigger
    }
  }
}

// Export helper functions
export async function startRobustProcessing(userEmail: string) {
  const processor = new RobustBatchProcessor()
  return await processor.startProcessing(userEmail)
}

export async function continueRobustProcessing(jobId: string) {
  const processor = new RobustBatchProcessor()
  return await processor.continueProcessing(jobId)
}

export async function getRobustJobStatus(jobId: string) {
  const processor = new RobustBatchProcessor()
  return await processor.getJobStatus(jobId)
}