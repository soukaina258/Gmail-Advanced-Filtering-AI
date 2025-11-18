import { google, type gmail_v1 } from "googleapis"
import { Base64 } from "js-base64"
import { htmlToText } from "html-to-text"
import { categorizeByKeyword, categorizeEmail, prioritizeEmail } from "@/lib/ai-filter"
import type { Email, PriorityLevel, Attachment } from "@/lib/types"
import { prisma } from "@/lib/prisma"
import { Buffer } from "buffer"
// Removed background processor - using direct processing now
import { AutoResponseEngine } from "@/lib/auto-response-engine"
import { getValidAccessToken } from "@/lib/token-storage"
import { sendReplyEmail } from "@/lib/gmail-actions"


export async function queueEmailForAutoResponse(
  emailId: string,
  emailData: {
    subject: string
    sender: string
    body: string
    category?: string
    priority?: string
    date: Date
    userEmail: string
  }
): Promise<void> {
  try {
    // Process email with auto-response engine in background
    setTimeout(async () => {
      try {
        const engine = AutoResponseEngine.getInstance()

        // Extract sender domain
        const senderDomain = emailData.sender.includes('@')
          ? emailData.sender.split('@')[1]
          : ''

        // Process the email through the auto-response engine
        // The engine will handle all logging internally
        const result = await engine.processEmail({
          id: emailId,
          subject: emailData.subject,
          sender: emailData.sender,
          senderDomain,
          body: emailData.body,
          category: emailData.category,
          priority: emailData.priority,
          date: emailData.date
        })

        console.log(`🤖 Auto-response processed for email ${emailId}:`, {
          shouldRespond: result.shouldRespond,
          processingTime: result.processingTime,
          actionsExecuted: result.actions.length
        })

        // If the engine determined we should respond and generated content
        if (result.shouldRespond && result.responseContent) {
          console.log(`📤 Auto-response ready for email ${emailId}: ${result.responseContent.substring(0, 100)}...`)

          try {
            // Get the user's access token
            const accessToken = await getValidAccessToken(emailData.userEmail)

            if (accessToken) {
              // Send the reply email
              await sendReplyEmail({
                accessToken,
                to: emailData.sender,
                subject: emailData.subject,
                threadId: emailId, // Use emailId as threadId
                message: result.responseContent,
                originalMessageId: emailId,
                attachments: []
              })

              console.log(`✅ Auto-response sent for email ${emailId}`)
            } else {
              console.error(`❌ No valid access token for user ${emailData.userEmail}`)
            }
          } catch (sendError) {
            console.error(`❌ Failed to send auto-response for email ${emailId}:`, sendError)
          }
        }
      } catch (error) {
        console.error(`Auto-response processing failed for email ${emailId}:`, error)
      }
    }, 1000) // Small delay to ensure email is saved
  } catch (error) {
    console.error('Failed to queue email for auto-response:', error)
  }
}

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
 * Extract body content from Gmail message payload and preserve the actual html formatting
 */
