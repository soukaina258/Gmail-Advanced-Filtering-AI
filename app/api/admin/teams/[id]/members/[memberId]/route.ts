import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { verifyAdminToken } from "@/lib/admin-auth"

// PUT /api/admin/teams/[id]/members/[memberId] - Update team member role
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; memberId: string }> }
) {
  try {
    const adminAuth = await verifyAdminToken(req)
    if (!adminAuth.success) {
      return NextResponse.json({ error: adminAuth.error }, { status: 401 })
    }

    const { id, memberId } = await params
    const teamId = id
    const { role } = await req.json()

    if (!role) {
      return NextResponse.json(
        { error: "Role is required" },
        { status: 400 }
      )
    }

    // Validate role
    const validRoles = ["member", "lead", "admin"]
    if (!validRoles.includes(role)) {
      return NextResponse.json(
        { error: "Invalid role. Must be one of: member, lead, admin" },
        { status: 400 }
      )
    }

    // Check if team member exists
    const existingMember = await prisma.teamMember.findUnique({
      where: { id: memberId },
      include: {
        team: { select: { id: true, name: true } },
        agent: { select: { id: true, username: true, name: true } }
      }
    })

    if (!existingMember || existingMember.teamId !== teamId) {
      return NextResponse.json(
        { error: "Team member not found" },
        { status: 404 }
      )
    }

    // Update team member role
    const updatedMember = await prisma.teamMember.update({
      where: { id: memberId },
      data: { role },
      select: {
        id: true,
        role: true,
        createdAt: true,
        updatedAt: true,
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
      }
    })

    console.log(`✅ Updated role for ${existingMember.agent.username} in team ${existingMember.team.name} to ${role}`)

    return NextResponse.json({ teamMember: updatedMember })

  } catch (error) {
    console.error("Error updating team member:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}

// DELETE /api/admin/teams/[id]/members/[memberId] - Remove agent from team
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; memberId: string }> }
) {
  try {
    const adminAuth = await verifyAdminToken(req)
    if (!adminAuth.success) {
      return NextResponse.json({ error: adminAuth.error }, { status: 401 })
    }

    const { id, memberId } = await params
    const teamId = id

    // Check if team member exists
    const existingMember = await prisma.teamMember.findUnique({
      where: { id: memberId },
      include: {
        team: { select: { id: true, name: true } },
        agent: { select: { id: true, username: true, name: true } }
      }
    })

    if (!existingMember || existingMember.teamId !== teamId) {
      return NextResponse.json(
        { error: "Team member not found" },
        { status: 404 }
      )
    }

    // Remove team member
    await prisma.teamMember.delete({
      where: { id: memberId }
    })

    console.log(`✅ Removed ${existingMember.agent.username} from team ${existingMember.team.name}`)

    return NextResponse.json({ 
      message: "Team member removed successfully",
      removedMember: {
        id: existingMember.id,
        agentName: existingMember.agent.name,
        agentUsername: existingMember.agent.username,
        teamName: existingMember.team.name
      }
    })

  } catch (error) {
    console.error("Error removing team member:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}
