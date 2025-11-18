import { google, type gmail_v1 } from "googleapis"
import { Base64 } from "js-base64"
import { prisma } from "@/lib/prisma"
import type { EmailStatusType } from "./email-status"

export interface EmailStatus {
  isHandled: boolean
  reason?: string
  handledAt?: string
  status?: EmailStatusType
}

export async function getEmailStatus(emailId: string): Promise<EmailStatus | null> {
  try {
    const response = await fetch(`/api/emails/${emailId}/status`)
    if (!response.ok) return null
    return await response.json()
  } catch (error) {
    console.error("Error fetching email status:", error)
    return null
  }
}

export async function saveEmailStatus(emailId: string, status: EmailStatus): Promise<void> {
  try {
    await fetch(`/api/emails/${emailId}/status`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(status),
    })
  } catch (error) {
    console.error("Error saving email status:", error)
  }
}

export async function markEmailAsHandled(emailId: string, reason: string, p0: string): Promise<void> {
  try {
    await fetch(`/api/emails/${emailId}/handled`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ reason }),
    })
  } catch (error) {
    console.error("Error marking email as handled:", error)
  }
}

export async function updateEmailHandledStatus(emailId: string, status: EmailStatusType, userEmail: string): Promise<void> {
  try {
    await fetch(`/api/emails/${emailId}/status`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ status }),
    })
  } catch (error) {
    console.error("Error updating email status:", error)
  }
}

export async function getEmailHandledStatus(emailId: string): Promise<EmailStatus | null> {
  return getEmailStatus(emailId)
}

export function getTimeSinceReceived(dateString: string): string {
  const emailDate = new Date(dateString)
  const now = new Date()
  const diffMs = now.getTime() - emailDate.getTime()

  const diffMinutes = Math.floor(diffMs / (1000 * 60))
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60))
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24))

  if (diffMinutes < 60) return `${diffMinutes}min`
  else if (diffHours < 24) return `${diffHours}h`
  else return `${diffDays}j`
}

export function getAgeUrgencyColor(dateString: string): string {
  const emailDate = new Date(dateString)
  const now = new Date()
  const diffHours = (now.getTime() - emailDate.getTime()) / (1000 * 60 * 60)

  if (diffHours < 2) return "bg-green-500"
  else if (diffHours < 8) return "bg-yellow-500"
  else return "bg-red-500"

  
}

export async function getAllEmailStatuses(userEmail: string): Promise<Record<string, boolean>> {
  try {
    const response = await fetch('/api/emails/statuses')
    if (!response.ok) return {}
    return await response.json()
  } catch (error) {
    console.error("Error fetching all email statuses:", error)
    return {}
  }
}

/**
 * Extract body content from Gmail message payload
 */
function extractBody(payload: gmail_v1.Schema$MessagePart | undefined): string {
  if (!payload) return ""

  // First try to find HTML part for rich formatting
  const htmlPart = (payload.parts || []).find((part: any) => part.mimeType === "text/html")
  if (htmlPart?.body?.data) {
    // Decode HTML content
    return Base64.decode(htmlPart.body.data.replace(/-/g, "+").replace(/_/g, "/"))
  }

  // Fall back to plain text if no HTML is available
  const textPart = (payload.parts || []).find((part: any) => part.mimeType === "text/plain")
  if (textPart?.body?.data) {
    // Decode plain text and convert to simple HTML
    const plainText = Base64.decode(textPart.body.data.replace(/-/g, "+").replace(/_/g, "/"))
    // Convert plain text to HTML with proper line breaks and paragraphs
    return plainText
      .split("\n\n")
      .map((paragraph: string) => `<p>${paragraph.replace(/\n/g, "<br>")}</p>`)
      .join("")
  }

  // Last resort: use body data directly if available
  if (payload.body?.data) {
    const decoded = Base64.decode(payload.body.data.replace(/-/g, "+").replace(/_/g, "/"))
    // Check if it looks like HTML
    if (decoded.includes("<") && decoded.includes(">")) {
      return decoded
    } else {
      // Convert plain text to HTML
      return decoded
        .split("\n\n")
        .map((paragraph: string) => `<p>${paragraph.replace(/\n/g, "<br>")}</p>`)
        .join("")
    }
  }

  return ""
}

/**
 * Get Gmail headers as an object
 */
function getHeadersObject(headers: gmail_v1.Schema$MessagePartHeader[] = []): Record<string, string> {
  const result: Record<string, string> = {}
  headers.forEach((header) => {
    if (header.name) {
      result[header.name.toLowerCase()] = header.value || ""
    }
  })
  return result
}

/**
 * Save Gmail message to database
 * @param emailData - Gmail message data from Gmail API
 * @param userEmail - User's email address
 * @returns Saved email record or null if failed
 */
export async function saveEmailToDatabase(
  emailData: gmail_v1.Schema$Message,
  userEmail: string
): Promise<any | null> {
  try {
    console.log(`💾 Saving new email ${emailData.id} to database for ${userEmail}`)

    if (!emailData.id) {
      throw new Error("Email data missing ID")
    }

    // Check if email already exists
    const existingEmail = await prisma.email.findUnique({
      where: { id: emailData.id }
    })

    if (existingEmail) {
      console.log(`📧 Email ${emailData.id} already exists in database`)
      return existingEmail
    }

    // Extract email details
    const headers = emailData.payload?.headers || []
    const headersObj = getHeadersObject(headers)

    const subject = headersObj.subject || ""
    const fromHeader = headersObj.from || ""
    const sender = fromHeader.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/)?.[0] || fromHeader
    const snippet = emailData.snippet || ""
    const html = extractBody(emailData.payload)
    const internalDate = emailData.internalDate

    // Get thread ID
    const threadId = emailData.threadId || emailData.id

    // Find or create default category
    let category = await prisma.category.findFirst({
      where: {
        name: "Autre",
        userEmail,
      },
      select: { id: true },
    })

    if (!category) {
      // Create default category if it doesn't exist
      category = await prisma.category.create({
        data: {
          name: "Autre",
          description: "Emails sans catégorie claire",
          color: "text-gray-400",
          bgColor: "bg-gray-900/20",
          borderColor: "border-gray-500",
          isDefault: false,
          protected: true,
          userEmail,
          tags: [],
        },
      })
    }

    // Create the email record
    const email = {
      id: emailData.id,
      threadId: threadId,
      gmailMessageId: emailData.id,
      subject,
      sender,
      userEmail,
      date: new Date(Number(internalDate)),
      preview: snippet,
      read: !emailData.labelIds?.includes("UNREAD"),
      archived: emailData.labelIds?.includes("ARCHIVE") || false,
      trash: emailData.labelIds?.includes("TRASH") || false,
      body: html || "",
      priority: "normal",
      isHandled: false,
      headers: JSON.stringify(headers),
      categoryId: category.id,
      originalRecipient: headersObj["delivered-to"] || headersObj["x-original-to"],
      deliveredToParent: userEmail,
      parentId: null, // Will be set later if needed
    }

    // Save to database
    const savedEmail = await prisma.email.create({
      data: email
    })

    console.log(`✅ Successfully saved email ${emailData.id} to database`)
    return savedEmail

  } catch (error) {
    console.error(`❌ Failed to save email to database:`, error)
    return null
  }
}