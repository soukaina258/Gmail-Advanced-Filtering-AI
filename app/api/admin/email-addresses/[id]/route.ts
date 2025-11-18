import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { verifyAdminToken } from "@/lib/admin-auth"

// GET /api/admin/email-addresses/[id] - Get specific email address
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const adminAuth = await verifyAdminToken(req)
    if (!adminAuth.success) {
      return NextResponse.json({ error: adminAuth.error }, { status: 401 })
    }

    const { id } = await params
    const emailAddressId = id

    const emailAddress = await prisma.emailAddress.findUnique({
      where: { id: emailAddressId },
      select: {
        id: true,
        email: true,
        name: true,
        description: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
        _count: {
          select: {
            emails: true,
            agents: true,
            statistics: true
          }
        }
      }
    })

    if (!emailAddress) {
      return NextResponse.json({ error: "Email address not found" }, { status: 404 })
    }

    return NextResponse.json({ emailAddress })

  } catch (error) {
    console.error("Get email address error:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}

// PUT /api/admin/email-addresses/[id] - Update email address
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const adminAuth = await verifyAdminToken(req)
    if (!adminAuth.success) {
      return NextResponse.json({ error: adminAuth.error }, { status: 401 })
    }

    const { id } = await params
    const emailAddressId = id
    const { email, name, description, isActive } = await req.json()

    if (!email || !name) {
      return NextResponse.json(
        { error: "Email and name are required" },
        { status: 400 }
      )
    }

    // Check if email address exists
    const existingEmailAddress = await prisma.emailAddress.findUnique({
      where: { id: emailAddressId }
    })

    if (!existingEmailAddress) {
      return NextResponse.json({ error: "Email address not found" }, { status: 404 })
    }

    // Check if email is already taken by another email address
    const emailTaken = await prisma.emailAddress.findFirst({
      where: {
        email,
        id: { not: emailAddressId }
      }
    })

    if (emailTaken) {
      return NextResponse.json(
        { error: "Email address is already in use" },
        { status: 400 }
      )
    }

    const updatedEmailAddress = await prisma.emailAddress.update({
      where: { id: emailAddressId },
      data: {
        email,
        name,
        description,
        isActive
      },
      select: {
        id: true,
        email: true,
        name: true,
        description: true,
        isActive: true,
        createdAt: true,
        updatedAt: true
      }
    })

    console.log("Email address updated:", updatedEmailAddress.email)

    return NextResponse.json({
      success: true,
      emailAddress: updatedEmailAddress,
      message: "Email address updated successfully"
    })

  } catch (error) {
    console.error("Update email address error:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}

// DELETE /api/admin/email-addresses/[id] - Delete email address
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const adminAuth = await verifyAdminToken(req)
    if (!adminAuth.success) {
      return NextResponse.json({ error: adminAuth.error }, { status: 401 })
    }

    const { id } = await params
    const emailAddressId = id

    // Check if email address exists
    const existingEmailAddress = await prisma.emailAddress.findUnique({
      where: { id: emailAddressId }
    })

    if (!existingEmailAddress) {
      return NextResponse.json({ error: "Email address not found" }, { status: 404 })
    }

    // Delete related records first (due to foreign key constraints)
    await prisma.agentEmailAccess.deleteMany({
      where: { emailAddressId }
    })

    await prisma.agentStatistics.deleteMany({
      where: { emailAddressId }
    })

    // Note: We might want to keep emails for historical purposes
    // or move them to a different email address instead of deleting
    await prisma.email.updateMany({
      where: { userEmail: existingEmailAddress.email },
      data: { userEmail: "deleted@system.local" }
    })

    // Delete the email address
    await prisma.emailAddress.delete({
      where: { id: emailAddressId }
    })

    console.log("Email address deleted:", existingEmailAddress.email)

    return NextResponse.json({
      success: true,
      message: "Email address deleted successfully"
    })

  } catch (error) {
    console.error("Delete email address error:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}
