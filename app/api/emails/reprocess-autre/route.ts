import { NextRequest, NextResponse } from "next/server"
import { getServerSession } from "next-auth/next"
import { authOptions } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { bulkQueueEmailsForReprocessing, processMultipleBatches, BackgroundProcessor } from "@/lib/background-processor"

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
}

export async function OPTIONS() {
  return NextResponse.json({}, { headers: corsHeaders })
}

// POST: Trigger reprocessing of all 'Autre' emails for a new category
export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: corsHeaders })
    }

    const { userEmail, newCategoryName, newCategoryTags } = await req.json()

    if (!userEmail || !newCategoryName) {
      return NextResponse.json(
        { error: "userEmail and newCategoryName are required" },
        { status: 400, headers: corsHeaders }
      )
    }

    // Verify the user matches the session
    if (userEmail !== session.user.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: corsHeaders })
    }

    console.log(`🔄 REPROCESS: Starting reprocessing of 'Autre' emails for new category: ${newCategoryName}`)

    // Find the 'Autre' category for this user
    const autreCategory = await prisma.category.findFirst({
      where: {
        userEmail,
        name: "Autre"
      }
    })

    if (!autreCategory) {
      console.log(`⚠️ No 'Autre' category found for user: ${userEmail}`)
      return NextResponse.json({
        success: true,
        message: "No 'Autre' category found, no reprocessing needed",
        queuedCount: 0
      }, { headers: corsHeaders })
    }

    // Get all emails currently categorized as 'Autre' for this user
    // Order by date DESC (newest first) for better user experience
    const autreEmails = await prisma.email.findMany({
      where: {
        userEmail,
        categoryId: autreCategory.id,
        trash: false // Don't reprocess trashed emails
      },
      select: {
        id: true,
        subject: true,
        sender: true,
        body: true,
        date: true
      },
      orderBy: {
        date: 'desc' // Process newest emails first
      }
    })

    console.log(`📧 Found ${autreEmails.length} 'Autre' emails to reprocess for user: ${userEmail}`)

    if (autreEmails.length === 0) {
      return NextResponse.json({
        success: true,
        message: "No 'Autre' emails found to reprocess",
        queuedCount: 0
      }, { headers: corsHeaders })
    }

    // Mark all these emails as "Processing..." in the database temporarily
    // We'll use a special status to track processing
    await prisma.email.updateMany({
      where: {
        id: {
          in: autreEmails.map(email => email.id)
        }
      },
      data: {
        // We'll add a processing flag or use a special category
        // For now, we'll track this in the background processor
      }
    })

    // Bulk queue all emails for reprocessing with high priority (much faster)
    console.log(`🚀 BULK-QUEUE: Preparing ${autreEmails.length} emails for bulk reprocessing`)

    const emailsForQueue = autreEmails.map(email => ({
      emailId: email.id,
      userEmail,
      subject: email.subject,
      sender: email.sender,
      body: email.body
    }))

    const bulkResult = await bulkQueueEmailsForReprocessing(
      emailsForQueue,
      newCategoryName,
      newCategoryTags || [],
      10 // High priority for reprocessing
    )

    const queuedCount = bulkResult.count
    console.log(`✅ BULK-REPROCESS: Queued ${queuedCount} emails for reprocessing with new category: ${newCategoryName}`)

    const emailIds = autreEmails.map(email => email.id)
    console.log(`📧 REPROCESS: Email IDs being returned:`, emailIds.slice(0, 5), `... (${emailIds.length} total)`)

    // Immediately start processing in batches
    let processingResult = null
    try {
      console.log(`🚀 BATCH-PROCESS: Starting immediate batch processing for ${queuedCount} queued jobs`)

      if (queuedCount > 100) {
        // For large queues, use memory-optimized processing
        console.log(`📊 LARGE-QUEUE: Using memory-optimized processing for ${queuedCount} jobs`)
        const processor = new BackgroundProcessor()
        processingResult = await processor.processLargeQueue()
        console.log(`✅ LARGE-QUEUE: Completed ${processingResult.batchesProcessed} batches, ${processingResult.jobsProcessed} jobs in ${processingResult.timeElapsed}ms, ${processingResult.remainingJobs} remaining`)
      } else {
        // For smaller queues, use standard processing
        console.log(`📊 STANDARD-QUEUE: Using standard processing for ${queuedCount} jobs`)
        processingResult = await processMultipleBatches()
        console.log(`✅ STANDARD-QUEUE: Completed ${processingResult.batchesProcessed} batches, ${processingResult.jobsProcessed} jobs in ${processingResult.timeElapsed}ms`)
        processingResult.remainingJobs = Math.max(0, queuedCount - processingResult.jobsProcessed)
      }
    } catch (processingError) {
      console.error('Error during batch processing:', processingError)
      processingResult = {
        batchesProcessed: 0,
        jobsProcessed: 0,
        timeElapsed: 0,
        remainingJobs: queuedCount,
        error: processingError instanceof Error ? processingError.message : 'Unknown processing error'
      }
    }

    // Return response with processing results
    const response = NextResponse.json({
      success: true,
      message: `Queued and processed ${queuedCount} emails for reprocessing`,
      queuedCount,
      newCategoryName,
      totalEmails: autreEmails.length,
      emailIds: emailIds,
      processing: {
        batchesProcessed: processingResult.batchesProcessed,
        jobsProcessed: processingResult.jobsProcessed,
        remainingJobs: processingResult.remainingJobs || 0,
        timeElapsed: processingResult.timeElapsed,
        isComplete: (processingResult.remainingJobs || 0) === 0,
        processingStrategy: queuedCount > 100 ? 'large-queue' : 'standard',
        error: processingResult.error
      }
    }, { headers: corsHeaders })

    return response

  } catch (error) {
    console.error("Error triggering email reprocessing:", error)
    return NextResponse.json(
      { error: "Failed to trigger email reprocessing" },
      { status: 500, headers: corsHeaders }
    )
  }
}
