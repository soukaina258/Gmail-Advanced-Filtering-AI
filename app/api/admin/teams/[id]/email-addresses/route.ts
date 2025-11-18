import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { verifyAdminToken } from "@/lib/admin-auth"

// GET /api/admin/teams/[id]/email-addresses - Get team email access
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
    const teamId = id

    // Check if team exists
    const team = await prisma.team.findUnique({
      where: { id: teamId },
      select: { id: true, name: true }
    })

    if (!team) {
      return NextResponse.json(
        { error: "Team not found" },
        { status: 404 }
      )
    }

    // Get team email access
    const emailAccess = await prisma.teamEmailAccess.findMany({
      where: { teamId },
      select: {
        id: true,
        canRead: true,
        canWrite: true,
        canManage: true,
        createdAt: true,
        emailAddress: {
          select: {
            id: true,
            email: true,
            name: true,
            description: true,
            isActive: true
          }
        }
      },
      orderBy: { createdAt: "desc" }
    })

    return NextResponse.json({ 
      team,
      emailAccess 
    })

  } catch (error) {
    console.error("Error fetching team email access:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}

// POST /api/admin/teams/[id]/email-addresses - Assign team to email address
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const adminAuth = await verifyAdminToken(req)
    if (!adminAuth.success) {
      return NextResponse.json({ error: adminAuth.error }, { status: 401 })
    }

    const { id } = await params
    const teamId = id
    const { emailAddressId, canRead = true, canWrite = true, canManage = false } = await req.json()

    if (!emailAddressId) {
      return NextResponse.json(
        { error: "Email address ID is required" },
        { status: 400 }
      )
    }

    // Check if team exists
    const team = await prisma.team.findUnique({
      where: { id: teamId }
    })

    if (!team) {
      return NextResponse.json(
        { error: "Team not found" },
        { status: 404 }
      )
    }

    // Check if email address exists
    const emailAddress = await prisma.emailAddress.findUnique({
      where: { id: emailAddressId }
    })

    if (!emailAddress) {
      return NextResponse.json(
        { error: "Email address not found" },
        { status: 404 }
      )
    }

    // Check if team already has access to this email address
    const existingAccess = await prisma.teamEmailAccess.findUnique({
      where: {
        teamId_emailAddressId: {
          teamId,
          emailAddressId
        }
      }
    })

    if (existingAccess) {
      return NextResponse.json(
        { error: "Team already has access to this email address" },
        { status: 409 }
      )
    }

    // Create the assignment
    const teamEmailAccess = await prisma.teamEmailAccess.create({
      data: {
        teamId,
        emailAddressId,
        canRead,
        canWrite,
        canManage
      },
      select: {
        id: true,
        canRead: true,
        canWrite: true,
        canManage: true,
        createdAt: true,
        emailAddress: {
          select: {
            id: true,
            email: true,
            name: true,
            description: true,
            isActive: true
          }
        }
      }
    })

    console.log(`✅ Assigned team ${team.name} to email address ${emailAddress.email}`)

    return NextResponse.json({ teamEmailAccess }, { status: 201 })

  } catch (error) {
    console.error("Error assigning team to email address:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}

// PUT /api/admin/teams/[id]/email-addresses - Update team email permissions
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
    const teamId = id
    const { emailAddressId, canRead, canWrite, canManage } = await req.json()

    if (!emailAddressId) {
      return NextResponse.json(
        { error: "Email address ID is required" },
        { status: 400 }
      )
    }

    // Check if assignment exists
    const existingAccess = await prisma.teamEmailAccess.findUnique({
      where: {
        teamId_emailAddressId: {
          teamId,
          emailAddressId
        }
      }
    })

    if (!existingAccess) {
      return NextResponse.json(
        { error: "Team email access not found" },
        { status: 404 }
      )
    }

    // Update permissions
    const updatedAccess = await prisma.teamEmailAccess.update({
      where: {
        teamId_emailAddressId: {
          teamId,
          emailAddressId
        }
      },
      data: {
        ...(canRead !== undefined && { canRead }),
        ...(canWrite !== undefined && { canWrite }),
        ...(canManage !== undefined && { canManage })
      },
      select: {
        id: true,
        canRead: true,
        canWrite: true,
        canManage: true,
        createdAt: true,
        updatedAt: true,
        emailAddress: {
          select: {
            id: true,
            email: true,
            name: true,
            description: true,
            isActive: true
          }
        }
      }
    })

    console.log(`✅ Updated team email permissions for ${updatedAccess.emailAddress.email}`)

    return NextResponse.json({ teamEmailAccess: updatedAccess })

  } catch (error) {
    console.error("Error updating team email permissions:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}

// DELETE /api/admin/teams/[id]/email-addresses - Remove team email access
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
    const teamId = id
    const { emailAddressId } = await req.json()

    if (!emailAddressId) {
      return NextResponse.json(
        { error: "Email address ID is required" },
        { status: 400 }
      )
    }

    // Check if assignment exists
    const existingAccess = await prisma.teamEmailAccess.findUnique({
      where: {
        teamId_emailAddressId: {
          teamId,
          emailAddressId
        }
      },
      include: {
        team: { select: { name: true } },
        emailAddress: { select: { email: true, name: true } }
      }
    })

    if (!existingAccess) {
      return NextResponse.json(
        { error: "Team email access not found" },
        { status: 404 }
      )
    }

    // Remove access
    await prisma.teamEmailAccess.delete({
      where: {
        teamId_emailAddressId: {
          teamId,
          emailAddressId
        }
      }
    })

    console.log(`✅ Removed team ${existingAccess.team.name} access from email address ${existingAccess.emailAddress.email}`)

    return NextResponse.json({
      message: "Team email access removed successfully",
      removedAccess: {
        teamName: existingAccess.team.name,
        emailAddress: existingAccess.emailAddress.name,
        email: existingAccess.emailAddress.email
      }
    })

  } catch (error) {
    console.error("Error removing team email access:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}
