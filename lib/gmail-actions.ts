import { google, type gmail_v1 } from "googleapis"
import { Base64 } from "js-base64"
import { htmlToText } from "html-to-text"
import { categorizeByKeyword, categorizeEmail, prioritizeEmail } from "@/lib/ai-filter"
import type { Email } from "./types" // Import the Email type
import { prisma } from "@/lib/prisma"
import { Buffer } from "buffer"
import { createAsyncTask } from "@/lib/async-email-processor" // Import async task creator

// Helper function to clean HTML from email body
function cleanHtmlFromBody(body: string): string {
  return htmlToText(body, {
    wordwrap: false,
    tables: true,
    ignoreHref: true,
    ignoreImage: true,
  })
    .replace(/\s+/g, " ")
    .trim()
}

/**
 * Extract body content from Gmail message payload
 */
function extractBody(payload: gmail_v1.Schema$MessagePart | undefined): string {
  if (!payload) return ""

  // First try to find HTML part for rich formatting
  const htmlPart = (payload.parts || []).find((part) => part.mimeType === "text/html")
  if (htmlPart?.body?.data) {
    // Decode HTML content
    return Base64.decode(htmlPart.body.data.replace(/-/g, "+").replace(/_/g, "/"))
  }

  // Fall back to plain text if no HTML is available
  const textPart = (payload.parts || []).find((part) => part.mimeType === "text/plain")
  if (textPart?.body?.data) {
    // Decode plain text and convert to simple HTML
    const plainText = Base64.decode(textPart.body.data.replace(/-/g, "+").replace(/_/g, "/"))
    // Convert plain text to HTML with proper line breaks and paragraphs
    return plainText
      .split("\n\n")
      .map((paragraph) => `<p>${paragraph.replace(/\n/g, "<br>")}</p>`)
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
        .map((paragraph) => `<p>${paragraph.replace(/\n/g, "<br>")}</p>`)
        .join("")
    }
  }

  return ""
}

/**
 * Get timestamp for start of day N days ago
 */