function extractBody(payload: gmail_v1.Schema$MessagePart | undefined): string {
  if (!payload) return ""

  // Function to recursively search for text content in parts
  const findTextContent = (part: gmail_v1.Schema$MessagePart): string => {
    // If this part has direct body data
    if (part.body?.data) {
      const decoded = Base64.decode(part.body.data.replace(/-/g, "+").replace(/_/g, "/"))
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

    // If this part has nested parts, search recursively
    if (part.parts && part.parts.length > 0) {
      for (const subPart of part.parts) {
        // Skip attachment parts (they have filename)
        if (subPart.filename) continue

        // Look for text content in nested parts
        if (subPart.mimeType === "text/html" && subPart.body?.data) {
          return Base64.decode(subPart.body.data.replace(/-/g, "+").replace(/_/g, "/"))
        }

        if (subPart.mimeType === "text/plain" && subPart.body?.data) {
          const plainText = Base64.decode(subPart.body.data.replace(/-/g, "+").replace(/_/g, "/"))
          return plainText
            .split("\n\n")
            .map((paragraph) => `<p>${paragraph.replace(/\n/g, "<br>")}</p>`)
            .join("")
        }

        // Recursively search in nested parts
        const nestedContent = findTextContent(subPart)
        if (nestedContent) return nestedContent
      }
    }

    return ""
  }

  // First try to find HTML part for rich formatting
  const htmlPart = (payload.parts || []).find((part) => part.mimeType === "text/html" && !part.filename)
  if (htmlPart?.body?.data) {
    return Base64.decode(htmlPart.body.data.replace(/-/g, "+").replace(/_/g, "/"))
  }

  // Then try to find plain text part
  const textPart = (payload.parts || []).find((part) => part.mimeType === "text/plain" && !part.filename)
  if (textPart?.body?.data) {
    const plainText = Base64.decode(textPart.body.data.replace(/-/g, "+").replace(/_/g, "/"))
    return plainText
      .split("\n\n")
      .map((paragraph) => `<p>${paragraph.replace(/\n/g, "<br>")}</p>`)
      .join("")
  }

  // If no direct text parts found, search recursively
  const foundContent = findTextContent(payload)
  if (foundContent) return foundContent

  // Last resort: use body data directly if available
  if (payload.body?.data) {
    const decoded = Base64.decode(payload.body.data.replace(/-/g, "+").replace(/_/g, "/"))
    if (decoded.includes("<") && decoded.includes(">")) {
      return decoded
    } else {
      return decoded
        .split("\n\n")
        .map((paragraph) => `<p>${paragraph.replace(/\n/g, "<br>")}</p>`)
        .join("")
    }
  }

  return ""
}


async function extractAttachments(
  gmail: gmail_v1.Gmail,
  messageId: string,
  payload: gmail_v1.Schema$MessagePart | undefined,
): Promise<Attachment[]> {
  if (!payload) return []

  const attachments: Attachment[] = []

  const supportedMimeTypes = [
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "image/png",
    "image/jpeg",
    "image/jpg",
    "image/webp",
    "image/gif",
    "text/plain",
    "text/csv",
    "application/zip",
  ]

  const processParts = async (parts: gmail_v1.Schema$MessagePart[]) => {
    for (const part of parts) {
      if (part.filename && part.body?.attachmentId && part.mimeType) {
        // Only process supported file types
        if (supportedMimeTypes.includes(part.mimeType)) {
          try {
            console.log(`Processing attachment: ${part.filename} (${part.mimeType})`)
            attachments.push({
              id: part.body.attachmentId, // Use attachmentId as the id
              filename: part.filename,
              mimeType: part.mimeType,
              size: part.body.size || 0,
              attachmentId: part.body.attachmentId,
              data: "",
              downloadUrl: "",
            })

            console.log(`Successfully processed attachment: ${part.filename}`)
          } catch (error) {
            console.error(`Error processing attachment ${part.filename}:`, error)
          }
        } else {
          console.log(`Skipping unsupported attachment type: ${part.mimeType} (${part.filename})`)
        }
      }

      // Recursively process nested parts
      if (part.parts && part.parts.length > 0) {
        await processParts(part.parts)
      }
    }
  }

  // Process all parts if they exist
  if (payload.parts && payload.parts.length > 0) {
    await processParts(payload.parts)
  }

  console.log(`Extracted ${attachments.length} attachments for message ${messageId}`)
  return attachments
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
  },
  existingCategoryId?: string | null,
): Promise<{ categoryId: string | null; priority: PriorityLevel }> {
  const { subject, sender, body, userEmail } = emailData

  try {
    // Clean the body before using it in categorization
    const cleanedBody = cleanHtmlFromBody(body)

    // Start AI categorization asynchronously (don't wait for result)
    const combinedText = `${sender} ${subject} ${cleanedBody}`

    // First try keyword-based categorization
    const keywordCategory = await categorizeByKeyword(combinedText, userEmail)

    console.log("Keyword Category action section:", keywordCategory)
    if (keywordCategory && keywordCategory !== "Autre") {
      // If keyword match found, use it immediately
      var categoryName = keywordCategory
    } else {
      // Start AI categorization asynchronously (don't block email creation)
      console.log("🔮 ASYNC-AI: Starting async AI categorization")
      categorizeEmail(
        {
          id: emailData.id, // Include email ID for tracking
          subject,
          sender,
          body: cleanedBody,
        },
        userEmail,
      ).catch(error => {
        console.error("❌ ASYNC-AI: Error in async categorization:", error)
      })

      // Don't assign any category initially - let AI update it
      var categoryName = null
    }

    // Find the category ID (only if we have a category name from keywords)
    let categoryId = null

    if (categoryName) {
      const category = await prisma.category.findFirst({
        where: {
          name: categoryName,
          userEmail,
        },
        select: {
          id: true,
        },
      })
      categoryId = category?.id
    }

    // If no category found and no keyword match, leave categoryId as null
    // This will show "Processing..." in the frontend until AI categorization completes

    // Determine priority
    let priority: PriorityLevel = "normal"
    try {
      const priorityResult = await prioritizeEmail({
        subject,
        sender,
      }).catch(() => "normal")

      // Map the priority to a valid PriorityLevel
      if (priorityResult === "high") {
        priority = "urgent"
      } else if (priorityResult === "low") {
        priority = "low"
      } else {
        priority = "normal"
      }
    } catch {
      priority = "normal"
    }

    // Ensure categoryId is never undefined by explicitly converting undefined to null
    return { categoryId: categoryId || null, priority }
  } catch (error) {
    console.error("Error processing email:", error)
    return { categoryId: existingCategoryId || null, priority: "normal" }
  }
}

/**
 * Ensure 'Autre' category exists for a user
 */
