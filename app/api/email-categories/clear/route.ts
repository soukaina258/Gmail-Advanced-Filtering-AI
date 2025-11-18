import { type NextRequest, NextResponse } from "next/server"
import { PrismaClient } from "@/lib/generated/prisma"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"

import { prisma } from "@/lib/prisma"

// POST /api/email-categories/clear - Clear all email categories for a user
export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const userEmail = session.user.email

    // Update all emails to remove their category
    await prisma.email.updateMany({
      where: {
        userEmail,
      },
      data: {
        categoryId: null,
      },
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error clearing email categories:", error)
    return NextResponse.json({ error: "Failed to clear email categories" }, { status: 500 })
  }
}
