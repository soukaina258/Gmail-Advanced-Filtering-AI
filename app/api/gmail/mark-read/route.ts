import { NextRequest, NextResponse } from "next/server"
import { getToken } from "next-auth/jwt"
import { markEmailAsReadInGmail } from "@/lib/gmail-actions"
import { prisma } from "@/lib/prisma"
import { verifyAgentToken } from "@/lib/agent-auth"

// POST /api/gmail/mark-read - Mark email as read in Gmail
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
        userEmail: true,
        read: true
      }
    })

    console.log(`🔍 Email data for ${emailId}:`, {
      id: email?.id,
      gmailMessageId: email?.gmailMessageId,
      userEmail: email?.userEmail,
      read: email?.read
    })

    if (!email) {
      return NextResponse.json(
        { error: "Email not found" },
        { status: 404 }
      )
    }

    // Check if we have a valid Gmail message ID
    let gmailMessageId = email.gmailMessageId

    if (!gmailMessageId) {
      console.log(`❌ No Gmail message ID for email ${emailId}`)
      return NextResponse.json(
        { error: "Gmail message ID not available for this email. This email may not have been fetched from Gmail." },
        { status: 400 }
      )
    }

    // If the gmailMessageId looks like a database ID (contains hyphens or starts with 'cm'),
    // try using the email ID instead (for backwards compatibility)
    if (gmailMessageId.includes('-') || gmailMessageId.startsWith('cm')) {
      console.log(`⚠️ Gmail message ID looks like database ID: ${gmailMessageId}, trying email ID: ${email.id}`)
      gmailMessageId = email.id
    }

    // Validate Gmail message ID format (should be a long alphanumeric string)
    if (gmailMessageId.length < 10) {
      console.log(`❌ Invalid Gmail message ID format: ${gmailMessageId}`)
      return NextResponse.json(
        { error: "Invalid Gmail message ID format" },
        { status: 400 }
      )
    }

    // Mark as read in Gmail
    const result = await markEmailAsReadInGmail({
      accessToken,
      messageId: gmailMessageId
    })

    if (!result.success) {
      console.log(`❌ Gmail sync failed for email ${emailId}: ${result.error}`)

      // If the Gmail message doesn't exist, still update the local database
      // This handles cases where emails were deleted from Gmail but still exist locally
      if (result.error?.includes('not found') || result.error?.includes('Invalid id')) {
        console.log(`⚠️ Gmail message not found, updating local database only`)

        const updatedEmail = await prisma.email.update({
          where: { id: emailId },
          data: {
            read: true,
            updatedAt: new Date()
          }
        })

        return NextResponse.json({
          success: true,
          message: "Email marked as read locally (Gmail sync failed)",
          emailId,
          read: updatedEmail.read,
          gmailSyncFailed: true,
          gmailError: result.error
        })
      }

      // For other errors, return the error
      return NextResponse.json(
        { error: `Failed to mark email as read in Gmail: ${result.error}` },
        { status: 500 }
      )
    }

    // Update local database to reflect read status
    const updatedEmail = await prisma.email.update({
      where: { id: emailId },
      data: { 
        read: true,
        updatedAt: new Date()
      }
    })

    console.log(`✅ Email ${emailId} marked as read in both Gmail and database`)

    return NextResponse.json({
      success: true,
      message: "Email marked as read successfully",
      emailId,
      read: updatedEmail.read
    })

  } catch (error) {
    console.error("Mark as read error:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}
