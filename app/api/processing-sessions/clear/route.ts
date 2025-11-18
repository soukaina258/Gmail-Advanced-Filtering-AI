import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"

export async function DELETE(req: NextRequest) {
  try {
    // Delete all processing sessions
    const result = await prisma.processingSession.deleteMany({})
    
    console.log(`🗑️ Cleared ${result.count} processing sessions`)
    
    return NextResponse.json({
      success: true,
      message: `Cleared ${result.count} processing sessions`,
      count: result.count
    })
  } catch (error) {
    console.error("❌ Failed to clear processing sessions:", error)
    return NextResponse.json(
      { error: "Failed to clear processing sessions" },
      { status: 500 }
    )
  }
}

// GET for convenience
export async function GET() {
  return DELETE({} as NextRequest)
}