export async function ensureDefaultCategories(userEmail: string): Promise<void> {
  // Default color for 'Autre' category
  const AUTRE_COLOR = { text: "text-gray-400", bg: "bg-gray-900/20", border: "border-gray-500" }

  // Default tags for 'Autre' category (empty)
  const DEFAULT_AUTRE_TAGS: string[] = []

  const email = userEmail
    // Check if user exists, create if not
    ; (await prisma.user.findUnique({ where: { email } })) || (await prisma.user.create({ data: { email } }))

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
 * Fetch new emails from Gmail API - FAST VERSION (configurable AI processing)
 */
async function fetchNewEmailsFast(
  gmail: gmail_v1.Gmail,
  userEmail: string,
  afterTimestamp: number,
  maxPages: number,
  skipAIProcessing: boolean = true,
): Promise<Email[]> {
  const allMessages: gmail_v1.Schema$Message[] = []
  let nextPageToken: string | undefined
  let pageCount = 0

  // Step 1: List message IDs
  do {
    const res = await gmail.users.messages.list({
      userId: "me",
      maxResults: 50,
      pageToken: nextPageToken,
      q: `in:inbox after:${afterTimestamp}`,
    })

    allMessages.push(...(res.data.messages || []))
    nextPageToken = res.data.nextPageToken ?? undefined
    pageCount++
  } while (nextPageToken && pageCount < maxPages)

  console.log(`⚡ FAST: Found ${allMessages.length} new messages since ${new Date(afterTimestamp * 1000)}`)

  // Step 2: Get message details and save them FAST (no AI processing)
  const processedEmails: Email[] = []
  const existingEmails = new Set()

  // Check which emails already exist in the database
  const existingEmailIds = await prisma.email.findMany({
    where: {
      userEmail,
      id: {
        in: allMessages.map((msg) => msg.id || ""),
      },
    },
    select: { id: true },
  })

  existingEmailIds.forEach((email) => {
    existingEmails.add(email.id)
  })

  // Process each message FAST
  for (const message of allMessages) {
    const messageId = message.id
    if (!messageId || existingEmails.has(messageId)) continue

    try {
      // Get full message details
      const res = await gmail.users.messages.get({
        userId: "me",
        id: messageId,
      })

      const msg = res.data
      if (!msg) continue

      // Extract basic email data
      const headers = msg.payload?.headers || []
      const subject = headers.find((h) => h.name === "Subject")?.value || "No Subject"
      const from = headers.find((h) => h.name === "From")?.value || "Unknown Sender"
      const date = headers.find((h) => h.name === "Date")?.value || new Date().toISOString()
      const messageIdHeader = headers.find((h) => h.name === "Message-ID")?.value || messageId

      // Extract sender email address for accurate comparison
      const senderEmailMatch = from.match(/<([^>]+)>/)
      const senderEmail = senderEmailMatch ? senderEmailMatch[1].trim() : from.trim()

      // Extract body using the proper extractBody function to preserve HTML formatting
      const body = extractBody(msg.payload)
      let preview = ""

      // Extract attachments
      const attachments = await extractAttachments(gmail, messageId, msg.payload)
      console.log(`⚡ FAST: Email ${messageId} has ${attachments.length} attachments`)

      preview = body.substring(0, 150).replace(/\s+/g, " ").trim()

      const threadId = msg.threadId || messageId

      // ✅ COMPREHENSIVE: Use transaction to check and prevent duplicates atomically
      const shouldSkip = await prisma.$transaction(async (tx) => {
        // Check if this exact message already exists in the database
        const existingMessage = await tx.email.findFirst({
          where: {
            OR: [
              { id: messageId },
              { gmailMessageId: messageIdHeader }
            ],
            userEmail,
            trash: false,
          },
        });

        // If this exact message already exists, skip processing completely
        if (existingMessage) {
          console.log(`⏭️ SKIP: Message ${messageId} (gmailMessageId: ${messageIdHeader}) already exists in database as ${existingMessage.id}`);
          return true;
        }

        // ✅ CRITICAL: Check if this message was already processed in this thread
        // Look for any email in this thread that was updated recently with this message content
        const recentThreadUpdate = await tx.email.findFirst({
          where: {
            userEmail,
            threadId: threadId,
            trash: false,
            // Check for messages updated in the last 2 minutes (shorter window)
            updatedAt: {
              gte: new Date(Date.now() - 2 * 60 * 1000)
            }
          },
        });

        if (recentThreadUpdate) {
          console.log(`⏭️ SKIP: Thread ${threadId} was recently updated (${recentThreadUpdate.updatedAt}) - likely already processed this message ${messageId}`);
          return true;
        }

        return false;
      });

      if (shouldSkip) {
        continue;
      }

      // ✅ IMPROVED: Check if this is a reply to ANY existing thread first
      // This prevents creating duplicate emails for the same thread
      const existingThreadEmail = await prisma.email.findFirst({
        where: {
          userEmail,
          threadId: threadId,
          trash: false,
        },
        orderBy: { date: "desc" }, // Get the most recent email in the thread
      })

      let savedEmail

      if (existingThreadEmail) {
        // ✅ Check if this is the user's own reply (sent by them)
        // Use senderEmail (extracted email address) for more accurate comparison
        const isUserOwnReply = senderEmail === userEmail || senderEmail.toLowerCase() === userEmail.toLowerCase();

        console.log(`🔍 THREAD REPLY CHECK: Thread ${threadId}, senderEmail: "${senderEmail}", userEmail: "${userEmail}", isUserOwnReply: ${isUserOwnReply}, existingThreadEmail: ${existingThreadEmail.id}, currentStatus: "${existingThreadEmail.status}"`);

        // ✅ FIXED: Always create a new email entry for each message in the thread
        // This is the correct Gmail behavior - each email in a conversation is a separate entry

        // First check if this exact message already exists to prevent duplicates
        const existingMessage = await prisma.email.findFirst({
          where: {
            OR: [
              { id: messageId },
              { gmailMessageId: messageIdHeader }
            ],
            userEmail,
            trash: false,
          },
        });

        if (existingMessage) {
          console.log(`⏭️ SKIP: Message ${messageId} (gmailMessageId: ${messageIdHeader}) already exists in database as ${existingMessage.id}`);
          savedEmail = existingMessage;
        } else {
          // ✅ FIXED: Skip creating email entries for user's own replies - they should only exist in emailReply table
          if (isUserOwnReply) {
            console.log(`⏭️ SKIP: User's own reply ${messageId} - already exists in emailReply table, not creating duplicate email entry`);
            savedEmail = existingThreadEmail; // Use the original thread email for processing
            
            // Update the existing thread email's date to reflect the latest activity
            await prisma.email.update({
              where: { id: existingThreadEmail.id },
              data: { 
                date: new Date(date), // Update to the reply date to show it as the latest activity
                read: false // Mark as unread since there's new activity
              }
            });
            console.log(`📝 Updated thread email ${existingThreadEmail.id} with latest activity date`);
          } else {
            // Create new email entry for external replies only
            const shouldResetStatus = existingThreadEmail.status === "terminé" || existingThreadEmail.status === "en attente client";

            savedEmail = await prisma.email.create({
              data: {
                id: messageId,
                threadId: threadId,
                gmailMessageId: messageIdHeader,
                subject,
                sender: from,
                preview,
                body,
                date: new Date(date),
                userEmail,
                status: shouldResetStatus ? "à traiter" : "à traiter",
                isHandled: shouldResetStatus ? false : false,
                handledAt: shouldResetStatus ? null : null,
                read: false,
                archived: false,
                trash: false,
                categoryId: null,
                priority: "normal",
              },
              include: { category: true },
            });

            console.log(`📝 Created new email entry ${messageId} in thread ${threadId} (external reply)`);

            // If it's an external reply that should reset status, update ALL emails in the thread
            if (shouldResetStatus) {
              await prisma.email.updateMany({
                where: {
                  threadId: threadId,
                  userEmail,
                  trash: false,
                  id: { not: messageId }, // Don't update the newly created email
                },
                data: {
                  status: "à traiter",
                  isHandled: false,
                  handledAt: null,
                  read: false,
                },
              });
              console.log(`📝 Reset status to "à traiter" for all emails in thread ${threadId} due to external reply`);
            }
          }
        }
      } else {
        // Create new email for genuinely new messages (no existing thread)
        savedEmail = await prisma.email.create({
          data: {
            id: messageId,
            threadId: threadId,
            gmailMessageId: messageIdHeader,
            subject,
            sender: from,
            preview,
            body,
            date: new Date(date),
            userEmail,
            status: "à traiter",
            isHandled: false,
            read: false,
            archived: false,
            trash: false,
          },
          include: { category: true },
        })
      }

      // Direct processing - no queuing needed (categorizeEmail handles it directly)
      if (!skipAIProcessing) {
        console.log(`✅ DIRECT: Email ${messageId} will be processed directly by categorizeEmail`)
      } else {
        console.log(`⏭️ SKIP AI: Email ${messageId} AI processing skipped (fast mode)`)
      }

      // 🤖 AUTO-RESPONSE: Queue for auto-response processing
      try {
        await queueEmailForAutoResponse(messageId, {
          subject,
          sender: from,
          body,
          category: undefined, // Will be set after AI processing
          priority: savedEmail.priority,
          date: new Date(date),
          userEmail
        })
        console.log(`🤖 AUTO-RESPONSE: Email ${messageId} queued for auto-response processing`)
      } catch (autoResponseError) {
        console.warn('⚠️ Auto-response queueing failed (non-critical):', autoResponseError)
      }

      // Save attachments to database
      if (attachments.length > 0) {
        // Use the actual email ID (either updated existing email or new email)
        const emailIdForAttachments = existingThreadEmail ? existingThreadEmail.id : messageId

        await prisma.attachment.createMany({
          data: attachments.map((attachment) => ({
            emailId: emailIdForAttachments,
            filename: attachment.filename,
            mimeType: attachment.mimeType,
            size: attachment.size || 0,
            attachmentId: attachment.attachmentId,
          })),
          skipDuplicates: true,
        })
      }

      // IMPORTANT: Always add to processed emails (no special conditions needed)
      processedEmails.push({
        id: savedEmail.id,
        threadId: savedEmail.threadId,
        subject: savedEmail.subject,
        sender: savedEmail.sender,
        email: senderEmail, // Use the full from field as email
        emails: senderEmail, // Use the full from field as emails
        preview: savedEmail.preview,
        time: new Date(date).toISOString(), // Convert date to string for time field
        date: new Date(date).toISOString(), // Convert date to string
        body: savedEmail.body,
        category: "Autre",
        categoryId: savedEmail.categoryId || "", // Ensure not null
        priority: savedEmail.priority as PriorityLevel,
        read: savedEmail.read,
        archived: savedEmail.archived || false,
        trash: savedEmail.trash || false,
        userEmail: savedEmail.userEmail,
        isHandled: savedEmail.isHandled || false,
        reply: "",
        attachments: attachments.length > 0 ? attachments : undefined, // Include attachments in response
        // Add missing properties from Email interface
        gmailMessageId: messageIdHeader || savedEmail.id,
        isThreaded: false,
        threadSize: 1,
        replyCount: 0,
        sort: Array.prototype.sort,
        length: 0,
      })

      console.log(`⚡ FAST: Saved email ${messageId} instantly`)
    } catch (error) {
      console.error(`Error processing message ${messageId}:`, error)
    }
  }

  return processedEmails
}

/**
 * Fetch new emails from Gmail API
 */
async function fetchNewEmails(
  gmail: gmail_v1.Gmail,
  userEmail: string,
  afterTimestamp: number,
  maxPages: number,
): Promise<Email[]> {
  const allMessages: gmail_v1.Schema$Message[] = []
  // Define nextPageToken as string | undefined (not allowing null)
  let nextPageToken: string | undefined
  let pageCount = 0

  // Step 1: List message IDs
  do {
    const res = await gmail.users.messages.list({
      userId: "me",
      maxResults: 100,
      pageToken: nextPageToken,
      q: `after:${afterTimestamp}`,
    })

    const messages = res.data.messages || []
    allMessages.push(...messages)
    // Convert null to undefined to match the type declaration
    nextPageToken = res.data.nextPageToken || undefined
    pageCount++

    // Stop if we've reached the max pages or no more messages
    if (pageCount >= maxPages || !nextPageToken) break
  } while (nextPageToken)

  if (allMessages.length === 0) {
    return []
  }

  console.log(`Found ${allMessages.length} new messages since ${new Date(afterTimestamp * 1000)}`)

  // Step 2: Get message details and process them
  const processedEmails: Email[] = []
  const existingEmails = new Set()

  // Check which emails already exist in the database
  const existingEmailIds = await prisma.email.findMany({
    where: {
      userEmail,
      id: {
        in: allMessages.map((msg) => msg.id || ""),
      },
    },
    select: { id: true },
  })

  existingEmailIds.forEach((email) => {
    existingEmails.add(email.id)
  })

  // Process each message
  for (const message of allMessages) {
    const messageId = message.id
    if (!messageId || existingEmails.has(messageId)) continue

    try {
      // Get full message details
      const res = await gmail.users.messages.get({
        userId: "me",
        id: messageId,
      })

      const msg = res.data
      const headers = getHeadersObject(msg.payload?.headers)

      // Extract basic email data
      const subject = headers.subject || "(No Subject)"
      const from = headers.from || ""
      const sender = from
      const senderEmailMatch = from.match(/<([^>]+)>/)
      const senderEmail = senderEmailMatch ? senderEmailMatch[1].trim() : from.trim()
      const date = new Date(Number.parseInt(msg.internalDate || "0"))
      const body = extractBody(msg.payload)
      const snippet = msg.snippet || ""
      const threadId = msg.threadId || ""
      const messageIdHeader = headers["message-id"] || messageId

      // Extract attachments
      const attachments = await extractAttachments(gmail, messageId, msg.payload)
      console.log(`Email ${messageId} has ${attachments.length} attachments`)

      // OPTIMIZATION: Skip AI processing during initial load - use background processing instead
      console.log(`🚀 FAST: Saving email ${messageId} without AI processing`)

      // ✅ COMPREHENSIVE: Use transaction to check and prevent duplicates atomically
      const shouldSkip = await prisma.$transaction(async (tx) => {
        // Check if this exact message already exists in the database
        const existingMessage = await tx.email.findFirst({
          where: {
            OR: [
              { id: messageId },
              { gmailMessageId: messageIdHeader }
            ],
            userEmail,
            trash: false,
          },
        });

        // If this exact message already exists, skip processing completely
        if (existingMessage) {
          console.log(`⏭️ SKIP: Message ${messageId} (gmailMessageId: ${messageIdHeader}) already exists in database as ${existingMessage.id}`);
          return true;
        }

        // ✅ CRITICAL: Check if this message was already processed in this thread
        // Look for any email in this thread that was updated recently with this message content
        const recentThreadUpdate = await tx.email.findFirst({
          where: {
            userEmail,
            threadId: threadId,
            trash: false,
            // Check for messages updated in the last 2 minutes (shorter window)
            updatedAt: {
              gte: new Date(Date.now() - 2 * 60 * 1000)
            }
          },
        });

        if (recentThreadUpdate) {
          console.log(`⏭️ SKIP: Thread ${threadId} was recently updated (${recentThreadUpdate.updatedAt}) - likely already processed this message ${messageId}`);
          return true;
        }

        return false;
      });

      if (shouldSkip) {
        continue;
      }

      // ✅ IMPROVED: Check if this is a reply to ANY existing thread first
      // This prevents creating duplicate emails for the same thread
      const existingThreadEmail = await prisma.email.findFirst({
        where: {
          userEmail,
          threadId: threadId,
          trash: false,
        },
        orderBy: { date: "desc" }, // Get the most recent email in the thread
      })

      let email

      if (existingThreadEmail) {
        const isUserOwnReply = senderEmail === userEmail || senderEmail.toLowerCase() === userEmail.toLowerCase();

        console.log(`🔍 THREAD REPLY CHECK: Thread ${threadId}, senderEmail: "${senderEmail}", userEmail: "${userEmail}", isUserOwnReply: ${isUserOwnReply}, existingThreadEmail: ${existingThreadEmail.id}, currentStatus: "${existingThreadEmail.status}"`);


        const existingMessage = await prisma.email.findFirst({
          where: {
            OR: [
              { id: messageId },
              { gmailMessageId: messageIdHeader }
            ],
            userEmail,
            trash: false,
          },
        });

        if (existingMessage) {
          console.log(`⏭️ SKIP: Message ${messageId} (gmailMessageId: ${messageIdHeader}) already exists in database as ${existingMessage.id}`);
          email = existingMessage;
        } else {
          // ✅ FIXED: Skip creating email entries for user's own replies - they should only exist in emailReply table
          if (isUserOwnReply) {
            console.log(`⏭️ SKIP: User's own reply ${messageId} - already exists in emailReply table, not creating duplicate email entry`);
            email = existingThreadEmail; // Use the original thread email for processing
            
            // Update the existing thread email's date to reflect the latest activity
            await prisma.email.update({
              where: { id: existingThreadEmail.id },
              data: { 
                date: new Date(date), // Update to the reply date to show it as the latest activity
                read: false // Mark as unread since there's new activity
              }
            });
            console.log(`📝 Updated thread email ${existingThreadEmail.id} with latest activity date`);
          } else {
            // Create new email entry for external replies only
            const shouldResetStatus = existingThreadEmail.status === "terminé" || existingThreadEmail.status === "en attente client";

            email = await prisma.email.create({
              data: {
                id: messageId,
                threadId,
                gmailMessageId: messageIdHeader,
                subject,
                sender,
                preview: snippet,
                body,
                date,
                userEmail,
                status: shouldResetStatus ? "à traiter" : "à traiter",
                isHandled: shouldResetStatus ? false : false,
                handledAt: shouldResetStatus ? null : null,
                read: msg.labelIds?.includes("UNREAD") ? false : true,
                archived: false,
                trash: false,
                categoryId: null,
                priority: "normal",
              },
              include: { category: true },
            });

            console.log(`📝 Created new email entry ${messageId} in thread ${threadId} (external reply)`);

            // If it's an external reply that should reset status, update ALL emails in the thread
            if (shouldResetStatus) {
              await prisma.email.updateMany({
                where: {
                  threadId,
                  userEmail,
                  trash: false,
                  id: { not: messageId }, // Don't update the newly created email
                },
                data: {
                  status: "à traiter",
                  isHandled: false,
                  handledAt: null,
                  read: false,
                },
              });
              console.log(`📝 Reset status to "à traiter" for all emails in thread ${threadId} due to external reply`);
            }
          }
        }
      } else {
        // Create new email for genuinely new messages (no existing thread)
        email = await prisma.email.create({
          data: {
            id: messageId,
            threadId,
            gmailMessageId: messageIdHeader,
            subject,
            sender,
            preview: snippet,
            body,
            date,
            userEmail,
            status: "à traiter",
            isHandled: false,
            read: msg.labelIds?.includes("UNREAD") ? false : true,
            archived: false,
            trash: false,
          },
          include: { category: true },
        })
      }

      // Direct processing - no queuing needed (categorizeEmail handles it directly)
      const emailIdForProcessing = messageId
      console.log(`✅ DIRECT: Email ${emailIdForProcessing} will be processed directly by categorizeEmail`)

      // 🤖 AUTO-RESPONSE: Queue for auto-response processing if enabled
      try {
        await queueEmailForAutoResponse(emailIdForProcessing, {
          subject,
          sender,
          body,
          category: undefined, // Will be set after AI processing
          priority: email.priority,
          date,
          userEmail
        })
        console.log(`🤖 AUTO-RESPONSE: Email ${emailIdForProcessing} queued for auto-response processing`)
      } catch (autoResponseError) {
        console.warn('⚠️ Auto-response queueing failed (non-critical):', autoResponseError)
      }

      // ✅ Create attachment records with proper attachmentId
      if (attachments.length > 0) {
        // Use the actual email ID (either updated existing email or new email)
        const emailIdForAttachments = existingThreadEmail ? existingThreadEmail.id : messageId

        await prisma.attachment.createMany({
          data: attachments.map((attachment) => ({
            emailId: emailIdForAttachments,
            filename: attachment.filename,
            mimeType: attachment.mimeType,
            size: attachment.size || 0,
            attachmentId: attachment.attachmentId, // ✅ Store the Gmail attachment ID
            // Don't store data in database - fetch via API when needed
          })),
          skipDuplicates: true,
        })
      }

      // IMPORTANT: Always add to processed emails (no special conditions needed)
      processedEmails.push({
        id: email.id,
        threadId: email.threadId,
        subject: email.subject,
        sender: email.sender,
        email: senderEmail, // Use the full from field as email
        emails: senderEmail, // Use the full from field as emails
        preview: email.preview,
        time: new Date(date).toISOString(), // Convert date to string for time field
        date: new Date(date).toISOString(), // Convert date to string
        body: email.body,
        category: "Autre",
        categoryId: email.categoryId || "", // Ensure not null
        priority: email.priority as PriorityLevel,
        read: email.read,
        archived: email.archived || false,
        trash: email.trash || false,
        userEmail: email.userEmail,
        isHandled: email.isHandled || false,
        reply: "",
        attachments: attachments.length > 0 ? attachments : undefined, // Include attachments in response
        // Add missing properties from Email interface
        gmailMessageId: messageIdHeader || email.id,
        isThreaded: false,
        threadSize: 1,
        replyCount: 0,
        sort: Array.prototype.sort,
        length: 0,
      })
    } catch (error) {
      console.error(`Error processing message ${messageId}:`, error)
    }
  }

  return processedEmails
}

/**
 * Reprocess existing emails for categorization and prioritization
 */
export async function reprocessExistingEmails(userEmail: string): Promise<void> {
  // Get all emails for the user
  const emails = await prisma.email.findMany({
    where: { userEmail },
    select: {
      id: true,
      subject: true,
      sender: true,
      body: true,
      categoryId: true,
    },
  })

  console.log(`Reprocessing ${emails.length} emails for user ${userEmail}`)

  // Process each email
  for (const email of emails) {
    try {
      const { categoryId, priority } = await processEmail(
        {
          id: email.id, // Use id instead of gmailId
          subject: email.subject,
          sender: email.sender,
          body: email.body,
          userEmail,
        },
        email.categoryId,
      )

      // Update email record
      await prisma.email.update({
        where: { id: email.id },
        data: {
          categoryId,
          priority,
        },
      })
    } catch (error) {
      console.error(`Error reprocessing email ${email.id}:`, error)
    }
  }

  console.log(`Finished reprocessing emails for user ${userEmail}`)
}

/**
 * Unified email fetching function with different processing modes
 * @param accessToken - Google OAuth access token
 * @param userEmail - User email address
 * @param options - Configuration options
 */
export async function fetchNewEmailsUnified(
  accessToken: string,
  userEmail: string,
  options: {
    maxPages?: number
    mode?: 'fast' | 'full'
    skipAIProcessing?: boolean
    inboxOnly?: boolean
  } = {}
): Promise<Email[]> {
  const {
    maxPages = 2,
    mode = 'fast',
    skipAIProcessing = mode === 'fast',
    inboxOnly = mode === 'fast'
  } = options

  // Create Gmail API client
  const auth = new google.auth.OAuth2()
  auth.setCredentials({ access_token: accessToken })
  const gmail = google.gmail({ version: "v1", auth })

  // Ensure default categories exist
  await ensureDefaultCategories(userEmail)

  // Find the most recent email we have
  const mostRecentEmail = await prisma.email.findFirst({
    where: { userEmail, trash: false },
    orderBy: { date: "desc" },
    select: { date: true },
  })

  // Always fetch emails from the last 7 days only (for all users)
  const sevenDaysAgo = getStartOfDaysAgoTimestamp(7)
  const afterTimestamp = sevenDaysAgo

  console.log(`🚀 ${mode.toUpperCase()}: Fetching emails from last 7 days only (${new Date(sevenDaysAgo * 1000).toISOString()})`)

  // Use the appropriate processing function based on mode
  const newEmails = mode === 'fast'
    ? await fetchNewEmailsFast(gmail, userEmail, afterTimestamp, maxPages, skipAIProcessing)
    : await fetchNewEmails(gmail, userEmail, afterTimestamp, maxPages)

  console.log(`⚡ ${mode.toUpperCase()}: Saved ${newEmails.length} new emails`)

  return newEmails
}

/**
 * @deprecated Use fetchNewEmailsUnified instead
 * Kept for backward compatibility
 */
export async function fetchNewEmailsOnly(accessToken: string, userEmail: string, maxPages = 2): Promise<Email[]> {
  return fetchNewEmailsUnified(accessToken, userEmail, { maxPages, mode: 'fast' })
}

/**
 * Fetch new emails for a specific email address - used by admin dashboard
 * @param accessToken - Google OAuth access token for the email address
 * @param userEmail - The email address to fetch emails for
 * @param maxPages - Maximum number of pages to fetch (default: 10)
 */
export async function fetchNewEmailsForEmailAddress(
  accessToken: string,
  userEmail: string,
  maxPages = 10,
): Promise<Email[]> {
  console.log(`🔄 Fetching emails for email address: ${userEmail}`)

  // Create Gmail API client
  const auth = new google.auth.OAuth2()
  auth.setCredentials({ access_token: accessToken })
  const gmail = google.gmail({ version: "v1", auth })

  // Ensure default categories exist for this user
  await ensureDefaultCategories(userEmail)

  // Find the most recent email we have for this user
  const mostRecentEmail = await prisma.email.findFirst({
    where: { userEmail, trash: false },
    orderBy: { date: "desc" },
    select: { date: true },
  })

  // Always fetch emails from the last 7 days only (for all users)
  const sevenDaysAgo = getStartOfDaysAgoTimestamp(7)
  const afterTimestamp = sevenDaysAgo

  console.log(`📧 Fetching emails from last 7 days only for ${userEmail} (${new Date(sevenDaysAgo * 1000).toISOString()})`)

  // Fetch new emails using the fast method (with AI processing disabled for performance)
  const newEmails = await fetchNewEmailsFast(gmail, userEmail, afterTimestamp, maxPages, true)

  console.log(`✅ Successfully fetched ${newEmails.length} new emails for ${userEmail}`)

  return newEmails
}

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
  // Create Gmail API client
  const auth = new google.auth.OAuth2()
  auth.setCredentials({ access_token: accessToken })
  const gmail = google.gmail({ version: "v1", auth })

  // Get user info
  const userInfo = await gmail.users.getProfile({ userId: "me" })
  const userEmail = userInfo.data.emailAddress

  if (!userEmail) {
    throw new Error("Could not determine user email")
  }

  // Ensure default categories exist
  await ensureDefaultCategories(userEmail)

  // Skip automatic reprocessing - categorization now happens only when adding categories
  if (refresh) {
    console.log(`📧 Refresh requested for ${userEmail} - skipping automatic reprocessing`)
    const result = await getAllSavedEmails(userEmail, page, limit, "inbox", null)
    return result.emails
  }

  // Get timestamp for 7 days ago
  const sevenDaysAgoTimestamp = getStartOfDaysAgoTimestamp(7)

  // Find the most recent email we have
  const mostRecentEmail = await prisma.email.findFirst({
    where: { userEmail },
    orderBy: { date: "desc" },
    select: { date: true },
  })

  // If we have recent emails, only fetch newer ones
  // Always use 7 days ago timestamp for all users
  const afterTimestamp = sevenDaysAgoTimestamp

  // Fetch new emails
  await fetchNewEmails(gmail, userEmail, afterTimestamp, maxPages)

  // Get all saved emails
  const result = await getAllSavedEmails(userEmail, page, limit, "inbox", null)
  return result.emails
}

