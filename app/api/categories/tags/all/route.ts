import { type NextRequest, NextResponse } from "next/server"
import { PrismaClient } from "@/lib/generated/prisma"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"

import { prisma } from "@/lib/prisma"
// GET /api/categories/tags/all - Get all categories with their tags
export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const userEmail = session.user.email

    // Get all categories for the user
    const categories = await prisma.category.findMany({
      where: { userEmail },
      select: {
        name: true,
        tags: true,
      },
    })

    const result: Record<string, string[]> = {}

    // Build the result object
    categories.forEach((category) => {
      result[category.name] = category.tags
    })

    return NextResponse.json({ categoryTags: result })
  } catch (error) {
    console.error("Error getting all category tags:", error)
    return NextResponse.json({ error: "Failed to get all category tags" }, { status: 500 })
  }
}
