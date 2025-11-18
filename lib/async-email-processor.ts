import { prisma } from "@/lib/prisma"
import { sendReplyEmail, sendNewEmail } from "@/lib/gmail-actions"
import { google } from "googleapis"

// Types for our async tasks
type EmailProcessingTask = {
  type: 'email_processing'
  emailData: {
    id: string
    subject: string
    sender: string
    body: string
    userEmail: string
    originalRecipient?: string
    deliveredToParent?: string
  }
  existingCategoryId?: string | null
}

type ReplyEmailTask = {
  type: 'reply_email'
  replyData: {
    accessToken: string
    to: string
    cc?: string
    subject: string
    threadId: string
    message: string
    originalMessageId: string
    attachments?: Array<{ name: string; type: string; content: string }>
    fromAddress?: string
  }
}

type NewEmailTask = {
  type: 'new_email'
  emailData: {
    accessToken: string
    to: string
    subject: string
    message: string
    attachments?: Array<{ name: string; type: string; content: string; size: number }>
    fromAddress?: string
  }
}

type AsyncTask = EmailProcessingTask | ReplyEmailTask | NewEmailTask

// Create async task in database using ProcessingJob table
export async function createAsyncTask(task: AsyncTask): Promise<void> {
  try {
    // Use the existing ProcessingJob table but with a different type
    await prisma.processingJob.create({
      data: {
        emailId: task.type === 'email_processing' ? task.emailData.id : 'task-' + Date.now(),
        userEmail: task.type === 'email_processing' ? task.emailData.userEmail : 'system',
        subject: task.type === 'email_processing' ? task.emailData.subject : 'System Task',
        sender: 'system',
        body: JSON.stringify(task),
        type: task.type,
        priority: task.type === 'email_processing' ? 1 : 5, // Higher priority for system tasks
        status: 'queued',
        maxAttempts: 3,
        updatedAt: new Date()
      }
    })
    console.log(`✅ Async task created: ${task.type}`)
  } catch (error) {
    console.error(`❌ Failed to create async task:`, error)
    throw error
  }
}

// Process pending async tasks
export async function processAsyncTasks(batchSize: number = 5): Promise<number> {
  try {
    // Get pending tasks (using the existing ProcessingJob table)
    const tasks = await prisma.processingJob.findMany({
      where: {
        status: 'queued',
        type: {
          in: ['email_processing', 'reply_email', 'new_email']
        }
      },
      orderBy: [
        { priority: 'desc' },
        { createdAt: 'asc' }
      ],
      take: batchSize
    })

    if (tasks.length === 0) {
      return 0
    }

    console.log(`🔄 Processing ${tasks.length} async tasks`)

    // Process tasks concurrently
    const results = await Promise.allSettled(
      tasks.map(task => processSingleTask(task))
    )

    // Update task statuses
    let successCount = 0
    for (let i = 0; i < tasks.length; i++) {
      const task = tasks[i]
      const result = results[i]
      
      if (result.status === 'fulfilled') {
        await prisma.processingJob.update({
          where: { id: task.id },
          data: {
            status: 'completed',
            completedAt: new Date(),
            updatedAt: new Date()
          }
        })
        successCount++
      } else {
        const newAttempts = task.attempts + 1;
        if (newAttempts <= task.maxAttempts) {
          // Retry the task
          await prisma.processingJob.update({
            where: { id: task.id },
            data: {
              attempts: newAttempts,
              lastError: result.reason?.message || 'Unknown error',
              updatedAt: new Date()
            }
          })
          console.log(`🔄 RETRY: Task ${task.id} failed, retrying (${newAttempts}/${task.maxAttempts})`)
        } else {
          // Mark as failed
          await prisma.processingJob.update({
            where: { id: task.id },
            data: {
              status: 'failed',
              completedAt: new Date(),
              lastError: result.reason?.message || 'Unknown error',
              updatedAt: new Date()
            }
          })
          console.error(`❌ Task failed permanently:`, result.reason)
        }
      }
    }

    console.log(`✅ Processed ${successCount}/${tasks.length} async tasks`)
    return successCount
  } catch (error) {
    console.error(`❌ Error processing async tasks:`, error)
    throw error
  }
}

