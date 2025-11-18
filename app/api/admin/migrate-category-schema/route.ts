import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"

export async function POST(req: NextRequest) {
  try {
    console.log("🔄 Starting category schema migration...")

    // Check if the columns already exist
    try {
      await prisma.$queryRaw`SELECT "enableAutoResponse" FROM "Category" LIMIT 1`
      console.log("✅ Migration already applied - columns exist")
      return NextResponse.json({ 
        success: true, 
        message: "Migration already applied - columns exist" 
      })
    } catch (error) {
      // Columns don't exist, proceed with migration
      console.log("📋 Columns don't exist, proceeding with migration...")
    }

    // Add the new columns
    await prisma.$executeRaw`ALTER TABLE "Category" ADD COLUMN "enableAutoResponse" BOOLEAN NOT NULL DEFAULT false`
    await prisma.$executeRaw`ALTER TABLE "Category" ADD COLUMN "enableDraftSuggestion" BOOLEAN NOT NULL DEFAULT false`

    console.log("✅ Successfully added enableAutoResponse and enableDraftSuggestion columns to Category table")

    // Verify the migration worked
    const testQuery = await prisma.category.findFirst({
      select: {
        id: true,
        name: true,
        enableAutoResponse: true,
        enableDraftSuggestion: true
      }
    })

    console.log("✅ Migration verification successful:", testQuery)

    return NextResponse.json({ 
      success: true, 
      message: "Category schema migration completed successfully",
      verification: testQuery
    })

  } catch (error) {
    console.error("❌ Migration failed:", error)
    return NextResponse.json(
      { 
        success: false, 
        error: "Migration failed",
        details: error instanceof Error ? error.message : String(error)
      },
      { status: 500 }
    )
  }
}