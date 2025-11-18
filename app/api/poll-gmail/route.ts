import { NextRequest, NextResponse } from "next/server"
import { 
  getGmailHistory, 
  getGmailMessage, 
  updateMessageStatusInSaaS, 
  updateUserHistoryId,
  handleExpiredHistoryId,
  getUsersForPolling,
  processDeletedEmails
} from "@/lib/gmail-sync"
import { withSyncMonitoring, logSyncOperation, checkSyncHealth } from "@/lib/gmail-sync-monitor"
import { getValidAccessToken, getUsersWithTokens } from "@/lib/token-storage"
import { prisma } from "@/lib/prisma"

// Only allow this API to be called by Vercel cron jobs or local development
function verifyAuthorization(req: NextRequest) {
  const authHeader = req.headers.get('authorization')
  const cronSecret = process.env.CRON_SECRET
  
  // In production, verify cron secret or Vercel internal request
  if (process.env.NODE_ENV === 'production') {
    if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
      // Check if it's a Vercel cron request
      const userAgent = req.headers.get('user-agent')
      if (!userAgent?.includes('vercel-cron')) {
        return false
      }
    }
  }
  
  return true
}

export async function GET(req: NextRequest) {
  try {
    // Verify authorization
    if (!verifyAuthorization(req)) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      )
    }

    console.log("🔄 Starting Gmail polling process...")
    console.log(`🕰️ Timestamp: ${new Date().toISOString()}`)
    
    // Get all users with stored tokens for polling
    console.log("🔍 Checking for users with stored tokens for polling...")
    const users = await getUsersWithTokens()
    
    if (users.length === 0) {
      console.log("📭 No users found with stored tokens")
      return NextResponse.json({ 
        success: true, 
        message: "No users with stored tokens found for polling",
        processed: 0
      })
    }

    console.log(`📧 Polling Gmail for ${users.length} users with stored tokens`)
    
    let successCount = 0
    let errorCount = 0
    const errors: string[] = []
    const results: any[] = []

    // Process each user
    for (const user of users) {
      try {
        console.log(`🔄 Processing user: ${user.email}`)
        
        // Get valid access token from stored database tokens
        console.log(`🔑 Getting stored access token for ${user.email}`)
        let accessToken: string
        try {
          accessToken = await getValidAccessToken(user.email)
          console.log(`✅ Successfully retrieved stored token for ${user.email}`)
        } catch (tokenError) {
          console.error(`❌ Failed to get stored access token for user ${user.email}:`, tokenError)
          errorCount++
          errors.push(`Stored token error for ${user.email}: ${tokenError}`)
          continue
        }
        
        // Process Gmail history for changes including deleted emails
        const result = await processGmailHistory(user, accessToken)
        
        results.push({
          userEmail: user.email,
          ...result
        })
        
        console.log(`📧 Gmail polling for ${user.email} - Processing ${result.processed || 0} messages, updated ${result.updated || 0}, deleted ${result.deleted || 0}`)
        
        successCount++
        
      } catch (error) {
        errorCount++
        const errorMessage = `Error polling Gmail for user ${user.email}: ${error}`
        console.error(`❌ ${errorMessage}`)
        errors.push(errorMessage)
      }
    }

    const result = {
      success: true,
      message: `Gmail polling completed using history API`,
      totalUsers: users.length,
      successCount,
      errorCount,
      results,
      errors: errors.length > 0 ? errors : undefined
    }

    console.log("✅ Gmail polling process completed:", result)
    
    return NextResponse.json(result)
    
  } catch (error) {
    console.error("❌ Gmail polling process failed:", error)
    return NextResponse.json(
      { 
        success: false, 
        error: "Gmail polling failed",
        details: error instanceof Error ? error.message : String(error)
      },
      { status: 500 }
    )
  }
}

