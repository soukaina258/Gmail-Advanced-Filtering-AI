import { NextRequest, NextResponse } from "next/server"
import { getToken } from "next-auth/jwt"
import { archiveEmailInGmail } from "@/lib/gmail-actions"
import { prisma } from "@/lib/prisma"
import { verifyAgentToken } from "@/lib/agent-auth"

// POST /api/gmail/archive - Archive email in Gmail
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

    // Archive in Gmail
    const result = await archiveEmailInGmail({
      accessToken,
      messageId: email.gmailMessageId
    })

    if (!result.success) {
      return NextResponse.json(
        { error: `Failed to archive email in Gmail: ${result.error}` },
        { status: 500 }
      )
    }

    // Update local database to reflect archived status
    const updatedEmail = await prisma.email.update({
      where: { id: emailId },
      data: { 
        archived: true,
        updatedAt: new Date()
      }
    })

    console.log(`✅ Email ${emailId} archived in both Gmail and database`)

    return NextResponse.json({
      success: true,
      message: "Email archived successfully",
      emailId,
      archived: updatedEmail.archived
    })

  } catch (error) {
    console.error("Archive email error:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}