function getStartOfDaysAgoTimestamp(daysAgo: number): number {
  const date = new Date()
  date.setDate(date.getDate() - daysAgo)
  date.setHours(0, 0, 0, 0)
  return Math.floor(date.getTime() / 1000)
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
 * Process a single email for categorization and prioritization
 */
async function processEmail(
  emailData: {
    id: string
    subject: string
    sender: string
    body: string
    userEmail: string
    originalRecipient?: string // Add originalRecipient parameter
    deliveredToParent?: string // Add deliveredToParent parameter
  },
  existingCategoryId?: string | null,
): Promise<{ categoryId: string | null; priority: string }> {
  const { subject, sender, body, userEmail, originalRecipient, deliveredToParent } = emailData

  try {
    // Clean the body before using it in categorization
    const cleanedBody = cleanHtmlFromBody(body)

    // Try to categorize the email
    let categoryName = "Autre" // Default category name

    const combinedText = `${sender} ${subject} ${cleanedBody}`

    // Use AI categorization only for better context understanding
    const aiCategory = await categorizeEmail({
      id: emailData.id, // Include email ID for tracking
      subject,
      sender,
      body: cleanedBody,
    }, userEmail).catch((error) => {
      console.error(`❌ AI: Error in AI categorization:`, error)
      return "Autre"
    })

    if (aiCategory && aiCategory !== "Autre") {
      categoryName = aiCategory
    } else {
      // Fall back to AI categorization
      const aiCategory = await categorizeEmail({
        id: emailData.id, // Include email ID for tracking
        subject,
        sender,
        body: cleanedBody,
      }).catch(() => "Autre")

      categoryName = aiCategory
    }

    // Find the category ID
    const category = await prisma.category.findFirst({
      where: {
        name: categoryName,
        userEmail,
      },
      select: {
        id: true,
      },
    })

    // If category not found, use "Autre"
    let categoryId = category?.id
    if (!categoryId) {
      const autreCategory = await prisma.category.findFirst({
        where: {
          name: "Autre",
          userEmail,
        },
        select: {
          id: true,
        },
      })
      categoryId = autreCategory?.id
    }

    // Determine priority
    let priority = "normal"
    try {
      priority = await prioritizeEmail({
        subject,
        sender,
      }).catch(() => "normal")
    } catch {
      priority = "normal"
    }

    // Fix the type error by ensuring we return the correct type
    return { categoryId: categoryId ?? null, priority }
  } catch (error) {
    console.error("Error processing email:", error)
    // Fix the type error by ensuring we return the correct type
    return { categoryId: existingCategoryId ?? null, priority: "normal" }
  }
}

/**
 * Ensure 'Autre' category exists for a user and initialize historyId if needed
 */
async function ensureDefaultCategories(userEmail: string, accessToken?: string): Promise<void> {
  // Default color for 'Autre' category
  const AUTRE_COLOR = { text: "text-gray-400", bg: "bg-gray-900/20", border: "border-gray-500" }

  // Default tags for 'Autre' category (empty)
  const DEFAULT_AUTRE_TAGS: string[] = []

  // Check if user exists
  const existingUser = await prisma.user.findUnique({
    where: { email: userEmail },
  })

  // Initialize historyId if user is new and accessToken is provided
  let historyId = existingUser?.historyId
  if (!existingUser && accessToken) {
    try {
      const { initializeHistoryId } = await import("@/lib/gmail-sync")
      historyId = await initializeHistoryId(accessToken, userEmail)
    } catch (error) {
      console.error(`Failed to initialize historyId for ${userEmail}:`, error)
    }
  }

  // Create or update user
  await prisma.user.upsert({
    where: { email: userEmail },
    update: {},
    create: { 
      email: userEmail,
      historyId 
    },
  })

  // Check if user already has categories
  const existingCategories = await prisma.category.count({
    where: { userEmail },
  })

  if (existingCategories > 0) return // User already has categories

  // Create only the 'Autre' category
  await prisma.category.create({
    data: {
      name: "Autre",
      description: "Emails sans catégorie claire",
      color: AUTRE_COLOR.text,
      bgColor: AUTRE_COLOR.bg,
      borderColor: AUTRE_COLOR.border,
      isDefault: false,
      protected: true,
      userEmail,
      tags: DEFAULT_AUTRE_TAGS,
    },
  })

  console.log(`Initialized 'Autre' category for user ${userEmail}`)
}

/**
 * Fetch new emails from Gmail API using threads
 */
async function fetchNewEmails(
  gmail: gmail_v1.Gmail,
  userEmail: string,
  afterTimestamp: number,
  maxPages: number,
): Promise<Email[]> {
  const allThreads: gmail_v1.Schema$Thread[] = []
  let nextPageToken: string | undefined
  let pageCount = 0

  // Step 1: List thread IDs
  do {
    const res = await gmail.users.threads.list({
      userId: "me",
      maxResults: 50,
      pageToken: nextPageToken,
      q: `label:INBOX after:${afterTimestamp}`,
    })

    allThreads.push(...(res.data.threads || []))
    nextPageToken = res.data.nextPageToken ?? undefined
    pageCount++
  } while (nextPageToken && pageCount < maxPages)

  const threadIds = allThreads.map((t) => t.id!).filter(Boolean)

  // Step 2: Get existing thread IDs from DB
  const existingThreads = await prisma.email.findMany({
    where: {
      threadId: { in: threadIds },
      userEmail,
    },
    select: { threadId: true, date: true },
  })

  // Group existing emails by threadId and get the latest date for each thread
  const existingThreadMap = new Map<string, Date>()
  existingThreads.forEach((email) => {
    if (email.threadId) {
      const existingDate = existingThreadMap.get(email.threadId)
      if (!existingDate || email.date > existingDate) {
        existingThreadMap.set(email.threadId, email.date)
      }
    }
  })

  console.log("Total threads found:", threadIds.length)
  console.log("Existing threads in DB:", existingThreadMap.size)

  if (threadIds.length === 0) {
    return [] // No new threads
  }

  // Step 3: Fetch full thread details
  const threadFetches = threadIds.map((id) => gmail.users.threads.get({ userId: "me", id, format: "full" }))
  const threadResults = await Promise.allSettled(threadFetches)

  const emailsToSave: any[] = []

  // Ensure default categories exist
  await ensureDefaultCategories(userEmail, undefined) // accessToken not available in this context

  for (const result of threadResults) {
    if (result.status !== "fulfilled") continue

    const thread = result.value.data
    if (!thread.messages || thread.messages.length === 0) continue

    const threadId = thread.id!
    
    // 🔍 DEBUG: Log thread structure
    console.log(`🔍 Thread ${threadId}:`)
    console.log(`  - Messages count: ${thread.messages.length}`)
    console.log(`  - Message IDs: ${thread.messages.map(m => m.id).join(', ')}`)
    console.log(`  - Thread ID: ${threadId}`)

    // Sort messages by date (oldest first)
    const sortedMessages = thread.messages.sort((a, b) => {
      const dateA = Number.parseInt(a.internalDate || "0")
      const dateB = Number.parseInt(b.internalDate || "0")
      return dateA - dateB
    })

    // Check if we need to update this thread
    const latestMessageDate = new Date(Number.parseInt(sortedMessages[sortedMessages.length - 1].internalDate || "0"))
    const existingLatestDate = existingThreadMap.get(threadId)

    // Only process if thread is new or has newer messages
    if (existingLatestDate && latestMessageDate <= existingLatestDate) {
      continue
    }

    // Process all messages in the thread
    for (const message of sortedMessages) {
      // Check if this specific message already exists
      const existingMessage = await prisma.email.findUnique({
        where: { id: message.id! },
      })

      if (existingMessage) {
        continue // Skip existing messages
      }

      const headers = message.payload?.headers || []
      const headersObj = getHeadersObject(headers)

      const subject = headersObj.subject || ""
      const fromHeader = headersObj.from || ""
      const sender = fromHeader.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/)?.[0] || fromHeader
      const snippet = message.snippet || ""
      const html = extractBody(message.payload)
      const internalDate = message.internalDate

      // Instead of processing the email synchronously, create an async task
      const emailDataTask = {
        type: 'email_processing' as const,
        emailData: {
          id: message.id!,
          subject,
          sender,
          body: html,
          userEmail,
          originalRecipient: headersObj["delivered-to"] || headersObj["x-original-to"], // Extract original recipient from headers
          deliveredToParent: userEmail, // The parent email is the one we're syncing to
        }
      }
      
      // Create async task for email processing
      await createAsyncTask(emailDataTask)
      
      // Create a temporary category ID for immediate database storage
      // This will be updated when the async task completes
      const tempCategory = await prisma.category.findFirst({
        where: {
          name: "Autre",
          userEmail,
        },
        select: {
          id: true,
        },
      })

      // Check if this email was delivered to a parent from a child account
      const deliveredTo = headersObj["delivered-to"] || headersObj["x-original-to"];
      let parentId = null;
      
      // If this email was delivered to the parent, find the parent email record
      if (deliveredTo && deliveredTo !== userEmail) {
        const parentEmail = await prisma.email.findFirst({
          where: {
            userEmail: deliveredTo,
            originalRecipient: userEmail, // The child account that sent this
          },
          orderBy: {
            date: "desc"
          }
        });
        
        if (parentEmail) {
          parentId = parentEmail.id;
        }
      }

      // Create the email object for database storage (matching Prisma Email model)
      const email = {
        id: message.id!,
        threadId: threadId,
        gmailMessageId: message.id!, // ✅ Add Gmail ID explicitly
        subject,
        sender,
        userEmail,
        date: new Date(Number(internalDate)),
        preview: snippet,
        read: !message.labelIds?.includes("UNREAD"),
        archived: message.labelIds?.includes("ARCHIVE") || false,
        trash: message.labelIds?.includes("TRASH") || false,
        body: html || "", // Ensure body is not undefined
        priority: "normal", // Temporary priority, will be updated by async task
        isHandled: false, // Add required field
        // Store headers as JSON string for later use in auto-response engine
        headers: JSON.stringify(headers),
        categoryId: tempCategory?.id || null, // Temporary category, will be updated by async task
        // Parent-Child relationship fields
        originalRecipient: headersObj["delivered-to"] || headersObj["x-original-to"], // Extract original recipient from headers
        deliveredToParent: userEmail, // The parent email is the one we're syncing to
        parentId, // Link to parent if found
      }

      // 🔍 DEBUG: Log each email being saved
      console.log(`  📧 Saving email: ${email.id} with threadId: ${email.threadId}`)

      emailsToSave.push(email)
    }
  }

  // Step 4: Save new emails
  if (emailsToSave.length > 0) {
    await prisma.email.createMany({
      data: emailsToSave,
      skipDuplicates: true,
    })
  }

  console.log("New emails saved:", emailsToSave.length)

  // Step 5: Return emails grouped by thread (latest per thread)
  const emailsByThread = new Map<string, Email[]>()
  emailsToSave.forEach((email) => {
    const threadId = email.threadId
    if (!emailsByThread.has(threadId)) {
      emailsByThread.set(threadId, [])
    }
    emailsByThread.get(threadId)!.push(email)
  })

  // Return only the latest email from each thread
  const latestEmails: Email[] = []
  emailsByThread.forEach((emails) => {
    const sorted = emails.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    const latest = sorted[0]

    // Add thread metadata
    latest.replyCount = emails.length - 1
    latest.threadSize = emails.length

    latestEmails.push(latest)
  })

  return emailsToSave
}

