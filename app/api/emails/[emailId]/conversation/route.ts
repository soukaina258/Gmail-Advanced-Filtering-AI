import { type NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { verifyAgentToken, hasAgentEmailAccess, getAgentAccessibleEmailAddresses } from "@/lib/agent-auth"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { cleanGmailQuotedContent, extractNewEmailContent, isEmailReply, getConversationDepth } from "@/lib/thread-utils"

/**
 * Deduplicates emails in a thread based on gmailMessageId and content similarity
 * This prevents showing the same email multiple times in the conversation view
 */
function deduplicateThreadEmails(emails: any[]): any[] {
  const seen = new Set<string>()
  const deduplicatedEmails: any[] = []

  for (const email of emails) {
    // Create multiple unique keys to check for duplicates
    const keys: string[] = []

    // Primary key: gmailMessageId (most reliable)
    if (email.gmailMessageId) {
      keys.push(`gmail:${email.gmailMessageId}`)
    }

    // Secondary key: email ID (database ID)
    keys.push(`id:${email.id}`)

    // Tertiary key: content-based hash for emails without proper IDs
    const bodyPreview = (email.body || '').replace(/\s+/g, ' ').trim().substring(0, 200)
    const contentKey = `content:${email.subject}_${email.sender}_${bodyPreview}`
    keys.push(contentKey)

    // Additional key: message ID header if available
    if (email.headers) {
      try {
        const messageIdHeader = email.headers.find((h: any) => h.name?.toLowerCase() === 'message-id')
        if (messageIdHeader?.value) {
          keys.push(`message-id:${messageIdHeader.value}`)
        }
      } catch (e) {
        // Ignore errors in header parsing
      }
    }

    // Check if any of the keys have been seen before
    const isDuplicate = keys.some(key => seen.has(key))

    if (!isDuplicate) {
      // Add all keys to the seen set
      keys.forEach(key => seen.add(key))
      deduplicatedEmails.push(email)
      console.log(`✅ DEDUPE: Added email ${email.id} (keys: ${keys.map(k => k.substring(0, 30)).join(', ')})`)
    } else {
      console.log(`🔄 DEDUPE: Skipping duplicate email ${email.id} (matched key: ${keys.find(k => seen.has(k))?.substring(0, 50)}...)`)
    }
  }

  return deduplicatedEmails
}

export async function GET(request: NextRequest) {
  try {
    const match = request.nextUrl.pathname.match(/\/api\/emails\/([^/]+)\/conversation/)
    const emailId = match?.[1]

    if (!emailId) {
      return NextResponse.json({ error: "Email ID is required" }, { status: 400 })
    }

    console.log(`🔍 Fetching conversation for email ID: ${emailId}`)

    // Check authentication and permissions
    const agentAuth = await verifyAgentToken(request)
    const session = await getServerSession(authOptions)

    if (!agentAuth.success && !session?.user?.email) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      )
    }

    // First, get the clicked email to find its threadId
    const clickedEmail = await prisma.email.findUnique({
      where: { id: emailId },
      select: { threadId: true, userEmail: true, sender: true, date: true },
    })

    if (!clickedEmail) {
      return NextResponse.json({ error: "Email not found" }, { status: 404 })
    }

    // Check agent access permissions
    if (agentAuth.success) {
      // Get all accessible email addresses for this agent
      const accessibleEmailAddresses = await getAgentAccessibleEmailAddresses(
        agentAuth.agent!.id,
        'canRead'
      )

      // Check if the email's userEmail is in the accessible addresses
      const hasAccess = accessibleEmailAddresses.includes(clickedEmail.userEmail)

      if (!hasAccess) {
        console.log(`🚫 Agent ${agentAuth.agent!.id} denied access to email ${emailId} from ${clickedEmail.userEmail}`)
        console.log(`📧 Agent accessible emails:`, accessibleEmailAddresses)
        return NextResponse.json(
          { error: "Access denied: You don't have permission to view this email conversation" },
          { status: 403 }
        )
      }
    } else {
      // For regular users, they can only access their own emails
      if (session!.user!.email !== clickedEmail.userEmail) {
        return NextResponse.json(
          { error: "Access denied: You can only access your own email conversations" },
          { status: 403 }
        )
      }
    }

    console.log(`📧 Found threadId: ${clickedEmail.threadId}`)

    // FIXED: Only use threadId for grouping. If an email doesn't have a proper threadId, 
    // treat it as a standalone conversation.
    let threadEmails
    if (clickedEmail.threadId && clickedEmail.threadId !== emailId) {
      // Normal case: Get all emails with the same threadId
      console.log(`✅ Using threadId to group emails: ${clickedEmail.threadId}`)
      threadEmails = await prisma.email.findMany({
        where: {
          threadId: clickedEmail.threadId,
          userEmail: clickedEmail.userEmail,
        },
        include: {
          category: true,
          attachments: true,
          replies: {
            orderBy: {
              createdAt: "asc",
            },
          },
        },
        orderBy: {
          date: "asc",
        },
      })
    } else {
      // If threadId is missing or equals emailId, this is a standalone email
      // Just return this single email as the conversation
      console.log(`⚠️ Thread ID missing or same as email ID - treating as standalone email`)
      
      const currentEmailFull = await prisma.email.findUnique({
        where: { id: emailId },
        include: {
          category: true,
          attachments: true,
          replies: {
            orderBy: {
              createdAt: "asc",
            },
          },
        },
      })
      
      if (!currentEmailFull) {
        console.log(`❌ Current email not found`)
        return NextResponse.json({ error: "Current email not found" }, { status: 404 })
      }
      
      threadEmails = [currentEmailFull]
    }

    console.log(`📬 Found ${threadEmails.length} emails in thread`)
    console.log(`📬 Thread emails:`, threadEmails.map(e => ({ 
      id: e.id, 
      subject: e.subject, 
      date: e.date, 
      sender: e.sender,
      threadId: e.threadId,
      gmailMessageId: e.gmailMessageId 
    })))
    
    // Additional debugging for duplicate detection
    if (threadEmails.length > 1) {
      console.log(`🔍 THREAD DEBUG: Checking for potential duplicates in thread ${clickedEmail.threadId}`)
      const senderCounts = threadEmails.reduce((acc, email) => {
        acc[email.sender] = (acc[email.sender] || 0) + 1
        return acc
      }, {} as Record<string, number>)
      console.log(`📊 THREAD DEBUG: Sender counts:`, senderCounts)
      
      const duplicateSenders = Object.entries(senderCounts).filter(([sender, count]) => count > 1)
      if (duplicateSenders.length > 0) {
        console.log(`⚠️ THREAD DEBUG: Potential duplicates detected:`, duplicateSenders)
        duplicateSenders.forEach(([sender, count]) => {
          const duplicateEmails = threadEmails.filter(e => e.sender === sender)
          console.log(`🔍 THREAD DEBUG: ${count} emails from ${sender}:`, duplicateEmails.map(e => ({
            id: e.id,
            date: e.date,
            gmailMessageId: e.gmailMessageId,
            bodyPreview: e.body?.substring(0, 100) + '...'
          })))
        })
      }
    }
    
    if (threadEmails.length === 1) {
      console.log(`⚠️ Only 1 email found - this might indicate a threading issue`)
      console.log(`🔍 Current email threadId: ${clickedEmail.threadId}`)
      console.log(`🔍 Current email sender: ${clickedEmail.sender}`)
    }
    
    // Additional debugging for thread structure
    if (threadEmails.length > 1) {
      console.log(`✅ Found multiple emails in thread - threading is working`)
      const subjects = threadEmails.map(e => e.subject)
      console.log(`📧 Subjects in thread:`, subjects)
    }

    if (threadEmails.length === 0) {
      return NextResponse.json({ error: "No emails found in thread" }, { status: 404 })
    }

    // ✅ Determine the original email and replies based on chronology
    const userEmail = clickedEmail.userEmail

    // ✅ DEDUPLICATE: Remove duplicate emails based on gmailMessageId or content similarity
    console.log(`🔍 Thread emails before deduplication:`, threadEmails.map(e => ({
      id: e.id,
      gmailMessageId: e.gmailMessageId,
      subject: e.subject.substring(0, 50),
      sender: e.sender.substring(0, 30),
      date: e.date
    })))

    const deduplicatedEmails = deduplicateThreadEmails(threadEmails)
    console.log(`🔍 Deduplicated ${threadEmails.length} emails to ${deduplicatedEmails.length} unique emails`)

    console.log(`🔍 Thread emails after deduplication:`, deduplicatedEmails.map(e => ({
      id: e.id,
      gmailMessageId: e.gmailMessageId,
      subject: e.subject.substring(0, 50),
      sender: e.sender.substring(0, 30),
      date: e.date
    })))

    // The original email is ALWAYS the chronologically first email in the thread
    const originalEmail = deduplicatedEmails[0]

    // ✅ All other emails in the thread are replies (both from external senders and user)
    const emailReplies = deduplicatedEmails.filter(
      (email) => email.id !== originalEmail.id
    )

    // Calculate reply attachment metadata
    const allUserReplies = deduplicatedEmails
      .flatMap((email) => email.replies)
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())

    // Count total reply attachments and get first attachment name
    let replyAttachmentCount = 0
    let firstReplyAttachmentName = ""

    allUserReplies.forEach((reply) => {
      if (reply.attachments) {
        try {
          const attachments = Array.isArray(reply.attachments)
            ? reply.attachments
            : JSON.parse(reply.attachments as string)

          if (attachments && attachments.length > 0) {
            replyAttachmentCount += attachments.length
            if (!firstReplyAttachmentName) {
              firstReplyAttachmentName = attachments[0].name || ""
            }
          }
        } catch (e) {
          console.warn(`Failed to parse reply attachments:`, e)
        }
      }
    })

    console.log(`💬 Thread structure:`)
    console.log(`  - Original: ${originalEmail.id} from ${originalEmail.sender}`)
    console.log(`  - ALL email replies in thread: ${emailReplies.length}`)
    console.log(`  - User replies (sent via app): ${allUserReplies.length}`)
    console.log(`  - Total thread emails: ${threadEmails.length}`)

    // Transform the original email data
    const transformedEmail = {
      id: originalEmail.id,
      threadId: originalEmail.threadId,
      subject: originalEmail.subject,
      sender: originalEmail.sender,
      preview: originalEmail.preview,
      time: originalEmail.date.toISOString(),
      date: originalEmail.date.toISOString(),
      body: originalEmail.body,
      category: originalEmail.category?.name || "Autre",
      categoryId: originalEmail.categoryId || "",
      priority: originalEmail.priority,
      read: originalEmail.read,
      archived: originalEmail.archived || false,
      trash: originalEmail.trash || false,
      userEmail: originalEmail.userEmail,
      isHandled: originalEmail.isHandled || false,
      reply: "",
      attachments:
        originalEmail.attachments?.map((att: any) => ({
          id: att.id,
          filename: att.filename,
          mimeType: att.mimeType,
          size: att.size,
          attachmentId: att.attachmentId,
          data: att.data ? att.data.toString("base64") : undefined,
        })) || undefined,
      replyCount: allUserReplies.length,
      threadSize: deduplicatedEmails.length,
      // ✅ Add reply attachment metadata
      hasReplyAttachments: replyAttachmentCount > 0,
      replyAttachmentCount: replyAttachmentCount,
      firstReplyAttachmentName: firstReplyAttachmentName,
    }

    // ✅ Transform email replies (ALL other emails in the thread, whether from external senders or user)
    const transformedEmailReplies = emailReplies.map((email) => {
      // Clean the email content to remove quoted replies
      const { cleanContent, hasQuotedContent, quotedContentRemoved } = extractNewEmailContent(email.body || '')
      const conversationDepth = getConversationDepth(email.body || '')
      const isReply = isEmailReply(email.subject || '', email.body || '')
      
      return {
        id: email.id,
        sender: email.sender,
        body: email.body, // Keep original body for fallback
        cleanBody: cleanContent, // Clean content without quoted replies
        date: email.date.toISOString(),
        isEmailReply: true, // Flag to distinguish from user replies (which are stored separately in replies table)
        hasQuotedContent,
        conversationDepth,
        isReply,
        attachments: email.attachments?.map((att: any) => ({
          id: att.id,
          filename: att.filename,
          mimeType: att.mimeType,
          size: att.size,
          attachmentId: att.attachmentId,
          data: att.data ? att.data.toString("base64") : undefined,
        })) || [],
      }
    })

    // ✅ Transform user replies with CC and attachments (these are replies sent through the app)
    const transformedUserReplies = allUserReplies.map((reply) => {
      // Parse attachments from JSON if it exists
      let attachments = []
      if (reply.attachments) {
        try {
          attachments = Array.isArray(reply.attachments) ? reply.attachments : JSON.parse(reply.attachments as string)
        } catch (e) {
          console.warn(`Failed to parse attachments for reply ${reply.id}:`, e)
          attachments = []
        }
      }

      return {
        id: reply.id,
        emailId: reply.emailId,
        body: reply.body,
        cc: reply.cc || null, // ✅ Include CC field
        createdAt: reply.createdAt.toISOString(),
        isEmailReply: false, // Flag to distinguish from email replies
        attachments: attachments, // ✅ Include parsed attachments
      }
    })

    // ✅ Combine and sort ALL replies chronologically (both email replies and user replies)
    // ⚠️ IMPORTANT: Avoid duplicates by checking if an email reply corresponds to a user reply
    const userReplyTimestamps = new Set(transformedUserReplies.map(r => new Date(r.createdAt).getTime()))

    // Filter out email replies that might be duplicates of user replies (within 5 second window)
    const filteredEmailReplies = transformedEmailReplies.filter(emailReply => {
      const emailTimestamp = new Date(emailReply.date).getTime()
      // Check if there's a user reply within 5 seconds of this email reply
      const isDuplicate = Array.from(userReplyTimestamps).some(userTimestamp =>
        Math.abs(emailTimestamp - userTimestamp) < 5000 // 5 second window
      )
      if (isDuplicate) {
        console.log(`🔍 Filtering out potential duplicate email reply: ${emailReply.id} (${emailReply.date})`)
      }
      return !isDuplicate
    })

    const allReplies = [
      // Include filtered email replies from the thread (excluding potential user reply duplicates)
      ...filteredEmailReplies.map((r) => ({
        ...r,
        timestamp: new Date(r.date).getTime(),
        type: "email" as const,
        sender: r.sender,
        date: r.date,
        body: r.body,
        cleanBody: r.cleanBody,
        hasQuotedContent: r.hasQuotedContent,
        conversationDepth: r.conversationDepth,
        isReply: r.isReply,
        attachments: r.attachments,
      })),
      // Include user replies sent through the app
      ...transformedUserReplies.map((r) => ({
        ...r,
        timestamp: new Date(r.createdAt).getTime(),
        type: "user" as const,
        cc: r.cc,
        attachments: r.attachments,
      })),
    ].sort((a, b) => a.timestamp - b.timestamp)

    console.log(`✅ Returning conversation with ${allReplies.length} total replies (excluding original)`)
    console.log(`📧 Email replies in thread (before filtering): ${transformedEmailReplies.length}`)
    console.log(`📧 Email replies in thread (after filtering): ${filteredEmailReplies.length}`)
    console.log(`📧 User replies: ${transformedUserReplies.length}`)
    console.log(
      `📎 User replies with attachments:`,
      transformedUserReplies.filter((r) => r.attachments && r.attachments.length > 0).length,
    )
    console.log(`📧 User replies with CC:`, transformedUserReplies.filter((r) => r.cc).length)
    console.log(`🧵 Total conversation messages: ${1 + allReplies.length} (1 original + ${allReplies.length} replies)`)
    console.log(`🔄 Deduplicated from ${threadEmails.length} to ${deduplicatedEmails.length} emails`)
    console.log(`🔄 Filtered ${transformedEmailReplies.length - filteredEmailReplies.length} potential duplicate email replies`)

    return NextResponse.json({
      email: transformedEmail,
      replies: transformedUserReplies, // Keep original format for compatibility
      emailReplies: transformedEmailReplies, // New: email replies
      allReplies: allReplies, // New: combined chronological replies
      threadEmails: deduplicatedEmails.map((email) => ({
        id: email.id,
        subject: email.subject,
        sender: email.sender,
        date: email.date.toISOString(),
        body: email.body,
        isOriginal: email.id === originalEmail.id,
      })),
    })
  } catch (error) {
    console.error("❌ Error fetching conversation:", error)
    return NextResponse.json({ error: "Failed to fetch conversation" }, { status: 500 })
  }
}
