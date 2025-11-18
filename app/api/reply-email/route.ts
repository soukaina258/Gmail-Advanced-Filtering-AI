import { type NextRequest, NextResponse } from "next/server"
import { getToken } from "next-auth/jwt"
import { sendReplyEmail, syncThread } from "@/lib/gmail-actions"
import { prisma } from "@/lib/prisma"
import { verifyAgentToken, hasAgentEmailAccess, getAgentAccessibleEmailAddresses } from "@/lib/agent-auth"
import { getValidAccessToken } from "@/lib/token-storage"
import { trackAgentAction, updateAgentResponseTime } from "@/lib/agent-tracking"

export async function POST(req: NextRequest) {
  console.log("📥 Reply Email API: POST request received")

  try {
    // Check if request has form data (for attachments) or JSON
    const contentType = req.headers.get('content-type') || ''
    let accessToken: string, to: string, cc: string, subject: string, message: string, threadId: string, emailId: string
    let attachments: Array<{ name: string; type: string; content: string }> = []
    let fromAddress: string | undefined // Add fromAddress variable

    if (contentType.includes('multipart/form-data')) {
      console.log("📄 Reply Email API: Processing FormData")
      // Handle FormData for attachments
      const formData = await req.formData()
      accessToken = formData.get('accessToken') as string
      to = formData.get('to') as string
      cc = formData.get('cc') as string || ''
      subject = formData.get('subject') as string
      message = formData.get('message') as string
      threadId = formData.get('threadId') as string
      emailId = formData.get('emailId') as string
      fromAddress = formData.get('fromAddress') as string || undefined // Get fromAddress from form data
      console.log("📥 Reply Email API: FormData parsed", { accessToken: !!accessToken, to, cc, subject, threadId, emailId, fromAddress })

      // Process file attachments
      const fileAttachments: Array<{ name: string; type: string; content: string }> = []
      let index = 0
      while (true) {
        const file = formData.get(`attachment_${index}`) as File
        if (!file) break

        const arrayBuffer = await file.arrayBuffer()
        const base64Content = Buffer.from(arrayBuffer).toString('base64')

        fileAttachments.push({
          name: file.name,
          type: file.type,
          content: base64Content
        })
        index++
      }
      attachments = fileAttachments
      console.log(`📎 Reply Email API: Processed ${attachments.length} attachments`)
    } else {
      console.log("📄 Reply Email API: Processing JSON")
      // Handle JSON data (backward compatibility)
      const json = await req.json()
      accessToken = json.accessToken
      to = json.to
      cc = json.cc || ''
      subject = json.subject
      message = json.message
      threadId = json.threadId
      emailId = json.emailId
      attachments = json.attachments || []
      fromAddress = json.fromAddress || undefined // Get fromAddress from JSON
      console.log("📥 Reply Email API: JSON parsed", { accessToken: !!accessToken, to, cc, subject, threadId, emailId, fromAddress, attachmentsCount: attachments.length })
    }

    console.log("📥 Reply Email API: Received reply request:", {
      hasAccessToken: !!accessToken,
      to,
      cc,
      subject,
      threadId,
      emailId,
      messageLength: message?.length,
      attachmentsCount: attachments?.length || 0,
      contentType,
      fromAddress, // Log fromAddress
      attachmentDetails: attachments?.map(att => ({
        name: att.name,
        type: att.type,
        contentLength: att.content?.length || 0,
        contentPreview: att.content?.substring(0, 50) + '...'
      }))
    })

    // 🛡️ Fallback: get token from session (server-side)
    if (!accessToken) {
      const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET })
      accessToken = token?.accessToken as string
      console.log("🔑 Using token from session:", !!accessToken)
    }

    // 🧪 Validate required fields
    if (!accessToken || !to || !subject || !message || !emailId) {
      console.error("❌ Missing required fields:", {
        hasAccessToken: !!accessToken,
        hasTo: !!to,
        hasSubject: !!subject,
        hasMessage: !!message,
        hasEmailId: !!emailId,
      })
      return new NextResponse(JSON.stringify({ error: "Missing required fields" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      })
    }

    // 📧 Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(to)) {
      console.error("❌ Invalid 'to' email format:", to)
      return new NextResponse(JSON.stringify({ error: `Invalid 'to' email format: ${to}` }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      })
    }
    // ✅ Get user's signature and check permissions
    const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET })
    let finalMessage = message

    // Check agent authentication
    const agentAuth = await verifyAgentToken(req)

    if (token?.email) {
      try {
        const user = await prisma.user.findUnique({
          where: { email: token.email },
          select: { signature: true },
        })

        // Append signature if it exists
        // Append signature only if it's not already present
        if (user?.signature) {
          const trimmedSignature = user.signature.trim()
          const trimmedMessage = message.trim()

          if (!trimmedMessage.includes(trimmedSignature)) {
            finalMessage = `${trimmedMessage}\n\n${trimmedSignature}`
            console.log("✅ Signature appended to message (only once)")
          } else {
            finalMessage = message // Signature already present
            console.log("ℹ️ Signature already present, not appended again")
          }
        }
      } catch (signatureError) {
        console.warn("⚠️ Failed to fetch signature, continuing without it:", signatureError)
        // Continue with original message if signature fetch fails
      }
    }

    // ✅ Determine the original recipient (child) and enforce sending identity
    console.log("🔍 Reply Email API: Fetching original email", emailId)
    const originalEmail = await prisma.email.findUnique({ where: { id: emailId }, select: { userEmail: true, threadId: true } })
    const desiredFromAddress = fromAddress || originalEmail?.userEmail // Use provided fromAddress or fallback to original
    console.log("📧 Reply Email API: Determined from address", { fromAddress, originalUserEmail: originalEmail?.userEmail, desiredFromAddress })

    // Permission check for agents against the original email address
    if (agentAuth.success && desiredFromAddress) {
      // Get all accessible email addresses for this agent
      const accessibleEmailAddresses = await getAgentAccessibleEmailAddresses(
        agentAuth.agent!.id,
        'canWrite'
      )

      // Check if the email's userEmail is in the accessible addresses
      const hasWrite = accessibleEmailAddresses.includes(desiredFromAddress)

      if (!hasWrite) {
        console.error(`🚫 Agent ${agentAuth.agent!.id} lacks write access for ${desiredFromAddress}`)
        console.log(`📧 Agent accessible emails:`, accessibleEmailAddresses)
        return new NextResponse(JSON.stringify({ error: "Insufficient permissions to reply from this address" }), {
          status: 403,
          headers: { "Content-Type": "application/json" },
        })
      }
      // Use the child's access token to ensure From displays as child
      try {
        accessToken = await getValidAccessToken(desiredFromAddress)
      } catch (e) {
        console.error("Failed to get access token for", desiredFromAddress, e)
        return new NextResponse(JSON.stringify({ error: "No valid token for the sender address" }), {
          status: 500,
          headers: { "Content-Type": "application/json" },
        })
      }
    }

    // ✅ Step 1: Save reply to DB FIRST (before sending) to avoid race conditions
    let savedReply
    try {
      savedReply = await prisma.emailReply.create({
        data: {
          emailId,
          body: finalMessage, // Save the message with signature
          cc: cc || null, // ✅ Save CC field
          attachments: attachments && attachments.length > 0 ? attachments : undefined, // ✅ Save attachments as JSON (omit when empty)
        },
      })
      console.log("✅ Reply Email API: Reply saved to database first", savedReply.id)
    } catch (dbError) {
      console.error("🔥 Reply Email API: Failed to save reply to database:", dbError)
      return new NextResponse(
        JSON.stringify({
          error: "Failed to save reply to database",
          details: dbError instanceof Error ? dbError.message : "Database error",
        }),
        {
          status: 500,
          headers: { "Content-Type": "application/json" },
        },
      )
    }

    // ✅ Step 2: Get the Gmail Message-ID for proper threading
    const emailForMessageId = await prisma.email.findUnique({
      where: { id: emailId },
      select: { gmailMessageId: true }
    })

    const gmailMessageId = emailForMessageId?.gmailMessageId || emailId
    console.log(`📨 Reply Email API: Sending Gmail reply for email ID: ${emailId}`)
    console.log("➡️ Reply Email API: SENDING with Gmail Message-ID:", gmailMessageId)

    try {
      await sendReplyEmail({
        accessToken,
        to,
        cc,
        subject,
        message: finalMessage, // Use finalMessage with signature
        threadId,
        originalMessageId: gmailMessageId, // ✅ Use actual Gmail Message-ID for proper threading!
        attachments,
        fromAddress: desiredFromAddress, // Use the selected alias or original account
      })
      console.log("✅ Reply Email API: Email queued for sending via async task")

      // ✅ Immediately trigger async task processing to ensure emails are sent quickly
      try {
        console.log("🚀 Reply Email API: Triggering immediate async task processing")
        const processResponse = await fetch(`${process.env.NEXTAUTH_URL || 'http://localhost:3000'}/api/process-async-tasks`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': process.env.CRON_SECRET ? `Bearer ${process.env.CRON_SECRET}` : ''
          }
        })

        if (processResponse.ok) {
          const processResult = await processResponse.json()
          console.log("✅ Reply Email API: Async tasks processed immediately", processResult)
        } else {
          console.warn("⚠️ Reply Email API: Failed to trigger immediate async processing", processResponse.status)
        }
      } catch (processError) {
        console.warn("⚠️ Reply Email API: Error triggering immediate async processing", processError)
        // Don't fail the request if async processing fails
      }
    } catch (gmailError) {
      console.error("🔥 Reply Email API: Gmail API Error:", gmailError)

      const errorMessage = gmailError instanceof Error ? gmailError.message : "Gmail API error"
      return new NextResponse(
        JSON.stringify({
          error: `Failed to send email: ${errorMessage}`,
          details: gmailError,
        }),
        {
          status: 500,
          headers: { "Content-Type": "application/json" },
        },
      )
    }

    // ✅ Step 3: Immediately sync the Gmail thread to ensure DB has all messages
    try {
      // Determine userEmail from the email itself
      const currentEmail = await prisma.email.findUnique({ where: { id: emailId }, select: { userEmail: true } })
      if (currentEmail?.userEmail && threadId) {
        const syncResult = await syncThread(accessToken, threadId, currentEmail.userEmail)
        console.log("🔄 Thread synced after reply:", syncResult)
      } else {
        console.warn("⚠️ Could not sync thread: missing userEmail or threadId", { threadId, currentEmail })
      }
    } catch (syncError) {
      console.warn("⚠️ Failed syncing thread after reply (continuing):", syncError)
    }

    // ✅ Step 4: Track agent action if this was performed by an agent (reply already saved in Step 1)
    try {
      // ✅ Step 4: Track agent action if this was performed by an agent
      if (agentAuth.success && agentAuth.agent) {
        // Get the original email to calculate response time
        const originalEmail = await prisma.email.findUnique({
          where: { id: emailId },
          select: { date: true }
        })

        if (originalEmail) {
          // Calculate response time in minutes
          const responseTimeMs = Date.now() - originalEmail.date.getTime()
          const responseTimeMinutes = Math.round(responseTimeMs / (1000 * 60))

          // Get email address ID for statistics
          const emailWithAddress = await prisma.email.findUnique({
            where: { id: emailId },
            select: { emailAddressId: true }
          })

          // Track the reply action
          await trackAgentAction({
            emailId,
            agentId: agentAuth.agent.id,
            action: 'REPLIED',
            emailAddressId: emailWithAddress?.emailAddressId || undefined,
            details: {
              to,
              cc,
              subject,
              responseTimeMinutes,
              hasAttachments: attachments && attachments.length > 0
            }
          })

          // Update agent's average response time
          if (responseTimeMinutes > 0) {
            await updateAgentResponseTime(agentAuth.agent.id, responseTimeMinutes, emailWithAddress?.emailAddressId)
          }
        }
      }

      return NextResponse.json({
        success: true,
        replyId: savedReply.id,
        message: "Reply sent and saved successfully",
        timestamp: new Date().toISOString(), // Help frontend know when reply was processed
      })
    } catch (dbError) {
      console.error("🔥 Database Error:", dbError)

      return new NextResponse(
        JSON.stringify({
          error: "Email sent but failed to save to database",
          details: dbError instanceof Error ? dbError.message : "Database error",
        }),
        {
          status: 207, // Partial success
          headers: { "Content-Type": "application/json" },
        },
      )
    }
  } catch (error) {
    console.error("🔥 Server error in /api/reply-email:", error)

    return new NextResponse(
      JSON.stringify({
        error: error instanceof Error ? error.message : "Unknown server error",
        stack: error instanceof Error ? error.stack : undefined,
      }),
      {
        status: 500,
        headers: { "Content-Type": "application/json" },
      },
    )
  }
}
