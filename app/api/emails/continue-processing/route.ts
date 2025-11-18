// app/api/emails/continue-processing/route.ts
// Endpoint to check and continue processing if there are remaining jobs

import { NextRequest, NextResponse } from "next/server"
import { getProcessingStatus } from "@/lib/background-processor"

// Define CORS headers
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

// Handle OPTIONS requests (CORS preflight)
export async function OPTIONS() {
  return new NextResponse(null, { headers: corsHeaders });
}

// GET: Check if processing should continue and trigger if needed
export async function GET(req: NextRequest) {
  try {
    console.log(`🔍 CONTINUE-CHECK: Checking if processing should continue`);

    // Get current status
    const status = await getProcessingStatus();
    console.log(`📊 CONTINUE-CHECK: Queued: ${status.queuedCount}, Processing: ${status.processingCount}`);

    if (status.queuedCount === 0) {
      return NextResponse.json({
        success: true,
        message: "No jobs to process",
        shouldContinue: false,
        status,
        timestamp: new Date().toISOString()
      }, { headers: corsHeaders });
    }

    // If there are jobs and nothing is currently processing, trigger processing
    if (status.queuedCount > 0 && status.processingCount === 0) {
      console.log(`🚀 CONTINUE-CHECK: Triggering processing for ${status.queuedCount} queued jobs`);
      
      // Trigger processing
      try {
        const response = await fetch(`${process.env.NEXTAUTH_URL || 'http://localhost:3000'}/api/emails/process-queue`, {
          method: 'GET',
          headers: { 'Content-Type': 'application/json' }
        });
        
        if (response.ok) {
          console.log(`✅ CONTINUE-CHECK: Successfully triggered processing`);
        } else {
          console.error(`❌ CONTINUE-CHECK: Failed to trigger processing: ${response.status}`);
        }
      } catch (error) {
        console.error(`❌ CONTINUE-CHECK: Error triggering processing:`, error);
      }

      return NextResponse.json({
        success: true,
        message: `Triggered processing for ${status.queuedCount} jobs`,
        shouldContinue: true,
        triggered: true,
        status,
        timestamp: new Date().toISOString()
      }, { headers: corsHeaders });
    }

    // Jobs are already being processed
    return NextResponse.json({
      success: true,
      message: `Processing already in progress (${status.processingCount} jobs processing)`,
      shouldContinue: true,
      triggered: false,
      status,
      timestamp: new Date().toISOString()
    }, { headers: corsHeaders });

  } catch (error) {
    console.error("❌ CONTINUE-CHECK: Error:", error);
    return NextResponse.json({
      error: "Failed to check processing status",
      message: error instanceof Error ? error.message : "Unknown error"
    }, { status: 500, headers: corsHeaders });
  }
}

// POST: Same as GET for convenience
export async function POST(req: NextRequest) {
  return GET(req);
}
