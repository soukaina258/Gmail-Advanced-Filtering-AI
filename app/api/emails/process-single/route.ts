import { NextRequest, NextResponse } from "next/server"
import { getServerSession } from "next-auth/next"
import { authOptions } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { categorizeByKeyword, categorizeEmail, prioritizeEmail } from "@/lib/ai-filter"
import { removeEmailFromProcessingQueue } from "@/lib/background-processor"
import { htmlToText } from "html-to-text"

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
}

export async function OPTIONS() {
  return new NextResponse(null, { headers: corsHeaders })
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

// POST: Process a single email immediately
export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: corsHeaders })
    }

    const { emailId } = await req.json()
    
    if (!emailId) {
      return NextResponse.json({ error: "Email ID is required" }, { status: 400, headers: corsHeaders })
    }

    const userEmail = session.user.email

    // Get the email from database
    const email = await prisma.email.findUnique({
      where: { id: emailId },
      select: {
        id: true,
        subject: true,
        sender: true,
        body: true,
        categoryId: true,
        priority: true
      }
    })

    if (!email) {
      return NextResponse.json({ error: "Email not found" }, { status: 404, headers: corsHeaders })
    }

    // Skip if already processed
    if (email.categoryId) {
      // Get the category name for the response
      let categoryName = "Autre"
      if (email.categoryId) {
        const category = await prisma.category.findUnique({
          where: { id: email.categoryId },
          select: { name: true }
        })
        categoryName = category?.name || "Autre"
      }

      return NextResponse.json({
        success: true,
        emailId,
        categoryId: email.categoryId,
        categoryName,
        priority: email.priority,
        message: "Email already processed"
      }, { headers: corsHeaders })
    }

    console.log(`🔄 FAST-PROCESS: Processing email ${emailId} (${email.subject})`)

    // Clean the body
    const cleanedBody = cleanHtmlFromBody(email.body)
    const combinedText = `${email.sender} ${email.subject} ${cleanedBody}`

    // Step 1: Categorization
    let categoryId: string | null = null
    
    try {
      // Use AI categorization only for better context understanding
      console.log(`🤖 AI: Starting AI categorization for email ${emailId}`)
      const aiCategory = await categorizeEmail({
        id: email.id, // Include email ID for tracking
        subject: email.subject,
        sender: email.sender,
        body: cleanedBody,
      }, userEmail).catch((error) => {
        console.error(`❌ AI: Error in AI categorization for email ${emailId}:`, error)
        return "Autre"
      })

      const categoryName = aiCategory
      console.log(`🤖 AI: Email ${emailId} AI categorized as: ${categoryName}`)

      // Find category ID
      console.log(`🔍 DB: Looking for category "${categoryName}" for user ${userEmail}`)
      const category = await prisma.category.findFirst({
        where: { name: categoryName, userEmail: userEmail },
        select: { id: true }
      })

      if (category) {
        categoryId = category.id
        console.log(`✅ DB: Found category "${categoryName}" with ID: ${categoryId}`)
      } else {
        console.log(`❌ DB: Category "${categoryName}" not found, falling back to "Autre"`)
        // Fallback to "Autre"
        const autreCategory = await prisma.category.findFirst({
          where: { name: "Autre", userEmail: userEmail },
          select: { id: true }
        })
        categoryId = autreCategory?.id || null
        console.log(`🔄 DB: Fallback "Autre" category ID: ${categoryId}`)
      }
    } catch (error) {
      console.error(`Error categorizing email ${emailId}:`, error)
    }

    // Step 2: Prioritization
    let priority = "normal"
    try {
      const priorityResult = await prioritizeEmail({
        subject: email.subject,
        sender: email.sender,
      }).catch(() => "normal")

      // Map the priority to a valid value
      if (priorityResult === "high" || priorityResult === "urgent") {
        priority = "urgent"
      } else if (priorityResult === "low") {
        priority = "low"
      } else if (priorityResult === "important") {
        priority = "important"
      } else {
        priority = "normal"
      }
    } catch (error) {
      console.error(`Error prioritizing email ${emailId}:`, error)
    }

    // Step 3: Update database
    try {
      await prisma.email.update({
        where: { id: emailId },
        data: {
          categoryId,
          priority,
          updatedAt: new Date()
        }
      })
    } catch (updateError) {
      // If the email doesn't exist, it might have been synced after the initial fetch
      // Let's try to fetch it again and then update
      console.log(`🔄 Email ${emailId} not found, trying to refetch and update`)
      const refetchedEmail = await prisma.email.findUnique({
        where: { id: emailId }
      })
      
      if (refetchedEmail) {
        await prisma.email.update({
          where: { id: emailId },
          data: {
            categoryId,
            priority,
            updatedAt: new Date()
          }
        })
        console.log(`✅ Email ${emailId} updated after refetch`)
      } else {
        console.log(`⚠️ Email ${emailId} still not found after refetch, it may be synced later`)
      }
    }

    // Get the category name for the response
    let categoryName = "Autre"
    if (categoryId) {
      const category = await prisma.category.findUnique({
        where: { id: categoryId },
        select: { name: true }
      })
      categoryName = category?.name || "Autre"
    }

    console.log(`✅ FAST-PROCESSED: ${emailId} -> category: ${categoryName} (${categoryId}), priority: ${priority}`)

    // Remove from background processing queue to prevent conflicts
    await removeEmailFromProcessingQueue(emailId)
    console.log(`🗑️ FAST-PROCESS: Removed email ${emailId} from background queue`)

    return NextResponse.json({
      success: true,
      emailId,
      categoryId,
      categoryName,
      priority,
      message: "Email processed successfully"
    }, { headers: corsHeaders })

  } catch (error) {
    console.error("Error processing single email:", error)
    return NextResponse.json(
      { error: "Failed to process email" },
      { status: 500, headers: corsHeaders }
    )
  }
}
