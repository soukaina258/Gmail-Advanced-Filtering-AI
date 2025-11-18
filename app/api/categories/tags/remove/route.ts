import { type NextRequest, NextResponse } from "next/server"
import { PrismaClient } from "@/lib/generated/prisma"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"

const prisma = new PrismaClient()

// POST /api/categories/tags/remove - Remove tags from a category
export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const userEmail = session.user.email
    const { categoryName, tags } = await req.json()

    if (!categoryName) {
      return NextResponse.json({ error: "Category name is required" }, { status: 400 })
    }

    if (!Array.isArray(tags) || tags.length === 0) {
      return NextResponse.json({ error: "Tags must be a non-empty array" }, { status: 400 })
    }

    // Find the category
    const category = await prisma.category.findFirst({
      where: {
        name: categoryName,
        userEmail,
      },
      select: {
        id: true,
        tags: true,
      },
    })

    if (!category) {
      return NextResponse.json({ error: `Category "${categoryName}" not found` }, { status: 404 })
    }

    // Create a set of tags to remove (lowercase for case-insensitive comparison)
    const removeTagsSet = new Set(tags.map((tag) => tag.toLowerCase()))

    // Filter out the tags to remove
    const updatedTags = category.tags.filter((tag) => !removeTagsSet.has(tag.toLowerCase()))

    // If no tags were removed, return early
    if (updatedTags.length === category.tags.length) {
      return NextResponse.json({ success: true, message: "No tags were removed" })
    }

    // Update the category
    await prisma.category.update({
      where: {
        id: category.id,
      },
      data: {
        tags: updatedTags,
      },
    })

    return NextResponse.json({ success: true, updatedTags })
  } catch (error) {
    console.error("Error removing category tags:", error)
    return NextResponse.json({ error: "Failed to remove category tags" }, { status: 500 })
  }
}
