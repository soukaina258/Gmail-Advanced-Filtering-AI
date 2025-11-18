import { NextRequest, NextResponse } from "next/server"
import { verifyAdminToken } from "@/lib/admin-auth"
import { prisma } from "@/lib/prisma"
import { AutoResponseTone } from "@/lib/generated/prisma"

interface Context {
  params: {
    id: string
  }
}

export async function GET(req: NextRequest, { params }: Context) {
  try {
    const adminUser = await verifyAdminToken(req)
    if (!adminUser.success) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const template = await prisma.autoResponseTemplate.findFirst({
      where: {
        id: params.id,
        adminId: adminUser.admin?.id,
      },
      include: {
        _count: {
          select: {
            rules: true,
            logs: true,
          },
        },
      },
    })

    if (!template) {
      return NextResponse.json({ error: "Template not found" }, { status: 404 })
    }

    return NextResponse.json({ template })
  } catch (error) {
    console.error("Error fetching auto-response template:", error)
    return NextResponse.json(
      { error: "Failed to fetch auto-response template" },
      { status: 500 }
    )
  }
}

export async function PUT(req: NextRequest, { params }: Context) {
  try {
    const adminUser = await verifyAdminToken(req)
    if (!adminUser.success) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await req.json()
    const {
      title,
      content,
      tone,
      language,
      category,
      placeholders,
      isActive,
      priority,
    } = body

    // Check if template exists and belongs to admin
    const existingTemplate = await prisma.autoResponseTemplate.findFirst({
      where: {
        id: params.id,
        adminId: adminUser.admin?.id,
      },
    })

    if (!existingTemplate) {
      return NextResponse.json({ error: "Template not found" }, { status: 404 })
    }

    // Validate tone if provided
    if (tone && !Object.values(AutoResponseTone).includes(tone)) {
      return NextResponse.json(
        { error: "Invalid tone value" },
        { status: 400 }
      )
    }

    const template = await prisma.autoResponseTemplate.update({
      where: { id: params.id },
      data: {
        ...(title && { title }),
        ...(content && { content }),
        ...(tone && { tone }),
        ...(language && { language }),
        ...(category !== undefined && { category }),
        ...(placeholders && { placeholders }),
        ...(isActive !== undefined && { isActive }),
        ...(priority !== undefined && { priority }),
      },
    })

    return NextResponse.json({ template })
  } catch (error) {
    console.error("Error updating auto-response template:", error)
    return NextResponse.json(
      { error: "Failed to update auto-response template" },
      { status: 500 }
    )
  }
}

export async function DELETE(req: NextRequest, { params }: Context) {
  try {
    const adminUser = await verifyAdminToken(req)
    if (!adminUser.success) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Check if template exists and belongs to admin
    const existingTemplate = await prisma.autoResponseTemplate.findFirst({
      where: {
        id: params.id,
        adminId: adminUser.admin?.id,
      },
    })

    if (!existingTemplate) {
      return NextResponse.json({ error: "Template not found" }, { status: 404 })
    }

    // Check if template is being used by any rules
    const rulesCount = await prisma.autoResponseRule.count({
      where: { templateId: params.id },
    })

    if (rulesCount > 0) {
      return NextResponse.json(
        { error: `Cannot delete template. It is being used by ${rulesCount} rule(s).` },
        { status: 400 }
      )
    }

    // Delete the template
    await prisma.autoResponseTemplate.delete({
      where: { id: params.id },
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error deleting auto-response template:", error)
    return NextResponse.json(
      { error: "Failed to delete auto-response template" },
      { status: 500 }
    )
  }
}