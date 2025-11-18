import { NextRequest, NextResponse } from "next/server"
import { verifyAdminToken } from "@/lib/admin-auth"
import { AutoResponseEngine } from "@/lib/auto-response-engine"

export async function POST(req: NextRequest) {
  try {
    const adminUser = await verifyAdminToken(req)
    if (!adminUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await req.json()
    const {
      emailId,
      subject,
      sender,
      emailBody,
      category,
      priority,
      date,
      to,
      attachmentCount = 0
    } = body

    // Validate required fields
    if (!emailId || !subject || !sender || !emailBody) {
      return NextResponse.json(
        { error: "Email ID, subject, sender, and body are required" },
        { status: 400 }
      )
    }

    // Prepare email object for processing
    const email = {
      id: emailId,
      subject,
      sender,
      senderDomain: sender.split('@')[1],
      body: emailBody,
      category,
      priority,
      date: date ? new Date(date) : new Date(),
      to,
      attachmentCount
    }

    // Process email through auto-response engine
    const engine = AutoResponseEngine.getInstance()
    const result = await engine.processEmail(email, adminUser.id)

    return NextResponse.json({
      success: true,
      result: {
        shouldRespond: result.shouldRespond,
        responseContent: result.responseContent,
        templateUsed: result.templateUsed,
        ruleMatched: result.ruleMatched,
        aiConfidence: result.aiConfidence,
        processingTime: result.processingTime,
        actions: result.actions,
        errorMessage: result.errorMessage
      }
    })

  } catch (error) {
    console.error("Auto-response processing error:", error)
    return NextResponse.json(
      { error: "Failed to process email for auto-response" },
      { status: 500 }
    )
  }
}

export async function GET(req: NextRequest) {
  try {
    const adminUser = await verifyAdminToken(req)
    if (!adminUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Return engine status and configuration
    return NextResponse.json({
      status: "active",
      version: "1.0.0",
      features: [
        "Rule-based processing",
        "AI fallback",
        "Template generation",
        "Business hours",
        "Action execution",
        "Logging and analytics"
      ]
    })

  } catch (error) {
    console.error("Error getting auto-response status:", error)
    return NextResponse.json(
      { error: "Failed to get auto-response status" },
      { status: 500 }
    )
  }
}