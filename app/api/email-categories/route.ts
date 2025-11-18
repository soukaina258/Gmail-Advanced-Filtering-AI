import { type NextRequest, NextResponse } from "next/server"
import { PrismaClient } from "@/lib/generated/prisma"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"

import { prisma } from "@/lib/prisma"

// GET /api/email-categories - Get all email categories for a user
export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const userEmail = session.user.email

    // Get all emails with their categories for this user
    const emails = await prisma.email.findMany({
      where: {
        userEmail,
      },
      select: {
        id: true,
        category: {
          select: {
            name: true,
          },
        },
      },
    })

    // Build a map of email ID to category name
    const emailCategories: Record<string, string> = {}

    emails.forEach((email) => {
      if (email.category) {
        emailCategories[email.id] = email.category.name
      }
    })

    return NextResponse.json({ emailCategories })
  } catch (error) {
    console.error("Error retrieving email categories:", error)
    return NextResponse.json({ error: "Failed to retrieve email categories" }, { status: 500 })
  }
}

// POST /api/email-categories - Save a category for an email
export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const userEmail = session.user.email
    const { emailId, categoryName } = await req.json()

    if (!emailId) {
      return NextResponse.json({ error: "Email ID is required" }, { status: 400 })
    }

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
      return NextResponse.json({ error: `Category "${categoryName}" not found` }, { status: 404 })
    }

    // Update the email with the new category
    await prisma.email.update({
      where: {
        id: emailId,
      },
      data: {
        categoryId: category.id,
      },
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error saving email category:", error)
    return NextResponse.json({ error: "Failed to save email category" }, { status: 500 })
  }
}
