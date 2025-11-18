import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"

export async function DELETE(req: NextRequest) {
    try {
        // Delete all processing jobs - no auth needed
        const result = await prisma.processingJob.deleteMany({})

        console.log(`🗑️ Cleared ${result.count} processing jobs from database`)

        return NextResponse.json({
            success: true,
            message: `Cleared ${result.count} processing jobs`,
            countDeleted: result.count
        })
    } catch (error) {
        console.error("❌ Failed to clear processing jobs:", error)
        return NextResponse.json(
            {
                success: false,
                error: "Failed to clear processing jobs",
                details: error instanceof Error ? error.message : String(error)
            },
            { status: 500 }
        )
    }
}