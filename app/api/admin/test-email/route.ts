import { NextRequest, NextResponse } from "next/server"
import { verifyAdminToken } from "@/lib/admin-auth"
import { sendWelcomeEmail, sendPasswordResetEmail, testEmailConfiguration } from "@/lib/email-service"

// POST /api/admin/test-email - Test email functionality
export async function POST(req: NextRequest) {
  try {
    const adminAuth = await verifyAdminToken(req)
    if (!adminAuth.success) {
      return NextResponse.json({ error: adminAuth.error }, { status: 401 })
    }

    const { type, email, name, username, password } = await req.json()

    if (!type) {
      return NextResponse.json(
        { error: "Test type is required (config, welcome, or reset)" },
        { status: 400 }
      )
    }

    let result: { success: boolean; error?: string } = { success: false }

    switch (type) {
      case 'config':
        // Test email configuration
        result = await testEmailConfiguration()
        break

      case 'welcome':
        // Test welcome email
        if (!email || !name || !username || !password) {
          return NextResponse.json(
            { error: "Email, name, username, and password are required for welcome email test" },
            { status: 400 }
          )
        }
        result = await sendWelcomeEmail(email, name, username, password)
        break

      case 'reset':
        // Test password reset email
        if (!email || !name || !username || !password) {
          return NextResponse.json(
            { error: "Email, name, username, and password are required for reset email test" },
            { status: 400 }
          )
        }
        result = await sendPasswordResetEmail(email, name, username, password)
        break

      default:
        return NextResponse.json(
          { error: "Invalid test type. Use 'config', 'welcome', or 'reset'" },
          { status: 400 }
        )
    }

    if (result.success) {
      return NextResponse.json({
        success: true,
        message: `${type} test completed successfully`,
        type
      })
    } else {
      return NextResponse.json({
        success: false,
        error: result.error,
        type
      }, { status: 500 })
    }

  } catch (error) {
    console.error("Test email error:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}