// Process a single task
async function processSingleTask(task: any): Promise<void> {
  try {
    console.log(`🔄 Processing task ${task.id} of type ${task.type}`)
    
    // Parse the task payload
    const payload = JSON.parse(task.body);
    
    switch (task.type) {
      case 'email_processing':
        await processEmailTask(payload.emailData)
        break
      case 'reply_email':
        await processReplyEmailTask(payload.replyData)
        break
      case 'new_email':
        await processNewEmailTask(payload.emailData)
        break
      default:
        throw new Error(`Unknown task type: ${task.type}`)
    }
  } catch (error) {
    console.error(`❌ Error processing task ${task.id}:`, error)
    throw error
  }
}

// Process email categorization task
async function processEmailTask(payload: EmailProcessingTask['emailData']): Promise<void> {
  try {
    console.log(`🔄 Processing email ${payload.id} for categorization`)
    
    // Process the email
    const result = await processEmail(payload)
    
    // Update the email in database with results
    try {
      await prisma.email.update({
        where: { id: payload.id },
        data: {
          categoryId: result.categoryId,
          priority: result.priority,
          updatedAt: new Date()
        }
      })
      console.log(`✅ Email ${payload.id} categorized successfully`)
    } catch (updateError) {
      // If the email doesn't exist, it might have been synced after the initial fetch
      // Let's try to fetch it again and then update
      console.log(`🔄 Email ${payload.id} not found, trying to refetch and update`)
      const refetchedEmail = await prisma.email.findUnique({
        where: { id: payload.id }
      })
      
      if (refetchedEmail) {
        await prisma.email.update({
          where: { id: payload.id },
          data: {
            categoryId: result.categoryId,
            priority: result.priority,
            updatedAt: new Date()
          }
        })
        console.log(`✅ Email ${payload.id} updated after refetch`)
      } else {
        console.log(`⚠️ Email ${payload.id} still not found after refetch, it may be synced later`)
      }
    }
  } catch (error) {
    console.error(`❌ Failed to process email ${payload.id}:`, error)
    throw error
  }
}

