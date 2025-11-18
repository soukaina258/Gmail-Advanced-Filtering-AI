import { NextRequest, NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    console.log(`🎯 Priority processing trigger by: ${session.user.email}`)
    
    const { processPriorityRecentEmails } = await import("@/lib/ai-request-processor")
    
    const processed = await processPriorityRecentEmails()
    
    return NextResponse.json({
      success: true,
      message: `Processed ${processed} recent "Autre" emails with priority`,
      processed
    })
  } catch (error) {
    console.error("❌ Priority AI processing failed:", error)
    return NextResponse.json(
      { 
        success: false, 
        error: "Priority AI processing failed",
        details: error instanceof Error ? error.message : String(error)
      },
      { status: 500 }
    )
  }
}