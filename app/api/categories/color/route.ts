import { type NextRequest, NextResponse } from "next/server"
import { PrismaClient } from "@/lib/generated/prisma"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { getDefaultColorForCategory } from "@/lib/category-constants"

import { prisma } from "@/lib/prisma"

// GET /api/categories/color?name=CategoryName - Get color for a specific category
export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const userEmail = session.user.email
    const { searchParams } = new URL(req.url)
    const categoryName = searchParams.get("name")

    if (!categoryName) {
      return NextResponse.json({
        color: getDefaultColorForCategory('Autre'),
      })
    }

    // Find the category
    const category = await prisma.category.findFirst({
      where: {
        name: categoryName,
        userEmail,
      },
    })

    if (category) {
      return NextResponse.json({
        color: {
          text: category.color,
          bg: category.bgColor,
          border: category.borderColor,
        },
      })
    }

    return NextResponse.json({
      color: getDefaultColorForCategory(categoryName),
    })
  } catch (error) {
    console.error("Error getting category color:", error)
    return NextResponse.json({ error: "Failed to get category color" }, { status: 500 })
  }
}