// Process reply email task - Direct Gmail API implementation to avoid circular dependency
async function processReplyEmailTask(payload: ReplyEmailTask['replyData']): Promise<void> {
  try {
    console.log(`🔄 Sending reply email via Gmail API`)
    
    const { accessToken, to, cc, subject, threadId, message, originalMessageId, attachments = [], fromAddress } = payload
    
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
    
    // Ensure Gmail Message-ID is properly formatted for threading
    const formattedMessageId = originalMessageId.startsWith('<') && originalMessageId.endsWith('>') 
      ? originalMessageId 
      : `<${originalMessageId}>`
    
    // Add headers
    emailContent += `To: ${to}\r\n`
    if (cc) emailContent += `Cc: ${cc}\r\n`
    if (fromAddress) emailContent += `From: ${fromAddress}\r\n`
    emailContent += `Subject: ${encodeHeader(subject)}\r\n`
    emailContent += `In-Reply-To: ${formattedMessageId}\r\n`
    emailContent += `References: ${formattedMessageId}\r\n`
    emailContent += `MIME-Version: 1.0\r\n`

    if (attachments.length > 0) {
      // Multi-part email with attachments
      const boundary = `boundary_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
      emailContent += `Content-Type: multipart/mixed; boundary="${boundary}"\r\n\r\n`
      
      // Message body part
      emailContent += `--${boundary}\r\n`
      emailContent += `Content-Type: text/html; charset=UTF-8\r\n`
      emailContent += `Content-Transfer-Encoding: quoted-printable\r\n\r\n`
      emailContent += `${message}\r\n\r\n`
      
      // Attachment parts
      for (const attachment of attachments) {
        emailContent += `--${boundary}\r\n`
        emailContent += `Content-Type: ${attachment.type}; name="${attachment.name}"\r\n`
        emailContent += `Content-Disposition: attachment; filename="${attachment.name}"\r\n`
        emailContent += `Content-Transfer-Encoding: base64\r\n\r\n`
        emailContent += `${attachment.content}\r\n\r\n`
      }
      
      emailContent += `--${boundary}--\r\n`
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
        raw: encodedEmail,
        threadId: threadId
      }
    })

    console.log(`✅ Reply email sent successfully via Gmail API`, response.data.id)
  } catch (error) {
    console.error(`❌ Failed to send reply email:`, error)
    throw error
  }
}

// Process new email task - Direct Gmail API implementation to avoid circular dependency
async function processNewEmailTask(payload: NewEmailTask['emailData']): Promise<void> {
  try {
    console.log(`🔄 Sending new email via Gmail API`)
    
    const { accessToken, to, subject, message, attachments = [], fromAddress } = payload
    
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
      // Multi-part email with attachments
      const boundary = `boundary_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
      emailContent += `Content-Type: multipart/mixed; boundary="${boundary}"\r\n\r\n`
      
      // Message body part
      emailContent += `--${boundary}\r\n`
      emailContent += `Content-Type: text/html; charset=UTF-8\r\n`
      emailContent += `Content-Transfer-Encoding: quoted-printable\r\n\r\n`
      emailContent += `${message}\r\n\r\n`
      
      // Attachment parts
      for (const attachment of attachments) {
        // Attachments are now pre-processed objects with base64 content
        const attachmentContent = attachment.content
        const attachmentName = attachment.name || 'attachment'
        const attachmentType = attachment.type || 'application/octet-stream'
        
        emailContent += `--${boundary}\r\n`
        emailContent += `Content-Type: ${attachmentType}; name="${attachmentName}"\r\n`
        emailContent += `Content-Disposition: attachment; filename="${attachmentName}"\r\n`
        emailContent += `Content-Transfer-Encoding: base64\r\n\r\n`
        emailContent += `${attachmentContent}\r\n\r\n`
      }
      
      emailContent += `--${boundary}--\r\n`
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

    console.log(`✅ New email sent successfully via Gmail API`, response.data.id)
    
    // Update any database records that might have been created with a temporary messageId
    // This is a best-effort update since we don't have the temp ID in this context
    // The main email sending flow should handle database updates
  } catch (error) {
    console.error(`❌ Failed to send new email:`, error)
    throw error
  }
}

// Email processing function (copied from gmail-actions.ts)
export async function processEmail(
  emailData: {
    id: string
    subject: string
    sender: string
    body: string
    userEmail: string
    originalRecipient?: string
    deliveredToParent?: string
  },
  existingCategoryId?: string | null,
) {
  const { categorizeByKeyword, categorizeEmail, prioritizeEmail } = await import("@/lib/ai-filter")
  const { htmlToText } = await import("html-to-text")

  const { subject, sender, body, userEmail, originalRecipient, deliveredToParent } = emailData

  try {
    // Clean the body before using it in categorization
    const cleanedBody = htmlToText(body, {
      wordwrap: false,
      tables: true,
      ignoreHref: true,
      ignoreImage: true,
    })
      .replace(/\s+/g, " ")
      .trim()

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

    // Find the category ID using more robust matching (similar to categorizeEmail function)
    let category = await prisma.category.findFirst({
      where: {
        name: { equals: categoryName, mode: 'insensitive' },
        userEmail
      }
    })

    // If category doesn't exist, try a more flexible search
    if (!category) {
      console.log(`🔍 Category "${categoryName}" not found with exact match, trying fuzzy search`)
      // Try to find categories that contain the result as a substring (case insensitive)
      const categories = await prisma.category.findMany({
        where: {
          userEmail,
          name: {
            contains: categoryName,
            mode: 'insensitive'
          }
        }
      })
      
      // If we find exactly one match, use it
      if (categories.length === 1) {
        category = categories[0]
        console.log(`✅ Found category "${category.name}" using fuzzy search`)
      } else if (categories.length > 1) {
        // If multiple matches, try to find an exact case-insensitive match
        const exactMatch = categories.find(cat => 
          cat.name.toLowerCase() === categoryName.toLowerCase()
        )
        if (exactMatch) {
          category = exactMatch
          console.log(`✅ Found exact case-insensitive match: "${category.name}"`)
        } else {
          // Use the first match as fallback
          category = categories[0]
          console.log(`⚠️ Multiple matches found, using first one: "${category.name}"`)
        }
      }
    }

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
      const { prioritizeEmail } = await import("@/lib/ai-filter")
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

// Clean up old completed tasks
export async function cleanupCompletedTasks(daysOld: number = 7): Promise<number> {
  try {
    const cutoffDate = new Date()
    cutoffDate.setDate(cutoffDate.getDate() - daysOld)
    
    const result = await prisma.processingJob.deleteMany({
      where: {
        status: 'completed',
        completedAt: {
          lt: cutoffDate
        },
        type: {
          in: ['email_processing', 'reply_email', 'new_email']
        }
      }
    })
    
    console.log(`🧹 Cleaned up ${result.count} old completed tasks`)
    return result.count
  } catch (error) {
    console.error(`❌ Error cleaning up completed tasks:`, error)
    throw error
  }
}