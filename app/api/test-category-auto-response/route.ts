import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"

export async function GET(req: NextRequest) {
  try {
    console.log("🧪 Testing category auto-response functionality...")

    // Get all categories with auto-response settings
    const categories = await prisma.category.findMany({
      select: {
        id: true,
        name: true,
        userEmail: true,
        enableAutoResponse: true,
        enableDraftSuggestion: true,
        tags: true,
        _count: {
          select: {
            emails: true
          }
        }
      },
      orderBy: {
        createdAt: 'desc'
      }
    })

    console.log(`📊 Found ${categories.length} categories`)

    // Test auto-response processing for a sample email
    const sampleEmails = await prisma.email.findMany({
      where: {
        categoryId: {
          not: null
        }
      },
      include: {
        category: {
          select: {
            name: true,
            enableAutoResponse: true,
            enableDraftSuggestion: true
          }
        }
      },
      take: 5,
      orderBy: {
        date: 'desc'
      }
    })

    console.log(`📧 Found ${sampleEmails.length} sample emails with categories`)

    // Test AI connection for auto-response
    let aiTestResult = null
    try {
      console.log("🤖 Testing AI connection for auto-response...")
      
      const { submitAIRequest, waitForAICompletion } = await import("@/lib/ai-controller-client")
      
      const testRequestId = await submitAIRequest({
        type: 'auto_response_generation',
        payload: {
          systemPrompt: "You are a professional email assistant. Generate a brief, polite response.",
          userPrompt: "Test email: Subject: Hello, Body: This is a test email to verify the auto-response system is working.",
          temperature: 0.7,
          max_tokens: 100
        }
      }, `test_${Date.now()}`)

      console.log(`🔄 Submitted test AI request: ${testRequestId}`)
      
      const aiResponse = await waitForAICompletion(testRequestId, 15000)
      
      aiTestResult = {
        success: true,
        requestId: testRequestId,
        response: aiResponse?.substring(0, 200) + (aiResponse?.length > 200 ? '...' : ''),
        responseLength: aiResponse?.length || 0
      }
      
      console.log("✅ AI test successful:", aiTestResult)
      
    } catch (aiError) {
      console.error("❌ AI test failed:", aiError)
      aiTestResult = {
        success: false,
        error: aiError instanceof Error ? aiError.message : String(aiError)
      }
    }

    // Check admin configuration
    const adminConfig = await prisma.autoResponseConfig.findFirst({
      select: {
        enableAutoResponse: true,
        adminId: true,
        aiConfidenceThreshold: true,
        businessHoursOnly: true
      }
    })

    const result = {
      success: true,
      message: "Category auto-response test completed",
      categories: categories.map(cat => ({
        id: cat.id,
        name: cat.name,
        userEmail: cat.userEmail,
        enableAutoResponse: cat.enableAutoResponse,
        enableDraftSuggestion: cat.enableDraftSuggestion,
        tags: cat.tags,
        emailCount: cat._count.emails
      })),
      sampleEmails: sampleEmails.map(email => ({
        id: email.id,
        subject: email.subject,
        categoryName: email.category?.name,
        enableAutoResponse: email.category?.enableAutoResponse,
        enableDraftSuggestion: email.category?.enableDraftSuggestion
      })),
      autoResponseEnabled: categories.filter(c => c.enableAutoResponse).length,
      draftSuggestionEnabled: categories.filter(c => c.enableDraftSuggestion).length,
      aiTest: aiTestResult,
      adminConfig: adminConfig ? {
        enableAutoResponse: adminConfig.enableAutoResponse,
        adminId: adminConfig.adminId,
        aiConfidenceThreshold: adminConfig.aiConfidenceThreshold,
        businessHoursOnly: adminConfig.businessHoursOnly
      } : null
    }

    console.log("✅ Test results:", result)

    return NextResponse.json(result)

  } catch (error) {
    console.error("❌ Test failed:", error)
    return NextResponse.json(
      { 
        success: false, 
        error: "Test failed",
        details: error instanceof Error ? error.message : String(error)
      },
      { status: 500 }
    )
  }
}