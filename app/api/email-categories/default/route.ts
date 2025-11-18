import { type NextRequest, NextResponse } from "next/server"
import { PrismaClient } from "@/lib/generated/prisma"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"

import { prisma } from "@/lib/prisma"

// POST /api/email-categories/default - Set default category for emails without a category
export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const userEmail = session.user.email
    const { defaultCategory = "Autre" } = await req.json()

    // Find the default category
    const category = await prisma.category.findFirst({
      where: {
        name: defaultCategory,
        userEmail,
      },
    })

    if (!category) {
      return NextResponse.json({ error: `Default category "${defaultCategory}" not found` }, { status: 404 })
    }

    // Update all emails without a category
    const result = await prisma.email.updateMany({
      where: {
        userEmail,
        categoryId: null,
      },
      data: {
        categoryId: category.id,
      },
    })

    return NextResponse.json({ success: true, updatedCount: result.count })
  } catch (error) {
    console.error("Error setting default category for uncategorized emails:", error)
    return NextResponse.json({ error: "Failed to set default category for uncategorized emails" }, { status: 500 })
  }
}
