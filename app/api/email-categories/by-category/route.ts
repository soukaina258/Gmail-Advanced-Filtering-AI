import { type NextRequest, NextResponse } from "next/server"
import { PrismaClient } from "@/lib/generated/prisma"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"

import { prisma } from "@/lib/prisma"

// GET /api/email-categories/by-category?name=categoryName - Get all emails with a specific category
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
      return NextResponse.json({ error: "Category name is required" }, { status: 400 })
    }

    // Find the category by name
    const category = await prisma.category.findFirst({
      where: {
        name: categoryName,
        userEmail,
      },
    })

    if (!category) {
      return NextResponse.json({ emailIds: [] })
    }

    // Get all emails with this category
    const emails = await prisma.email.findMany({
      where: {
        userEmail,
        categoryId: category.id,
      },
      select: {
        id: true,
      },
    })

    return NextResponse.json({ emailIds: emails.map((email) => email.id) })
  } catch (error) {
    console.error("Error retrieving emails by category:", error)
    return NextResponse.json({ error: "Failed to retrieve emails by category" }, { status: 500 })
  }
}
