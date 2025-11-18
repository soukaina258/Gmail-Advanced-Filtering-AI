import { type NextRequest, NextResponse } from "next/server"
import { PrismaClient } from "@/lib/generated/prisma"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"

import { prisma } from "@/lib/prisma"

// POST /api/categories/tags/clear - Clear tags for a specific category
export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const userEmail = session.user.email
    const { categoryName } = await req.json()

    if (!categoryName) {
      return NextResponse.json({ error: "Category name is required" }, { status: 400 })
    }

    // Find the category
    const category = await prisma.category.findFirst({
      where: {
        name: categoryName,
        userEmail,
      },
    })

    if (!category) {
      return NextResponse.json({ error: `Category "${categoryName}" not found` }, { status: 404 })
    }

    // Update the category with empty tags
    await prisma.category.update({
      where: {
        id: category.id,
      },
      data: {
        tags: [],
      },
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error clearing category tags:", error)
    return NextResponse.json({ error: "Failed to clear category tags" }, { status: 500 })
  }
}