/**
 * Reprocess existing emails for categorization and prioritization
 */
async function reprocessExistingEmails(userEmail: string): Promise<void> {
  console.log(`Reprocessing existing emails for user ${userEmail}...`)

  // Get all emails for the user
  const emails = await prisma.email.findMany({
    where: {
      userEmail,
    },
    select: {
      id: true,
      subject: true,
      sender: true,
      body: true,
      categoryId: true,
    },
  })

  console.log(`Found ${emails.length} emails to reprocess`)

  // Process emails in batches to avoid overwhelming the system
  const BATCH_SIZE = 10
  const batches = Math.ceil(emails.length / BATCH_SIZE)

  for (let i = 0; i < batches; i++) {
    const start = i * BATCH_SIZE
    const end = Math.min(start + BATCH_SIZE, emails.length)
    const batch = emails.slice(start, end)

    console.log(`Processing batch ${i + 1}/${batches} (${batch.length} emails)`)

    // Process each email in the batch
    const updates = await Promise.all(
      batch.map(async (email) => {
        const { categoryId, priority } = await processEmail(
          {
            id: email.id,
            subject: email.subject,
            sender: email.sender,
            body: email.body,
            userEmail,
          },
          email.categoryId,
        )

        return {
          id: email.id,
          categoryId,
          priority,
        }
      }),
    )

    // Update emails in the database
    for (const update of updates) {
      await prisma.email.update({
        where: {
          id: update.id,
        },
        data: {
          categoryId: update.categoryId,
          priority: update.priority,
        },
      })
    }

    // Add a small delay to avoid rate limiting
    if (i < batches - 1) {
      await new Promise((resolve) => setTimeout(resolve, 500))
    }
  }

  console.log(`Finished reprocessing ${emails.length} emails for user ${userEmail}`)
}

