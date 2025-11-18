import { type NextRequest, NextResponse } from "next/server"
import { PrismaClient } from "@/lib/generated/prisma"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { DEFAULT_AUTRE_TAGS } from "@/lib/category-tag-constants"

import { prisma } from "@/lib/prisma"
// POST /api/categories/tags/initialize - Initialize default tags for categories
export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const userEmail = session.user.email

    // Get all categories for the user
    const categories = await prisma.category.findMany({
      where: { userEmail },
    })

    const initializedCategories = []

    // For each category, check if it has tags and add default tags if needed
    for (const category of categories) {
      if (category.tags.length === 0 && category.name === 'Autre') {
        await prisma.category.update({
          where: { id: category.id },
          data: {
            tags: DEFAULT_AUTRE_TAGS,
          },
        })
        initializedCategories.push(category.name)
        console.log(`Initialized default tags for category "${category.name}" for user ${userEmail}`)
      }
    }

    return NextResponse.json({ success: true, initializedCategories })
  } catch (error) {
    console.error("Error initializing default category tags:", error)
    return NextResponse.json({ error: "Failed to initialize default category tags" }, { status: 500 })
  }
}
