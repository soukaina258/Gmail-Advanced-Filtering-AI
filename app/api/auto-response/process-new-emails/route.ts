// app/api/auto-response/process-new-emails/route.ts
// Cron job to process new emails for auto-response when enabled

import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { AutoResponseEngine } from "@/lib/auto-response-engine"
import { getValidAccessToken, getUsersWithTokens } from "@/lib/token-storage"
import { sendReplyEmail } from "@/lib/gmail-actions"

console.log("🔄 Auto-response cron job route loaded")

// Only allow this API to be called by Vercel cron jobs or local development
function verifyAuthorization(req: NextRequest) {
  const authHeader = req.headers.get('authorization')
  const cronSecret = process.env.CRON_SECRET
  
  console.log("🔍 Verifying authorization for auto-response cron job")
  
  // In production, verify cron secret or Vercel internal request
  if (process.env.NODE_ENV === 'production') {
    if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
      // Check if it's a Vercel cron request
      const userAgent = req.headers.get('user-agent')
      if (!userAgent?.includes('vercel-cron')) {
        console.log("❌ Authorization failed - not a valid cron request")
        return false
      }
    }
    console.log("✅ Authorization verified (Vercel cron request)")
  } else {
    console.log("✅ Authorization verified (development mode)")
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

    console.log("🔄 Starting AI-powered auto-response processing for new emails...")
    console.log(`🕐 Timestamp: ${new Date().toISOString()}`)
    console.log(`🌍 Environment: ${process.env.NODE_ENV}`)
    
    // Get all users with stored tokens (not admins) - this is the key change
    const users = await getUsersWithTokens()

    console.log(`👥 Found ${users.length} users with stored tokens`)

    // Log user details
    for (const user of users) {
      console.log(`👤 User: ${user.email}`, {
        id: user.id,
        hasHistoryId: !!user.historyId
      });
    }

    // Get all admins with auto-response enabled to use as fallback
    let adminsForAutoResponse = await prisma.admin.findMany({
      where: {
        autoResponseConfig: {
          enableAutoResponse: true
        }
      },
      include: {
        autoResponseConfig: true
      }
    });
    
    console.log(`🔧 Found ${adminsForAutoResponse.length} admins with auto-response enabled`);

    // Log admin details
    for (const admin of adminsForAutoResponse) {
      console.log(`🔧 Admin: ${admin.email}`, {
        id: admin.id,
        autoResponseEnabled: admin.autoResponseConfig?.enableAutoResponse
      });
    }
    
    let processedEmails = 0
    let respondedEmails = 0
    const results: any[] = []

    // Process each user with stored tokens
    for (const user of users) {
      try {
        console.log(`👤 Processing emails for user: ${user.email}`)
        console.log(`   User ID: ${user.id}`)
        
        // Log user's auto-response configuration if they have one
        const userAdminConfig = await prisma.admin.findUnique({
          where: { email: user.email },
          include: {
            autoResponseConfig: true
          }
        });
        
        if (userAdminConfig?.autoResponseConfig) {
          console.log(`   User has auto-response config:`, {
            enabled: userAdminConfig.autoResponseConfig.enableAutoResponse,
            adminId: userAdminConfig.autoResponseConfig.adminId
          });
        } else {
          console.log(`   User has no auto-response config`);
        }
        
        // Get the user's admin configuration (if they have one)
        let userAdmin = await prisma.admin.findUnique({
          where: { email: user.email },
          include: {
            autoResponseConfig: true
          }
        });

        // Check if user has their own auto-response configuration enabled
        if (userAdmin?.autoResponseConfig?.enableAutoResponse) {
          console.log(`✅ User-specific auto-response enabled for ${user.email}`);
        } 
        // If no user-specific admin config found, try to use any admin with auto-response enabled
        else if (adminsForAutoResponse.length > 0) {
          // Use the first admin with auto-response enabled as fallback
          userAdmin = adminsForAutoResponse[0];
          console.log(`🔧 Using fallback admin configuration from: ${userAdmin.email} for user: ${user.email}`);
        }

        // Check if auto-response is enabled for this user
        if (!userAdmin?.autoResponseConfig?.enableAutoResponse) {
          console.log(`⏭️ Skipping user ${user.email} - auto-response disabled or no admin config available`);
          console.log(`   User admin exists: ${!!userAdmin}`);
          console.log(`   User admin config exists: ${!!userAdmin?.autoResponseConfig}`);
          console.log(`   User admin auto-response enabled: ${!!userAdmin?.autoResponseConfig?.enableAutoResponse}`);
          console.log(`   Available fallback admins: ${adminsForAutoResponse.length}`);
          continue;
        }

        // Log admin configuration details
        console.log(`🤖 Auto-response enabled for user: ${user.email} (using config from: ${userAdmin.email})`)
        console.log(`   Admin ID: ${userAdmin.id}`);
        console.log(`   Config ID: ${userAdmin.autoResponseConfig.id}`);
        console.log(`   Business hours only: ${userAdmin.autoResponseConfig.businessHoursOnly}`);
        console.log(`   Processing delay: ${userAdmin.autoResponseConfig.processingDelay}`);
        
        // Log available rules for this admin
        const rules = await prisma.autoResponseRule.findMany({
          where: {
            adminId: userAdmin.id,
            isActive: true
          },
          include: {
            conditions: true,
            template: true
          }
        });
        
        console.log(`   Active rules: ${rules.length}`);
        for (const rule of rules) {
          console.log(`     Rule: ${rule.name} (${rule.conditions.length} conditions, ${rule.template ? `has template: ${rule.template.title}` : 'no template'})`);
        }
        
        // Get the last auto-response processing time for this user
        const lastProcessingTime = await prisma.autoResponseLog.findFirst({
          where: {
            email: {
              userEmail: user.email
            }
          },
          orderBy: {
            createdAt: 'desc'
          },
          select: {
            createdAt: true
          }
        })

        // Calculate the cutoff time - only process emails received after the last processing
        // If no previous processing, process emails from the last 24 hours to avoid processing very old emails
        const cutoffTime = lastProcessingTime 
          ? lastProcessingTime.createdAt 
          : new Date(Date.now() - 24 * 60 * 60 * 1000) // 24 hours ago

        console.log(`⏰ Processing emails received after: ${cutoffTime.toISOString()}`)

        // Get new emails that haven't been processed yet for auto-response
        // Only select emails that:
        // 1. Were received AFTER the last processing time
        // 2. Are unread
        // 3. Haven't been successfully processed (no SENT or FAILED logs)
        const newEmails = await prisma.email.findMany({
          where: {
            userEmail: user.email,
            read: false,
            date: {
              gt: cutoffTime // Only emails received after the cutoff time
            },
            OR: [
              // Emails with no auto-response logs at all (never processed)
              {
                autoResponseLogs: {
                  none: {}
                }
              },
              // Emails where there are 'TRIGGERED' logs but no final status logs (SENT, FAILED)
              // This handles cases where processing was initiated but didn't complete
              {
                autoResponseLogs: {
                  some: {
                    status: 'TRIGGERED'
                  },
                  every: {
                    status: {
                      notIn: ['SENT', 'FAILED', 'SKIPPED']
                    }
                  }
                }
              }
            ]
          },
          orderBy: {
            date: 'desc'
          },
          take: 50 // Process up to 50 emails per user per run
        })

        console.log(`📧 Found ${newEmails.length} new emails for user ${user.email} (received after ${cutoffTime.toISOString()})`)

        if (newEmails.length === 0) {
          console.log(`✅ No new emails to process for user ${user.email}`)
          continue
        }

        // Log details about the emails being processed
        console.log(`📋 Processing ${newEmails.length} emails for ${user.email}:`)
        for (const email of newEmails) {
          console.log(`  - Email ${email.id}: ${email.subject} (received: ${email.date.toISOString()})`)
        }

        // Process each email
        for (const email of newEmails) {
          try {
            processedEmails++
            
            // Get category information including auto-response settings
            let categoryInfo = null
            if (email.categoryId) {
              categoryInfo = await prisma.category.findUnique({ 
                where: { id: email.categoryId },
                select: { 
                  name: true, 
                  enableAutoResponse: true,
                  enableDraftSuggestion: true 
                }
              })
            }
            
            // Skip auto-response if category doesn't have it enabled
            if (categoryInfo && !categoryInfo.enableAutoResponse) {
              console.log(`⏭️ Skipping auto-response for email ${email.id} - category "${categoryInfo.name}" has auto-response disabled`)
              
              // Log that we skipped due to category settings
              await prisma.autoResponseLog.create({
                data: {
                  emailId: email.id,
                  status: 'SKIPPED',
                  triggerReason: `Category "${categoryInfo.name}" has auto-response disabled`
                }
              })
              
              continue
            }
            
            // Create email object for the auto-response engine
            const emailForProcessing = {
              id: email.id,
              subject: email.subject,
              sender: email.sender,
              senderDomain: email.sender.split('@')[1] || '',
              body: email.body,
              category: categoryInfo?.name,
              priority: email.priority,
              date: email.date,
              to: email.to || undefined,
              attachmentCount: await prisma.attachment.count({ where: { emailId: email.id } })
            }

            console.log(`📋 Preparing email for processing:`, {
              id: emailForProcessing.id,
              subject: emailForProcessing.subject,
              sender: emailForProcessing.sender,
              senderDomain: emailForProcessing.senderDomain,
              category: emailForProcessing.category,
              priority: emailForProcessing.priority,
              bodyLength: emailForProcessing.body.length,
              attachmentCount: emailForProcessing.attachmentCount,
              date: emailForProcessing.date
            });

            // Process the email with the AI-powered auto-response engine
            const engine = AutoResponseEngine.getInstance()
            console.log(`🤖 Processing email ${email.id} for user ${user.email} with admin ${userAdmin?.id}`)
            const result = await engine.processEmail(emailForProcessing, userAdmin?.id)
            console.log(`✅ Finished processing email ${email.id} for user ${user.email}. Result:`, {
              shouldRespond: result.shouldRespond,
              hasResponseContent: !!result.responseContent,
              processingTime: result.processingTime,
              error: result.errorMessage
            })

            results.push({
              emailId: email.id,
              userEmail: user.email,
              ...result
            })

            // If the engine determined we should respond and generated content
            if (result.shouldRespond && result.responseContent) {
              respondedEmails++
              console.log(`✅ AI determined to auto-respond to email ${email.id} for user ${user.email}`)
              console.log(`   Response content preview: ${result.responseContent.substring(0, 100)}...`)
              
              // Actually send the response email
              try {
                // Get the user's access token (with automatic refresh if needed)
                const accessToken = await getValidAccessToken(user.email)
                
                if (accessToken) {
                  // Send the reply email
                  await sendReplyEmail({
                    accessToken,
                    to: email.sender,
                    subject: `Re: ${email.subject}`,
                    threadId: email.threadId, // Use the actual threadId
                    message: result.responseContent,
                    originalMessageId: email.id,
                    attachments: []
                  })
                  
                  console.log(`📤 Response email sent for ${email.id}`)
                } else {
                  console.error(`❌ No valid access token for user ${user.email}`)
                }
              } catch (sendError) {
                console.error(`❌ Failed to send response email for ${email.id}:`, sendError)
              }
            } else {
              console.log(`⏭️ AI determined no auto-response for email ${email.id} for user ${user.email}`)
              if (result.errorMessage) {
                console.log(`   Error details: ${result.errorMessage}`)
              }
              if (result.shouldRespond === false) {
                console.log(`   Reason: ${result.actions.length > 0 ? 'Rule evaluation' : 'No matching rules'}`)
              }
            }
          } catch (emailError) {
            console.error(`❌ Error processing email ${email.id} for user ${user.email}:`, emailError)
            results.push({
              emailId: email.id,
              userEmail: user.email,
              error: emailError instanceof Error ? emailError.message : 'Unknown error'
            })
          }
        }
      } catch (userError) {
        console.error(`❌ Error processing emails for user ${user.email}:`, userError)
      }
      
      console.log(`✅ Finished processing emails for user ${user.email}. Processed: ${processedEmails}, Responded: ${respondedEmails}`)
    }

    const result = {
      success: true,
      message: "AI-powered auto-response processing completed",
      totalEmailsProcessed: processedEmails,
      totalEmailsResponded: respondedEmails,
      usersProcessed: users.length,
      results
    }

    console.log("✅ AI-powered auto-response processing completed:", result)
    
    return NextResponse.json(result)
    
  } catch (error) {
    console.error("❌ AI-powered auto-response processing failed:", error)
    return NextResponse.json(
      { 
        success: false, 
        error: "AI-powered auto-response processing failed",
        details: error instanceof Error ? error.message : String(error)
      },
      { status: 500 }
    )
  }
}

// POST method for manual triggering (development/testing)
export async function POST(req: NextRequest) {
  console.log("🔧 Manual trigger of auto-response processing")
  return GET(req)
}