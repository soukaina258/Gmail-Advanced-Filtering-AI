import { NextRequest, NextResponse } from "next/server"
import { continueRobustProcessing } from "@/lib/robust-batch-processor"

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
}

export async function OPTIONS() {
  return NextResponse.json({}, { headers: corsHeaders })
}

// POST: Continue processing a batch job
export async function POST(req: NextRequest) {
  try {
    const { jobId } = await req.json()

    if (!jobId) {
      return NextResponse.json(
        { error: "Job ID is required" },
        { status: 400, headers: corsHeaders }
      )
    }

    console.log(`🔄 BATCH-API: Processing batch for job ${jobId}`)

    const result = await continueRobustProcessing(jobId)

    // If not completed, trigger next batch
    if (!result.completed && result.remaining > 0) {
      console.log(`🚀 BATCH-API: Triggering next batch for ${result.remaining} remaining emails`)
      
      // Trigger next batch after a short delay
      setTimeout(async () => {
        try {
          const baseUrl = process.env.NEXTAUTH_URL || 'http://localhost:3000'
          await fetch(`${baseUrl}/api/emails/process-batch`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ jobId })
          })
        } catch (error) {
          console.error(`❌ BATCH-API: Failed to trigger next batch:`, error)
        }
      }, 2000) // 2 second delay
    }

    return NextResponse.json({
      success: true,
      completed: result.completed,
      processed: result.processed,
      remaining: result.remaining,
      message: result.completed 
        ? `Processing completed. Processed ${result.processed} emails.`
        : `Batch processed ${result.processed} emails. ${result.remaining} remaining.`
    }, { headers: corsHeaders })

  } catch (error) {
    console.error("❌ BATCH-API: Error processing batch:", error)
    return NextResponse.json(
      { 
        error: "Failed to process batch",
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500, headers: corsHeaders }
    )
  }
}

// GET: Same as POST for convenience
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const jobId = searchParams.get('jobId')
  
  if (!jobId) {
    return NextResponse.json(
      { error: "Job ID is required" },
      { status: 400, headers: corsHeaders }
    )
  }

  // Convert to POST format
  const mockReq = {
    json: async () => ({ jobId })
  } as NextRequest

  return POST(mockReq)
}