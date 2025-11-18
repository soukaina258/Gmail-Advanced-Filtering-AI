import { type NextRequest, NextResponse } from "next/server"
import { PrismaClient } from "@/lib/generated/prisma"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"

import { prisma } from "@/lib/prisma"
// POST /api/categories/tags/add - Add tags to a category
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

    // Create a set of existing tags to avoid duplicates
    const existingTagsSet = new Set(category.tags.map((tag) => tag.toLowerCase()))

    // Filter out tags that already exist (case-insensitive)
    const tagsToAdd = tags.filter((tag) => !existingTagsSet.has(tag.toLowerCase()))

    // If no new tags to add, return early
    if (tagsToAdd.length === 0) {
      return NextResponse.json({ success: true, message: "No new tags to add" })
    }

    // Combine existing and new tags
    const updatedTags = [...category.tags, ...tagsToAdd]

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
    console.error("Error adding category tags:", error)
    return NextResponse.json({ error: "Failed to add category tags" }, { status: 500 })
  }
}
