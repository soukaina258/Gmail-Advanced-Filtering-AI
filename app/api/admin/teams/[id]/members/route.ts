import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { verifyAdminToken } from "@/lib/admin-auth"

// GET /api/admin/teams/[id]/members - Get team members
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

    // Get team members
    const members = await prisma.teamMember.findMany({
      where: { teamId },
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
            lastLoginAt: true,
            _count: {
              select: {
                emailAccess: true,
                emailActions: true
              }
            }
          }
        }
      },
      orderBy: { createdAt: "desc" }
    })

    return NextResponse.json({ 
      team,
      members 
    })

  } catch (error) {
    console.error("Error fetching team members:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}

// POST /api/admin/teams/[id]/members - Add agent to team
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
    const { agentId, role = "member" } = await req.json()

    if (!agentId) {
      return NextResponse.json(
        { error: "Agent ID is required" },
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

    // Check if agent exists
    const agent = await prisma.agent.findUnique({
      where: { id: agentId }
    })

    if (!agent) {
      return NextResponse.json(
        { error: "Agent not found" },
        { status: 404 }
      )
    }

    // Check if agent is already in the team
    const existingMember = await prisma.teamMember.findUnique({
      where: {
        teamId_agentId: {
          teamId,
          agentId
        }
      }
    })

    if (existingMember) {
      return NextResponse.json(
        { error: "Agent is already a member of this team" },
        { status: 409 }
      )
    }

    // Add agent to team
    const teamMember = await prisma.teamMember.create({
      data: {
        teamId,
        agentId,
        role
      },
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
      }
    })

    console.log(`✅ Added agent ${agent.username} to team ${team.name}`)

    return NextResponse.json({ teamMember }, { status: 201 })

  } catch (error) {
    console.error("Error adding team member:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}

// GET available agents (not in this team)
export async function GET_AVAILABLE(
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

    // Get agents not in this team
    const availableAgents = await prisma.agent.findMany({
      where: {
        isActive: true,
        teamMembers: {
          none: {
            teamId
          }
        }
      },
      select: {
        id: true,
        username: true,
        name: true,
        email: true,
        isActive: true,
        lastLoginAt: true,
        _count: {
          select: {
            emailAccess: true,
            emailActions: true,
            teamMembers: true
          }
        }
      },
      orderBy: { name: "asc" }
    })

    return NextResponse.json({ availableAgents })

  } catch (error) {
    console.error("Error fetching available agents:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}
