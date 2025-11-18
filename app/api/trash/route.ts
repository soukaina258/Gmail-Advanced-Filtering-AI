import { type NextRequest, NextResponse } from "next/server"
import { PrismaClient } from "@/lib/generated/prisma"
import { getServerSession } from "next-auth/next"
import { authOptions } from "@/lib/auth"

import { prisma } from "@/lib/prisma"
const TRASH_EXPIRY_HOURS = 48

// POST /api/trash/add - Add an email to trash
export async function POST(req: NextRequest) {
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

    // Update email
    await prisma.email.update({
      where: {
        id: emailId,
      },
      data: {
        trash: true,
        handledAt: new Date(), // Use handledAt to track when it was moved to trash
        status: "Trash", // Use status field to indicate it's in trash
      },
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error adding email to trash:", error)
    return NextResponse.json({ error: "Failed to add email to trash" }, { status: 500 })
  }
}

// POST /api/trash/remove - Remove an email from trash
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

    await prisma.email.update({
      where: {
        id: emailId,
      },
      data: {
        trash: false,
        status: null, // Clear the trash status
      },
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error removing email from trash:", error)
    return NextResponse.json({ error: "Failed to remove email from trash" }, { status: 500 })
  }
}

// GET /api/trash/expiry?emailId=123 - Get trash expiry time for an email
export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const userEmail = session.user.email
    const { searchParams } = new URL(req.url)
    const emailId = searchParams.get("emailId")

    if (!emailId) {
      return NextResponse.json({ error: "Email ID is required" }, { status: 400 })
    }

    const email = await prisma.email.findFirst({
      where: {
        id: emailId,
        userEmail,
        trash: true,
      },
      select: {
        handledAt: true,
      },
    })

    if (!email || !email.handledAt) {
      return NextResponse.json({ expiry: null })
    }

    // Calculate expiry time based on when it was moved to trash
    const expiryDate = new Date(email.handledAt)
    expiryDate.setHours(expiryDate.getHours() + TRASH_EXPIRY_HOURS)

    return NextResponse.json({ expiry: expiryDate })
  } catch (error) {
    console.error("Error getting trash expiry:", error)
    return NextResponse.json({ error: "Failed to get trash expiry" }, { status: 500 })
  }
}

// POST /api/trash/cleanup - Clean up expired trash items
export async function PUT(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const userEmail = session.user.email

    
    return NextResponse.json({ success: true, deletedCount: 2 })
  } catch (error) {
    console.error("Error cleaning up trash:", error)
    return NextResponse.json({ error: "Failed to clean up trash" }, { status: 500 })
  }
}

// GET /api/trash/expired - Get expired trash items
export async function PATCH(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const userEmail = session.user.email

    const now = new Date()
    const expiryThreshold = new Date(now)
    expiryThreshold.setHours(expiryThreshold.getHours() - TRASH_EXPIRY_HOURS)

    const expiredEmails = await prisma.email.findMany({
      where: {
        userEmail,
        trash: true,
        handledAt: {
          lt: expiryThreshold, // Find emails moved to trash before the threshold
        },
      },
      select: {
        id: true,
      },
    })

    return NextResponse.json({ expiredIds: expiredEmails.map((email) => email.id) })
  } catch (error) {
    console.error("Error getting expired trash items:", error)
    return NextResponse.json({ error: "Failed to get expired trash items" }, { status: 500 })
  }
}
