import { type NextRequest, NextResponse } from "next/server"
import { PrismaClient } from "@/lib/generated/prisma"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"

import { prisma } from "@/lib/prisma"

// POST /api/custom-categories/migrate - Migrate custom categories from localStorage to database
export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const userEmail = session.user.email
    const { customCategories } = await req.json()

    if (!Array.isArray(customCategories)) {
      return NextResponse.json({ error: "Invalid custom categories data" }, { status: 400 })
    }

    // Check if user exists, create if not
    await prisma.user.upsert({
      where: { email: userEmail },
      update: {},
      create: { email: userEmail },
    })

    const migratedCategories = []

    // Create each custom category in the database
    for (const cat of customCategories) {
      // Check if category already exists
      const existingCategory = await prisma.category.findFirst({
        where: {
          name: { equals: cat.name, mode: "insensitive" },
          userEmail,
        },
      })

      if (!existingCategory) {
        await prisma.category.create({
          data: {
            name: cat.name,
            color: cat.color,
            bgColor: cat.bgColor,
            borderColor: cat.borderColor,
            isDefault: false,
            protected: false,
            tags: [],
            userEmail,
            createdAt: new Date(cat.createdAt),
          },
        })
        migratedCategories.push(cat.name)
      }
    }

    return NextResponse.json({ success: true, migratedCategories })
  } catch (error) {
    console.error("Error migrating custom categories from localStorage:", error)
    return NextResponse.json({ error: "Failed to migrate custom categories from localStorage" }, { status: 500 })
  }
}