// ===== Main Functions =====

/**
 * Fetch emails from Gmail - Server-side only function
 * @param accessToken - Google OAuth access token
 * @param maxPages - Maximum number of pages to fetch (default: 10)
 * @param refresh - Whether to reprocess all existing emails (default: false)
 */
export async function fetchEmails(
  accessToken: string,
  maxPages = 10,
  refresh = false,
  page = 1,
  limit = 15,
): Promise<Email[]> {
  // Check if we're in a server-side context
  const isServer = typeof window === "undefined"

  if (isServer) {
    // Use the server-side implementation
    const { fetchEmails: fetchEmailsServer } = await import("@/app/actions/gmail-actions")
    return fetchEmailsServer(accessToken, maxPages, refresh, page, limit)
  } else {
    // Client-side: use API endpoint
    try {
      const response = await fetch(
        `/api/emails/fetch?maxPages=${maxPages}&refresh=${refresh}&page=${page}&limit=${limit}`,
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
          },
        },
      )

      if (!response.ok) {
        throw new Error(`Failed to fetch emails: ${response.statusText}`)
      }

      const data = await response.json()
      return data.emails || []
    } catch (error) {
      console.error("Error fetching emails:", error)
      return []
    }
  }
}

/**
 * Get all saved emails for a user, grouped by thread (latest per thread)
 */
