import { prisma } from "@/lib/prisma"
import { qwenClient, type UnifiedAIRequest, type UnifiedAIResponse } from "@/lib/qwen-client"
import { aiOrchestrator } from "@/lib/ai-orchestrator"
// Removed circular dependency - AI request processor is the core system

type AIRequestType =
  | 'email_categorization'
  | 'auto_response_generation'
  | 'reply_suggestion'
  | 'compose_suggestion'

interface BaseAIRequest {
  id: string
  clientId: string
  type: string
  payload: any
  createdAt: Date
  updatedAt: Date
  status: string
  result?: any
  error?: string | null
  processedAt?: Date | null
}

// Processing state
let isProcessing = false
let batchSize = parseInt(process.env.AI_BATCH_SIZE || '15') // Process up to 15 requests at a time
let processingDelay = parseInt(process.env.AI_PROCESSING_INTERVAL || '1000') // 1 second delay between batches
let maxAttempts = parseInt(process.env.AI_MAX_RETRIES || '3') // Maximum retry attempts

// Configuration function to update processing parameters
export function configureAIProcessor(config: {
  batchSize?: number
  processingDelay?: number
  maxAttempts?: number
}) {
  if (config.batchSize !== undefined) {
    batchSize = config.batchSize
    console.log(`🔧 AI Processor batch size updated to: ${batchSize}`)
  }
  if (config.processingDelay !== undefined) {
    processingDelay = config.processingDelay
    console.log(`🔧 AI Processor processing delay updated to: ${processingDelay}ms`)
  }
  if (config.maxAttempts !== undefined) {
    maxAttempts = config.maxAttempts
    console.log(`🔧 AI Processor max attempts updated to: ${maxAttempts}`)
  }
}

// Get current configuration
export function getAIProcessorConfig() {
  return {
    batchSize,
    processingDelay,
    maxAttempts,
    isProcessing
  }
}

// Add a request to the database queue
export async function queueAIRequest<T>(type: AIRequestType, payload: any, clientId?: string): Promise<string> {
  try {
    // Create request in database
    const request = await prisma.aIRequest.create({
      data: {
        clientId: clientId || `client_${Date.now()}`,
        type,
        payload,
        status: 'queued'
      }
    })

    console.log(`✅ AI request queued: ${type} (${request.id})`)

    // Process compose and reply suggestions immediately (independent of batches)
    if (type === 'compose_suggestion' || type === 'reply_suggestion') {
      console.log(`🚀 IMMEDIATE: Processing ${type} request independently`)
      processImmediateRequest(request.id)
      return request.id
    }

    // For categorization requests, check if categories exist and email needs categorization
    if (type === 'email_categorization') {
      const categoryCount = await prisma.category.count()
      if (categoryCount === 0) {
        console.log(`⚠️ No categories found - clearing all categorization requests from queue`)
        await clearCategorizationQueue()
        // Mark this request as failed since there are no categories
        await prisma.aIRequest.update({
          where: { id: request.id },
          data: {
            status: 'failed',
            error: 'No categories available for categorization',
            updatedAt: new Date()
          }
        })
        return request.id
      }

      // Check if the email still needs categorization (only process "Autre" emails)
      const emailId = payload?.email?.id
      if (emailId) {
        const email = await prisma.email.findUnique({
          where: { id: emailId },
          include: { category: true }
        })

        if (email && email.category && email.category.name !== "Autre") {
          console.log(`⏭️ Email ${emailId} already categorized as "${email.category.name}" - skipping AI categorization`)
          await prisma.aIRequest.update({
            where: { id: request.id },
            data: {
              status: 'completed',
              result: email.category.name,
              processedAt: new Date(),
              updatedAt: new Date()
            }
          })
          return request.id
        }
      }
    }

    // Start batch processing if not already started
    if (!isProcessing) {
      processQueue()
    }

    return request.id
  } catch (error) {
    console.error('❌ Error queuing AI request:', error)
    throw error
  }
}

