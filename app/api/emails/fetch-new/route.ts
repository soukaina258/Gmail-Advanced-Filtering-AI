import { NextRequest, NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { fetchNewEmailsOnly } from "@/app/actions/gmail-actions"
import { prisma } from "@/lib/prisma"

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
}

export async function OPTIONS() {
  return new Response(null, { status: 200, headers: corsHeaders })
}

/**
 * This endpoint fetches new emails and ensures proper status handling
 */
export async function GET(req: NextRequest) {
  try {
    console.log("🔍 NEW-EMAIL-DEBUG: Starting fetch-new endpoint")
    console.log(`🕰️ NEW-EMAIL-DEBUG: Timestamp: ${new Date().toISOString()}`)

    const session = await getServerSession(authOptions)

    if (!session?.user?.email) {
      console.log("❌ NEW-EMAIL-DEBUG: No session or user email")
      return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: corsHeaders })
    }

    const userEmail = session.user.email
    const accessToken = session.accessToken as string

    console.log(`👤 NEW-EMAIL-DEBUG: User: ${userEmail}`)
    console.log(`🔑 NEW-EMAIL-DEBUG: Has access token: ${!!accessToken}`)

    if (!accessToken) {
      console.log("❌ NEW-EMAIL-DEBUG: No access token available")
      return NextResponse.json({ error: "No access token available" }, { status: 401, headers: corsHeaders })
    }

    // Fetch new emails
    console.log("📧 NEW-EMAIL-DEBUG: Fetching new emails from Gmail...")
    const startTime = Date.now()
    const newEmails = await fetchNewEmailsOnly(accessToken, userEmail, 5)
    const fetchTime = Date.now() - startTime

    console.log(`📧 NEW-EMAIL-DEBUG: Gmail fetch completed in ${fetchTime}ms`)
    console.log(`📧 NEW-EMAIL-DEBUG: Found ${newEmails.length} new emails`)

    if (newEmails.length > 0) {
      console.log("📧 NEW-EMAIL-DEBUG: New emails details:")
      newEmails.forEach((email, index) => {
        console.log(`  ${index + 1}. ID: ${email.id}`)
        console.log(`     Subject: "${email.subject}"`)
        console.log(`     Sender: "${email.sender}"`)
        console.log(`     Body length: ${email.body?.length || 0} chars`)
        console.log(`     Thread ID: ${email.threadId}`)
      })
    }

    // 🤖 NEW: Auto-categorize new emails with Qwen
    let categorizationResults: any[] = []

    if (newEmails.length > 0) {
      console.log(`🤖 NEW-EMAIL-DEBUG: Starting auto-categorization for ${newEmails.length} emails`)

      try {
        // Get all categories for this user
        console.log("📋 NEW-EMAIL-DEBUG: Fetching user categories...")
        const categories = await prisma.category.findMany({
          where: { userEmail },
          select: { id: true, name: true, description: true }
        })

        console.log(`📋 NEW-EMAIL-DEBUG: Found ${categories.length} categories:`)
        categories.forEach((cat, index) => {
          console.log(`  ${index + 1}. "${cat.name}" (ID: ${cat.id})`)
          console.log(`     Description: "${cat.description || 'No description'}"`)
        })

        console.log(`📋 NEW-EMAIL-DEBUG: Category names for matching: [${categories.map(c => `"${c.name}"`).join(', ')}]`)

        if (categories.length > 0) {


          // Use Gemini API directly with simple fetch requests
          console.log("🔮 NEW-EMAIL-DEBUG: Starting Gemini categorization...")
          const geminiApiKey = process.env.GEMINI_API_KEY
          const geminiModel = process.env.GEMINI_MODEL || 'gemini-2.5-flash'
          const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:generateContent?key=${geminiApiKey}`

          if (!geminiApiKey) {
            console.log("❌ NEW-EMAIL-DEBUG: No Gemini API key found")
            throw new Error("Gemini API key not configured")
          }

          // Process each email individually with Gemini
          console.log(`🔮 NEW-EMAIL-DEBUG: Processing ${newEmails.length} emails individually...`)
          const geminiStartTime = Date.now()

          for (let i = 0; i < newEmails.length; i++) {
            const email = newEmails[i]
            console.log(`🔮 NEW-EMAIL-DEBUG: Processing email ${i + 1}/${newEmails.length}: ${email.id}`)
            console.log(`📧 NEW-EMAIL-DEBUG:   Subject: "${email.subject}"`)
            console.log(`📧 NEW-EMAIL-DEBUG:   Sender: "${email.sender}"`)
            console.log(`📧 NEW-EMAIL-DEBUG:   Body Length: ${email.body?.length || 0} chars`)

            try {
              // Extract key content from email body (first 200 chars)
              let emailContent = (email.body || '').replace(/\s+/g, ' ').trim()
              if (emailContent.length > 200) {
                emailContent = emailContent.substring(0, 200) + '...'
              }

              // Build category list with ONLY names
              const categoryList = categories.map(c => c.name).join(', ')

              // Create the same prompt as used in batch categorization
              const prompt = `Classify this email into ONE category. Reply with ONLY the exact category name.

Available categories: ${categoryList}

EMAIL:
From: ${email.sender}
Subject: ${email.subject}
Content: ${emailContent}

Category:`

              const geminiRequest = {
                contents: [
                  {
                    role: 'user',
                    parts: [{ text: prompt }]
                  }
                ],
                generationConfig: {
                  temperature: 0.0,
                  topP: 0.5,
                  topK: 5
                }
              }

              console.log(`🔮 NEW-EMAIL-DEBUG: Sending request to Gemini for email ${email.id}...`)

              const response = await fetch(geminiUrl, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json'
                },
                body: JSON.stringify(geminiRequest),
                signal: AbortSignal.timeout(30000)
              })

              if (!response.ok) {
                const errorText = await response.text()
                throw new Error(`Gemini API error: ${response.status} ${response.statusText} - ${errorText}`)
              }

              const result = await response.json()
              console.log(`📥 NEW-EMAIL-DEBUG: Raw Gemini response for ${email.id}:`, JSON.stringify(result, null, 2))

              if (!result.candidates || result.candidates.length === 0) {
                throw new Error('No candidates returned from Gemini API')
              }

              const candidate = result.candidates[0]
              if (!candidate.content || !candidate.content.parts || candidate.content.parts.length === 0) {
                console.log(`⚠️ NEW-EMAIL-DEBUG: No content in Gemini response for ${email.id}, defaulting to "Autre"`)
                continue
              }

              let categoryName = candidate.content.parts[0].text || ''
              categoryName = categoryName.trim()

              // Clean up the response (same logic as in gemini-client)
              const prefixesToRemove = [
                'final answer:', 'category:', 'answer:', 'result:', 'classification:',
                'selected category:', 'chosen category:', '**', '*', '-', '•'
              ]

              for (const prefix of prefixesToRemove) {
                const regex = new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*`, 'i')
                categoryName = categoryName.replace(regex, '').trim()
              }

              // Remove markdown formatting and quotes
              categoryName = categoryName.replace(/^\*\*|\*\*$/g, '')
              categoryName = categoryName.replace(/^["'`(]|["'`)]$/g, '')
              categoryName = categoryName.replace(/[.!?;,]+$/, '')

              // Take first line if multi-line
              const firstLine = categoryName.split('\n')[0].trim()
              if (firstLine) {
                categoryName = firstLine
              }

              // Remove colons or descriptions
              if (categoryName.includes(':')) {
                categoryName = categoryName.split(':')[0].trim()
              }

              console.log(`📥 NEW-EMAIL-DEBUG: Gemini suggested category for ${email.id}: "${categoryName}"`)

              // Find matching category (same logic as before)
              let category = categories.find(c =>
                c.name.toLowerCase() === categoryName.toLowerCase()
              )

              if (!category) {
                category = categories.find(c =>
                  c.name.toLowerCase().includes(categoryName.toLowerCase()) ||
                  categoryName.toLowerCase().includes(c.name.toLowerCase())
                )
                if (category) {
                  console.log(`🔍 NEW-EMAIL-DEBUG: Found partial match: "${categoryName}" → "${category.name}"`)
                }
              }

              if (!category) {
                const firstWord = categoryName.split(/[:\s]+/)[0].toLowerCase()
                category = categories.find(c =>
                  c.name.toLowerCase().includes(firstWord) ||
                  firstWord.includes(c.name.toLowerCase())
                )
                if (category) {
                  console.log(`🔍 NEW-EMAIL-DEBUG: Found first-word match: "${firstWord}" → "${category.name}"`)
                }
              }

              if (category) {
                console.log(`💾 NEW-EMAIL-DEBUG: Found matching category: "${category.name}" (ID: ${category.id})`)

                await prisma.email.update({
                  where: { id: email.id },
                  data: { categoryId: category.id }
                })

                categorizationResults.push({
                  emailId: email.id,
                  categoryName: category.name,
                  confidence: 1.0
                })

                console.log(`✅ NEW-EMAIL-DEBUG: Email ${email.id} successfully categorized as "${category.name}"`)
              } else {
                console.log(`⚠️ NEW-EMAIL-DEBUG: Category "${categoryName}" not found for email ${email.id}`)
                console.log(`⚠️ NEW-EMAIL-DEBUG: Available categories: ${categories.map(c => c.name).join(', ')}`)
              }

              // Rate limiting: wait 300ms between requests
              if (i < newEmails.length - 1) {
                await new Promise(resolve => setTimeout(resolve, 300))
              }

            } catch (error) {
              console.error(`❌ NEW-EMAIL-DEBUG: Error categorizing email ${email.id}:`, error)
            }
          }

          const geminiTime = Date.now() - geminiStartTime
          console.log(`✅ NEW-EMAIL-DEBUG: Gemini processing completed in ${geminiTime}ms`)
        } else {
          console.log('⚠️ NEW-EMAIL-DEBUG: No categories found for user, skipping auto-categorization')
        }
      } catch (error) {
        console.error('❌ NEW-EMAIL-DEBUG: Error in auto-categorization:', error)
        console.error('❌ NEW-EMAIL-DEBUG: Error details:', error)
      }
    } else {
      console.log('📭 NEW-EMAIL-DEBUG: No new emails to categorize')
    }

    // ✅ IMPROVED: Only reset status for threads with EXTERNAL replies, not user's own replies
    // This prevents resetting status when user's sent emails are processed
    const threadIds = newEmails.map(email => email.threadId).filter(Boolean);

    if (threadIds.length > 0) {
      console.log(`🔍 Checking ${threadIds.length} threads for external replies that need status reset`);

      // For each new email, check if it's from an external sender
      for (const newEmail of newEmails) {
        if (!newEmail.threadId) continue;

        // Extract sender email from the new email
        const senderEmailMatch = newEmail.sender?.match(/<([^>]+)>/) || newEmail.sender?.match(/([^<>\s]+@[^<>\s]+)/);
        const senderEmail = senderEmailMatch ? senderEmailMatch[1]?.trim() : newEmail.sender?.trim();

        // Check if this is an external reply (not from the user)
        const isExternalReply = senderEmail && senderEmail.toLowerCase() !== userEmail.toLowerCase();

        console.log(`📧 New email ${newEmail.id}: sender="${senderEmail}", user="${userEmail}", isExternal=${isExternalReply}`);

        if (isExternalReply) {
          // Find existing threads that match this ID and have statuses that need resetting
          const threadsToReset = await prisma.email.findMany({
            where: {
              userEmail,
              threadId: newEmail.threadId,
              status: {
                in: ["terminé", "en attente client"]
              },
            },
          });

          console.log(`⚠️ Found ${threadsToReset.length} threads that need status reset due to EXTERNAL reply in thread ${newEmail.threadId}`);

          // Reset each thread's status to ensure they appear in inbox
          for (const thread of threadsToReset) {
            await prisma.email.update({
              where: { id: thread.id },
              data: {
                status: "à traiter",
                isHandled: false,
                handledAt: null,
              }
            });
            console.log(`✅ Reset thread ${thread.id} status from "${thread.status}" to "à traiter" due to external reply`);
          }
        } else {
          console.log(`⏭️ SKIP: Not resetting status for thread ${newEmail.threadId} - user's own reply detected`);
        }
      }
    }

    const finalResult = {
      newEmails: newEmails.length,
      threadsProcessed: threadIds.length,
      categorization: {
        processed: categorizationResults.length,
        results: categorizationResults
      },
      message: "Successfully fetched and categorized new emails",
    }

    console.log("📊 NEW-EMAIL-DEBUG: Final result summary:")
    console.log(`  📧 New emails: ${finalResult.newEmails}`)
    console.log(`  🧵 Threads processed: ${finalResult.threadsProcessed}`)
    console.log(`  🤖 Emails categorized: ${finalResult.categorization.processed}`)
    console.log(`  📋 Categorization breakdown:`)

    const categoryBreakdown = categorizationResults.reduce((acc: any, result: any) => {
      acc[result.categoryName] = (acc[result.categoryName] || 0) + 1
      return acc
    }, {})

    Object.entries(categoryBreakdown).forEach(([category, count]) => {
      console.log(`    ${count} → ${category}`)
    })

    console.log("✅ NEW-EMAIL-DEBUG: Fetch-new endpoint completed successfully")

    return NextResponse.json(finalResult, { headers: corsHeaders })
  } catch (error) {
    console.error("❌ NEW-EMAIL-DEBUG: Critical error in /api/emails/fetch-new:", error)
    console.error("❌ NEW-EMAIL-DEBUG: Error stack:", error instanceof Error ? error.stack : 'No stack trace')
    return NextResponse.json(
      { error: "Failed to fetch new emails" },
      { status: 500, headers: corsHeaders }
    )
  }
}