export async function getAllSavedEmails(
  userEmail: string,
  page = 1,
  limit = 15,
  filter = "inbox",
): Promise<{ emails: Email[]; totalCount: number }> {
  if (!userEmail) return { emails: [], totalCount: 0 }

  // Check if we're in a server-side context
  const isServer = typeof window === "undefined"

  if (isServer) {
    // Use the server-side implementation
    const { getAllSavedEmails: getAllSavedEmailsServer } = await import("@/app/actions/gmail-actions")
    return getAllSavedEmailsServer(userEmail, page, limit, filter)
  } else {
    // Client-side: use API endpoint
    try {
      const response = await fetch(`/api/emails?page=${page}&limit=${limit}&filter=${filter}`, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
        },
      })

      if (!response.ok) {
        throw new Error(`Failed to get emails: ${response.statusText}`)
      }

      const data = await response.json()
      return { emails: data.emails || [], totalCount: data.totalCount || 0 }
    } catch (error) {
      console.error("Error getting saved emails:", error)
      return { emails: [], totalCount: 0 }
    }
  }
}

/**
 * Helper function to encode words for email headers
 */
export function encodeWord(str: string, encoding: "Q" | "B" = "B"): string {
  return `=?UTF-8?${encoding}?${Buffer.from(str).toString("base64")}?=`
}

/**
 * Send a reply to an email
 */
export async function sendReplyEmail({
  accessToken,
  to,
  cc,
  subject,
  threadId,
  message,
  originalMessageId,
  attachments = [],
  fromAddress, // Add fromAddress parameter
}: {
  accessToken: string
  to: string
  cc?: string
  subject: string
  threadId: string
  message: string
  originalMessageId: string
  attachments?: Array<{ name: string; type: string; content: string }>
  fromAddress?: string // Add fromAddress to the parameter type
}): Promise<void> {
  console.log("📤 Gmail Actions: sendReplyEmail called", { 
    to, 
    cc, 
    subject, 
    threadId, 
    originalMessageId, 
    fromAddress, 
    attachmentsCount: attachments.length 
  })
  
  const isServer = typeof window === "undefined"

  if (isServer) {
    // Instead of sending the email synchronously, create an async task
    const replyEmailTask = {
      type: 'reply_email' as const,
      replyData: {
        accessToken,
        to,
        cc,
        subject,
        threadId,
        message,
        originalMessageId,
        attachments,
        fromAddress
      }
    }
    
    // Create async task for sending reply
    await createAsyncTask(replyEmailTask)
    
    console.log("✅ Gmail Actions: Reply email task queued for async processing")
    return
  } else {
    // Client fallback (should never happen here)
    console.error("❌ Gmail Actions: sendReplyEmail should not run on the client")
    throw new Error("sendReplyEmail should not run on the client")
  }
}

/**
 * Sync a single Gmail thread into the database
 */
export async function syncThread(
  accessToken: string,
  threadId: string,
  userEmail: string,
): Promise<{ saved: number }> {
  const oauth2Client = new google.auth.OAuth2()
  oauth2Client.setCredentials({ access_token: accessToken })
  const gmail = google.gmail({ version: "v1", auth: oauth2Client })

  const res = await gmail.users.threads.get({ userId: "me", id: threadId, format: "full" })
  const thread = res.data
  if (!thread.messages || thread.messages.length === 0) {
    return { saved: 0 }
  }

  // Oldest first
  const sortedMessages = thread.messages.sort((a, b) => {
    const dateA = Number.parseInt(a.internalDate || "0")
    const dateB = Number.parseInt(b.internalDate || "0")
    return dateA - dateB
  })

  const toSave: any[] = []

  for (const message of sortedMessages) {
    const exists = await prisma.email.findUnique({ where: { id: message.id! } })
    if (exists) continue

    const headers = message.payload?.headers || []
    const headersObj = getHeadersObject(headers)
    const subject = headersObj.subject || ""
    const fromHeader = headersObj.from || ""
    const sender = fromHeader.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/)?.[0] || fromHeader
    const snippet = message.snippet || ""
    const html = extractBody(message.payload)
    const internalDate = message.internalDate

    const { categoryId, priority } = await processEmail({
      id: message.id!,
      subject,
      sender,
      body: html,
      userEmail,
    })

    toSave.push({
      id: message.id!,
      threadId,
      gmailMessageId: message.id!,
      subject,
      sender,
      userEmail,
      date: new Date(Number(internalDate)),
      preview: snippet,
      read: !message.labelIds?.includes("UNREAD"),
      archived: message.labelIds?.includes("ARCHIVE") || false,
      trash: message.labelIds?.includes("TRASH") || false,
      body: html,
      categoryId,
      priority,
    })
  }

  if (toSave.length > 0) {
    await prisma.email.createMany({ data: toSave, skipDuplicates: true })
  }

  return { saved: toSave.length }
}

