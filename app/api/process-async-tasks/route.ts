import { NextRequest, NextResponse } from "next/server"
import { processAsyncTasks, cleanupCompletedTasks } from "@/lib/async-email-processor"

export async function GET(req: NextRequest) {
  try {
    console.log("🔄 Starting async task processing...")
    
    // Process pending tasks
    const processedCount = await processAsyncTasks(10)
    
    // Clean up old completed tasks (older than 7 days)
    const cleanedCount = await cleanupCompletedTasks(7)
    
    const result = {
      success: true,
      message: "Async task processing completed",
      processed: processedCount,
      cleaned: cleanedCount,
      timestamp: new Date().toISOString()
    }
    
    console.log("✅ Async task processing completed:", result)
    return NextResponse.json(result)
  } catch (error) {
    console.error("❌ Async task processing failed:", error)
    return NextResponse.json(
      { 
        success: false, 
        error: "Async task processing failed",
        details: error instanceof Error ? error.message : String(error)
      },
      { status: 500 }
    )
  }
}

// POST method for manual triggering
export async function POST(req: NextRequest) {
  return GET(req)
}