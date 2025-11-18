import { getStoredCategories } from "@/lib/category-manager"
import { queueAIRequest, getAIRequestResult } from "@/lib/ai-request-processor"
import { qwenClient, type UnifiedAIRequest } from "@/lib/qwen-client"

/**
 * Clean HTML tags and URLs from email content
 */
export function cleanHtmlFromBody(body: string): string {
  if (!body) return ""

  // Remove HTML tags
  let cleaned = body.replace(/<[^>]*>/g, "")

  // Remove URLs
  cleaned = cleaned.replace(/https?:\/\/[^\s]+/g, "")

  // Normalize whitespace
  cleaned = cleaned.replace(/\s+/g, " ").trim()

  return cleaned
}

/**
 * Prioritized keyword-based categorization using user-defined tags
 */
export async function categorizeByKeyword(content: string, userEmail = ""): Promise<string | null> {
  if (!content || !userEmail) return null

  try {
    console.log(` ->>>>>>>>>>>>>>>>>>>>>> Categorizing by keyword: ${content.substring(0, 100)}...`)

    // Get user-defined categories and their keywords
    const categories = await getStoredCategories(userEmail)

    const lowerContent = content.toLowerCase()

    // Check each category's keywords
    for (const category of categories) {
      const { name, tags } = category

      // Match any keyword exactly or partially
      if (tags.some((keyword) => lowerContent.includes(keyword.toLowerCase()))) {
        console.log(`Matched category via keyword: ${name}`)
        return name
      }
    }

    return null // No match found
  } catch (error) {
    console.error("Error in keyword categorization:", error)
    return null
  }
}

export async function categorizeEmail(
  email: {
    subject: string
    sender: string
    body?: string
    id?: string // Optional email ID for tracking
  },
  userEmail = ""
): Promise<string> {
  // Force AI categorization - always enabled for proper categorization
  const AI_CATEGORIZATION_ENABLED = true
  
  console.log(`🤖 AI categorization enabled - processing email ${email.id || 'unknown'}`)
  
  if (!AI_CATEGORIZATION_ENABLED) {
    console.log(`📂 AI categorization disabled, using fallback`)
    return "Autre"
  }
  const MAX_BODY_LENGTH = 500
  let cleanedBody = (email.body || "").substring(0, MAX_BODY_LENGTH).trim()
  cleanedBody = cleanHtmlFromBody(cleanedBody)

  const fullText = `${email.sender} ${email.subject} ${cleanedBody}`

  try {
    // First try keyword-based categorization
    const keywordCategory = await categorizeByKeyword(fullText, userEmail)
     if (keywordCategory) return keywordCategory
 
     const categories = await getStoredCategories(userEmail)
 
     // If no categories exist (except possibly 'Autre'), return 'Autre'
     if (categories.length === 0 || (categories.length === 1 && categories[0].name === 'Autre')) {
       return 'Autre'
     }
 
     const categoryNames = categories.map((cat) => cat.name)

    // Use Gemini directly for immediate categorization and update database
    try {
      console.log(`🔮 DIRECT: Using Gemini directly for email ${email.id || 'unknown'}`)
      
      const { geminiClient } = await import("@/lib/gemini-client")
      
      const geminiRequest = {
        id: `direct_${email.id || Date.now()}`,
        type: 'email_categorization' as const,
        payload: {
          email: {
            id: email.id,
            subject: email.subject,
            sender: email.sender,
            body: cleanedBody
          },
          userEmail,
          categories
        }
      }
      
      const result = await geminiClient.sendSingleRequest(geminiRequest)
      
      if (!result.error && result.result) {
        console.log(`✅ DIRECT: Email ${email.id || 'unknown'} categorized as "${result.result}" by Gemini`)
        
        // Update the email in database with the correct category
        if (email.id) {
          try {
            const { prisma } = await import("@/lib/prisma")
            
            // First try to find the category (case-insensitive)
            let category = await prisma.category.findFirst({
              where: {
                name: { equals: result.result, mode: 'insensitive' },
                userEmail
              }
            })

            // If category doesn't exist, try a more flexible search
            if (!category) {
              console.log(`🔍 Category "${result.result}" not found with exact match, trying fuzzy search`)
              // Try to find categories that contain the result as a substring (case insensitive)
              const categories = await prisma.category.findMany({
                where: {
                  userEmail,
                  name: {
                    contains: result.result,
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
                  cat.name.toLowerCase() === result.result.toLowerCase()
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

            if (category) {
              await prisma.email.update({
                where: { id: email.id },
                data: { categoryId: category.id }
              })
              console.log(`✅ DATABASE: Email ${email.id} updated with category "${category.name}"`)
            } else {
              console.warn(`⚠️ Category "${result.result}" not found, keeping email uncategorized`)
            }
          } catch (dbError) {
            console.error(`❌ DATABASE: Error updating email ${email.id}:`, dbError)
          }
        }
        
        return result.result
      } else {
        console.error(`❌ DIRECT: Gemini error for email ${email.id || 'unknown'}:`, result.error)
        return "Autre"
      }
    } catch (error) {
      console.error(`❌ DIRECT: Error in direct Gemini categorization:`, error)
      return "Autre"
    }
  } catch (error) {
    console.error("Error categorizing email:", error)
    return "Autre"
  }
}

/**
 * Simple priority classification without AI
 * Returns "normal" for all emails to avoid server overload
 */
export async function prioritizeEmail(email: {
  subject: string
  sender: string
}): Promise<"urgent" | "important" | "normal" | "low"> {
  // Simple rule-based prioritization to avoid AI calls
  const subject = email.subject.toLowerCase()
  const sender = email.sender.toLowerCase()
  
  // Check for urgent keywords
  if (subject.includes('urgent') || subject.includes('asap') || subject.includes('emergency')) {
    return "urgent"
  }
  
  // Check for important keywords
  if (subject.includes('important') || subject.includes('meeting') || subject.includes('deadline')) {
    return "important"
  }
  
  // Check for low priority indicators
  if (subject.includes('newsletter') || subject.includes('unsubscribe') || sender.includes('noreply')) {
    return "low"
  }
  
  return "normal"
}