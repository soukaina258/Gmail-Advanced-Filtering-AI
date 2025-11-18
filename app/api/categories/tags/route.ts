import { type NextRequest, NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { DEFAULT_AUTRE_TAGS } from "@/lib/category-tag-constants"

// GET /api/categories/tags?category=CategoryName - Get tags for a specific category
export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const userEmail = session.user.email
    const { searchParams } = new URL(req.url)
    const categoryName = searchParams.get("category")

    if (!categoryName) {
      return NextResponse.json({ error: "Category name is required" }, { status: 400 })
    }

    // Find the category
    const category = await prisma.category.findFirst({
      where: {
        name: categoryName,
        userEmail,
      },
      select: {
        tags: true,
      },
    })

    if (category) {
      // If category exists but has no tags, use default tags if available
      if (category.tags.length === 0 && categoryName === 'Autre') {
        // Update the category with default tags
        await prisma.category.updateMany({
          where: {
            name: categoryName,
            userEmail,
          },
          data: {
            tags: DEFAULT_AUTRE_TAGS,
          },
        })

        console.log(`Initialized default tags for category "${categoryName}" for user ${userEmail}`)
        return NextResponse.json({ tags: DEFAULT_AUTRE_TAGS })
      }

      return NextResponse.json({ tags: category.tags })
    }

    // Return default tags if category doesn't exist at all
    return NextResponse.json({ tags: categoryName === 'Autre' ? DEFAULT_AUTRE_TAGS : [] })
  } catch (error) {
    console.error("Error getting category tags:", error)
    return NextResponse.json({ error: "Failed to get category tags" }, { status: 500 })
  }
}

// POST /api/categories/tags - Save tags for a specific category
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

    if (!Array.isArray(tags)) {
      return NextResponse.json({ error: "Tags must be an array" }, { status: 400 })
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

    // Update the category with new tags
    await prisma.category.update({
      where: {
        id: category.id,
      },
      data: {
        tags,
      },
    })

    return NextResponse.json({ success: true }, { status: 200 })
  } catch (error) {
    console.error("Error saving category tags:", error)
    return NextResponse.json({ error: "Failed to save category tags" }, { status: 500 })
  }
}