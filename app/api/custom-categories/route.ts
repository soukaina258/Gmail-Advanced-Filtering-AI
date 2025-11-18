import { type NextRequest, NextResponse } from "next/server"
import { PrismaClient } from "@/lib/generated/prisma"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"

import { prisma } from "@/lib/prisma"

// GET /api/custom-categories - Get all custom categories for a user
export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const userEmail = session.user.email

    // Get all non-default categories for the user
    const categories = await prisma.category.findMany({
      where: {
        userEmail,
        isDefault: false,
      },
      orderBy: {
        name: "asc",
      },
    })

    // Convert to CustomCategory format
    const customCategories = categories.map((cat) => ({
      id: cat.id,
      name: cat.name,
      color: cat.color,
      bgColor: cat.bgColor,
      borderColor: cat.borderColor,
      createdAt: cat.createdAt.toISOString(),
      description: cat.description || undefined,
      icon: cat.icon || undefined,
    }))

    return NextResponse.json({ categories: customCategories })
  } catch (error) {
    console.error("Error retrieving custom categories:", error)
    return NextResponse.json({ error: "Failed to retrieve custom categories" }, { status: 500 })
  }
}

// POST /api/custom-categories - Save a new custom category
export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const userEmail = session.user.email
    const category = await req.json()

    if (!category.name) {
      return NextResponse.json({ error: "Category name is required" }, { status: 400 })
    }

    // Check if user exists, create if not
    await prisma.user.upsert({
      where: { email: userEmail },
      update: {},
      create: { email: userEmail },
    })

    // Check if category with same name already exists
    const existingCategory = await prisma.category.findFirst({
      where: {
        name: { equals: category.name, mode: "insensitive" },
        userEmail,
      },
    })

    if (existingCategory) {
      return NextResponse.json({ error: `Category "${category.name}" already exists` }, { status: 400 })
    }

    // Create new category
    const newCategory = await prisma.category.create({
      data: {
        name: category.name,
        color: category.color,
        bgColor: category.bgColor,
        borderColor: category.borderColor,
        description: category.description,
        icon: category.icon,
        isDefault: false,
        protected: false,
        tags: [],
        userEmail,
      },
    })

    return NextResponse.json({
      category: {
        id: newCategory.id,
        name: newCategory.name,
        color: newCategory.color,
        bgColor: newCategory.bgColor,
        borderColor: newCategory.borderColor,
        createdAt: newCategory.createdAt.toISOString(),
        description: newCategory.description || undefined,
        icon: newCategory.icon || undefined,
      },
    })
  } catch (error) {
    console.error("Error saving custom category:", error)
    return NextResponse.json({ error: "Failed to save custom category" }, { status: 500 })
  }
}
