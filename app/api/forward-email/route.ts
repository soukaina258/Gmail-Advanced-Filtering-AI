import { type NextRequest, NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { google } from "googleapis"
import { prisma } from "@/lib/prisma"

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)

    if (!session?.accessToken) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Check if request has form data (for attachments) or JSON
    const contentType = req.headers.get('content-type') || ''
    let accessToken: string, to: string, subject: string, html: string, cc: string[] = []
    let attachmentData: Array<{ messageId: string, attachmentId: string, filename: string, mimeType: string }> = []

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData()
      accessToken = formData.get('accessToken') as string || session.accessToken as string
      to = formData.get('to') as string
      subject = formData.get('subject') as string
      html = formData.get('html') as string
      //get cc from formData
      const ccValue = formData.get('cc') as string
      if (ccValue) {
        cc = ccValue.split(',').map(email => email.trim()).filter(Boolean)
      }

      const attachmentDataStr = formData.get('attachmentData') as string
      if (attachmentDataStr) {
        try {
          attachmentData = JSON.parse(attachmentDataStr)
        } catch (e) {
          console.error('Failed to parse attachment data:', e)
        }
      }
    } else {
      // Handle JSON data (backward compatibility)
      const json = await req.json()
      accessToken = json.accessToken || session.accessToken
      to = json.to
      subject = json.subject
      html = json.html
      cc = json.cc || []
      attachmentData = json.attachmentData || []
    }

    if (!to || !subject || !html) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 })
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(to)) {
      return NextResponse.json({ error: "Invalid recipient email format" }, { status: 400 })
    }

    // Create Gmail API client
    const auth = new google.auth.OAuth2()
    auth.setCredentials({ access_token: accessToken })
    const gmail = google.gmail({ version: "v1", auth })

    // Get user info
    const userInfo = await gmail.users.getProfile({ userId: "me" })
    const from = userInfo.data.emailAddress

    if (!from) {
      throw new Error("Could not determine user email")
    }

    // Download attachments from Gmail if any
    const attachments: Array<{ filename: string, mimeType: string, data: Buffer }> = []

    for (const attachment of attachmentData) {
      try {
        console.log(`Downloading attachment: ${attachment.filename}`)
        const attachmentRes = await gmail.users.messages.attachments.get({
          userId: "me",
          messageId: attachment.messageId,
          id: attachment.attachmentId,
        })

        const fileData = attachmentRes.data.data
        if (fileData) {
          // Properly decode the base64url data from Gmail
          const base64Data = fileData.replace(/-/g, "+").replace(/_/g, "/")
          const fileBuffer = Buffer.from(base64Data, "base64")

          attachments.push({
            filename: attachment.filename,
            mimeType: attachment.mimeType,
            data: fileBuffer
          })
          console.log(`Successfully downloaded: ${attachment.filename}`)
        }
      } catch (error) {
        console.error(`Failed to download attachment ${attachment.filename}:`, error)
        // Continue with other attachments even if one fails
      }
    }

    // Prepare email headers
    const headers = [
      `From: ${from}`,
      `To: ${to}`,
      ...(cc.length > 0 ? [`Cc: ${cc.join(', ')}`] : []),
      `Subject: ${subject}`,
      "MIME-Version: 1.0",
    ]

    let emailBody: string

    if (attachments.length > 0) {
      // Create multipart email with attachments
      const boundary = `boundary_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
      const attachmentBoundary = `attachment_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`

      headers.push(`Content-Type: multipart/mixed; boundary="${attachmentBoundary}"`)

      const bodyParts = [
        ...headers,
        "",
        `--${attachmentBoundary}`,
        `Content-Type: multipart/alternative; boundary="${boundary}"`,
        "",
        `--${boundary}`,
        "Content-Type: text/html; charset=UTF-8",
        "Content-Transfer-Encoding: base64",
        "",
        Buffer.from(html).toString("base64"),
        `--${boundary}--`,
      ]

      // Add attachments
      for (const attachment of attachments) {
        bodyParts.push(
          "",
          `--${attachmentBoundary}`,
          `Content-Type: ${attachment.mimeType}`,
          `Content-Disposition: attachment; filename="${attachment.filename}"`,
          "Content-Transfer-Encoding: base64",
          "",
          attachment.data.toString("base64")
        )
      }

      bodyParts.push(`--${attachmentBoundary}--`)
      emailBody = bodyParts.join("\r\n")
    } else {
      // Simple HTML email without attachments
      headers.push("Content-Type: text/html; charset=UTF-8")
      emailBody = [...headers, "", html].join("\r\n")
    }

    // Encode email in base64url format
    const encodedEmail = Buffer.from(emailBody)
      .toString("base64")
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "")

    // Send the email
    const response = await gmail.users.messages.send({
      userId: "me",
      requestBody: {
        raw: encodedEmail,
      },
    })

    const messageId = response.data.id
    if (!messageId) {
      throw new Error("Failed to get message ID from Gmail response")
    }

    // Save the forwarded email to the database so it appears in "Sent" category
    try {
      const session = await getServerSession(authOptions)
      const userEmail = session?.user?.email

      if (userEmail && messageId) {
        // Save the forwarded email to the database
        const savedEmail = await prisma.email.create({
          data: {
            id: messageId,
            threadId: messageId, // For forwarded emails, threadId is same as messageId
            subject,
            sender: userEmail, // The user is the sender
            date: new Date(),
            preview: html.substring(0, 150) + (html.length > 150 ? "..." : ""),
            body: html,
            userEmail,
            categoryId: null,
            priority: "normal",
            read: true, // Sent emails are always "read"
            archived: false,
            trash: false,
            isHandled: false,
            status: null, // Sent emails don't need status
          },
        })
        console.log("Forwarded email saved to database with ID:", savedEmail.id)

        // Save attachments for the forwarded email if any
        if (attachments.length > 0) {
          try {
            const attachmentData = attachments.map((attachment, index) => ({
              emailId: messageId,
              filename: attachment.filename,
              mimeType: attachment.mimeType,
              size: attachment.data.length,
              attachmentId: `forwarded_${messageId}_${index}`, // Generate unique ID for forwarded attachments
            }))

            await prisma.attachment.createMany({
              data: attachmentData,
              skipDuplicates: true,
            })
            console.log(`Saved ${attachments.length} attachments for forwarded email`)
          } catch (attachmentError) {
            console.error("Error saving forwarded email attachments:", attachmentError)
            // Don't fail the whole operation if attachment saving fails
          }
        }
      }
    } catch (dbError) {
      console.error("Error saving forwarded email to database:", dbError)
      // Don't fail the whole operation if database saving fails
      // The email was still sent successfully
    }

    console.log(`✅ Email forwarded successfully to ${to}${attachments.length > 0 ? ` with ${attachments.length} attachment(s)` : ''}`)

    return NextResponse.json({
      success: true,
      messageId: messageId,
      message: `Email forwarded successfully${attachments.length > 0 ? ` with ${attachments.length} attachment(s)` : ''}`,
      attachmentCount: attachments.length,
    })
  } catch (error) {
    console.error("Forward email error:", error)

    // Provide more specific error messages
    let errorMessage = "Internal server error"
    if (error instanceof Error) {
      if (error.message.includes('Invalid grant')) {
        errorMessage = "Authentication failed. Please sign in again."
      } else if (error.message.includes('quota')) {
        errorMessage = "Gmail API quota exceeded. Please try again later."
      } else {
        errorMessage = error.message
      }
    }

    return NextResponse.json(
      { error: errorMessage },
      { status: 500 },
    )
  }
}