// Process batch results and update database records with enhanced error handling
async function processBatchResults(batch: BaseAIRequest[], qwenResults: UnifiedAIResponse[]): Promise<void> {
  const successCount = qwenResults.filter(r => !r.error).length
  const failureCount = qwenResults.filter(r => r.error).length

  console.log(`📊 Batch processing results: ${successCount} succeeded, ${failureCount} failed`)

  // Process each result individually to handle partial batch failures
  for (let i = 0; i < batch.length; i++) {
    const request = batch[i]
    const qwenResult = qwenResults[i]

    try {
      if (qwenResult.error) {
        // Handle individual request failure
        await handleRequestFailure(request, qwenResult.error)
      } else {
        // Handle successful request
        await handleRequestSuccess(request, qwenResult.result)
      }
    } catch (dbError) {
      console.error(`❌ Critical error updating request ${request.id} in database:`, dbError)

      // Try to mark as failed with database error
      try {
        await prisma.aIRequest.update({
          where: { id: request.id },
          data: {
            status: 'failed',
            error: `Database update error: ${dbError instanceof Error ? dbError.message : 'Unknown database error'}`,
            updatedAt: new Date()
          }
        })
      } catch (criticalError) {
        console.error(`💥 Critical database error for request ${request.id}:`, criticalError)
      }
    }
  }
}

// Handle successful AI request processing
async function handleRequestSuccess(request: BaseAIRequest, result: any): Promise<void> {
  await prisma.aIRequest.update({
    where: { id: request.id },
    data: {
      status: 'completed',
      result: result,
      processedAt: new Date(),
      updatedAt: new Date(),
      error: null // Clear any previous error
    }
  })

  console.log(`✅ AI request completed: ${request.type} (${request.id})`)
}

// Handle failed AI request processing with detailed error storage
async function handleRequestFailure(request: BaseAIRequest, errorMessage: string): Promise<void> {
  // Store detailed error information
  const detailedError = {
    message: errorMessage,
    timestamp: new Date().toISOString(),
    requestType: request.type,
    retryable: isRetryableError(errorMessage)
  }

  await prisma.aIRequest.update({
    where: { id: request.id },
    data: {
      status: 'failed',
      error: JSON.stringify(detailedError),
      updatedAt: new Date()
    }
  })

  console.error(`❌ AI request failed: ${request.type} (${request.id}) - ${errorMessage}`)
}

// Determine if an error is retryable (for future retry logic)
function isRetryableError(errorMessage: string): boolean {
  const retryablePatterns = [
    /timeout/i,
    /network/i,
    /connection/i,
    /temporary/i,
    /rate limit/i,
    /server error/i,
    /503/,
    /502/,
    /500/
  ]

  return retryablePatterns.some(pattern => pattern.test(errorMessage))
}

// Process the 15 most recent "Autre" emails as priority batch
async function processRecentAutreEmails(): Promise<number> {
  try {
    // Find the 15 most recent emails with "Autre" category
    const recentAutreEmails = await prisma.email.findMany({
      where: {
        category: {
          name: "Autre"
        },
        trash: false
      },
      orderBy: {
        date: 'desc' // Most recent first
      },
      take: 15, // Exactly 15 emails
      select: {
        id: true,
        subject: true,
        sender: true,
        body: true,
        userEmail: true,
        date: true
      }
    })

    if (recentAutreEmails.length === 0) {
      return 0 // No recent "Autre" emails to process
    }

    console.log(`🎯 PRIORITY: Found ${recentAutreEmails.length} recent "Autre" emails to categorize`)

    // Get categories for the user (assuming all emails are from same user for now)
    const userEmail = recentAutreEmails[0].userEmail
    const categories = await prisma.category.findMany({
      where: { userEmail },
      select: { name: true, description: true }
    })

    if (categories.length === 0) {
      console.log(`⚠️ No categories found for user ${userEmail}`)
      return 0
    }

    // Create AI requests for all 15 emails at once
    const aiRequests: UnifiedAIRequest[] = recentAutreEmails.map((email, index) => ({
      id: `priority_${email.id}_${Date.now()}_${index}`,
      type: 'email_categorization',
      payload: {
        email: {
          id: email.id,
          subject: email.subject,
          sender: email.sender,
          body: email.body || ''
        },
        userEmail: email.userEmail,
        categories
      }
    }))

    console.log(`🚀 PRIORITY: Sending ${aiRequests.length} emails directly to Gemini`)

    // Send all 15 emails directly to Gemini (bypass orchestrator routing logic)
    const { geminiClient } = await import("@/lib/gemini-client")
    const results = await geminiClient.sendBatchRequests(aiRequests)

    // Update emails with categorization results
    let successCount = 0
    for (let i = 0; i < results.length; i++) {
      const result = results[i]
      const email = recentAutreEmails[i]

      if (!result.error && result.result) {
        try {
          // Find the category by name
          const category = await prisma.category.findFirst({
            where: {
              name: result.result,
              userEmail: email.userEmail
            }
          })

          if (category) {
            // Update email with new category
            await prisma.email.update({
              where: { id: email.id },
              data: { categoryId: category.id }
            })
            successCount++
            console.log(`✅ PRIORITY: Email ${email.id} categorized as "${result.result}"`)
          } else {
            console.warn(`⚠️ Category "${result.result}" not found for email ${email.id}`)
          }
        } catch (error) {
          console.error(`❌ Error updating email ${email.id}:`, error)
        }
      } else {
        console.error(`❌ AI categorization failed for email ${email.id}:`, result.error)
      }
    }

    console.log(`✅ PRIORITY: Successfully categorized ${successCount}/${recentAutreEmails.length} recent emails`)
    return successCount

  } catch (error) {
    console.error('❌ Error processing recent "Autre" emails:', error)
    return 0
  }
}

