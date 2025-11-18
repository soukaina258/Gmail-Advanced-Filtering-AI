import { type NextRequest, NextResponse } from "next/server"
import { PrismaClient } from "@/lib/generated/prisma"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"

import { prisma } from "@/lib/prisma"

// POST /api/email-categories/migrate - Migrate email categories from localStorage to database
export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const userEmail = session.user.email
    const { emailCategories } = await req.json()

    if (!emailCategories || typeof emailCategories !== "object") {
      return NextResponse.json({ error: "Invalid email categories data" }, { status: 400 })
    }

    // Get all categories for this user
    const categories = await prisma.category.findMany({
      where: {
        userEmail,
      },
      select: {
        id: true,
        name: true,
      },
    })

    // Create a map of category name to ID
    const categoryMap = new Map<string, string>()
    categories.forEach((cat) => {
      categoryMap.set(cat.name, cat.id)
    })

    const migratedEmails = []

    // Update each email with its category
    for (const [emailId, categoryName] of Object.entries(emailCategories)) {
      const categoryId = categoryMap.get(categoryName as string)

      if (categoryId) {
        await prisma.email.updateMany({
          where: {
            id: emailId,
            userEmail,
          },
          data: {
            categoryId,
          },
        })
        migratedEmails.push(emailId)
      }
    }

    return NextResponse.json({ success: true, migratedCount: migratedEmails.length })
  } catch (error) {
    console.error("Error migrating email categories from localStorage:", error)
    return NextResponse.json({ error: "Failed to migrate email categories from localStorage" }, { status: 500 })
  }
}
