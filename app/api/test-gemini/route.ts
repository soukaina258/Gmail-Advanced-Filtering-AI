import { NextRequest, NextResponse } from "next/server"

export async function GET(req: NextRequest) {
  try {
    console.log('🧪 Testing Gemini client...')
    
    // Check if API key is configured
    const hasApiKey = !!process.env.GEMINI_API_KEY
    console.log(`🔑 Gemini API key configured: ${hasApiKey}`)
    
    if (!hasApiKey) {
      return NextResponse.json({
        success: false,
        error: "Gemini API key not configured",
        hasApiKey: false
      })
    }

    // Try to import and test Gemini client
    const { geminiClient } = await import("@/lib/gemini-client")
    console.log('📦 Gemini client imported successfully')

    // Test health check
    const isHealthy = await geminiClient.healthCheck()
    console.log(`🏥 Gemini health check: ${isHealthy}`)

    // Test a simple categorization request
    const testRequest = {
      id: 'test_request',
      type: 'email_categorization' as const,
      payload: {
        email: {
          id: 'test_email',
          subject: 'Test email',
          sender: 'test@example.com',
          body: 'This is a test email'
        },
        userEmail: 'test@example.com',
        categories: [
          { name: 'Autre', description: 'Other emails' },
          { name: 'Work', description: 'Work related emails' }
        ]
      }
    }

    console.log('🚀 Sending test request to Gemini...')
    const result = await geminiClient.sendSingleRequest(testRequest)
    console.log('📥 Gemini test result:', result)

    return NextResponse.json({
      success: true,
      hasApiKey: true,
      isHealthy,
      testResult: result,
      message: "Gemini client test completed"
    })

  } catch (error) {
    console.error('❌ Gemini test failed:', error)
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
      hasApiKey: !!process.env.GEMINI_API_KEY
    }, { status: 500 })
  }
}