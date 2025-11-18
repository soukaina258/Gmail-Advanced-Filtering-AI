import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"

export async function DELETE(req: NextRequest) {
    try {
        // Delete all AI requests - no auth needed
        const result = await prisma.aIRequest.deleteMany({})

        console.log(`🗑️ Cleared ${result.count} AI requests from database`)

        return NextResponse.json({
            success: true,
            message: `Cleared ${result.count} AI requests`,
            countDeleted: result.count
        })
    } catch (error) {
        console.error("❌ Failed to clear AI requests:", error)
        return NextResponse.json(
            {
                success: false,
                error: "Failed to clear AI requests",
                details: error instanceof Error ? error.message : String(error)
            },
            { status: 500 }
        )
    }
}