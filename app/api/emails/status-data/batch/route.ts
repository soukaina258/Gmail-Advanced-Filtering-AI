// app/api/emails/status-data/batch/route.ts
// Batch endpoint for loading status data for multiple emails at once

import { NextRequest, NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { getAllEmailStatusData } from "@/lib/email-status"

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

// POST: Get status data for multiple emails in a single request
export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const { emailIds } = body;

    if (!emailIds || !Array.isArray(emailIds)) {
      return NextResponse.json({ error: "emailIds array is required" }, { status: 400 });
    }

    console.log(`🚀 BATCH: Loading status data for ${emailIds.length} emails`);

    try {
      // Get all status data for the user
      const allStatusData = await getAllEmailStatusData(session.user.email);
      
      // Filter to only the requested email IDs
      const requestedStatusData: Record<string, any> = {};
      emailIds.forEach((emailId: string) => {
        if (allStatusData[emailId]) {
          requestedStatusData[emailId] = allStatusData[emailId];
        } else {
          // Provide default values for emails without status data
          requestedStatusData[emailId] = {
            status: "à traiter",
            hasNotes: false,
            isRead: false,
          };
        }
      });

      console.log(`✅ BATCH: Loaded status data for ${Object.keys(requestedStatusData).length} emails`);

      return NextResponse.json({
        statusData: requestedStatusData,
        count: Object.keys(requestedStatusData).length,
        timestamp: new Date().toISOString()
      }, { headers: corsHeaders });

    } catch (error) {
      console.error("Error loading batch status data:", error);
      return NextResponse.json(
        { error: "Failed to load status data" },
        { status: 500, headers: corsHeaders }
      );
    }
  } catch (error) {
    console.error("POST /api/emails/status-data/batch error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500, headers: corsHeaders }
    );
  }
}

// GET: Get status data for all emails (fallback)
export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userEmail = req.nextUrl.searchParams.get("userEmail") || session.user.email;

    console.log(`🚀 BATCH: Loading all status data for user ${userEmail}`);

    try {
      const allStatusData = await getAllEmailStatusData(userEmail);
      
      console.log(`✅ BATCH: Loaded status data for ${Object.keys(allStatusData).length} emails`);

      return NextResponse.json({
        statusData: allStatusData,
        count: Object.keys(allStatusData).length,
        timestamp: new Date().toISOString()
      }, { headers: corsHeaders });

    } catch (error) {
      console.error("Error loading all status data:", error);
      return NextResponse.json(
        { error: "Failed to load status data" },
        { status: 500, headers: corsHeaders }
      );
    }
  } catch (error) {
    console.error("GET /api/emails/status-data/batch error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500, headers: corsHeaders }
    );
  }
}
