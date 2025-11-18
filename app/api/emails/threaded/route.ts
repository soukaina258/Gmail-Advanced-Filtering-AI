import { NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { groupEmailsByThread } from "@/lib/thread-utils"
import type { Email, PriorityLevel } from "@/lib/types"

// Define a simplified interface for threaded email responses
interface ThreadedEmail {
  id: string
  threadId: string
  subject: string
  sender: string
  preview: string
  date: string
  body: string
  category: string
  priority: PriorityLevel
  read: boolean
  archived: boolean
  trash: boolean
  userEmail: string
  isHandled: boolean
  attachments: {
    id: string
    filename: string
    mimeType: string
    size: number
    attachmentId: string
  }[]
  replyCount: number
}

export async function GET() {
  try {
    const session = await getServerSession(authOptions)

    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const userEmail = session.user.email

    // Fetch all non-trashed emails from last 7 days for the user
    const sevenDaysAgo = new Date()
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)
    
    const emails = await prisma.email.findMany({
      where: {
        userEmail,
        trash: false,
        date: {
          gte: sevenDaysAgo // Only show emails from last 7 days
        }
      },
      include: {
        category: true,
        attachments: true,
        replies: {
          orderBy: { createdAt: "asc" },
        },
      },
      orderBy: {
        date: "desc",
      },
    })

    // Transform all emails to the expected shape
    const transformedEmails: Email[] = emails.map((email) => ({
      id: email.id,
      threadId: email.threadId || email.id,
      subject: email.subject,
      sender: email.sender,
      preview: email.preview,
      date: email.date.toISOString(),
      body: email.body || "",
      category: email.category?.name || "Autre",
      priority: email.priority as PriorityLevel, // Cast to PriorityLevel
      read: email.read,
      archived: email.archived || false,
      trash: email.trash || false,
      userEmail: email.userEmail,
      isHandled: email.isHandled || false,
      attachments:
        email.attachments?.map((att) => ({
          id: att.id,
          filename: att.filename,
          mimeType: att.mimeType,
          size: att.size,
          attachmentId: att.attachmentId,
        })) || [],
      replyCount: email.replies.length,
      // Add missing required properties from Email interface
      sort: () => 0, // Simplified sort function
      length: 0,
      gmailMessageId: email.id,
      isThreaded: false,
      threadSize: 1,
      email: userEmail,
      emails: userEmail, // This seems to be a duplicate of userEmail
      time: email.date.toISOString(),
      categoryId: email.categoryId || "",
      status: "",
      transferred: false,
      isReply: false,
      cc: "",
      headers: [],
      rawHeaders: "",
      hasReplyAttachments: false,
      replyAttachmentCount: 0,
      firstReplyAttachmentName: "",
      parentId: "",
      originalRecipient: "",
      deliveredToParent: "",
      reply: "",
      children: [],
      parent: undefined,
    }))

    // Group all emails by threadId
    const threads = groupEmailsByThread(transformedEmails)

    // Get original message from each thread + rename subject to Re: if needed
    const threadedEmails: ThreadedEmail[] = Object.values(threads).map((thread) => {
      const sortedThread = thread.sort(
        (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
      )
      const original = sortedThread[0]
      const hasReplies = thread.length > 1

      return {
        id: original.id,
        threadId: original.threadId,
        subject:
          hasReplies && !original.subject.startsWith("Re:")
            ? `Re: ${original.subject}`
            : original.subject,
        sender: original.sender,
        preview: original.preview,
        date: original.date,
        body: original.body || "", // Ensure body is always a string
        category: original.category || "Autre",
        priority: original.priority,
        read: original.read,
        archived: original.archived || false, // Ensure it's always a boolean
        trash: original.trash || false, // Ensure it's always a boolean
        userEmail: original.userEmail,
        isHandled: original.isHandled,
        attachments: original.attachments || [],
        replyCount: thread.length - 1,
      }
    })

    return NextResponse.json({
      emails: threadedEmails,
      threadCount: Object.keys(threads).length,
      totalEmails: transformedEmails.length,
    })
  } catch (error) {
    console.error("❌ Error fetching threaded emails:", error)
    return NextResponse.json({ error: "Failed to fetch emails" }, { status: 500 })
  }
}