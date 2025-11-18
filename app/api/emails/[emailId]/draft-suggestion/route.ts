import { NextRequest, NextResponse } from "next/server"
import { getServerSession } from "next-auth/next"
import { authOptions } from "@/lib/auth"
import { prisma } from "@/lib/prisma"

export async function GET(
  req: NextRequest,
  { params }: { params: { emailId: string } }
) {
  try {
    const session = await getServerSession(authOptions)
    
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { emailId } = params
    const userEmail = session.user.email

    // Get the email with category information
    const email = await prisma.email.findUnique({
      where: { id: emailId },
      include: {
        category: {
          select: {
            name: true,
            enableDraftSuggestion: true,
            tags: true
          }
        }
      }
    })

    if (!email) {
      return NextResponse.json({ error: "Email not found" }, { status: 404 })
    }

    // Check if user owns this email
    if (email.userEmail !== userEmail) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 })
    }

    // Check if category has draft suggestion enabled
    if (!email.category || !email.category.enableDraftSuggestion) {
      return NextResponse.json({ 
        hasDraftSuggestion: false,
        message: email.category ? "Draft suggestion not enabled for this category" : "No category assigned to this email"
      })
    }

    console.log(`🤖 Generating draft suggestion for email ${emailId} in category "${email.category.name}"`)

    // Check for category-specific templates first
    const categoryTemplates = await prisma.replyTemplate.findMany({
      where: {
        category: email.category.name,
        isActive: true
      },
      orderBy: {
        priority: 'desc'
      }
    })

    console.log(`📋 Found ${categoryTemplates.length} templates for category "${email.category.name}"`)

    let systemPrompt: string
    let userPrompt: string

    if (categoryTemplates.length > 0) {
      // Use category-specific template as context
      const template = categoryTemplates[0]
      console.log(`✅ Using category template: ${template.title}`)

      systemPrompt = `You are an AI assistant that generates professional email reply drafts.
Your task is to create a helpful, professional response draft based on the provided template and incoming email.
Use the template as inspiration for tone and style, but adapt it to the specific email content.
Keep the response concise but complete, and maintain a professional tone.
Do not use placeholder text like [Your Name] or [Company Name] - generate a complete response.`

      userPrompt = `Email Details:
Subject: ${email.subject}
From: ${email.sender}
Body: ${email.body.substring(0, 1000)}${email.body.length > 1000 ? '...' : ''}

Category: ${email.category.name}
Category Tags: ${email.category.tags.join(', ')}

Template for context (adapt to this specific email):
Title: ${template.title}
Content: ${template.content.substring(0, 500)}${template.content.length > 500 ? '...' : ''}
${template.contextGuidelines ? `Guidelines: ${template.contextGuidelines}` : ''}

Generate a professional email reply draft that follows the template's style but addresses this specific sender's inquiry.
The draft should be ready to send with minimal editing.
Output only the email body content without any explanations or metadata.`
    } else {
      // No template available, generate AI response based on category
      systemPrompt = `You are an AI assistant that generates professional email reply drafts.
Your task is to create a helpful, professional response draft based on the incoming email.
The response should be appropriate for the email category and context.
Keep the response concise but complete, and maintain a professional tone.
Do not use placeholder text like [Your Name] or [Company Name] - generate a complete response.`

      userPrompt = `Email Details:
Subject: ${email.subject}
From: ${email.sender}
Body: ${email.body.substring(0, 1000)}${email.body.length > 1000 ? '...' : ''}

Category: ${email.category.name}
Category Tags: ${email.category.tags.join(', ')}

Generate a professional email reply draft that addresses the sender's inquiry appropriately for the "${email.category.name}" category.
The draft should be ready to send with minimal editing.
Output only the email body content without any explanations or metadata.`
    }

    console.log(`🤖 Sending AI request to Gemini for draft suggestion`)
    
    // Call Gemini API directly
    const prompt = `${systemPrompt}

${userPrompt}

Generate a professional email response:`;
    
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY not configured');
    }

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`

    const requestBody = {
      contents: [
        {
          role: 'user',
          parts: [{ text: prompt }]
        }
      ],
      generationConfig: {
        temperature: 0.1,
      }
    }

    const geminiResponse = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(requestBody)
    })

    if (!geminiResponse.ok) {
      const errorText = await geminiResponse.text()
      throw new Error(`Gemini API error: ${geminiResponse.status} ${geminiResponse.statusText} - ${errorText}`)
    }

    const result = await geminiResponse.json()

    // Add better error handling for the response structure
    if (!result.candidates || !Array.isArray(result.candidates) || result.candidates.length === 0) {
      console.error('❌ No valid candidates returned from Gemini API:', JSON.stringify(result, null, 2))
      throw new Error('No valid candidates returned from Gemini API')
    }

    // Check if the first candidate has the expected structure
    const firstCandidate = result.candidates[0]
    if (!firstCandidate.content || !firstCandidate.content.parts || !Array.isArray(firstCandidate.content.parts) || firstCandidate.content.parts.length === 0) {
      console.error('❌ Invalid response structure from Gemini API:', JSON.stringify(result, null, 2))
      throw new Error('Invalid response structure from Gemini API')
    }

    const draftContent = firstCandidate.content.parts[0].text || ''

    if (!draftContent) {
      return NextResponse.json({ 
        hasDraftSuggestion: false,
        message: "Failed to generate draft suggestion" 
      })
    }

    console.log(`✅ Generated draft suggestion for email ${emailId}`)

    return NextResponse.json({
      hasDraftSuggestion: true,
      draftContent: draftContent.trim(),
      categoryName: email.category.name
    })

  } catch (error) {
    console.error("Error generating draft suggestion:", error)
    return NextResponse.json(
      { error: "Failed to generate draft suggestion" },
      { status: 500 }
    )
  }
}