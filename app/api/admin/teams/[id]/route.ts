import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { verifyAdminToken } from "@/lib/admin-auth"

// GET /api/admin/teams/[id] - Get team details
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

    const team = await prisma.team.findUnique({
      where: { id: teamId },
      select: {
        id: true,
        name: true,
        description: true,
        color: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
        members: {
          select: {
            id: true,
            role: true,
            createdAt: true,
            agent: {
              select: {
                id: true,
                username: true,
                name: true,
                email: true,
                isActive: true,
                lastLoginAt: true
              }
            }
          },
          orderBy: { createdAt: "desc" }
        },
        emailAccess: {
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
                isActive: true
              }
            }
          },
          orderBy: { createdAt: "desc" }
        }
      }
    })

    if (!team) {
      return NextResponse.json(
        { error: "Team not found" },
        { status: 404 }
      )
    }

    return NextResponse.json({ team })

  } catch (error) {
    console.error("Error fetching team:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}

// PUT /api/admin/teams/[id] - Update team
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
    const { name, description, color, isActive } = await req.json()

    // Check if team exists
    const existingTeam = await prisma.team.findUnique({
      where: { id: teamId }
    })

    if (!existingTeam) {
      return NextResponse.json(
        { error: "Team not found" },
        { status: 404 }
      )
    }

    // If name is being changed, check for conflicts
    if (name && name.trim() !== existingTeam.name) {
      const nameConflict = await prisma.team.findUnique({
        where: { name: name.trim() }
      })

      if (nameConflict) {
        return NextResponse.json(
          { error: "A team with this name already exists" },
          { status: 409 }
        )
      }
    }

    const team = await prisma.team.update({
      where: { id: teamId },
      data: {
        ...(name && { name: name.trim() }),
        ...(description !== undefined && { description: description?.trim() || null }),
        ...(color !== undefined && { color: color?.trim() || null }),
        ...(isActive !== undefined && { isActive })
      },
      select: {
        id: true,
        name: true,
        description: true,
        color: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
        _count: {
          select: {
            members: true,
            emailAccess: true
          }
        }
      }
    })

    console.log(`✅ Updated team: ${team.name}`)

    return NextResponse.json({ team })

  } catch (error) {
    console.error("Error updating team:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}

// DELETE /api/admin/teams/[id] - Delete team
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

    // Check if team exists
    const existingTeam = await prisma.team.findUnique({
      where: { id: teamId },
      select: {
        id: true,
        name: true,
        _count: {
          select: {
            members: true,
            emailAccess: true
          }
        }
      }
    })

    if (!existingTeam) {
      return NextResponse.json(
        { error: "Team not found" },
        { status: 404 }
      )
    }

    // Delete the team (cascade will handle members and email access)
    await prisma.team.delete({
      where: { id: teamId }
    })

    console.log(`✅ Deleted team: ${existingTeam.name}`)

    return NextResponse.json({ 
      message: "Team deleted successfully",
      deletedTeam: {
        id: existingTeam.id,
        name: existingTeam.name
      }
    })

  } catch (error) {
    console.error("Error deleting team:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}
