// app/api/emails/processing-status/route.ts
// API endpoint to check background processing status

import { NextRequest, NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { getProcessingStatus, isEmailBeingProcessed, recoverStuckJobs } from "@/lib/background-processor"

// Define CORS headers
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

// Handle OPTIONS requests (CORS preflight)
export async function OPTIONS() {
  return new NextResponse(null, { headers: corsHeaders });
}

// GET: Get background processing status
export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    try {
      const { searchParams } = new URL(req.url)
      const emailIds = searchParams.get('emailIds')

      // First, recover any stuck jobs (jobs processing for more than 5 minutes)
      const recoveredCount = await recoverStuckJobs(5);
      if (recoveredCount > 0) {
        console.log(`🔧 AUTO-RECOVERY: Recovered ${recoveredCount} stuck jobs`);
      }

      const status = await getProcessingStatus();

      // If specific email IDs are requested, check their processing status
      if (emailIds) {
        const emailIdArray = emailIds.split(',')
        const emailProcessingStatus: Record<string, boolean> = {}

        for (const emailId of emailIdArray) {
          emailProcessingStatus[emailId] = await isEmailBeingProcessed(emailId)
        }

        return NextResponse.json({
          ...status,
          emailProcessingStatus,
          timestamp: new Date().toISOString()
        }, { headers: corsHeaders });
      }

      return NextResponse.json({
        ...status,
        timestamp: new Date().toISOString()
      }, { headers: corsHeaders });

    } catch (error) {
      console.error("Error getting processing status:", error);
      return NextResponse.json(
        { error: "Failed to get processing status" },
        { status: 500, headers: corsHeaders }
      );
    }
  } catch (error) {
    console.error("GET /api/emails/processing-status error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500, headers: corsHeaders }
    );
  }
}
