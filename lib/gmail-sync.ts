import { google } from "googleapis"
import { prisma } from "@/lib/prisma"

/**
 * Initialize Gmail historyId for a user during onboarding
 * @param accessToken - Google OAuth access token
 * @param userEmail - User email address
 * @returns The initialized historyId
 */
export async function initializeHistoryId(accessToken: string, userEmail: string): Promise<string> {
  try {
    console.log(`🔄 Initializing Gmail historyId for user: ${userEmail}`)

    // Create Gmail API client
    const auth = new google.auth.OAuth2()
    auth.setCredentials({ access_token: accessToken })
    const gmail = google.gmail({ version: "v1", auth })

    // Fetch current Gmail profile to get historyId
    const profileResponse = await gmail.users.getProfile({ userId: "me" })
    const historyId = profileResponse.data.historyId

    if (!historyId) {
      throw new Error("Unable to retrieve historyId from Gmail profile")
    }

    // Update user record with historyId
    await prisma.user.upsert({
      where: { email: userEmail },
      update: { historyId },
      create: { 
        email: userEmail, 
        historyId 
      },
    })

    console.log(`✅ Successfully initialized historyId for user ${userEmail}: ${historyId}`)
    return historyId
  } catch (error) {
    console.error(`❌ Error initializing historyId for user ${userEmail}:`, error)
    throw error
  }
}

/**
 * Get Gmail history changes since last historyId
 * @param accessToken - Google OAuth access token
 * @param startHistoryId - Starting history ID
 * @returns Gmail history response
 */
export async function getGmailHistory(accessToken: string, startHistoryId: string) {
  try {
    const auth = new google.auth.OAuth2()
    auth.setCredentials({ access_token: accessToken })
    const gmail = google.gmail({ version: "v1", auth })

    const historyResponse = await gmail.users.history.list({
      userId: "me",
      startHistoryId,
      historyTypes: ["labelAdded", "labelRemoved", "messageDeleted"],
    })

    return historyResponse.data
  } catch (error) {
    console.error("Error fetching Gmail history:", error)
    throw error
  }
}

/**
 * Process deleted emails from Gmail history
 * @param userEmail - User email
 * @param history - Gmail history response
 */
export async function processDeletedEmails(userEmail: string, history: any): Promise<number> {
  try {
    let deletedCount = 0
    
    if (!history?.history) {
      return deletedCount
    }

    // Process each history record
    for (const record of history.history) {
      if (record.messagesDeleted) {
        // Process each deleted message
        for (const deletedMsg of record.messagesDeleted) {
          const messageId = deletedMsg.message?.id
          if (messageId) {
            try {
              // Delete the corresponding email from our database
              const deleteResult = await prisma.email.deleteMany({
                where: {
                  AND: [
                    { userEmail: userEmail },
                    { 
                      OR: [
                        { id: messageId },
                        { gmailMessageId: messageId }
                      ]
                    }
                  ]
                }
              })
              
              if (deleteResult.count > 0) {
                console.log(`🗑️ Deleted email ${messageId} for user ${userEmail} from database`)
                deletedCount += deleteResult.count
              }
            } catch (deleteError) {
              console.error(`❌ Error deleting email ${messageId} for user ${userEmail}:`, deleteError)
            }
          }
        }
      }
    }
    
    return deletedCount
  } catch (error) {
    console.error(`❌ Error processing deleted emails for user ${userEmail}:`, error)
    throw error
  }
}

/**
 * Get Gmail message details
 * @param accessToken - Google OAuth access token
 * @param messageId - Gmail message ID
 * @returns Message data with labels
 */
export async function getGmailMessage(accessToken: string, messageId: string) {
  try {
    const auth = new google.auth.OAuth2()
    auth.setCredentials({ access_token: accessToken })
    const gmail = google.gmail({ version: "v1", auth })

    const messageResponse = await gmail.users.messages.get({
      userId: "me",
      id: messageId,
      format: "full", // Changed from "metadata" to "full" to get complete email content
    })

    return messageResponse.data
  } catch (error) {
    console.error(`Error fetching Gmail message ${messageId}:`, error)
    throw error
  }
}

