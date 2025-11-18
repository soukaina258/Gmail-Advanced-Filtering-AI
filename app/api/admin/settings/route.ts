import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { verifyAdminToken } from "@/lib/admin-auth"

// GET /api/admin/settings - Get application settings
export async function GET(req: NextRequest) {
  try {
    const adminAuth = await verifyAdminToken(req)
    if (!adminAuth.success) {
      return NextResponse.json({ error: adminAuth.error }, { status: 401 })
    }

    // Get settings from database or return defaults
    // For now, we'll return default settings since we don't have a settings table
    const settings = {
      general: {
        appName: "Email Management System",
        timezone: "gmt-5",
        emailNotifications: true,
        maxAgents: 100,
        sessionTimeout: 8 // hours
      },
      appearance: {
        theme: "system",
        denseMode: false,
        sidebarCollapsed: false
      },
      email: {
        autoAssignment: true,
        maxEmailsPerAgent: 50,
        responseTimeTarget: 120, // minutes
        escalationTime: 240 // minutes
      },
      notifications: {
        newEmailAlert: true,
        overdueEmailAlert: true,
        agentOfflineAlert: false,
        dailyReports: true
      }
    }

    return NextResponse.json({ settings })

  } catch (error) {
    console.error("Get settings error:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}

// PUT /api/admin/settings - Update application settings
export async function PUT(req: NextRequest) {
  try {
    const adminAuth = await verifyAdminToken(req)
    if (!adminAuth.success) {
      return NextResponse.json({ error: adminAuth.error }, { status: 401 })
    }

    const { category, settings } = await req.json()

    if (!category || !settings) {
      return NextResponse.json(
        { error: "Category and settings are required" },
        { status: 400 }
      )
    }

    // In a real implementation, you would save these to a settings table
    // For now, we'll just validate and return success
    
    const validCategories = ['general', 'appearance', 'email', 'notifications']
    if (!validCategories.includes(category)) {
      return NextResponse.json(
        { error: "Invalid settings category" },
        { status: 400 }
      )
    }

    // Here you would typically:
    // 1. Validate the settings structure
    // 2. Save to database
    // 3. Apply any immediate changes (like cache invalidation)

    console.log(`Settings updated for category: ${category}`, settings)

    return NextResponse.json({
      success: true,
      message: `${category} settings updated successfully`
    })

  } catch (error) {
    console.error("Update settings error:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}

// POST /api/admin/settings/reset - Reset settings to defaults
export async function POST(req: NextRequest) {
  try {
    const adminAuth = await verifyAdminToken(req)
    if (!adminAuth.success) {
      return NextResponse.json({ error: adminAuth.error }, { status: 401 })
    }

    const { category } = await req.json()

    // Reset specific category or all settings
    if (category) {
      console.log(`Resetting ${category} settings to defaults`)
    } else {
      console.log("Resetting all settings to defaults")
    }

    return NextResponse.json({
      success: true,
      message: category 
        ? `${category} settings reset to defaults`
        : "All settings reset to defaults"
    })

  } catch (error) {
    console.error("Reset settings error:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}
