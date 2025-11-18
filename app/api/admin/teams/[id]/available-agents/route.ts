import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { verifyAdminToken } from "@/lib/admin-auth"

// GET /api/admin/teams/[id]/available-agents - Get agents not in this team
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

    return NextResponse.json({ 
      team,
      availableAgents 
    })

  } catch (error) {
    console.error("Error fetching available agents:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}
