import { NextRequest, NextResponse } from "next/server"
import { getProcessingStatus } from "@/lib/background-processor"

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
}

export async function OPTIONS() {
  return NextResponse.json({}, { headers: corsHeaders })
}

// POST: Manually trigger processing of queued emails
export async function POST(req: NextRequest) {
  try {
    console.log(`🚀 MANUAL-TRIGGER: Starting manual processing of queued emails`)

    // Get current status
    const statusBefore = await getProcessingStatus()
    console.log(`📊 BEFORE: Queued: ${statusBefore.queuedCount}, Processing: ${statusBefore.processingCount}`)

    if (statusBefore.queuedCount === 0) {
      return NextResponse.json({
        success: true,
        message: "No emails in queue to process",
        processed: 0
      }, { headers: corsHeaders })
    }

    // Process the queue continuously (10 by 10)
    const { processContinuously } = await import('@/lib/background-processor')
    const result = await processContinuously()
    
    // Get status after processing
    const statusAfter = await getProcessingStatus()
    console.log(`📊 AFTER: Queued: ${statusAfter.queuedCount}, Processing: ${statusAfter.processingCount}`)

    console.log(`✅ MANUAL-TRIGGER: Processed ${result.jobsProcessed} jobs in ${result.batchesProcessed} batches`)

    return NextResponse.json({
      success: true,
      message: `Processed ${result.jobsProcessed} emails in ${result.batchesProcessed} batches`,
      result,
      statusBefore,
      statusAfter
    }, { headers: corsHeaders })

  } catch (error) {
    console.error("❌ MANUAL-TRIGGER: Error processing queue:", error)
    return NextResponse.json(
      { error: "Failed to process email queue" },
      { status: 500, headers: corsHeaders }
    )
  }
}

// GET: Same as POST for convenience
export async function GET(req: NextRequest) {
  return POST(req)
}