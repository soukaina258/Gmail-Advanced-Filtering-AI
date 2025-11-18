import { type NextRequest, NextResponse } from "next/server"
import { PrismaClient } from "@/lib/generated/prisma"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"

import { prisma } from "@/lib/prisma"

// POST /api/categories/tags/match - Find the best matching category for a text based on tags
export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const userEmail = session.user.email
    const { text } = await req.json()

    if (!text) {
      return NextResponse.json({ error: "Text is required" }, { status: 400 })
    }

    const lowerText = text.toLowerCase()

    // Get all categories with their tags
    const categories = await prisma.category.findMany({
      where: { userEmail },
      select: {
        id: true,
        name: true,
        tags: true,
      },
    })

    let bestCategory: string | null = null
    let maxMatches = 0

    // Find the category with the most matching tags
    categories.forEach((category) => {
      let matches = 0

      category.tags.forEach((tag) => {
        if (lowerText.includes(tag.toLowerCase())) {
          matches++
        }
      })

      if (matches > maxMatches) {
        maxMatches = matches
        bestCategory = category.name
      }
    })

    return NextResponse.json({ category: maxMatches > 0 ? bestCategory : null })
  } catch (error) {
    console.error("Error finding matching category:", error)
    return NextResponse.json({ error: "Failed to find matching category" }, { status: 500 })
  }
}