// Export function to manually trigger priority processing of recent emails
export async function processPriorityRecentEmails(): Promise<number> {
  return await processRecentAutreEmails()
}

// Process the queue from database with priority for recent emails
export async function processQueue() {
  if (isProcessing) {
    return
  }

  isProcessing = true

  try {
    let hasMoreRequests = true

    while (hasMoreRequests) {
      // PRIORITY: Process the 15 most recent "Autre" emails first
      const recentEmailsBatch = await processRecentAutreEmails()

      if (recentEmailsBatch > 0) {
        console.log(`🚀 PRIORITY: Processed ${recentEmailsBatch} recent "Autre" emails`)
        // Continue to process remaining requests
      }

      // Get remaining queued requests (non-priority)
      const batch = await prisma.aIRequest.findMany({
        where: {
          status: 'queued'
        },
        orderBy: {
          createdAt: 'desc'
        },
        take: batchSize
      })

      if (batch.length === 0) {
        hasMoreRequests = false
        break
      }

      const emailCategorizationCount = batch.filter(req => req.type === 'email_categorization').length
      const otherRequestsCount = batch.length - emailCategorizationCount

      console.log(`🚀 BATCH PROCESSING: ${batch.length} requests (${emailCategorizationCount} email categorization, ${otherRequestsCount} other)`)
      console.log(`📊 BATCH DETAILS: Processing ${batch.length} requests in parallel via AI Orchestrator`)

      // Log which service will handle these requests
      if (emailCategorizationCount > 0) {
        console.log(`🔮 GEMINI: Will handle ${emailCategorizationCount} categorization requests`)
      }
      if (otherRequestsCount > 0) {
        console.log(`🤖 QWEN: Will handle ${otherRequestsCount} other requests`)
      }

      // Mark requests as processing
      await prisma.aIRequest.updateMany({
        where: {
          id: {
            in: batch.map(req => req.id)
          }
        },
        data: {
          status: 'processing',
          updatedAt: new Date()
        }
      })

      // Convert batch to unified format and process with AI orchestrator
      const unifiedRequests: UnifiedAIRequest[] = batch.map(request => ({
        id: request.id,
        type: request.type as any,
        payload: request.payload
      }))

      // Log routing statistics
      const routingStats = aiOrchestrator.getRoutingStats(unifiedRequests)
      console.log(`📊 Batch routing: ${routingStats.gemini} to Gemini, ${routingStats.qwen} to Qwen`)

      // Use the AI orchestrator for intelligent routing between Qwen and Gemini
      const orchestratorResults = await aiOrchestrator.routeBatchRequests(unifiedRequests)

      // Convert results back to the expected format
      const results = orchestratorResults.map(result => ({
        status: result.error ? 'rejected' : 'fulfilled',
        value: result.result,
        reason: result.error ? new Error(result.error) : undefined
      }))

      // Process batch results and update database records
      await processBatchResults(batch, orchestratorResults)

      // Wait before processing next batch
      await new Promise(resolve => setTimeout(resolve, processingDelay))

      // Check if there are more requests to process
      const remainingCount = await prisma.aIRequest.count({
        where: { status: 'queued' }
      })
      hasMoreRequests = remainingCount > 0
    }
  } catch (error) {
    console.error('❌ Error processing AI request queue:', error)
  } finally {
    isProcessing = false
  }
}

// Individual processing functions removed - using centralized batch processing through Qwen client

// Individual processing functions removed - all processing now handled by centralized Qwen client batch system

