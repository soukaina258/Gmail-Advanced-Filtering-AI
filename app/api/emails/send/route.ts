import type { NextRequest } from "next/server"
import { NextResponse } from "next/server"
import { getToken } from "next-auth/jwt"
import { prisma } from "@/lib/prisma"
import { verifyAgentToken, hasAgentEmailAccess, getAgentAccessibleEmailAddresses } from "@/lib/agent-auth"
import { google } from "googleapis"

// Direct Gmail API email sending function
async function sendEmailDirectly({
  accessToken,
  to,
  subject,
  message,
  attachments = [],
  fromAddress,
}: {
  accessToken: string
  to: string
  subject: string
  message: string
  attachments?: Array<{ name: string; type: string; content: string; size: number }>
  fromAddress?: string
}): Promise<{ messageId: string }> {
  console.log("📤 Sending email directly via Gmail API")

  // Initialize Gmail API
  const oauth2Client = new google.auth.OAuth2()
  oauth2Client.setCredentials({ access_token: accessToken })
  const gmail = google.gmail({ version: 'v1', auth: oauth2Client })

  // Helper function to encode strings for email headers
  const encodeHeader = (str: string): string => {
    if (!/[^\x00-\x7F]/.test(str)) return str
    const encoding = Buffer.byteLength(str, 'utf8') > str.length ? 'B' : 'Q'
    return `=?UTF-8?${encoding}?${Buffer.from(str).toString("base64")}?=`
  }

  // Create email content
  let emailContent = ''

  // Add headers
  emailContent += `To: ${to}\r\n`
  if (fromAddress) emailContent += `From: ${fromAddress}\r\n`
  emailContent += `Subject: ${encodeHeader(subject)}\r\n`
  emailContent += `MIME-Version: 1.0\r\n`

  if (attachments.length > 0) {
    console.log(`📎 Gmail API: Creating multipart email with ${attachments.length} attachments`)
    // Multi-part email with attachments
    const boundary = `boundary_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
    emailContent += `Content-Type: multipart/mixed; boundary="${boundary}"\r\n\r\n`

    // Message body part
    emailContent += `--${boundary}\r\n`
    emailContent += `Content-Type: text/html; charset=UTF-8\r\n`
    emailContent += `Content-Transfer-Encoding: quoted-printable\r\n\r\n`
    emailContent += `${message}\r\n\r\n`

    // Attachment parts
    for (const [index, attachment] of attachments.entries()) {
      const attachmentContent = attachment.content
      const attachmentName = attachment.name || 'attachment'
      const attachmentType = attachment.type || 'application/octet-stream'

      console.log(`📎 Gmail API: Adding attachment ${index}: ${attachmentName} (${attachmentType})`)
      emailContent += `--${boundary}\r\n`
      emailContent += `Content-Type: ${attachmentType}; name="${attachmentName}"\r\n`
      emailContent += `Content-Disposition: attachment; filename="${attachmentName}"\r\n`
      emailContent += `Content-Transfer-Encoding: base64\r\n\r\n`
      emailContent += `${attachmentContent}\r\n\r\n`
    }

    emailContent += `--${boundary}--\r\n`
    console.log(`📎 Gmail API: Multipart email content created, total length: ${emailContent.length}`)
  } else {
    // Simple HTML email
    emailContent += `Content-Type: text/html; charset=UTF-8\r\n`
    emailContent += `Content-Transfer-Encoding: quoted-printable\r\n\r\n`
    emailContent += `${message}\r\n`
  }

  // Encode email content
  const encodedEmail = Buffer.from(emailContent).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

  // Send the email
  const response = await gmail.users.messages.send({
    userId: 'me',
    requestBody: {
      raw: encodedEmail
    }
  })

  console.log(`✅ Email sent successfully via Gmail API`, response.data.id)
  return { messageId: response.data.id! }
}

export async function POST(req: NextRequest) {
  console.log("📥 Send Email API: POST request received")

  try {
    // Check for agent authentication
    const agentAuth = await verifyAgentToken(req)
    console.log("🔐 Send Email API: Agent authentication", { success: agentAuth.success, agentId: agentAuth.agent?.id })

    // Check if request has form data (for attachments) or JSON
    const contentType = req.headers.get('content-type') || ''
    let accessToken: string, to: string, subject: string, message: string
    let attachments: File[] = []
    let fromAddress: string | undefined // Add fromAddress variable

    if (contentType.includes('multipart/form-data')) {
      console.log("📄 Send Email API: Processing FormData")
      // Handle form data with attachments
      const formData = await req.formData()
      accessToken = formData.get('accessToken') as string
      to = formData.get('to') as string
      subject = formData.get('subject') as string
      message = formData.get('message') as string
      fromAddress = formData.get('fromAddress') as string || undefined // Get fromAddress from form data
      console.log("📥 Send Email API: FormData parsed", { accessToken: !!accessToken, to, subject, fromAddress })

      // Extract attachments
      for (const [key, value] of formData.entries()) {
        if (key.startsWith('attachment_') && value instanceof File) {
          attachments.push(value)
        }
      }
      console.log(`📎 Send Email API: Extracted ${attachments.length} attachments`)
    } else {
      console.log("📄 Send Email API: Processing JSON")
      // Handle JSON data (backward compatibility)
      const json = await req.json()
      accessToken = json.accessToken
      to = json.to
      subject = json.subject
      message = json.message
      fromAddress = json.fromAddress || undefined // Get fromAddress from JSON
      console.log("📥 Send Email API: JSON parsed", { accessToken: !!accessToken, to, subject, fromAddress })
    }

    console.log("📥 Send Email API: Received send email request:", {
      hasAccessToken: !!accessToken,
      to,
      subject,
      messageLength: message?.length,
      attachmentCount: attachments.length,
      fromAddress, // Log fromAddress
    })

    // Fallback: get token from session
    if (!accessToken) {
      console.log("🔄 Send Email API: Getting token from session")
      const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET })
      accessToken = token?.accessToken as string
      console.log("🔑 Send Email API: Using token from session:", !!accessToken)
    }

    // Validate required fields
    if (!accessToken || !to || !subject || !message) {
      console.error("❌ Send Email API: Missing required fields")
      return new NextResponse(JSON.stringify({ error: "Missing required fields" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      })
    }

    // Validate email format(s) - handle both single email and comma-separated emails
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    const emails = to.split(',').map(email => email.trim()).filter(Boolean)
    console.log("🔍 Send Email API: Validating email addresses", emails)

    for (const email of emails) {
      if (!emailRegex.test(email)) {
        console.error("❌ Send Email API: Invalid email format:", email)
        return new NextResponse(JSON.stringify({ error: `Invalid email format: ${email}` }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        })
      }
    }

    // Get user's signature and check permissions
    const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET })
    let finalMessage = message
    console.log("👤 Send Email API: User token retrieved", { email: token?.email })

    // Check agent write permissions if agent is authenticated
    if (agentAuth.success && token?.email) {
      console.log("👮 Send Email API: Checking agent permissions")
      // Verify that the agent is still active
      const agent = await prisma.agent.findUnique({
        where: {
          id: agentAuth.agent!.id,
          isActive: true
        }
      })

      if (!agent) {
        console.error(`🚫 Send Email API: Agent ${agentAuth.agent!.id} is not active or does not exist`)
        return new NextResponse(JSON.stringify({ error: "Agent account is not active" }), {
          status: 403,
          headers: { "Content-Type": "application/json" },
        })
      }

      // Get all accessible email addresses for this agent
      const accessibleEmailAddresses = await getAgentAccessibleEmailAddresses(
        agentAuth.agent!.id,
        'canWrite'
      )
      console.log("📧 Send Email API: Agent accessible emails", accessibleEmailAddresses)

      // Check if the email address is in the accessible addresses
      const hasWriteAccess = accessibleEmailAddresses.includes(token.email)

      if (!hasWriteAccess) {
        console.error(`🚫 Send Email API: Agent ${agentAuth.agent!.id} does not have write access to email address ${token.email}`)
        console.log(`📧 Send Email API: Agent accessible emails:`, accessibleEmailAddresses)
        return new NextResponse(JSON.stringify({ error: "Insufficient permissions to send emails from this address" }), {
          status: 403,
          headers: { "Content-Type": "application/json" },
        })
      }
    }

    // If a fromAddress is provided, get the access token for that address
    if (fromAddress && token?.email) {
      console.log("🔄 Send Email API: Processing fromAddress", fromAddress)
      try {
        // For aliases, we need to use the main user's access token
        // The Gmail API will handle sending from the alias address
        console.log("🔑 Send Email API: Using main user's access token for alias sending");
        // Keep the existing accessToken (which is the main user's token)
        console.log(`✅ Send Email API: Using main user's access token for sending from alias ${fromAddress}`);
      } catch (error) {
        console.error("🔥 Send Email API: Error getting access token for fromAddress:", error);
        fromAddress = undefined; // Reset fromAddress if we can't get the token
      }
    }

    if (token?.email) {
      console.log("✍️ Send Email API: Processing user signature")
      try {
        const user = await prisma.user.findUnique({
          where: { email: token.email },
          select: { signature: true },
        })

        if (user?.signature) {
          const trimmedSignature = user.signature.trim()
          const trimmedMessage = message.trim()

          if (!trimmedMessage.includes(trimmedSignature)) {
            // Check if message is HTML (starts with < or contains HTML tags)
            const isHtml = trimmedMessage.startsWith('<') || /<[^>]+>/.test(trimmedMessage)

            if (isHtml) {
              // For HTML content, append signature as HTML
              const signatureHtml = trimmedSignature.startsWith('<')
                ? trimmedSignature
                : `<div style="margin-top: 20px; white-space: pre-line;">${trimmedSignature.replace(/\n/g, '<br>')}</div>`

              // Insert signature before closing body tag if it exists, otherwise append
              if (trimmedMessage.includes('</body>')) {
                finalMessage = trimmedMessage.replace('</body>', `${signatureHtml}</body>`)
              } else {
                finalMessage = `${trimmedMessage}${signatureHtml}`
              }
            } else {
              // For plain text content, append as plain text
              finalMessage = `${trimmedMessage}\n\n${trimmedSignature}`
            }
          } else {
            finalMessage = message
          }
          console.log("✅ Send Email API: Signature processed")
        }
      } catch (error) {
        console.error("🔥 Send Email API: Error fetching user signature:", error)
      }
    }

    // Send the email
    try {
      console.log("📤 Send Email API: Sending email via Gmail API")

      // Convert File objects to base64 strings before sending
      console.log(`📎 API: Processing ${attachments.length} attachments`)
      const processedAttachments = await Promise.all(
        attachments.map(async (file, index) => {
          console.log(`📎 API: Processing attachment ${index}:`, {
            name: file.name,
            size: file.size,
            type: file.type
          })
          const arrayBuffer = await file.arrayBuffer()
          const base64Content = Buffer.from(arrayBuffer).toString('base64')
          console.log(`📎 API: Attachment ${index} converted to base64, length: ${base64Content.length}`)
          return {
            name: file.name,
            type: file.type || 'application/octet-stream',
            content: base64Content,
            size: file.size
          }
        })
      )
      console.log(`📎 API: All ${processedAttachments.length} attachments processed successfully`)

      // Send email directly via Gmail API instead of using async tasks
      const result = await sendEmailDirectly({
        accessToken,
        to,
        subject,
        message: finalMessage,
        attachments: processedAttachments,
        fromAddress,
      })

      console.log("✅ Send Email API: Email sent via Gmail API")

      // Get user email from token
      const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET })
      const userEmail = token?.email
      console.log("👤 Send Email API: User email for database storage", userEmail)

      if (userEmail && result.messageId) {
        try {
          // Save the sent email to the database immediately
          console.log("💾 Send Email API: Saving sent email to database")
          const savedEmail = await prisma.email.create({
            data: {
              id: result.messageId,
              threadId: result.messageId, // For new emails, threadId is same as messageId
              subject,
              sender: fromAddress || userEmail, // Use fromAddress if provided, otherwise use userEmail
              date: new Date(),
              preview: finalMessage.substring(0, 150) + (finalMessage.length > 150 ? "..." : ""),
              body: finalMessage,
              userEmail: fromAddress || userEmail, // Use fromAddress if provided, otherwise use userEmail
              categoryId: null,
              priority: "normal",
              read: true, // Sent emails are always "read"
              archived: false,
              trash: false,
              isHandled: false,
              status: null, // Sent emails don't need status
            },
          })
          console.log("✅ Send Email API: Sent email saved to database", savedEmail.id)

          // Save attachments for the sent email if any
          if (processedAttachments.length > 0) {
            try {
              const attachmentData = processedAttachments.map((attachment, index) => {
                // Generate a unique attachment ID for sent emails
                const attachmentId = `sent_${result.messageId}_${index}`
                return {
                  emailId: result.messageId,
                  filename: attachment.name,
                  mimeType: attachment.type || "application/octet-stream",
                  size: attachment.size,
                  attachmentId: attachmentId, // Use generated ID for sent emails
                }
              })

              await prisma.attachment.createMany({
                data: attachmentData,
                skipDuplicates: true,
              })
              console.log(`Saved ${processedAttachments.length} attachments for sent email`)
            } catch (attachmentError) {
              console.error("Error saving attachments for sent email:", attachmentError)
              // Don't fail the request if attachment save fails
            }
          }
        } catch (error) {
          console.error("🔥 Send Email API: Error saving sent email to database:", error)
        }
      }

      console.log("✅ Send Email API: Returning success response")
      return NextResponse.json({
        success: true,
        messageId: result.messageId,
        fromAddress: fromAddress || userEmail // Return the actual from address used
      })
    } catch (gmailError) {
      console.error("🔥 Send Email API: Gmail API Error:", gmailError)
      return new NextResponse(
        JSON.stringify({
          error: "Failed to send email",
          details: gmailError instanceof Error ? gmailError.message : "Unknown Gmail API error",
        }),
        {
          status: 500,
          headers: { "Content-Type": "application/json" },
        }
      )
    }
  } catch (error) {
    console.error("🔥 Send Email API: Unexpected error in send email route:", error)
    return new NextResponse(
      JSON.stringify({
        error: "Internal server error",
        details: error instanceof Error ? error.message : "Unknown error",
      }),
      {
        status: 500,
        headers: { "Content-Type": "application/json" },
      }
    )
  }
}