// Process Gmail history for a user
async function processGmailHistory(
  user: { email: string, historyId: string | null },
  accessToken: string
) {
  console.log(`🔄 Processing Gmail history for user ${user.email}`)
  
  try {
    // Check if user has a historyId
    if (!user.historyId) {
      console.log(`⚠️ No historyId for user ${user.email}, initializing...`)
      const { initializeHistoryId } = await import('@/lib/gmail-sync')
      const newHistoryId = await initializeHistoryId(accessToken, user.email)
      user.historyId = newHistoryId
    }
    
    // Get Gmail history changes
    console.log(`🔍 Fetching Gmail history since ${user.historyId} for ${user.email}`)
    const history = await getGmailHistory(accessToken, user.historyId)
    
    let processed = 0
    let updated = 0
    let deleted = 0
    
    // Process deleted emails first
    deleted = await processDeletedEmails(user.email, history)
    console.log(`🗑️ Processed ${deleted} deleted emails for ${user.email}`)
    
    // Process other history changes (labelAdded, labelRemoved)
    if (history?.history) {
      for (const record of history.history) {
        // Process label changes (read/unread status)
        if (record.messages) {
          for (const msg of record.messages) {
            try {
              // Skip if msg.id is not available
              if (!msg.id) {
                console.warn(`⚠️ Message in history has no ID, skipping`)
                continue
              }
              
              // Store msg.id in a const to satisfy TypeScript
              const messageId = msg.id
              
              // Fetch the message to get its current labels
              const msgData = await getGmailMessage(accessToken, messageId)
              
              // Check if message still exists (not deleted)
              if (!msgData || !msgData.id) {
                console.log(`⚠️ Message ${messageId} not found in Gmail, likely deleted`)
                // Delete from our database
                const deleteResult = await prisma.email.deleteMany({
                  where: {
                    AND: [
                      { userEmail: user.email },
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
                  console.log(`🗑️ Deleted ${deleteResult.count} email(s) ${messageId} from database`)
                  deleted++
                }
                continue
              }
              
              // Check if message is in TRASH - if so, delete from our database
              if (msgData.labelIds?.includes("TRASH")) {
                console.log(`🗑️ Message ${messageId} is in TRASH, deleting from database`)
                const deleteResult = await prisma.email.deleteMany({
                  where: {
                    AND: [
                      { userEmail: user.email },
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
                  console.log(`✅ Deleted ${deleteResult.count} email(s) ${messageId} from database`)
                  deleted++
                }
                continue
              }
              
              // Message is not deleted, update its read status
              const isUnread = msgData.labelIds?.includes("UNREAD") ?? false
              await updateMessageStatusInSaaS(user.email, messageId, isUnread, accessToken)
              processed++
              if (isUnread) updated++
            } catch (err: any) {
              // If 404 error, the message was deleted from Gmail
              if (err?.code === 404 || err?.status === 404) {
                // msg.id is already checked above, so we can safely use it
                const messageId = msg.id!
                console.log(`🗑️ Message ${messageId} returned 404, deleting from database`)
                const deleteResult = await prisma.email.deleteMany({
                  where: {
                    AND: [
                      { userEmail: user.email },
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
                  console.log(`✅ Deleted ${deleteResult.count} email(s) ${messageId} from database`)
                  deleted++
                }
              } else {
                console.error(`Error syncing message ${msg.id}:`, err)
              }
            }
          }
        }
      }
    }
    
    // Update user's historyId for next sync
    if (history?.historyId) {
      await updateUserHistoryId(user.email, history.historyId)
      console.log(`✅ Updated historyId for ${user.email} to ${history.historyId}`)
    }
    
    return { processed, updated, deleted }
  } catch (error: any) {
    // Handle expired historyId
    if (error.code === 404 || (error.message && error.message.includes('historyId'))) {
      console.log(`🔄 Handling expired historyId for user ${user.email}`)
      try {
        const newHistoryId = await handleExpiredHistoryId(accessToken, user.email)
        console.log(`✅ Reset historyId for ${user.email} to ${newHistoryId}`)
        return { processed: 0, updated: 0, deleted: 0, historyReset: true }
      } catch (resetError) {
        console.error(`❌ Failed to reset historyId for ${user.email}:`, resetError)
        throw resetError
      }
    }
    
    console.error(`Error processing Gmail history for ${user.email}:`, error)
    throw error
  }
}

// POST method for manual triggering (development/testing)
export async function POST(req: NextRequest) {
  return GET(req)
}