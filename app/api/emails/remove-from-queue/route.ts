import { NextRequest, NextResponse } from "next/server"
import { getServerSession } from "next-auth/next"
import { authOptions } from "@/lib/auth"
import { removeEmailFromProcessingQueue } from "@/lib/background-processor"

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
}

export async function OPTIONS() {
  return new NextResponse(null, { headers: corsHeaders })
}

// POST: Remove email from background processing queue
export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: corsHeaders })
    }

    const { emailId } = await req.json()
    
    if (!emailId) {
      return NextResponse.json({ error: "Email ID is required" }, { status: 400, headers: corsHeaders })
    }

    console.log(`🗑️ API: Removing email ${emailId} from background processing queue`)

    // Remove the email from the background processing queue
    const removed = removeEmailFromProcessingQueue(emailId)

    return NextResponse.json({
      success: true,
      emailId,
      removed,
      message: removed ? "Email removed from queue" : "Email not found in queue"
    }, { headers: corsHeaders })

  } catch (error) {
    console.error("Error removing email from queue:", error)
    return NextResponse.json(
      { error: "Failed to remove email from queue" },
      { status: 500, headers: corsHeaders }
    )
  }
}
