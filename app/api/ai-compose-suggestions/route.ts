import { NextRequest, NextResponse } from "next/server"
import { getToken } from "next-auth/jwt"
import { prisma } from "@/lib/prisma"
import { geminiClient } from "@/lib/gemini-client"

export async function POST(req: NextRequest) {
  console.log("🚀 AI Compose Suggestions API called")

  try {
    // Verify authentication
    console.log("🔐 Checking authentication...")
    const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET })
    if (!token?.email) {
      console.log("❌ Authentication failed - no token or email")
      return NextResponse.json({ error: "Authentication required" }, { status: 401 })
    }
    console.log("✅ Authentication successful for:", token.email)

    console.log("📥 Parsing request body...")
    const { subject, recipients, currentMessage, userEmail } = await req.json()
    console.log("📧 Request data:", {
      subject: subject || "(empty)",
      recipients: recipients || "(empty)",
      currentMessage: currentMessage || "(empty)",
      userEmail: userEmail || "(empty)"
    })

    if (!subject && !recipients) {
      console.log("❌ Validation failed - no subject or recipients")
      return NextResponse.json({ error: "Subject or recipients required for context" }, { status: 400 })
    }

    console.log(`🤖 Generating AI compose suggestions for user: ${userEmail}`)
    console.log(`📧 Context - Subject: "${subject}", Recipients: "${recipients}"`)

    // Fetch admin reply templates for context
    const adminTemplates = await prisma.replyTemplate.findMany({
      where: {
        isActive: true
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
      take: 15
    })

    console.log(`📚 Found ${adminTemplates.length} admin templates for context`)

    // Build template context if we have templates
    let templateContext = ""
    if (adminTemplates.length > 0) {
      templateContext = adminTemplates.map(template =>
        `Template Title: ${template.title}\n` +
        `Content: ${template.content}\n` +
        `Category: ${template.category || 'None'}\n` +
        `Guidelines: ${template.contextGuidelines || 'None'}\n` +
        `Tags: ${template.tags.join(', ') || 'None'}`
      ).join('\n\n')

      console.log("📚 Template context built (length):", templateContext.length)
    } else {
      console.log("⚠️ No admin templates found - proceeding without template context")
    }

    // Build the prompt for new email composition
    const compositionContext = `
Email Composition Context:
${subject ? `Subject: ${subject}` : ''}
${recipients ? `Recipients: ${recipients}` : ''}
${currentMessage ? `Current draft: ${currentMessage}` : 'Starting from scratch'}
`

    // Extract recipient name from email address if available
    const recipientName = recipients && recipients.includes('@')
      ? recipients.split('@')[0].replace(/[._]/g, ' ').replace(/\b\w/g, l => l.toUpperCase())
      : 'Destinataire'

    // Call AI with admin template context
    const systemPrompt = adminTemplates.length > 0
      ? `Copy one template exactly. Replace [Nom du client] with recipient name. No subject, no *, no [], clean text only. and return directly the body with no additional text`
      : `Write professional French email. Clean text only, no subject, no formatting. and return directly the body with no additional text`

    const userPrompt = adminTemplates.length > 0
      ? `Context: ${subject || 'New email'} to ${recipientName}
${currentMessage ? `Current: ${currentMessage}` : ''}

Templates:
${templateContext}

Copy best template. Replace [Nom du client] with ${recipientName}.`
      : `Write email to ${recipientName} about ${subject || 'general inquiry'} in French.`

    console.log(`🔮 Calling Gemini AI for compose suggestions...`)
    console.log("🔮 Gemini configured:", !!process.env.GEMINI_API_KEY)
    console.log("🤖 AI request:", {
      type: "compose_suggestion",
      systemPromptLength: systemPrompt.length,
      userPromptLength: userPrompt.length,
      temperature: 0.2
    })
    console.log("🤖 System prompt preview:", systemPrompt.substring(0, 200) + "...")
    console.log("🤖 User prompt preview:", userPrompt.substring(0, 200) + "...")

    // Use Gemini directly for compose suggestions
    console.log("🔮 Using Gemini for compose suggestions")
    const geminiRequest = {
      id: `compose_${Date.now()}`,
      type: 'compose_suggestion' as const,
      payload: {
        systemPrompt,
        userPrompt
      }
    }

    const geminiResponse = await geminiClient.sendSingleRequest(geminiRequest)
    
    if (geminiResponse.error) {
      throw new Error(geminiResponse.error)
    }

    const aiResponse = geminiResponse.result || ""
    console.log(`🔮 Gemini AI Response (full):`, aiResponse)
    console.log(`🔮 Gemini AI Response length:`, aiResponse?.length || 0)

    // Parse the AI response to extract subject and body
    let suggestedSubject = ""
    let suggestedMessage = ""

    console.log("🔍 Parsing AI response...")

    // Try to parse structured response
    const subjectMatch = aiResponse.match(/Subject:\s*(.+?)(?:\n|$)/i)
    // Improved regex to capture full body content until end or separator
    const bodyMatch = aiResponse.match(/(?:Body:|Email Body:|Message:)\s*([\s\S]+?)(?:\n\s*---|\n\s*\*Note|\n\s*\[|$)/i)

    console.log("🔍 Regex matches:", {
      subjectMatch: subjectMatch ? subjectMatch[1] : null,
      bodyMatch: bodyMatch ? bodyMatch[1].substring(0, 100) + "..." : null
    })

    if (subjectMatch && !subject) {
      suggestedSubject = subjectMatch[1].trim().replace(/^["']|["']$/g, '')
      console.log("📝 Extracted subject:", suggestedSubject)
    }

    if (bodyMatch) {
      suggestedMessage = bodyMatch[1].trim()
      console.log("📝 Extracted message preview:", suggestedMessage.substring(0, 100) + "...")
    } else {
      // Fallback: use entire response as message if no structured format
      suggestedMessage = aiResponse.trim()
      console.log("📝 Using full response as message preview:", suggestedMessage.substring(0, 100) + "...")
    }

    // Clean up any placeholder text and generic content
    suggestedMessage = suggestedMessage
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
    suggestedMessage = suggestedMessage
      .replace(/(Best regards|Cordialement),?\s*$/i, "Cordialement,")
      .replace(/\n+$/, "") // Remove trailing newlines
      .trim()

    // Clean up the subject line too
    if (suggestedSubject) {
      suggestedSubject = suggestedSubject
        .replace(/\[.*?\]/g, "")
        .replace(/\*+/g, "")
        .replace(/for the Period of Service/gi, "")
        .trim()
    }

    console.log("✅ AI compose suggestions generated successfully")
    console.log("📤 Response data:", {
      suggestedSubject: suggestedSubject || "(no suggestion)",
      suggestedMessage: suggestedMessage ? `${suggestedMessage.substring(0, 100)}...` : "(no suggestion)",
      templatesUsed: adminTemplates.length > 0,
      responseLength: aiResponse.length
    })

    return NextResponse.json({
      suggestedSubject: suggestedSubject || undefined,
      suggestedMessage: suggestedMessage || undefined,
      templatesUsed: adminTemplates.length > 0
    })

  } catch (error: any) {
    console.error("❌ Error in AI compose suggestions API:", error)

    // Handle specific Gemini AI errors
    if (error.message?.includes("GEMINI_API_KEY")) {
      return NextResponse.json({
        error: "Gemini AI is not configured. Please check your API key."
      }, { status: 500 })
    }

    return NextResponse.json({
      error: "Failed to generate AI compose suggestions"
    }, { status: 500 })
  }
}