import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { hash } from "bcryptjs"

export async function POST(req: NextRequest) {
  try {
    console.log("🔧 Setting up auto-response system...")

    // Create admin if doesn't exist
    const adminEmail = "admin@ecs.com"
    const adminPassword = "admin123"
    const adminName = "ECS Administrator"

    let admin = await prisma.admin.findUnique({
      where: { email: adminEmail }
    })

    if (!admin) {
      console.log("👤 Creating admin user...")
      const hashedPassword = await hash(adminPassword, 12)
      
      admin = await prisma.admin.create({
        data: {
          email: adminEmail,
          name: adminName,
          password: hashedPassword
        }
      })
      console.log(`✅ Admin created: ${admin.email}`)
    } else {
      console.log(`✅ Admin already exists: ${admin.email}`)
    }

    // Create or update auto-response config
    let config = await prisma.autoResponseConfig.findUnique({
      where: { adminId: admin.id }
    })

    if (!config) {
      console.log("⚙️ Creating auto-response configuration...")
      config = await prisma.autoResponseConfig.create({
        data: {
          adminId: admin.id,
          enableAutoResponse: true,
          enableAISuggestions: true,
          aiConfidenceThreshold: 0.7,
          aiTonePreference: 'PROFESSIONAL',
          aiMaxWordCount: 200,
          aiLanguageDetection: true,
          fallbackBehavior: 'AI_GENERATE',
          processingDelay: 0,
          businessHoursOnly: false,
          businessStartHour: 9,
          businessEndHour: 17,
          businessDays: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'],
          timeZone: 'UTC'
        }
      })
      console.log("✅ Auto-response config created")
    } else {
      console.log("⚙️ Updating existing auto-response configuration...")
      config = await prisma.autoResponseConfig.update({
        where: { adminId: admin.id },
        data: {
          enableAutoResponse: true,
          enableAISuggestions: true
        }
      })
      console.log("✅ Auto-response config updated")
    }

    // Create a basic auto-response rule
    const existingRule = await prisma.autoResponseRule.findFirst({
      where: { adminId: admin.id }
    })

    if (!existingRule) {
      console.log("📋 Creating basic auto-response rule...")
      const rule = await prisma.autoResponseRule.create({
        data: {
          adminId: admin.id,
          name: "Default Auto Response",
          description: "Basic auto-response for all emails",
          ruleType: 'CUSTOM',
          isActive: true,
          priority: 1
        }
      })

      // Add a simple condition (always match)
      await prisma.autoResponseCondition.create({
        data: {
          ruleId: rule.id,
          fieldType: 'BODY',
          operator: 'CONTAINS',
          value: '',
          isNegated: false
        }
      })

      // Add send action
      await prisma.autoResponseAction.create({
        data: {
          ruleId: rule.id,
          actionType: 'SEND_TEMPLATE',
          order: 1
        }
      })

      console.log("✅ Basic auto-response rule created")
    }

    return NextResponse.json({
      success: true,
      message: "Auto-response system setup completed",
      admin: {
        email: admin.email,
        name: admin.name
      },
      config: {
        enableAutoResponse: config.enableAutoResponse,
        aiConfidenceThreshold: config.aiConfidenceThreshold
      }
    })

  } catch (error) {
    console.error("❌ Setup failed:", error)
    return NextResponse.json(
      { 
        success: false, 
        error: "Setup failed",
        details: error instanceof Error ? error.message : String(error)
      },
      { status: 500 }
    )
  }
}