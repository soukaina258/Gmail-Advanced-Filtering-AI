import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { verifyAdminToken } from "@/lib/admin-auth"

// GET /api/admin/email-hierarchy - Get all parent-child email address relationships
export async function GET(req: NextRequest) {
  try {
    const adminAuth = await verifyAdminToken(req)
    if (!adminAuth.success) {
      return NextResponse.json({ error: adminAuth.error }, { status: 401 })
    }

    const emailHierarchy = await prisma.emailAddress.findMany({
      where: {
        parentId: null, // Only get parent email addresses
        isActive: true
      },
      select: {
        id: true,
        email: true,
        name: true,
        description: true,
        isActive: true,
        createdAt: true,
        children: {
          select: {
            id: true,
            email: true,
            name: true,
            description: true,
            isActive: true,
            createdAt: true,
          }
        }
      },
      orderBy: { email: "asc" }
    })

    // Format the response to ensure all fields are properly serialized
    const formattedHierarchy = emailHierarchy.map(parent => ({
      ...parent,
      createdAt: parent.createdAt.toISOString(),
      children: parent.children ? parent.children.map(child => ({
        ...child,
        createdAt: child.createdAt.toISOString()
      })) : []
    }))

    return NextResponse.json({ emailHierarchy: formattedHierarchy })

  } catch (error) {
    console.error("Error fetching email address hierarchy:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}

// POST /api/admin/email-hierarchy - Create a parent-child relationship between email addresses
export async function POST(req: NextRequest) {
  try {
    const adminAuth = await verifyAdminToken(req)
    if (!adminAuth.success) {
      return NextResponse.json({ error: adminAuth.error }, { status: 401 })
    }

    const { parentId, childId } = await req.json()

    if (!parentId || !childId) {
      return NextResponse.json(
        { error: "Parent ID and Child ID are required" },
        { status: 400 }
      )
    }

    // Check if parent email address exists
    const parentEmailAddress = await prisma.emailAddress.findUnique({
      where: { id: parentId }
    })

    if (!parentEmailAddress) {
      return NextResponse.json(
        { error: "Parent email address not found" },
        { status: 404 }
      )
    }

    // Check if child email address exists
    const childEmailAddress = await prisma.emailAddress.findUnique({
      where: { id: childId }
    })

    if (!childEmailAddress) {
      return NextResponse.json(
        { error: "Child email address not found" },
        { status: 404 }
      )
    }

    // Update child email address to set parentId
    const updatedChildEmailAddress = await prisma.emailAddress.update({
      where: { id: childId },
      data: {
        parentId: parentId
      },
      select: {
        id: true,
        email: true,
        name: true,
        description: true,
        isActive: true,
        parentId: true,
        createdAt: true
      }
    })

    console.log(`✅ Created parent-child relationship: ${parentId} -> ${childId}`)

    return NextResponse.json({ 
      childEmailAddress: {
        ...updatedChildEmailAddress,
        createdAt: updatedChildEmailAddress.createdAt.toISOString()
      }
    }, { status: 201 })

  } catch (error) {
    console.error("Error creating email address hierarchy:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}

// PUT /api/admin/email-hierarchy - Update a parent-child relationship between email addresses
export async function PUT(req: NextRequest) {
  try {
    const adminAuth = await verifyAdminToken(req)
    if (!adminAuth.success) {
      return NextResponse.json({ error: adminAuth.error }, { status: 401 })
    }

    const { childId, newParentId } = await req.json()

    if (!childId) {
      return NextResponse.json(
        { error: "Child ID is required" },
        { status: 400 }
      )
    }

    // Check if child email address exists
    const childEmailAddress = await prisma.emailAddress.findUnique({
      where: { id: childId }
    })

    if (!childEmailAddress) {
      return NextResponse.json(
        { error: "Child email address not found" },
        { status: 404 }
      )
    }

    // Update child email address to set new parentId (or null to remove relationship)
    const updatedChildEmailAddress = await prisma.emailAddress.update({
      where: { id: childId },
      data: {
        parentId: newParentId || null
      },
      select: {
        id: true,
        email: true,
        name: true,
        description: true,
        isActive: true,
        parentId: true,
        createdAt: true
      }
    })

    console.log(`✅ Updated parent-child relationship for child: ${childId}`)

    return NextResponse.json({ 
      childEmailAddress: {
        ...updatedChildEmailAddress,
        createdAt: updatedChildEmailAddress.createdAt.toISOString()
      }
    })

  } catch (error) {
    console.error("Error updating email address hierarchy:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}

// DELETE /api/admin/email-hierarchy - Remove a parent-child relationship between email addresses
export async function DELETE(req: NextRequest) {
  try {
    const adminAuth = await verifyAdminToken(req)
    if (!adminAuth.success) {
      return NextResponse.json({ error: adminAuth.error }, { status: 401 })
    }

    const { searchParams } = new URL(req.url)
    const childId = searchParams.get('childId')

    if (!childId) {
      return NextResponse.json(
        { error: "Child ID is required" },
        { status: 400 }
      )
    }

    // Check if child email address exists
    const childEmailAddress = await prisma.emailAddress.findUnique({
      where: { id: childId }
    })

    if (!childEmailAddress) {
      return NextResponse.json(
        { error: "Child email address not found" },
        { status: 404 }
      )
    }

    // Remove parentId from child email address
    const updatedChildEmailAddress = await prisma.emailAddress.update({
      where: { id: childId },
      data: {
        parentId: null
      },
      select: {
        id: true,
        email: true,
        name: true,
        description: true,
        isActive: true,
        parentId: true,
        createdAt: true
      }
    })

    console.log(`✅ Removed parent-child relationship for child: ${childId}`)

    return NextResponse.json({ 
      childEmailAddress: {
        ...updatedChildEmailAddress,
        createdAt: updatedChildEmailAddress.createdAt.toISOString()
      }
    })

  } catch (error) {
    console.error("Error removing email address hierarchy:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}