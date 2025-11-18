// app/api/auto-response/test-ai-responder/route.ts
// Test endpoint for the AI auto-responder functionality

import { NextRequest, NextResponse } from "next/server"
import { AutoResponseEngine } from "@/lib/auto-response-engine"
import { prisma } from "@/lib/prisma"

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { email, adminId } = body

    // Validate input
    if (!email || !email.id || !email.subject || !email.sender || !email.body) {
      return NextResponse.json(
        { error: "Missing required email fields" },
        { status: 400 }
      )
    }

    // Get admin configuration if adminId provided
    let config = null
    if (adminId) {
      config = await prisma.autoResponseConfig.findUnique({
        where: { adminId }
      })
    }

    // If no admin config found, create a test configuration
    if (!config) {
      // Create a test admin if needed
      let testAdmin = await prisma.admin.findFirst({
        where: { email: "test@example.com" }
      })

      if (!testAdmin) {
        testAdmin = await prisma.admin.create({
          data: {
            email: "test@example.com",
            name: "Test Admin",
            password: "test-password" // In a real app, this would be hashed
          }
        })
      }

      // Create test configuration
      config = await prisma.autoResponseConfig.upsert({
        where: { adminId: testAdmin.id },
        update: {},
        create: {
          adminId: testAdmin.id,
          enableAutoResponse: true,
          aiConfidenceThreshold: 0.8,
          aiTonePreference: "PROFESSIONAL",
          fallbackBehavior: "DEFAULT_MESSAGE"
        }
      })
    }

    // Process the email with the AI-powered auto-response engine
    const engine = AutoResponseEngine.getInstance()
    const result = await engine.processEmail(email, config.adminId)

    return NextResponse.json({
      success: true,
      result
    })
  } catch (error) {
    console.error("Test AI responder error:", error)
    return NextResponse.json(
      { 
        success: false, 
        error: "Test AI responder failed",
        details: error instanceof Error ? error.message : String(error)
      },
      { status: 500 }
    )
  }
}