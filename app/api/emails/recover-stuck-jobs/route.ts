// app/api/emails/recover-stuck-jobs/route.ts
// API endpoint to recover stuck processing jobs

import { NextRequest, NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { recoverStuckJobs, getProcessingStatus } from "@/lib/background-processor"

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

// POST: Recover stuck processing jobs
export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    try {
      const { timeoutMinutes = 5 } = await req.json().catch(() => ({}));

      console.log(`🔧 RECOVERY: Starting recovery of stuck jobs (timeout: ${timeoutMinutes} minutes)`);

      // Get status before recovery
      const statusBefore = await getProcessingStatus();
      console.log(`📊 RECOVERY: Status before - Queued: ${statusBefore.queuedCount}, Processing: ${statusBefore.processingCount}`);

      // Recover stuck jobs
      const recoveredCount = await recoverStuckJobs(timeoutMinutes);

      // Get status after recovery
      const statusAfter = await getProcessingStatus();
      console.log(`📊 RECOVERY: Status after - Queued: ${statusAfter.queuedCount}, Processing: ${statusAfter.processingCount}`);

      return NextResponse.json({
        success: true,
        message: `Recovered ${recoveredCount} stuck jobs`,
        recoveredCount,
        statusBefore,
        statusAfter,
        timestamp: new Date().toISOString()
      }, { headers: corsHeaders });

    } catch (error) {
      console.error("Error recovering stuck jobs:", error);
      return NextResponse.json(
        { error: "Failed to recover stuck jobs" },
        { status: 500, headers: corsHeaders }
      );
    }
  } catch (error) {
    console.error("POST /api/emails/recover-stuck-jobs error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500, headers: corsHeaders }
    );
  }
}
