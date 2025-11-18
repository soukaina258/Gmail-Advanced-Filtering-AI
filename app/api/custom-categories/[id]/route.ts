import { type NextRequest, NextResponse } from "next/server"
import { PrismaClient } from "@/lib/generated/prisma"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"

import { prisma } from "@/lib/prisma"

// DELETE /api/custom-categories/[id] - Delete a custom category
export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const userEmail = session.user.email
    const categoryId = params.id

    if (!categoryId) {
      return NextResponse.json({ error: "Category ID is required" }, { status: 400 })
    }

    // Check if category exists and belongs to user
    const category = await prisma.category.findFirst({
      where: {
        id: categoryId,
        userEmail,
      },
    })

    if (!category) {
      return NextResponse.json({ error: "Category not found or does not belong to user" }, { status: 404 })
    }

    // Check if it's protected
    if (category.protected) {
      return NextResponse.json(
        { error: `Category "${category.name}" cannot be deleted because it is protected` },
        { status: 400 },
      )
    }

    // Find the "Autre" category to reassign emails
    const autreCategory = await prisma.category.findFirst({
      where: {
        name: "Autre",
        userEmail,
      },
    })

    if (!autreCategory) {
      return NextResponse.json({ error: 'Default "Autre" category not found' }, { status: 500 })
    }

    // Reassign all emails from this category to "Autre"
    await prisma.email.updateMany({
      where: {
        categoryId: category.id,
        userEmail,
      },
      data: {
        categoryId: autreCategory.id,
      },
    })

    // Delete the category
    await prisma.category.delete({
      where: {
        id: categoryId,
      },
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error deleting custom category:", error)
    return NextResponse.json({ error: "Failed to delete custom category" }, { status: 500 })
  }
}

// PATCH /api/custom-categories/[id] - Update a custom category
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const userEmail = session.user.email
    const categoryId = params.id
    const updates = await req.json()

    if (!categoryId) {
      return NextResponse.json({ error: "Category ID is required" }, { status: 400 })
    }

    // Check if category exists and belongs to user
    const category = await prisma.category.findFirst({
      where: {
        id: categoryId,
        userEmail,
      },
    })

    if (!category) {
      return NextResponse.json({ error: "Category not found or does not belong to user" }, { status: 404 })
    }

    // If name is being updated, check if it conflicts with existing category
    if (updates.name && updates.name !== category.name) {
      const existingCategory = await prisma.category.findFirst({
        where: {
          name: { equals: updates.name, mode: "insensitive" },
          userEmail,
          id: { not: categoryId },
        },
      })

      if (existingCategory) {
        return NextResponse.json({ error: `Category "${updates.name}" already exists` }, { status: 400 })
      }
    }

    // Update the category
    const updatedCategory = await prisma.category.update({
      where: {
        id: categoryId,
      },
      data: {
        name: updates.name,
        color: updates.color,
        bgColor: updates.bgColor,
        borderColor: updates.borderColor,
        description: updates.description,
        icon: updates.icon,
      },
    })

    return NextResponse.json({
      category: {
        id: updatedCategory.id,
        name: updatedCategory.name,
        color: updatedCategory.color,
        bgColor: updatedCategory.bgColor,
        borderColor: updatedCategory.borderColor,
        createdAt: updatedCategory.createdAt.toISOString(),
        description: updatedCategory.description || undefined,
        icon: updatedCategory.icon || undefined,
      },
    })
  } catch (error) {
    console.error("Error updating custom category:", error)
    return NextResponse.json({ error: "Failed to update custom category" }, { status: 500 })
  }
}
