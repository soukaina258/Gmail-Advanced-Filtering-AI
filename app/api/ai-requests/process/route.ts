import { NextRequest, NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"

// Import the AI request processor functions
async function processAIRequests() {
  const { processQueue, processPriorityRecentEmails, getQueueStatistics } = await import("@/lib/ai-request-processor")
  
  // Get current queue statistics
  const statsBefore = await getQueueStatistics()
  console.log(`🤖 AI Processing: Starting - Queued: ${statsBefore.queued}, Processing: ${statsBefore.processing}`)
  
  // PRIORITY: Process 15 most recent "Autre" emails first
  const priorityProcessed = await processPriorityRecentEmails()
  console.log(`🎯 Priority processing: ${priorityProcessed} recent emails categorized`)
  
  // Then trigger the regular processing queue
  await processQueue()
  
  // Get statistics after processing
  const statsAfter = await getQueueStatistics()
  console.log(`🤖 AI Processing: Completed - Queued: ${statsAfter.queued}, Processing: ${statsAfter.processing}`)
  
  return {
    before: statsBefore,
    after: statsAfter,
    processed: statsBefore.queued - statsAfter.queued,
    priorityProcessed
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    console.log(`🤖 Manual AI processing trigger by: ${session.user.email}`)
    
    const result = await processAIRequests()
    
    return NextResponse.json({
      success: true,
      message: `Processed ${result.processed} AI requests`,
      statistics: result
    })
  } catch (error) {
    console.error("❌ AI processing failed:", error)
    return NextResponse.json(
      { 
        success: false, 
        error: "AI processing failed",
        details: error instanceof Error ? error.message : String(error)
      },
      { status: 500 }
    )
  }
}

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { getQueueStatistics } = await import("@/lib/ai-request-processor")
    const stats = await getQueueStatistics()
    
    return NextResponse.json({
      success: true,
      statistics: stats
    })
  } catch (error) {
    console.error("❌ Failed to get AI queue statistics:", error)
    return NextResponse.json(
      { 
        success: false, 
        error: "Failed to get statistics",
        details: error instanceof Error ? error.message : String(error)
      },
      { status: 500 }
    )
  }
}