// app/api/emails/trigger-processing/route.ts
// API endpoint to manually trigger background email processing

import { NextRequest, NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { processSingleBatch, getProcessingStatus } from "@/lib/background-processor"

// Define CORS headers
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

// Handle OPTIONS requests (CORS preflight)
export async function OPTIONS() {
  return new NextResponse(null, { headers: corsHeaders });
}

// POST: Trigger background processing
export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userEmail = session.user.email;
    console.log(`🔥 TRIGGER: Manual background processing trigger for user: ${userEmail}`);

    try {
      // Get current status
      const statusBefore = await getProcessingStatus();
      console.log(`📊 TRIGGER: Status before - Queued: ${statusBefore.queuedCount}, Processing: ${statusBefore.processingCount}`);

      // Process a single batch
      const jobsProcessed = await processSingleBatch();

      // Get status after processing
      const statusAfter = await getProcessingStatus();
      console.log(`📊 TRIGGER: Status after - Queued: ${statusAfter.queuedCount}, Processing: ${statusAfter.processingCount}`);

      return NextResponse.json({
        success: true,
        message: "Background processing triggered",
        jobsProcessed,
        statusBefore,
        statusAfter,
        timestamp: new Date().toISOString()
      }, { headers: corsHeaders });

    } catch (error) {
      console.error("Error triggering background processing:", error);
      return NextResponse.json(
        { error: "Failed to trigger background processing" },
        { status: 500, headers: corsHeaders }
      );
    }
  } catch (error) {
    console.error("POST /api/emails/trigger-processing error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500, headers: corsHeaders }
    );
  }
}
