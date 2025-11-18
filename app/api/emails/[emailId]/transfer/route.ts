import { NextRequest, NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { prisma } from "@/lib/prisma"

// POST: Mark email as transferred
export async function POST(
  req: NextRequest,
  context: Promise<{ params: { emailId: string } }>
) {
  try {
    const { params } = await context
    const { emailId } = await params
    
    const session = await getServerSession(authOptions)
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const userEmail = session.user.email

    // Verify the email belongs to the user
    const email = await prisma.email.findFirst({
      where: {
        id: emailId,
        userEmail,
      },
    })

    if (!email) {
      return NextResponse.json({ error: "Email not found" }, { status: 404 })
    }

    // Mark email as transferred
    const updatedEmail = await prisma.email.update({
      where: { id: emailId },
      data: {
        transferred: true,
        transferredAt: new Date(),
      },
    })

    return NextResponse.json({
      success: true,
      transferred: updatedEmail.transferred,
      transferredAt: updatedEmail.transferredAt?.toISOString(),
    })
  } catch (error) {
    console.error("Error marking email as transferred:", error)
    return NextResponse.json(
      { error: "Failed to mark email as transferred" },
      { status: 500 }
    )
  }
}

// DELETE: Remove transferred status
export async function DELETE(
  req: NextRequest,
  context: Promise<{ params: { emailId: string } }>
) {
  try {
    const { params } = await context
    const { emailId } = await params
    
    const session = await getServerSession(authOptions)
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const userEmail = session.user.email

    // Verify the email belongs to the user
    const email = await prisma.email.findFirst({
      where: {
        id: emailId,
        userEmail,
      },
    })

    if (!email) {
      return NextResponse.json({ error: "Email not found" }, { status: 404 })
    }

    // Remove transferred status
    const updatedEmail = await prisma.email.update({
      where: { id: emailId },
      data: {
        transferred: false,
        transferredAt: null,
      },
    })

    return NextResponse.json({
      success: true,
      transferred: updatedEmail.transferred,
      transferredAt: null,
    })
  } catch (error) {
    console.error("Error removing transferred status:", error)
    return NextResponse.json(
      { error: "Failed to remove transferred status" },
      { status: 500 }
    )
  }
}