/**
 * Update message read status in SaaS database
 * @param userEmail - User email
 * @param gmailMessageId - Gmail message ID from Gmail API
 * @param isUnread - Whether message is unread
 */
export async function updateMessageStatusInSaaS(
  userEmail: string, 
  gmailMessageId: string, 
  isUnread: boolean,
  accessToken?: string
): Promise<void> {
  try {
    console.log(`🔄 Syncing Gmail message ${gmailMessageId} for ${userEmail}, isUnread: ${isUnread}`)
    
    // Try to update by id first (Gmail message IDs are stored as primary key)
    let updatedEmail = await prisma.email.updateMany({
      where: { 
        userEmail, 
        id: gmailMessageId 
      },
      data: { 
        read: !isUnread // This correctly sets read=false when isUnread=true
      }
    })

    if (updatedEmail.count > 0) {
      console.log(`✅ Updated email ${gmailMessageId} read status to ${!isUnread} for user ${userEmail} (matched by id)`)
      
      // If email is unread and newly received, trigger processing
      if (isUnread) {
        await triggerEmailProcessing(gmailMessageId, userEmail)
      }
      return
    }

    // Fallback: Try to update by gmailMessageId field
    updatedEmail = await prisma.email.updateMany({
      where: { 
        userEmail, 
        gmailMessageId 
      },
      data: { 
        read: !isUnread // This correctly sets read=false when isUnread=true
      }
    })

    if (updatedEmail.count > 0) {
      console.log(`✅ Updated email ${gmailMessageId} read status to ${!isUnread} for user ${userEmail} (matched by gmailMessageId)`)
      
      // If email is unread and newly received, trigger processing
      if (isUnread) {
        await triggerEmailProcessing(gmailMessageId, userEmail)
      }
    } else {
      console.log(`⚠️ No email found with id or gmailMessageId ${gmailMessageId} for user ${userEmail}`)
      console.log(`🔄 This appears to be a new email - attempting to fetch it from Gmail...`)
      
      try {
        // This is likely a new email that we haven't fetched yet
        // Get the email content from Gmail and add it to the database
        if (accessToken) {
          const emailData = await getGmailMessage(accessToken, gmailMessageId)
          
          if (emailData) {
            console.log(`📧 Successfully fetched new email: ${emailData.snippet}`)
            
            // Import the email syncing function
            const { syncThread } = await import('@/lib/gmail-actions')
            
            // Sync the thread containing this email to database
            const syncResult = await syncThread(accessToken, emailData.threadId || gmailMessageId, userEmail)
            
            if (syncResult.saved > 0) {
              console.log(`✅ Synced ${syncResult.saved} emails from thread to database`)
              
              // Find the newly saved email
              const savedEmail = await prisma.email.findUnique({
                where: { id: gmailMessageId }
              })
              
              if (savedEmail) {
                // Update the read status
                await prisma.email.update({
                  where: { id: savedEmail.id },
                  data: { read: !isUnread }
                })
                
                // Trigger processing for the new email if it's unread
                if (isUnread) {
                  await triggerEmailProcessing(savedEmail.id, userEmail)
                }
              }
            }
          }
        } else {
          console.log(`⚠️ No access token provided - cannot fetch new email ${gmailMessageId}`)
        }
      } catch (fetchError) {
        console.error(`❌ Failed to fetch new email ${gmailMessageId}:`, fetchError)
        
        // Debug: Show what emails exist for this user
        const userEmails = await prisma.email.findMany({
          where: { userEmail },
          select: { id: true, gmailMessageId: true, subject: true },
          take: 5,
          orderBy: { date: 'desc' }
        })
        console.log(`🔍 Recent emails for ${userEmail}:`, userEmails.map(e => ({
          id: e.id,
          gmailMessageId: e.gmailMessageId,
          subject: e.subject?.substring(0, 50)
        })))
      }
    }
  } catch (error) {
    console.error(`❌ Error updating message status for ${gmailMessageId}:`, error)
    throw error
  }
}

