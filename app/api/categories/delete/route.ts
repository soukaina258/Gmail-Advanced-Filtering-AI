import { type NextRequest, NextResponse } from "next/server"
import { PrismaClient } from "@/lib/generated/prisma"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { PROTECTED_CATEGORIES } from "@/lib/category-constants"

import { prisma } from "@/lib/prisma"
// POST /api/categories/delete - Delete a category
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

    // Check if this is a protected category
    if (PROTECTED_CATEGORIES.includes(categoryName)) {
      return NextResponse.json({ error: `Category "${categoryName}" cannot be deleted` }, { status: 400 })
    }

    // Find the category
    const category = await prisma.category.findFirst({
      where: {
        name: categoryName,
        userEmail,
      },
    })

    if (!category) {
      return NextResponse.json({ error: `Category "${categoryName}" does not exist` }, { status: 404 })
    }

    // Check if it's protected in the database
    if (category.protected) {
      return NextResponse.json({ error: `Category "${categoryName}" cannot be deleted` }, { status: 400 })
    }

    // Find the "Autre" category
    const autreCategory = await prisma.category.findFirst({
      where: {
        name: "Autre",
        userEmail,
      },
    })

    if (!autreCategory) {
      return NextResponse.json({ error: `Default "Autre" category not found` }, { status: 500 })
    }

    // Reassign all emails from this category to "Autre"
    await prisma.email.updateMany({
      where: {
        categoryId: category.id,
        userEmail,
      },
      data: {
        categoryId: autreCategory.id,
      },
    })

    // Delete the category
    await prisma.category.delete({
      where: {
        id: category.id,
      },
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error deleting category:", error)
    return NextResponse.json({ error: "Failed to delete category" }, { status: 500 })
  }
}
