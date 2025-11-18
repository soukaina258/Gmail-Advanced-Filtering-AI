import { type NextRequest, NextResponse } from "next/server"
import { PrismaClient } from "@/lib/generated/prisma"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"

import { prisma } from "@/lib/prisma"

// POST /api/categories/tags/migrate - Migrate tags from localStorage to database
export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const userEmail = session.user.email
    const { localStorageTags } = await req.json()

    if (!localStorageTags || typeof localStorageTags !== "object") {
      return NextResponse.json({ error: "Invalid localStorage tags data" }, { status: 400 })
    }

    // Get all categories for the user
    const categories = await prisma.category.findMany({
      where: { userEmail },
      select: {
        id: true,
        name: true,
      },
    })

    const migratedCategories = []

    // For each category, check if there are tags in localStorage data
    for (const category of categories) {
      if (localStorageTags[category.name] && Array.isArray(localStorageTags[category.name])) {
        const tags = localStorageTags[category.name]

        // Update the category with tags from localStorage
        await prisma.category.update({
          where: {
            id: category.id,
          },
          data: {
            tags,
          },
        })

        migratedCategories.push(category.name)
        console.log(`Migrated ${tags.length} tags for category "${category.name}" from localStorage to database`)
      }
    }

    return NextResponse.json({ success: true, migratedCategories })
  } catch (error) {
    console.error("Error migrating tags from localStorage to database:", error)
    return NextResponse.json({ error: "Failed to migrate tags from localStorage to database" }, { status: 500 })
  }
}