/**
 * Trigger email processing and categorization for a newly received email
 * Also handles auto-response if category has it enabled
 */
async function triggerEmailProcessing(emailId: string, userEmail: string): Promise<void> {
  try {
    // Check if email needs processing (is unread)
    const email = await prisma.email.findUnique({
      where: { id: emailId },
      select: { 
        id: true, 
        categoryId: true, 
        subject: true,
        read: true,
        category: {
          select: {
            name: true,
            enableAutoResponse: true,
            enableDraftSuggestion: true
          }
        }
      }
    })

    if (!email) {
      console.log(`⚠️ Email ${emailId} not found for processing`)
      return
    }

    // Always process unread emails for categorization to ensure correct category assignment
    // This ensures ALL emails get properly categorized, not just those without categories or in "Autre"
    if (!email.read) {
      console.log(`🤖 Triggering processing for email ${emailId}: ${email.subject}`)
      
      // Process the email directly instead of making an HTTP request
      try {
        // Import the processEmail function directly
        const { processEmail } = await import('@/lib/async-email-processor')
        
        // Get the full email data
        const fullEmail = await prisma.email.findUnique({
          where: { id: emailId },
          select: {
            id: true,
            subject: true,
            sender: true,
            body: true,
            userEmail: true,
            categoryId: true,
            priority: true
          }
        })

        if (fullEmail) {
          // Process the email
          const result = await processEmail({
            id: fullEmail.id,
            subject: fullEmail.subject,
            sender: fullEmail.sender,
            body: fullEmail.body,
            userEmail: fullEmail.userEmail,
          }, fullEmail.categoryId)

          // Update the email with the results
          await prisma.email.update({
            where: { id: emailId },
            data: {
              categoryId: result.categoryId,
              priority: result.priority,
              updatedAt: new Date()
            }
          })

          console.log(`✅ Successfully processed email ${emailId} with category ID ${result.categoryId}`)
        } else {
          console.log(`⚠️ Email ${emailId} not found when trying to process`)
        }
      } catch (processError) {
        console.error(`❌ Error processing email ${emailId}:`, processError)
      }
    }
    
    // Regardless of whether we processed the email or not, always fetch the current state
    // This ensures we have the most up-to-date category information
    const currentEmail = await prisma.email.findUnique({
      where: { id: emailId },
      select: { 
        id: true, 
        categoryId: true, 
        read: true,
        category: {
          select: {
            name: true,
            enableAutoResponse: true,
            enableDraftSuggestion: true
          }
        }
      }
    })
    
    // Log the current email information for debugging
    console.log(`🔍 Current email ${emailId} info:`, {
      categoryId: currentEmail?.categoryId,
      categoryName: currentEmail?.category?.name,
      hasAutoResponse: currentEmail?.category?.enableAutoResponse,
      hasDraftSuggestion: currentEmail?.category?.enableDraftSuggestion,
      read: currentEmail?.read
    })

    // If email has auto-response enabled, process it for auto-response
    if (currentEmail?.categoryId && currentEmail.category?.enableAutoResponse && !currentEmail.read) {
      console.log(`🤖 Evaluating auto-response eligibility for email ${emailId} in category "${currentEmail.category.name}"`)
      
      // ✅ CRITICAL FILTER 1: Check if this email has already been processed for auto-response
      // This prevents duplicate Gemini API calls and cost spike
      try {
        const existingAutoResponse = await prisma.autoResponseLog.findFirst({
          where: {
            emailId,
            status: {
              in: ['SENT', 'FAILED', 'SKIPPED']
            }
          }
        })
        
        if (existingAutoResponse) {
          console.log(`⏭️ Email ${emailId} already processed for auto-response (status: ${existingAutoResponse.status}), skipping to prevent duplicate Gemini calls`)
          
          // Mark as read to avoid reprocessing
          await prisma.email.update({
            where: { id: emailId },
            data: { read: true }
          })
          return
        }
      } catch (checkError) {
        console.warn(`⚠️ Error checking auto-response log for ${emailId}:`, checkError)
        // Continue processing if check fails
      }
      
      // Get admin configuration for auto-response
      const userAdmin = await prisma.admin.findFirst({
        where: {
          autoResponseConfig: {
            enableAutoResponse: true
          }
        },
        include: {
          autoResponseConfig: true
        }
      })
      
      if (userAdmin?.autoResponseConfig?.enableAutoResponse) {
        console.log(`🤖 Auto-response enabled for user ${userEmail}, processing email ${emailId}`)
        
        // Get full email details for processing
        const fullEmail = await prisma.email.findUnique({
          where: { id: emailId }
        })
        
        if (fullEmail) {
          // Import and use auto-response engine directly
          const { AutoResponseEngine } = await import('@/lib/auto-response-engine')
          const engine = AutoResponseEngine.getInstance()
          
          // Prepare email object for processing
          const emailForProcessing = {
            id: fullEmail.id,
            subject: fullEmail.subject,
            sender: fullEmail.sender,
            senderDomain: fullEmail.sender.split('@')[1] || '',
            body: fullEmail.body,
            category: currentEmail.category?.name,
            priority: fullEmail.priority,
            date: fullEmail.date,
            to: fullEmail.to || userEmail,
            attachmentCount: await prisma.attachment.count({ where: { emailId: fullEmail.id } })
          }
          
          // Process the email with auto-response engine
          const result = await engine.processEmail(emailForProcessing, userAdmin.id)
          
          console.log(`✅ Auto-response processing result for email ${emailId}:`, {
            shouldRespond: result.shouldRespond,
            hasResponseContent: !!result.responseContent,
            processingTime: result.processingTime
          })
          
          // If we should respond and have content, send the email
          if (result.shouldRespond && result.responseContent) {
            try {
              // Get the user's access token
              const { getValidAccessToken } = await import('@/lib/token-storage')
              const { sendReplyEmail } = await import('@/lib/gmail-actions')
              
              const accessToken = await getValidAccessToken(userEmail)
              
              if (accessToken) {
                // Send the reply email
                await sendReplyEmail({
                  accessToken,
                  to: fullEmail.sender,
                  subject: `Re: ${fullEmail.subject}`,
                  threadId: fullEmail.threadId,
                  message: result.responseContent,
                  originalMessageId: fullEmail.id,
                  attachments: []
                })
                
                console.log(`📤 Auto-response email sent for ${emailId}`)
                
                // MARK EMAIL AS READ AFTER SENDING RESPONSE to prevent infinite loop
                await prisma.email.update({
                  where: { id: emailId },
                  data: { read: true }
                })
                
                console.log(`✅ Email ${emailId} marked as read to prevent reprocessing`)
              } else {
                console.error(`❌ No valid access token for user ${userEmail}`)
              }
            } catch (sendError) {
              console.error(`❌ Failed to send auto-response for email ${emailId}:`, sendError)
            }
          } else {
            // Don't mark email as read - the auto-response engine decided not to respond
            // but the user may still want to manually read and respond to it
            console.log(`⏭️ Email ${emailId} not eligible for auto-response, keeping unread`)
          }
        }
      } else {
        console.log(`⏭️ Auto-response not enabled for user ${userEmail}, skipping auto-response for email ${emailId}`)
        // Don't mark as read - let the user manually read emails
      }
    }
    // If email has draft suggestion enabled, generate and save draft suggestion
    else if (currentEmail?.categoryId && currentEmail.category?.enableDraftSuggestion && !currentEmail.read) {
      console.log(`🤖 Generating and saving draft suggestion for email ${emailId} in category "${currentEmail.category.name}"`)
      
      try {
        // Check if draft suggestion already exists for this email
        const existingDraft = await prisma.draftSuggestion.findUnique({
          where: { emailId: emailId }
        })
        
        if (existingDraft) {
          console.log(`⏭️ Draft suggestion already exists for email ${emailId}`)
          return
        }
        
        // Generate draft suggestion by calling the API endpoint
        const baseUrl = process.env.NEXTAUTH_URL || 'http://localhost:3000'
        const response = await fetch(`${baseUrl}/api/emails/${emailId}/draft-suggestion`)
        
        if (response.ok) {
          const data = await response.json()
          
          if (data.hasDraftSuggestion && data.draftContent) {
            // Save draft suggestion to database
            await prisma.draftSuggestion.create({
              data: {
                emailId: emailId,
                content: data.draftContent,
                categoryName: data.categoryName
              }
            })
            
            console.log(`✅ Draft suggestion generated and saved for email ${emailId}`)
          } else {
            console.log(`⏭️ No draft suggestion generated for email ${emailId}`)
          }
        } else {
          console.log(`⚠️ Failed to generate draft suggestion for email ${emailId}: ${response.statusText}`)
        }
      } catch (error) {
        console.error(`❌ Error generating draft suggestion for email ${emailId}:`, error)
      }
    }
    // If email is categorized but doesn't have special features enabled, DON'T mark as read
    // Let the user manually mark emails as read in the UI
    else if (currentEmail?.categoryId && !currentEmail.read) {
      console.log(`✅ Email ${emailId} in category "${currentEmail.category?.name}" has been categorized - keeping unread status`)
    }
    else {
      console.log(`⏭️ Skipping processing for email ${emailId} - already processed or read`)
    }
  } catch (error) {
    console.error(`❌ Error in triggerEmailProcessing for ${emailId}:`, error)
  }
}

