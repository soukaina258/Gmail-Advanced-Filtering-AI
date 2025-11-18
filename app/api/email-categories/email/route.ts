import { type NextRequest, NextResponse } from "next/server"
import { PrismaClient } from "@/lib/generated/prisma"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"

import { prisma } from "@/lib/prisma"

// GET /api/email-categories/email?id=emailId - Get category for an email
export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const userEmail = session.user.email
    const { searchParams } = new URL(req.url)
    const emailId = searchParams.get("id")

    if (!emailId) {
      return NextResponse.json({ error: "Email ID is required" }, { status: 400 })
    }

    // Get the email with its category
    const email = await prisma.email.findFirst({
      where: {
        id: emailId,
        userEmail,
      },
      select: {
        category: {
          select: {
            name: true,
          },
        },
      },
    })

    return NextResponse.json({ category: email?.category?.name || null })
  } catch (error) {
    console.error("Error retrieving email category:", error)
    return NextResponse.json({ error: "Failed to retrieve email category" }, { status: 500 })
  }
}

// DELETE /api/email-categories/email - Delete category for an email
export async function DELETE(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const userEmail = session.user.email
    const { emailId } = await req.json()

    if (!emailId) {
      return NextResponse.json({ error: "Email ID is required" }, { status: 400 })
    }

    // Update the email to remove the category
    await prisma.email.update({
      where: {
        id: emailId,
      },
      data: {
        categoryId: null,
      },
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error deleting email category:", error)
    return NextResponse.json({ error: "Failed to delete email category" }, { status: 500 })
  }
}
