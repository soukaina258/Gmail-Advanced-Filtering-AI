import { type NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"

export async function GET(
  request: NextRequest,
  { params }: { params: { emailId: string } }
) {
  try {
    const session = await getServerSession(authOptions)
    
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 })
    }

    const userEmail = session.user.email
    const emailId = params.emailId

    // Get the specific email
    const email = await prisma.email.findUnique({
      where: { id: emailId },
      include: {
        category: true,
        attachments: true,
      }
    })

    if (!email) {
      return NextResponse.json({ error: "Email not found" }, { status: 404 })
    }

    // Check if user has access to this email
    if (email.userEmail !== userEmail) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 })
    }

    // Find all emails with the same threadId
    const threadEmails = await prisma.email.findMany({
      where: {
        threadId: email.threadId,
        userEmail: userEmail,
      },
      select: {
        id: true,
        threadId: true,
        subject: true,
        sender: true,
        date: true,
        gmailMessageId: true,
      },
      orderBy: {
        date: 'asc'
      }
    })

    // Find emails with similar subjects (potential thread candidates)
    const similarSubjectEmails = await prisma.email.findMany({
      where: {
        userEmail: userEmail,
        subject: {
          contains: email.subject.replace(/^(Re:|Fwd:|FW:)\s*/i, ''),
          mode: 'insensitive'
        },
        id: { not: emailId }
      },
      select: {
        id: true,
        threadId: true,
        subject: true,
        sender: true,
        date: true,
        gmailMessageId: true,
      },
      orderBy: {
        date: 'asc'
      }
    })

    return NextResponse.json({
      email: {
        id: email.id,
        threadId: email.threadId,
        subject: email.subject,
        sender: email.sender,
        date: email.date,
        gmailMessageId: email.gmailMessageId,
        userEmail: email.userEmail,
      },
      threadAnalysis: {
        threadId: email.threadId,
        threadEmailsCount: threadEmails.length,
        threadEmails: threadEmails,
        similarSubjectEmailsCount: similarSubjectEmails.length,
        similarSubjectEmails: similarSubjectEmails,
      },
      debug: {
        isThreadIdSameAsEmailId: email.threadId === email.id,
        hasGmailMessageId: !!email.gmailMessageId,
        gmailMessageIdSameAsEmailId: email.gmailMessageId === email.id,
      }
    })

  } catch (error) {
    console.error("❌ Error in email debug endpoint:", error)
    return NextResponse.json({ error: "Failed to fetch email debug info" }, { status: 500 })
  }
}