// Get request result from database with comprehensive information
export async function getAIRequestResult(requestId: string): Promise<{
  status: string;
  result?: any;
  error?: any;
  createdAt: Date;
  updatedAt: Date;
  processedAt?: Date | null;
  type: string;
  clientId: string;
}> {
  try {
    const request = await prisma.aIRequest.findUnique({
      where: { id: requestId },
      select: {
        status: true,
        result: true,
        error: true,
        createdAt: true,
        updatedAt: true,
        processedAt: true,
        type: true,
        clientId: true
      }
    })

    if (!request) {
      throw new Error(`AI request not found: ${requestId}`)
    }

    // Parse error if it's stored as JSON
    let parsedError = request.error
    if (request.error) {
      try {
        parsedError = JSON.parse(request.error)
      } catch {
        // Keep as string if not valid JSON
        parsedError = request.error
      }
    }

    return {
      status: request.status,
      result: request.result,
      error: parsedError,
      createdAt: request.createdAt,
      updatedAt: request.updatedAt,
      processedAt: request.processedAt,
      type: request.type,
      clientId: request.clientId
    }
  } catch (error) {
    console.error('❌ Error getting AI request result:', error)
    throw error
  }
}

// Get multiple request results efficiently
export async function getMultipleAIRequestResults(requestIds: string[]): Promise<{
  [requestId: string]: {
    status: string;
    result?: any;
    error?: any;
    processedAt?: Date | null;
  }
}> {
  try {
    const requests = await prisma.aIRequest.findMany({
      where: {
        id: {
          in: requestIds
        }
      },
      select: {
        id: true,
        status: true,
        result: true,
        error: true,
        processedAt: true
      }
    })

    const results: { [requestId: string]: any } = {}

    for (const request of requests) {
      // Parse error if it's stored as JSON
      let parsedError = request.error
      if (request.error) {
        try {
          parsedError = JSON.parse(request.error)
        } catch {
          parsedError = request.error
        }
      }

      results[request.id] = {
        status: request.status,
        result: request.result,
        error: parsedError,
        processedAt: request.processedAt
      }
    }

    // Add missing requests as not found
    for (const requestId of requestIds) {
      if (!results[requestId]) {
        results[requestId] = {
          status: 'not_found',
          error: 'Request not found'
        }
      }
    }

    return results
  } catch (error) {
    console.error('❌ Error getting multiple AI request results:', error)
    throw error
  }
}

// Process a single request immediately (for suggestions)
async function processImmediateRequest(requestId: string): Promise<void> {
  try {
    const request = await prisma.aIRequest.findUnique({
      where: { id: requestId }
    })

    if (!request) {
      console.error(`❌ Request not found: ${requestId}`)
      return
    }

    console.log(`🚀 IMMEDIATE: Processing ${request.type} request: ${requestId}`)

    // Mark as processing
    await prisma.aIRequest.update({
      where: { id: requestId },
      data: {
        status: 'processing',
        updatedAt: new Date()
      }
    })

    // Convert to unified format and process
    const unifiedRequest: UnifiedAIRequest = {
      id: request.id,
      type: request.type as any,
      payload: request.payload
    }

    // Use orchestrator to route to appropriate AI service
    const result = await aiOrchestrator.routeSingleRequest(unifiedRequest)

    // Update database with result
    if (result.error) {
      await handleRequestFailure(request, result.error)
    } else {
      await handleRequestSuccess(request, result.result)
    }

  } catch (error) {
    console.error(`❌ Error processing immediate request ${requestId}:`, error)

    // Mark as failed
    try {
      await prisma.aIRequest.update({
        where: { id: requestId },
        data: {
          status: 'failed',
          error: error instanceof Error ? error.message : 'Unknown error',
          updatedAt: new Date()
        }
      })
    } catch (dbError) {
      console.error(`❌ Failed to update request status:`, dbError)
    }
  }
}

// Clear all categorization requests from queue
async function clearCategorizationQueue(): Promise<number> {
  try {
    const result = await prisma.aIRequest.deleteMany({
      where: {
        type: 'email_categorization',
        status: 'queued'
      }
    })

    console.log(`🧹 Cleared ${result.count} categorization requests from queue`)
    return result.count
  } catch (error) {
    console.error('❌ Error clearing categorization queue:', error)
    return 0
  }
}

// Get request status from database
export async function getAIRequestStatus(requestId: string): Promise<{ status: string; result?: any; error?: string | null }> {
  try {
    const request = await prisma.aIRequest.findUnique({
      where: { id: requestId },
      select: {
        status: true,
        result: true,
        error: true,
        processedAt: true
      }
    })

    if (!request) {
      throw new Error(`AI request not found: ${requestId}`)
    }

    return {
      status: request.status,
      result: request.result,
      error: request.error
    }
  } catch (error) {
    console.error('❌ Error getting AI request status:', error)
    throw error
  }
}

