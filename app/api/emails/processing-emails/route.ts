import { NextRequest, NextResponse } from "next/server"
import { getServerSession } from "next-auth/next"
import { authOptions } from "@/lib/auth"
import { isEmailBeingProcessed } from "@/lib/background-processor"

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
}

export async function OPTIONS() {
  return NextResponse.json({}, { headers: corsHeaders })
}

// GET: Check if specific emails are being processed
export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: corsHeaders })
    }

    const { searchParams } = new URL(req.url)
    const emailIds = searchParams.get('emailIds')

    if (!emailIds) {
      return NextResponse.json(
        { error: "emailIds parameter is required" },
        { status: 400, headers: corsHeaders }
      )
    }

    const emailIdArray = emailIds.split(',')
    const processingStatus: Record<string, boolean> = {}

    for (const emailId of emailIdArray) {
      processingStatus[emailId] = isEmailBeingProcessed(emailId)
    }

    return NextResponse.json({
      processingStatus
    }, { headers: corsHeaders })

  } catch (error) {
    console.error("Error checking email processing status:", error)
    return NextResponse.json(
      { error: "Failed to check processing status" },
      { status: 500, headers: corsHeaders }
    )
  }
}

// POST: Check if specific emails are being processed (for larger lists)
export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: corsHeaders })
    }

    const { emailIds } = await req.json()

    if (!Array.isArray(emailIds)) {
      return NextResponse.json(
        { error: "emailIds must be an array" },
        { status: 400, headers: corsHeaders }
      )
    }

    const processingStatus: Record<string, boolean> = {}

    for (const emailId of emailIds) {
      processingStatus[emailId] = isEmailBeingProcessed(emailId)
    }

    return NextResponse.json({
      processingStatus
    }, { headers: corsHeaders })

  } catch (error) {
    console.error("Error checking email processing status:", error)
    return NextResponse.json(
      { error: "Failed to check processing status" },
      { status: 500, headers: corsHeaders }
    )
  }
}
