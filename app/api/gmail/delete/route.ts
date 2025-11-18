import { NextRequest, NextResponse } from "next/server"
import { getToken } from "next-auth/jwt"
import { deleteEmailInGmail } from "@/lib/gmail-actions"
import { prisma } from "@/lib/prisma"
import { verifyAgentToken } from "@/lib/agent-auth"

// POST /api/gmail/delete - Delete email in Gmail (move to trash)
export async function POST(req: NextRequest) {
  try {
    const { emailId } = await req.json()

    if (!emailId) {
      return NextResponse.json(
        { error: "Email ID is required" },
        { status: 400 }
      )
    }

    // Check for agent authentication first
    const agentAuth = await verifyAgentToken(req)
    let accessToken: string | undefined

    if (agentAuth.success) {
      // Agent request - get access token from session
      const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET })
      accessToken = token?.accessToken as string
    } else {
      // Regular user request - get access token from session
      const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET })
      accessToken = token?.accessToken as string
    }

    if (!accessToken) {
      return NextResponse.json(
        { error: "No access token available" },
        { status: 401 }
      )
    }

    // Get the email from database to get Gmail message ID
    const email = await prisma.email.findUnique({
      where: { id: emailId },
      select: { 
        id: true, 
        gmailMessageId: true, 
        userEmail: true 
      }
    })

    if (!email) {
      return NextResponse.json(
        { error: "Email not found" },
        { status: 404 }
      )
    }

    if (!email.gmailMessageId) {
      return NextResponse.json(
        { error: "Gmail message ID not available" },
        { status: 400 }
      )
    }

    // Delete in Gmail (move to trash)
    const result = await deleteEmailInGmail({
      accessToken,
      messageId: email.gmailMessageId
    })

    if (!result.success) {
      return NextResponse.json(
        { error: `Failed to delete email in Gmail: ${result.error}` },
        { status: 500 }
      )
    }

    // Update local database to reflect deleted status
    const updatedEmail = await prisma.email.update({
      where: { id: emailId },
      data: { 
        trash: true,
        updatedAt: new Date()
      }
    })

    console.log(`✅ Email ${emailId} moved to trash in both Gmail and database`)

    return NextResponse.json({
      success: true,
      message: "Email deleted successfully",
      emailId,
      trash: updatedEmail.trash
    })

  } catch (error) {
    console.error("Delete email error:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}