// Get completed results by client ID and optionally by type
export async function getCompletedResultsByClient(
  clientId: string,
  type?: string,
  limit: number = 50
): Promise<Array<{
  id: string;
  type: string;
  result: any;
  processedAt: Date;
  createdAt: Date;
}>> {
  try {
    const whereClause: any = {
      clientId,
      status: 'completed'
    }

    if (type) {
      whereClause.type = type
    }

    const requests = await prisma.aIRequest.findMany({
      where: whereClause,
      select: {
        id: true,
        type: true,
        result: true,
        processedAt: true,
        createdAt: true
      },
      orderBy: {
        processedAt: 'desc'
      },
      take: limit
    })

    return requests.map(request => ({
      id: request.id,
      type: request.type,
      result: request.result,
      processedAt: request.processedAt!,
      createdAt: request.createdAt
    }))
  } catch (error) {
    console.error('❌ Error getting completed results by client:', error)
    throw error
  }
}

// Get failed requests with detailed error information
export async function getFailedRequestsWithDetails(
  clientId?: string,
  limit: number = 50
): Promise<Array<{
  id: string;
  type: string;
  clientId: string;
  error: any;
  payload: any;
  createdAt: Date;
  updatedAt: Date;
}>> {
  try {
    const whereClause: any = {
      status: 'failed'
    }

    if (clientId) {
      whereClause.clientId = clientId
    }

    const requests = await prisma.aIRequest.findMany({
      where: whereClause,
      select: {
        id: true,
        type: true,
        clientId: true,
        error: true,
        payload: true,
        createdAt: true,
        updatedAt: true
      },
      orderBy: {
        updatedAt: 'desc'
      },
      take: limit
    })

    return requests.map(request => {
      // Parse error if it's stored as JSON
      let parsedError = request.error
      if (request.error) {
        try {
          parsedError = JSON.parse(request.error)
        } catch {
          parsedError = request.error
        }
      }

      return {
        id: request.id,
        type: request.type,
        clientId: request.clientId,
        error: parsedError,
        payload: request.payload,
        createdAt: request.createdAt,
        updatedAt: request.updatedAt
      }
    })
  } catch (error) {
    console.error('❌ Error getting failed requests with details:', error)
    throw error
  }
}



// Get queue statistics
export async function getQueueStatistics(): Promise<{
  queued: number;
  processing: number;
  completed: number;
  failed: number;
  total: number;
}> {
  try {
    const [queued, processing, completed, failed, total] = await Promise.all([
      prisma.aIRequest.count({ where: { status: 'queued' } }),
      prisma.aIRequest.count({ where: { status: 'processing' } }),
      prisma.aIRequest.count({ where: { status: 'completed' } }),
      prisma.aIRequest.count({ where: { status: 'failed' } }),
      prisma.aIRequest.count()
    ])

    return { queued, processing, completed, failed, total }
  } catch (error) {
    console.error('❌ Error getting queue statistics:', error)
    throw error
  }
}

// Clean up old completed/failed requests (older than specified days)
export async function cleanupOldRequests(olderThanDays: number = 7): Promise<number> {
  try {
    const cutoffDate = new Date()
    cutoffDate.setDate(cutoffDate.getDate() - olderThanDays)

    const result = await prisma.aIRequest.deleteMany({
      where: {
        status: {
          in: ['completed', 'failed']
        },
        updatedAt: {
          lt: cutoffDate
        }
      }
    })

    console.log(`🧹 Cleaned up ${result.count} old AI requests`)
    return result.count
  } catch (error) {
    console.error('❌ Error cleaning up old requests:', error)
    throw error
  }
}

// Reset stuck processing requests (requests that have been processing for too long)
export async function resetStuckRequests(stuckAfterMinutes: number = 30): Promise<number> {
  try {
    const cutoffDate = new Date()
    cutoffDate.setMinutes(cutoffDate.getMinutes() - stuckAfterMinutes)

    const result = await prisma.aIRequest.updateMany({
      where: {
        status: 'processing',
        updatedAt: {
          lt: cutoffDate
        }
      },
      data: {
        status: 'queued',
        updatedAt: new Date()
      }
    })

    console.log(`🔄 Reset ${result.count} stuck AI requests back to queued`)
    return result.count
  } catch (error) {
    console.error('❌ Error resetting stuck requests:', error)
    throw error
  }
}