/**
 * Send a new email (not a reply)
 */
export async function sendNewEmail({
  accessToken,
  to,
  subject,
  message,
  attachments = [],
  fromAddress, // Add fromAddress parameter
}: {
  accessToken: string
  to: string
  subject: string
  message: string
  attachments?: Array<{ name: string; type: string; content: string; size: number }>
  fromAddress?: string // Add fromAddress to the parameter type
}): Promise<{ messageId: string }> {
  console.log("📤 Gmail Actions: sendNewEmail called", { to, subject, fromAddress, attachmentsCount: attachments.length })
  
  // Instead of sending the email synchronously, create an async task
  const newEmailTask = {
    type: 'new_email' as const,
    emailData: {
      accessToken,
      to,
      subject,
      message,
      attachments,
      fromAddress
    }
  }
  
  // Create async task for sending new email
  await createAsyncTask(newEmailTask)
  
  console.log("✅ Gmail Actions: New email task queued for async processing")
  // Generate a temporary messageId that will be updated when the email is actually sent
  const tempMessageId = `temp_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
  return { messageId: tempMessageId }
}

/**
 * Clean and extract Gmail message ID from various formats
 */
function cleanGmailMessageId(messageId: string): string {
  if (!messageId) return messageId

  // Remove angle brackets if present (from Message-ID headers)
  let cleaned = messageId.replace(/^<|>$/g, '')

  // If it looks like a Message-ID header (contains @ and domain),
  // it's not a Gmail message ID, return as-is for now
  if (cleaned.includes('@') && cleaned.includes('.')) {
    return cleaned
  }

  return cleaned
}

/**
 * Validate if a string looks like a valid Gmail message ID
 */
function isValidGmailMessageId(messageId: string): boolean {
  const cleaned = cleanGmailMessageId(messageId)

  // Gmail message IDs are typically long alphanumeric strings without hyphens
  // They're usually 16+ characters long and contain only letters and numbers
  // However, some Message-ID headers might be stored as gmailMessageId
  if (cleaned.includes('@') && cleaned.includes('.')) {
    // This looks like a Message-ID header, which is valid but different format
    return cleaned.length > 10
  }

  // Standard Gmail message ID format
  return cleaned.length >= 10 &&
         /^[a-zA-Z0-9]+$/.test(cleaned) &&
         !cleaned.includes('-') &&
         !cleaned.startsWith('cm') &&
         !cleaned.startsWith('cl')
}

/**
 * Mark an email as read in Gmail
 */
export async function markEmailAsReadInGmail({
  accessToken,
  messageId,
}: {
  accessToken: string
  messageId: string
}): Promise<{ success: boolean; error?: string }> {
  try {
    console.log(`🔄 Attempting to mark email as read in Gmail: ${messageId}`)

    // Clean the message ID
    const cleanedMessageId = cleanGmailMessageId(messageId)
    console.log(`🧹 Cleaned message ID: ${cleanedMessageId}`)

    // Validate message ID format
    if (!cleanedMessageId || !isValidGmailMessageId(cleanedMessageId)) {
      throw new Error(`Invalid Gmail message ID format: ${messageId} (cleaned: ${cleanedMessageId})`)
    }

    // Create Gmail API client
    const auth = new google.auth.OAuth2()
    auth.setCredentials({ access_token: accessToken })
    const gmail = google.gmail({ version: "v1", auth })

    // First, try to get the message to verify it exists
    try {
      const messageInfo = await gmail.users.messages.get({
        userId: "me",
        id: cleanedMessageId,
        format: "minimal"
      })

      console.log(`📧 Found Gmail message: ${cleanedMessageId}, labels: ${messageInfo.data.labelIds?.join(', ')}`)
    } catch (getError) {
      console.error(`❌ Gmail message not found: ${cleanedMessageId}`, getError)
      throw new Error(`Gmail message not found: ${cleanedMessageId}`)
    }

    // Remove the UNREAD label to mark as read
    const result = await gmail.users.messages.modify({
      userId: "me",
      id: cleanedMessageId,
      requestBody: {
        removeLabelIds: ["UNREAD"]
      }
    })

    console.log(`✅ Email ${cleanedMessageId} marked as read in Gmail`)
    return { success: true }

  } catch (error) {
    console.error("❌ Failed to mark email as read in Gmail:", error)

    // Extract more specific error information
    let errorMessage = 'Unknown error occurred'
    if (error instanceof Error) {
      errorMessage = error.message
    } else if (typeof error === 'object' && error !== null && 'message' in error) {
      errorMessage = String(error.message)
    }

    return {
      success: false,
      error: errorMessage
    }
  }
}

/**
 * Mark an email as unread in Gmail
 */
export async function markEmailAsUnreadInGmail({
  accessToken,
  messageId,
}: {
  accessToken: string
  messageId: string
}): Promise<{ success: boolean; error?: string }> {
  try {
    // Clean the message ID
    const cleanedMessageId = cleanGmailMessageId(messageId)
    console.log(`🧹 Cleaned message ID: ${cleanedMessageId}`)

    // Create Gmail API client
    const auth = new google.auth.OAuth2()
    auth.setCredentials({ access_token: accessToken })
    const gmail = google.gmail({ version: "v1", auth })

    // Add the UNREAD label to mark as unread
    await gmail.users.messages.modify({
      userId: "me",
      id: cleanedMessageId,
      requestBody: {
        addLabelIds: ["UNREAD"]
      }
    })

    console.log(`✅ Email ${cleanedMessageId} marked as unread in Gmail`)
    return { success: true }

  } catch (error) {
    console.error("❌ Failed to mark email as unread in Gmail:", error)
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error occurred'
    }
  }
}

/**
 * Archive an email in Gmail
 */
export async function archiveEmailInGmail({
  accessToken,
  messageId,
}: {
  accessToken: string
  messageId: string
}): Promise<{ success: boolean; error?: string }> {
  try {
    // Clean the message ID
    const cleanedMessageId = cleanGmailMessageId(messageId)
    console.log(`🧹 Cleaned message ID: ${cleanedMessageId}`)

    // Create Gmail API client
    const auth = new google.auth.OAuth2()
    auth.setCredentials({ access_token: accessToken })
    const gmail = google.gmail({ version: "v1", auth })

    // Remove the INBOX label to archive
    await gmail.users.messages.modify({
      userId: "me",
      id: cleanedMessageId,
      requestBody: {
        removeLabelIds: ["INBOX"]
      }
    })

    console.log(`✅ Email ${cleanedMessageId} archived in Gmail`)
    return { success: true }

  } catch (error) {
    console.error("❌ Failed to archive email in Gmail:", error)
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error occurred'
    }
  }
}

/**
 * Delete an email in Gmail (move to trash)
 */
export async function deleteEmailInGmail({
  accessToken,
  messageId,
}: {
  accessToken: string
  messageId: string
}): Promise<{ success: boolean; error?: string }> {
  try {
    // Clean the message ID
    const cleanedMessageId = cleanGmailMessageId(messageId)
    console.log(`🧹 Cleaned message ID: ${cleanedMessageId}`)

    // Create Gmail API client
    const auth = new google.auth.OAuth2()
    auth.setCredentials({ access_token: accessToken })
    const gmail = google.gmail({ version: "v1", auth })

    // Move to trash
    await gmail.users.messages.trash({
      userId: "me",
      id: cleanedMessageId
    })

    console.log(`✅ Email ${cleanedMessageId} moved to trash in Gmail`)
    return { success: true }

  } catch (error) {
    console.error("❌ Failed to delete email in Gmail:", error)
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error occurred'
    }
  }
}
