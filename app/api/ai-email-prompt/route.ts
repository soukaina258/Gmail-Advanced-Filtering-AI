import { NextRequest, NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { verifyAgentToken } from "@/lib/agent-auth"

export async function POST(req: NextRequest) {
  try {
    // Verify authentication
    const agentAuth = await verifyAgentToken(req)
    const session = await getServerSession(authOptions)

    if (!agentAuth.success && !session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await req.json()
    const { prompt, context } = body

    if (!prompt || typeof prompt !== "string") {
      return NextResponse.json(
        { error: "Prompt is required" },
        { status: 400 }
      )
    }

    // Build the AI prompt based on context
    let systemPrompt = `You are an AI email writing assistant. Generate professional, well-structured email content based on the user's prompt.

IMPORTANT RULES:
1. Generate ONLY the email content, no explanations or meta-commentary
2. Use professional and appropriate tone
3. Keep it concise and clear
4. Format with proper paragraphs
5. Do NOT include subject line prefix like "Subject:" or "Re:" in the subject
6. Return raw content ready to use`

    let userPrompt = prompt

    // Add context information if available
    if (context) {
      if (context.type === "reply") {
        systemPrompt += `\n\nThis is a REPLY to an existing email. Context:`
        if (context.originalSubject) {
          systemPrompt += `\n- Original Subject: ${context.originalSubject}`
        }
        if (context.originalSender) {
          systemPrompt += `\n- Original Sender: ${context.originalSender}`
        }
        if (context.originalBody) {
          systemPrompt += `\n- Original Email Body: ${context.originalBody.substring(0, 500)}...`
        }
        systemPrompt += `\n\nGenerate a professional reply that addresses the original email.`
      } else if (context.type === "compose") {
        systemPrompt += `\n\nThis is a NEW email composition.`
        if (context.recipients && context.recipients.length > 0) {
          systemPrompt += `\n- Recipients: ${context.recipients.join(", ")}`
        }
      }
    }

    // Add structured output format
    userPrompt += `\n\nPlease provide your response in the following JSON format:
{
  "subject": "email subject line (only if composing new email, otherwise omit)",
  "body": "email body content in HTML format"
}`

    console.log("🤖 AI Email Prompt - Generating content")
    console.log("📝 User prompt:", prompt)
    console.log("🔍 Context:", context)

    // Build the full prompt for Gemini
    const fullPrompt = `${systemPrompt}

${userPrompt}

Generate the email content:`

    // Call Gemini API directly
    const apiKey = process.env.GEMINI_API_KEY
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY not configured')
    }

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`

    const requestBody = {
      contents: [
        {
          role: 'user',
          parts: [{ text: fullPrompt }]
        }
      ],
      generationConfig: {
        temperature: 0.7,
        maxOutputTokens: 1000,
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

    const geminiResult = await geminiResponse.json()

    // Add better error handling for the response structure
    if (!geminiResult.candidates || !Array.isArray(geminiResult.candidates) || geminiResult.candidates.length === 0) {
      console.error('❌ No valid candidates returned from Gemini API:', JSON.stringify(geminiResult, null, 2))
      throw new Error('No valid candidates returned from Gemini API')
    }

    // Check if the first candidate has the expected structure
    const firstCandidate = geminiResult.candidates[0]
    if (!firstCandidate.content || !firstCandidate.content.parts || !Array.isArray(firstCandidate.content.parts) || firstCandidate.content.parts.length === 0) {
      console.error('❌ Invalid response structure from Gemini API:', JSON.stringify(geminiResult, null, 2))
      throw new Error('Invalid response structure from Gemini API')
    }

    const responseText = firstCandidate.content.parts[0].text || ''
    console.log("✅ AI Response received:", responseText.substring(0, 200))

    // Try to parse JSON response
    let result
    try {
      // Extract JSON from markdown code blocks if present
      let jsonText = responseText.trim()
      if (jsonText.includes("```json")) {
        jsonText = jsonText.split("```json")[1].split("```")[0].trim()
      } else if (jsonText.includes("```")) {
        jsonText = jsonText.split("```")[1].split("```")[0].trim()
      }

      result = JSON.parse(jsonText)
    } catch (parseError) {
      console.error("Failed to parse AI response as JSON, using fallback")
      // Fallback: treat entire response as body
      result = {
        subject: context?.type === "compose" ? "Generated Email" : undefined,
        body: responseText
      }
    }

    // Ensure body exists and format it as HTML if needed
    if (!result.body) {
      result.body = responseText
    }

    // Convert plain text to HTML if it's not already HTML
    if (!result.body.includes("<") && !result.body.includes(">")) {
      result.body = result.body
        .split("\n\n")
        .map((para: string) => `<p>${para.replace(/\n/g, "<br>")}</p>`)
        .join("\n")
    }

    console.log("✅ Generated email content successfully")

    return NextResponse.json({
      subject: result.subject,
      body: result.body,
    })
  } catch (error) {
    console.error("Error in AI email prompt API:", error)
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Failed to generate email content"
      },
      { status: 500 }
    )
  }
}
