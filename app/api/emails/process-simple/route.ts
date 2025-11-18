import { NextRequest, NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { processAutreEmailsInBackground } from "@/lib/simple-background-processor"

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
}

export async function OPTIONS() {
  return NextResponse.json({}, { headers: corsHeaders })
}

// POST: Manually trigger simple background processing
export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const userEmail = session.user.email
    console.log(`🚀 SIMPLE-TRIGGER: Manual simple processing for user: ${userEmail}`)

    const result = await processAutreEmailsInBackground(userEmail)

    return NextResponse.json({
      success: true,
      message: `Simple processing completed: ${result.processed}/${result.total} emails processed`,
      processed: result.processed,
      total: result.total
    }, { headers: corsHeaders })

  } catch (error) {
    console.error("❌ SIMPLE-TRIGGER: Error:", error)
    return NextResponse.json(
      { error: "Failed to process emails" },
      { status: 500, headers: corsHeaders }
    )
  }
}

// GET: Same as POST for convenience
export async function GET(req: NextRequest) {
  return POST(req)
}