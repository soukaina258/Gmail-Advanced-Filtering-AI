import { type NextRequest, NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { getDefaultColorForCategory } from "@/lib/category-constants"
import { prisma } from "@/lib/prisma"
import { checkCategoryAdditionPermission } from "@/lib/agent-feature-permissions"

export async function POST(req: NextRequest) {
  try {
    const permissionCheck = await checkCategoryAdditionPermission(req)
    if (!permissionCheck.success) {
      return NextResponse.json({ error: permissionCheck.error }, { status: 403 })
    }

    let userEmail: string
    if (permissionCheck.isAgent) {
      const session = await getServerSession(authOptions)
      userEmail = session?.user?.email || 'agent@system.local'
    } else {
      userEmail = permissionCheck.userEmail!
    }
    const { name, color, description, icon, tags, enableAutoResponse, enableDraftSuggestion } = await req.json()

    if (!name) {
      return NextResponse.json({ error: "Category name is required" }, { status: 400 })
    }

    // Check if category already exists
    const existingCategory = await prisma.category.findFirst({
      where: {
        name: { equals: name, mode: "insensitive" },
        userEmail,
      },
    })

    if (existingCategory) {
      return NextResponse.json({ error: `Category "${name}" already exists` }, { status: 400 })
    }

    // Use provided color or get a default one
    const categoryColor = color || getDefaultColorForCategory(name)

    // Get user or create if doesn't exist
    await prisma.user.upsert({
      where: { email: userEmail },
      update: {},
      create: { email: userEmail },
    })

    // Create new category
    const newCategory = await prisma.category.create({
      data: {
        name,
        description,
        icon,
        color: categoryColor.text,
        bgColor: categoryColor.bg,
        borderColor: categoryColor.border,
        isDefault: false,
        protected: false,
        tags: tags || [],
        enableAutoResponse: enableAutoResponse || false,
        enableDraftSuggestion: enableDraftSuggestion || false,
        userEmail,
      },
    })

    // Robust batch processing: first 5 immediately, then batches of 20 in background
    let reprocessingInfo = { processedCount: 0, totalEmails: 0, processing: true }

    try {
      console.log(`🚀 ROBUST: Starting robust batch processing for new category: ${newCategory.name}`)

      // Import the robust processor
      const { startRobustProcessing } = await import('@/lib/robust-batch-processor')

      // Start processing (handles first 5 immediately + creates job for background)
      const result = await startRobustProcessing(userEmail)
      
      reprocessingInfo = {
        processedCount: result.immediate.processed,
        totalEmails: result.immediate.total,
        processing: false
      }

      console.log(`✅ IMMEDIATE: Processed ${result.immediate.processed}/${result.immediate.total} emails immediately`)

      // Start background batch processing if there are more emails
      if (result.immediate.total > 0) {
        console.log(`🚀 BACKGROUND: Starting batch processing job ${result.jobId}`)
        
        // Trigger first batch after a short delay
        setTimeout(async () => {
          try {
            const baseUrl = process.env.NEXTAUTH_URL || 'http://localhost:3000'
            await fetch(`${baseUrl}/api/emails/process-batch`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ jobId: result.jobId })
            })
            console.log(`🚀 BACKGROUND: Triggered batch processing for job ${result.jobId}`)
          } catch (error) {
            console.error('❌ BACKGROUND: Failed to trigger batch processing:', error)
          }
        }, 1000) // 1 second delay
      }

    } catch (error) {
      console.error('❌ ROBUST: Error in processing:', error)
      reprocessingInfo = {
        processedCount: 0,
        totalEmails: 0,
        processing: false
      }
    }

    return NextResponse.json({
      success: true,
      category: {
        id: newCategory.id,
        name: newCategory.name,
        description: newCategory.description || undefined,
        icon: newCategory.icon || undefined,
        color: {
          text: newCategory.color,
          bg: newCategory.bgColor,
          border: newCategory.borderColor,
        },
        tags: newCategory.tags || [],
      },
      reprocessing: reprocessingInfo,
      message: reprocessingInfo?.processedCount > 0
        ? `Category "${newCategory.name}" created! Processed ${reprocessingInfo.processedCount} emails immediately. Check your email list for updates!`
        : `Category "${newCategory.name}" created successfully!`
    })
  } catch (error) {
    console.error("Error adding category:", error)
    return NextResponse.json({ error: "Failed to add category" }, { status: 500 })
  }
}
