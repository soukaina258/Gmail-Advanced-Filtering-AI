import { NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth" // adjust if needed
import { prisma } from "@/lib/prisma"
import { geminiClient } from "@/lib/gemini-client"

export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions)
    const currentUserEmail = session?.user?.email

    const userName = session?.user?.name?.trim()

    if (!currentUserEmail) {
      return NextResponse.json({ error: "User session not found" }, { status: 401 })
    }

    const { emailSubject, emailSender, emailBody, emailCategory } = await request.json()

    if (!emailSubject || !emailSender || !emailBody) {
      return NextResponse.json({ error: "Missing required email content" }, { status: 400 })
    }

    // Fetch admin reply templates for context
    const adminTemplates = await prisma.replyTemplate.findMany({
      where: {
        isActive: true,
        ...(emailCategory && { category: emailCategory })
      },
      select: {
        title: true,
        content: true,
        category: true,
        contextGuidelines: true,
        tags: true,
        priority: true
      },
      orderBy: [
        { priority: 'desc' },
        { createdAt: 'desc' }
      ],
      take: 10
    })

    console.log(`🤖 Generating AI suggestions for user: ${currentUserEmail}`)
    console.log(`📧 Email context - Subject: "${emailSubject}", Sender: "${emailSender}", Category: "${emailCategory || 'None'}"`)
    console.log(`📚 Found ${adminTemplates.length} admin templates for context`)

    // Log template details for debugging
    if (adminTemplates.length > 0) {
      console.log("📋 Available templates:")
      adminTemplates.forEach((template, index) => {
        console.log(`  ${index + 1}. "${template.title}" (Category: ${template.category || 'None'})`)
        console.log(`     Content preview: ${template.content.substring(0, 100)}...`)
      })
    }

    // Build template context if we have templates
    let templateContext = ""
    if (adminTemplates.length > 0) {

      templateContext = adminTemplates.map((template, index) =>
        `TEMPLATE ${index + 1}: ${template.title}\n` +
        `Category: ${template.category || 'General'}\n` +
        `Content:\n${template.content}\n` +
        `Guidelines: ${template.contextGuidelines || 'Use this template structure and tone'}\n` +
        `Tags: ${template.tags.join(', ') || 'None'}`
      ).join('\n\n---\n\n')

      console.log("📚 Template context built (length):", templateContext.length)
      console.log("📚 Template context preview:", templateContext.substring(0, 300) + "...")
    } else {
      console.log("⚠️ No admin templates found - proceeding without template context")
    }

    // Extract sender name from email address
    const senderName = emailSender.includes('<')
      ? emailSender.split('<')[0].trim().replace(/"/g, '')
      : emailSender.split('@')[0]

    const emailContent = `
ORIGINAL EMAIL TO REPLY TO:
Subject: ${emailSubject}
From: ${emailSender}
Sender Name: ${senderName}
Body: ${emailBody}
Category: ${emailCategory || 'None'}
`

    // Call AI with admin template context
    const systemPrompt = adminTemplates.length > 0
      ? `Copy one template exactly. Replace [Nom du client] with sender name. No subject, no *, no [], clean text only.`
      : `Write professional French email reply. Clean text only, no subject, no formatting.`

    const userPrompt = adminTemplates.length > 0
      ? `Email: ${emailContent}

Templates:
${templateContext}

Copy the best template. Replace [Nom du client] with ${senderName}.`
      : `${emailContent}

Reply to ${senderName} professionally in French.`

    // Use Gemini directly for reply suggestions
    console.log("🔮 Using Gemini for reply suggestions")
    const geminiRequest = {
      id: `reply_${Date.now()}`,
      type: 'reply_suggestion' as const,
      payload: {
        emailContent,
        systemPrompt,
        templateContext
      }
    }

    const geminiResponse = await geminiClient.sendSingleRequest(geminiRequest)

    if (geminiResponse.error) {
      throw new Error(geminiResponse.error)
    }

    const aiReply = geminiResponse.result || ""

    let cleanedReply = aiReply
      // Remove ALL subject lines first
      .replace(/^(Subject|Objet):\s*.*$/gmi, "")
      .replace(/(Subject|Objet):\s*[^\n]*\n?/gi, "")

      // Remove ALL placeholders and brackets
      .replace(/\[.*?\]/g, "")
      .replace(/\{.*?\}/g, "")

      // Remove ALL asterisks and formatting
      .replace(/\*+/g, "")
      .replace(/#+/g, "")
      .replace(/^-+\s*/gm, "")
      .replace(/---+/g, "")

      // Remove generic company/name placeholders
      .replace(/(Your Name|Your Position|Your Company|Votre nom|Nom de l'employeur|Nom de l'organisation)/gi, "")

      // Clean up whitespace
      .replace(/\n\s*\n\s*\n/g, "\n\n") // Max 2 line breaks
      .replace(/^\s+/gm, "") // Remove leading spaces
      .replace(/\s+$/gm, "") // Remove trailing spaces
      .replace(/\s+/g, " ") // Multiple spaces to single
      .trim()

    // Remove any remaining signature patterns
    cleanedReply = cleanedReply
      .replace(/(Best regards|Cordialement),?\s*$/i, "Cordialement,")
      .replace(/\n+$/, "") // Remove trailing newlines
      .trim()

    console.log(`🤖 AI Reply generated (length: ${cleanedReply.length})`)
    console.log(`🤖 AI Reply preview: ${cleanedReply.substring(0, 100)}...`)

    return NextResponse.json({
      suggestedReply: cleanedReply,
      templatesUsed: adminTemplates.map(template => ({
        id: template.title,
        title: template.title,
        category: template.category,
        contextGuidelines: template.contextGuidelines
      }))
    })

  } catch (error) {
    console.error("❌ Error in AI suggestions API:", error)

    if (error instanceof Error && error.message.includes("GEMINI_API_KEY")) {
      return NextResponse.json({
        error: "Gemini AI is not configured. Please check your API key."
      }, { status: 500 })
    }

    return NextResponse.json({
      error: "Failed to generate AI suggestions"
    }, { status: 500 })
  }
}