/**
 * Update user's historyId in database
 * @param userEmail - User email
 * @param historyId - New history ID
 */
export async function updateUserHistoryId(userEmail: string, historyId: string): Promise<void> {
  try {
    await prisma.user.update({
      where: { email: userEmail },
      data: { historyId }
    })
    console.log(`✅ Updated historyId for user ${userEmail}: ${historyId}`)
  } catch (error) {
    console.error(`❌ Error updating historyId for user ${userEmail}:`, error)
    throw error
  }
}

/**
 * Get all users with valid historyId for polling
 * @returns Array of users with access tokens and historyIds
 */
export async function getUsersForPolling() {
  try {
    const users = await prisma.user.findMany({
      where: {
        historyId: {
          not: null
        }
      },
      select: {
        id: true,
        email: true,
        historyId: true
      }
    })

    console.log(`📊 Found ${users.length} users with historyId for polling`)
    return users
  } catch (error) {
    console.error("❌ Error fetching users for polling:", error)
    throw error
  }
}

/**
 * Handle expired historyId by doing a full resync
 * @param accessToken - Google OAuth access token
 * @param userEmail - User email
 * @returns New historyId after resync
 */
export async function handleExpiredHistoryId(accessToken: string, userEmail: string): Promise<string> {
  try {
    console.log(`🔄 Handling expired historyId for user: ${userEmail}`)

    // Get fresh historyId from Gmail profile
    const newHistoryId = await initializeHistoryId(accessToken, userEmail)

    // You can add logic here to do a full resync of messages if needed
    // For now, we'll just reset the historyId baseline
    console.log(`✅ Reset historyId baseline for user ${userEmail}: ${newHistoryId}`)

    return newHistoryId
  } catch (error) {
    console.error(`❌ Error handling expired historyId for user ${userEmail}:`, error)
    throw error
  }
}