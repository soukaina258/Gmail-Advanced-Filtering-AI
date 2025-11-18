import { NextRequest, NextResponse } from "next/server"
import { verifyAdminToken } from "@/lib/admin-auth"
import { prisma } from "@/lib/prisma"
import { AutoResponseTone, FallbackBehavior } from "@/lib/generated/prisma"

export async function GET(req: NextRequest) {
  try {
    const adminUser = await verifyAdminToken(req)
    if (!adminUser.success || !adminUser.admin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    let config = await prisma.autoResponseConfig.findUnique({
      where: {
        adminId: adminUser.admin.id,
      },
      include: {
        fallbackTemplate: {
          select: {
            id: true,
            title: true,
            content: true,
          },
        },
      },
    })

    // Create default config if it doesn't exist
    if (!config) {
      config = await prisma.autoResponseConfig.create({
        data: {
          admin: {
            connect: {
              id: adminUser.admin.id
            }
          },
        },
        include: {
          fallbackTemplate: {
            select: {
              id: true,
              title: true,
              content: true,
            },
          },
        },
      })
    }

    return NextResponse.json({ config })
  } catch (error) {
    console.error("Error fetching AI configuration:", error)
    return NextResponse.json(
      { error: "Failed to fetch AI configuration" },
      { status: 500 }
    )
  }
}

export async function PUT(req: NextRequest) {
  try {
    const adminUser = await verifyAdminToken(req)
    if (!adminUser.success || !adminUser.admin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await req.json()
    const {
      // AI Configuration
      aiConfidenceThreshold,
      aiTonePreference,
      aiMaxWordCount,
      aiLanguageDetection,
      // Fallback Behavior
      fallbackBehavior,
      fallbackTemplateId,
      fallbackForwardTo,
      // Processing Options
      enableAutoResponse,
      enableAISuggestions,
      processingDelay,
      // Business Hours
      businessHoursOnly,
      businessStartHour,
      businessEndHour,
      businessDays,
      timeZone,
    } = body

    // Validate confidence threshold
    if (aiConfidenceThreshold !== undefined && (aiConfidenceThreshold < 0 || aiConfidenceThreshold > 1)) {
      return NextResponse.json(
        { error: "AI confidence threshold must be between 0 and 1" },
        { status: 400 }
      )
    }

    // Validate tone preference
    if (aiTonePreference && !Object.values(AutoResponseTone).includes(aiTonePreference)) {
      return NextResponse.json(
        { error: "Invalid AI tone preference" },
        { status: 400 }
      )
    }

    // Validate fallback behavior
    if (fallbackBehavior && !Object.values(FallbackBehavior).includes(fallbackBehavior)) {
      return NextResponse.json(
        { error: "Invalid fallback behavior" },
        { status: 400 }
      )
    }

    // Validate business hours
    if (businessStartHour !== undefined && (businessStartHour < 0 || businessStartHour > 23)) {
      return NextResponse.json(
        { error: "Business start hour must be between 0 and 23" },
        { status: 400 }
      )
    }

    if (businessEndHour !== undefined && (businessEndHour < 0 || businessEndHour > 23)) {
      return NextResponse.json(
        { error: "Business end hour must be between 0 and 23" },
        { status: 400 }
      )
    }

    // Validate business days
    const validDays = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
    if (businessDays && Array.isArray(businessDays)) {
      for (const day of businessDays) {
        if (!validDays.includes(day.toLowerCase())) {
          return NextResponse.json(
            { error: `Invalid business day: ${day}` },
            { status: 400 }
          )
        }
      }
    }

    // Validate fallback template exists if provided
    if (fallbackTemplateId) {
      const template = await prisma.autoResponseTemplate.findFirst({
        where: {
          id: fallbackTemplateId,
          adminId: adminUser.admin.id,
        },
      })

      if (!template) {
        return NextResponse.json(
          { error: "Fallback template not found" },
          { status: 400 }
        )
      }
    }

    // Prepare fallback template relation
    const fallbackTemplateRelation = fallbackTemplateId 
      ? { connect: { id: fallbackTemplateId } } 
      : fallbackTemplateId === null 
        ? { disconnect: true } 
        : undefined

    // Update or create configuration
    const config = await prisma.autoResponseConfig.upsert({
      where: {
        adminId: adminUser.admin.id,
      },
      update: {
        ...(aiConfidenceThreshold !== undefined && { aiConfidenceThreshold }),
        ...(aiTonePreference && { aiTonePreference }),
        ...(aiMaxWordCount !== undefined && { aiMaxWordCount }),
        ...(aiLanguageDetection !== undefined && { aiLanguageDetection }),
        ...(fallbackBehavior && { fallbackBehavior }),
        ...(fallbackTemplateRelation && { fallbackTemplate: fallbackTemplateRelation }),
        ...(fallbackForwardTo !== undefined && { fallbackForwardTo }),
        ...(enableAutoResponse !== undefined && { enableAutoResponse }),
        ...(enableAISuggestions !== undefined && { enableAISuggestions }),
        ...(processingDelay !== undefined && { processingDelay }),
        ...(businessHoursOnly !== undefined && { businessHoursOnly }),
        ...(businessStartHour !== undefined && { businessStartHour }),
        ...(businessEndHour !== undefined && { businessEndHour }),
        ...(businessDays && { businessDays: businessDays.map((day: string) => day.toLowerCase()) }),
        ...(timeZone && { timeZone }),
      },
      create: {
        admin: {
          connect: {
            id: adminUser.admin.id
          }
        },
        aiConfidenceThreshold: aiConfidenceThreshold ?? 0.8,
        aiTonePreference: aiTonePreference ?? "PROFESSIONAL",
        aiMaxWordCount: aiMaxWordCount ?? 200,
        aiLanguageDetection: aiLanguageDetection ?? true,
        fallbackBehavior: fallbackBehavior ?? "DEFAULT_MESSAGE",
        fallbackTemplate: fallbackTemplateId ? { connect: { id: fallbackTemplateId } } : undefined,
        fallbackForwardTo,
        enableAutoResponse: enableAutoResponse ?? false,
        enableAISuggestions: enableAISuggestions ?? true,
        processingDelay: processingDelay ?? 0,
        businessHoursOnly: businessHoursOnly ?? false,
        businessStartHour: businessStartHour ?? 9,
        businessEndHour: businessEndHour ?? 17,
        businessDays: businessDays ? businessDays.map((day: string) => day.toLowerCase()) : ["monday", "tuesday", "wednesday", "thursday", "friday"],
        timeZone: timeZone ?? "UTC",
      },
      include: {
        fallbackTemplate: {
          select: {
            id: true,
            title: true,
            content: true,
          },
        },
      },
    })

    return NextResponse.json({ config })
  } catch (error) {
    console.error("Error updating AI configuration:", error)
    return NextResponse.json(
      { error: "Failed to update AI configuration" },
      { status: 500 }
    )
  }
}