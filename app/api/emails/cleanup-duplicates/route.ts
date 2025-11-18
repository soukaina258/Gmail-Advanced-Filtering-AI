import { NextRequest, NextResponse } from "next/server"
import { getServerSession } from "next-auth/next"
import { authOptions } from "@/lib/auth"
import { cleanupDuplicateEmails } from "@/app/actions/gmail-actions"

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
}

export async function OPTIONS() {
  return new NextResponse(null, { headers: corsHeaders })
}

// POST: Manually trigger duplicate cleanup
export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)

    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: corsHeaders })
    }

    const userEmail = session.user.email

    console.log(`🧹 Manual duplicate cleanup triggered for user: ${userEmail}`)

    // Run the duplicate cleanup
    await cleanupDuplicateEmails(userEmail)

    return NextResponse.json({
      success: true,
      message: "Duplicate cleanup completed successfully",
      userEmail,
      timestamp: new Date().toISOString()
    }, { headers: corsHeaders })

  } catch (error) {
    console.error("Error during manual duplicate cleanup:", error)
    return NextResponse.json(
      { error: "Failed to cleanup duplicates" },
      { status: 500, headers: corsHeaders }
    )
  }
}

// GET: Same as POST for convenience
export async function GET(req: NextRequest) {
  return POST(req)
}