/**
 * ✅ OPTIMIZED: getAllSavedEmails with status data included to reduce API calls
 */
export async function getAllSavedEmails(
  userEmail: string,
  page = 1,
  limit = 15,
  filter = "inbox",
  accessibleEmailAddresses?: string[] | null,
): Promise<{ emails: Email[]; totalCount: number }> {
  if (!userEmail) return { emails: [], totalCount: 0 }

  try {
    const skip = (page - 1) * limit

    // Build where clause based on filter
    const sevenDaysAgo = new Date()
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)

    const whereClause: any = {
      trash: false,
      date: {
        gte: sevenDaysAgo // Only show emails from last 7 days
      }
    }

    console.log(`📅 FILTER: Only showing emails from ${sevenDaysAgo.toISOString()} onwards`)

    // Add email address filtering for agents
    if (accessibleEmailAddresses && accessibleEmailAddresses.length > 0) {
      // For agents: only show emails from accessible email addresses
      whereClause.userEmail = { in: accessibleEmailAddresses }
    } else {
      // For regular users: show emails for their email address
      whereClause.userEmail = userEmail
    }

    // Apply filter-specific conditions
    // ✅ NEW: Enhanced filtering logic for inbox and replies
    if (filter === "sent") {
      // For sent emails: only emails sent by the user
      whereClause.sender = userEmail
    } else if (filter === "inbox") {
      // ✅ NEW: For inbox: exclude emails sent by the user AND exclude completed/waiting emails
      whereClause.NOT = {
        sender: userEmail,
      }
      // ✅ NEW: Only show emails that are actively in inbox (not completed or waiting)
      whereClause.AND = [
        {
          OR: [
            { status: "à traiter" },
            { status: null }, // Include emails without status (default to à traiter)
          ],
        },
      ]
    } else if (filter === "handled") {
      // For handled emails: exclude sent emails AND only show completed emails
      whereClause.NOT = {
        sender: userEmail,
      }
      // Only show emails with status "terminé"
      whereClause.status = "terminé"
    } else if (filter === "en_attente_client") {
      // ✅ NEW: For en attente client emails: exclude sent emails AND only show en attente client status
      whereClause.NOT = {
        sender: userEmail,
      }
      // Only show emails with status "en attente client"
      whereClause.status = "en attente client"
    } else if (filter === "replies") {
      // ✅ NEW: For replies: emails that are replies AND not completed/waiting
      whereClause.subject = {
        startsWith: "Re:",
      }
      // ✅ NEW: Exclude completed and waiting emails from replies
      whereClause.AND = [
        {
          OR: [{ status: "à traiter" }, { status: null }],
        },
      ]
    } else if (filter.startsWith("category:")) {
      // ✅ NEW: For category filters: filter by specific category AND exclude completed/waiting
      const categoryName = filter.replace("category:", "")

      // Find the category by name
      const category = await prisma.category.findFirst({
        where: {
          name: categoryName,
          userEmail,
        },
      })

      if (category) {
        whereClause.categoryId = category.id
        // ✅ NEW: Also exclude completed and waiting emails from category views
        whereClause.AND = [
          {
            OR: [{ status: "à traiter" }, { status: null }],
          },
        ]
      } else {
        // If category doesn0t exist, return no results
        whereClause.id = "non-existent-id"
      }
    }
    // Add other filters as needed (replies, etc.)

    // OPTIMIZATION: Use Promise.all to run count and query in parallel
    const [totalCount, emails] = await Promise.all([
      prisma.email.count({ where: whereClause }),
      prisma.email.findMany({
        where: whereClause,
        orderBy: { date: "desc" },
        include: {
          category: {
            select: {
              id: true,
              name: true,
              color: true,
              bgColor: true,
              borderColor: true,
            },
          }, // Only select needed category fields
          attachments: {
            select: {
              id: true,
              filename: true,
              mimeType: true,
              size: true,
              attachmentId: true,
            },
          }, // Only select needed attachment fields
        },
        skip,
        take: limit,
      }),
    ])

    // Convert the database Email model to the Email interface expected by the application
    const convertedEmails = emails.map((email) => ({
      id: email.id,
      threadId: email.threadId,
      subject: email.subject,
      sender: email.sender,
      email: email.sender, // Use sender as email
      emails: email.sender, // Use sender as emails
      preview: email.preview,
      time: email.date.toISOString(), // Convert date to string for time field
      date: email.date.toISOString(), // Convert date to string
      body: email.body,
      category: email.category?.name || "Autre", // Map category name with fallback
      categoryId: email.categoryId || "", // Ensure not null
      priority: email.priority as PriorityLevel,
      read: email.read,
      archived: email.archived || false,
      trash: email.trash || false,
      userEmail: email.userEmail,
      isHandled: email.isHandled || false,
      transferred: email.transferred || false,
      transferredAt: email.transferredAt?.toISOString(),
      reply: "",
      // Add missing properties from Email interface
      gmailMessageId: email.gmailMessageId || email.id,
      isThreaded: false, // Default value, can be enhanced later
      threadSize: 1, // Default value, can be enhanced later
      replyCount: 0, // Default value, can be enhanced later
      sort: Array.prototype.sort, // Array method
      length: 0, // Will be set by array context
      attachments:
        email.attachments?.map((att) => ({
          id: att.id,
          filename: att.filename,
          mimeType: att.mimeType,
          size: att.size,
          attachmentId: att.attachmentId, // ✅ Include the Gmail attachment ID
          // Don't include data here - it will be fetched via API route when needed
        })) || undefined,
    })) as Email[]

    return { emails: convertedEmails, totalCount }
  } catch (error) {
    console.error("Error getting saved emails:", error)
    return { emails: [], totalCount: 0 }
  }
}

/**
 * Helper function to encode words for email headers
 */
function encodeWord(str: string, encoding: "Q" | "B" = "B"): string {
  return `=?UTF-8?${encoding}?${Buffer.from(str).toString("base64")}?=`
}

/**
 * @deprecated Use sendReplyEmail from lib/gmail-actions.ts instead
 * This function has been moved to lib/gmail-actions.ts with proper threading support
 */
