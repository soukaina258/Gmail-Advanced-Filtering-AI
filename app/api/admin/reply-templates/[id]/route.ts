import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { verifyAdminToken } from "@/lib/admin-auth"

// GET /api/admin/reply-templates/[id] - Get specific reply template
export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const adminAuth = await verifyAdminToken(req)
    if (!adminAuth.success) {
      return NextResponse.json({ error: adminAuth.error }, { status: 401 })
    }

    const template = await prisma.replyTemplate.findUnique({
      where: { id: params.id },
      include: {
        admin: {
          select: {
            id: true,
            name: true,
            email: true
          }
        }
      }
    })

    if (!template) {
      return NextResponse.json(
        { error: "Reply template not found" },
        { status: 404 }
      )
    }

    return NextResponse.json({ template })

  } catch (error) {
    console.error("Get reply template error:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}

// PUT /api/admin/reply-templates/[id] - Update reply template
export async function PUT(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const adminAuth = await verifyAdminToken(req)
    if (!adminAuth.success) {
      return NextResponse.json({ error: adminAuth.error }, { status: 401 })
    }

    const {
      title,
      content,
      category,
      tags,
      isActive
    } = await req.json()

    // Check if template exists
    const existingTemplate = await prisma.replyTemplate.findUnique({
      where: { id: await params.id }
    })

    if (!existingTemplate) {
      return NextResponse.json(
        { error: "Reply template not found" },
        { status: 404 }
      )
    }

    if (!title || !content) {
      return NextResponse.json(
        { error: "Title and content are required" },
        { status: 400 }
      )
    }

    const template = await prisma.replyTemplate.update({
      where: { id: await params.id },
      data: {
        title,
        content,
        category: category || null,
        tags: tags !== undefined ? tags : existingTemplate.tags,
        isActive: isActive !== undefined ? isActive : existingTemplate.isActive,
        updatedAt: new Date()
      },
      include: {
        admin: {
          select: {
            id: true,
            name: true,
            email: true
          }
        }
      }
    })

    return NextResponse.json({
      success: true,
      template,
      message: "Reply template updated successfully"
    })

  } catch (error) {
    console.error("Update reply template error:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}

// DELETE /api/admin/reply-templates/[id] - Delete reply template
export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const adminAuth = await verifyAdminToken(req)
    if (!adminAuth.success) {
      return NextResponse.json({ error: adminAuth.error }, { status: 401 })
    }

    // Check if template exists
    const existingTemplate = await prisma.replyTemplate.findUnique({
      where: { id: await params.id }
    })

    if (!existingTemplate) {
      return NextResponse.json(
        { error: "Reply template not found" },
        { status: 404 }
      )
    }

    await prisma.replyTemplate.delete({
      where: { id: params.id }
    })

    return NextResponse.json({
      success: true,
      message: "Reply template deleted successfully"
    })

  } catch (error) {
    console.error("Delete reply template error:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}
