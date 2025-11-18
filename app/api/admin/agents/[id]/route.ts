import { NextRequest, NextResponse } from "next/server"
import { hash } from "bcryptjs"
import { prisma } from "@/lib/prisma"
import { verifyAdminToken } from "@/lib/admin-auth"

// GET /api/admin/agents/[id] - Get specific agent
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  console.log("🚀 DYNAMIC AGENT ROUTE HIT - ID:", id)
  console.log("🚀 Request URL:", req.url)

  try {
    const adminAuth = await verifyAdminToken(req)
    if (!adminAuth.success) {
      return NextResponse.json({ error: adminAuth.error }, { status: 401 })
    }

    const agent = await prisma.agent.findUnique({
      where: { id },
      select: {
        id: true,
        username: true,
        name: true,
        email: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
        updatedAt: true,
        canCreateTemplates: true,
        canAddCategories: true,
        canAddSignature: true,
        teamMembers: {
          select: {
            team: {
              select: {
                id: true,
                name: true,
                color: true
              }
            }
          },
          take: 1 // Agent should only be in one team
        },
        _count: {
          select: {
            emailActions: true,
            agentStatistics: true,
            emailAccess: true
          }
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
                description: true,
                isActive: true
              }
            }
          }
        }
      }
    })

    if (!agent) {
      return NextResponse.json({ error: "Agent not found" }, { status: 404 })
    }

    // Get comprehensive statistics
    const stats = await prisma.agentStatistics.aggregate({
      where: { agentId: agent.id },
      _sum: {
        emailsHandled: true,
        emailsReplied: true,
        emailsCategorized: true,
        emailsTransferred: true,
        totalWorkingTime: true
      },
      _avg: {
        averageResponseTime: true
      }
    })

    // Get email actions count for this week
    const weekStart = new Date()
    weekStart.setDate(weekStart.getDate() - 7)

    const weeklyActions = await prisma.emailAction.count({
      where: {
        agentId: agent.id,
        createdAt: { gte: weekStart }
      }
    })

    // Get last activity
    const lastActivity = await prisma.emailAction.findFirst({
      where: { agentId: agent.id },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true }
    })

    // Format response time
    const avgResponseTimeMinutes = stats._avg.averageResponseTime || 0
    const avgResponseTimeFormatted = avgResponseTimeMinutes > 0
      ? `${Math.floor(avgResponseTimeMinutes / 60)}h ${Math.floor(avgResponseTimeMinutes % 60)}m`
      : 'N/A'

    const agentWithStats = {
      ...agent,
      team: agent.teamMembers[0]?.team || null,
      statistics: {
        totalEmailsHandled: stats._sum.emailsHandled || 0,
        totalEmailsReplied: stats._sum.emailsReplied || 0,
        avgResponseTime: avgResponseTimeFormatted,
        weeklyActions,
        lastActivity: lastActivity?.createdAt || null
      }
    }

    // Remove teamMembers from response as we've flattened it to team
    const { teamMembers, ...responseAgent } = agentWithStats

    return NextResponse.json({
      success: true,
      agent: responseAgent
    })

  } catch (error) {
    console.error("Get agent error:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}

// PUT /api/admin/agents/[id] - Update agent
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const adminAuth = await verifyAdminToken(req)
    if (!adminAuth.success) {
      return NextResponse.json({ error: adminAuth.error }, { status: 401 })
    }

    const {
      username,
      name,
      email,
      password,
      isActive,
      mustChangePassword,
      teamId,
      canCreateTemplates,
      canAddCategories,
      canAddSignature
    } = await req.json()

    if (!name) {
      return NextResponse.json(
        { error: "Name is required" },
        { status: 400 }
      )
    }

    // Check if agent exists
    const existingAgent = await prisma.agent.findUnique({
      where: { id }
    })

    if (!existingAgent) {
      return NextResponse.json({ error: "Agent not found" }, { status: 404 })
    }

    // Prepare update data (username cannot be changed)
    const updateData: any = {
      name,
      email: email || null,
      isActive: isActive !== undefined ? isActive : existingAgent.isActive
    }

    // Handle permission updates
    if (canCreateTemplates !== undefined) {
      updateData.canCreateTemplates = canCreateTemplates
    }
    if (canAddCategories !== undefined) {
      updateData.canAddCategories = canAddCategories
    }
    if (canAddSignature !== undefined) {
      updateData.canAddSignature = canAddSignature
    }

    // Handle mustChangePassword flag
    if (mustChangePassword !== undefined) {
      updateData.mustChangePassword = mustChangePassword
    }

    // Hash new password if provided and force password change
    if (password && password.trim() !== "") {
      updateData.password = await hash(password, 12)
      updateData.mustChangePassword = true // Force password change when admin sets new password
    }

    // Update agent
    const updatedAgent = await prisma.agent.update({
      where: { id },
      data: updateData,
      select: {
        id: true,
        username: true,
        name: true,
        email: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
        updatedAt: true
      }
    })

    // Handle team membership update
    if (teamId !== undefined) {
      // Remove from current team
      await prisma.teamMember.deleteMany({
        where: { agentId: id }
      })

      // Add to new team if specified
      if (teamId && teamId.trim() !== "") {
        await prisma.teamMember.create({
          data: {
            teamId,
            agentId: id,
            role: "member"
          }
        })
        console.log(`Agent ${updatedAgent.name} added to team: ${teamId}`)
      }
    }

    console.log("Agent updated:", updatedAgent.username)

    return NextResponse.json({
      success: true,
      agent: updatedAgent,
      message: "Agent updated successfully"
    })

  } catch (error) {
    console.error("Update agent error:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}

// DELETE /api/admin/agents/[id] - Delete agent
export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const adminAuth = await verifyAdminToken(req)
    if (!adminAuth.success) {
      return NextResponse.json({ error: adminAuth.error }, { status: 401 })
    }

    // Check if agent exists
    const existingAgent = await prisma.agent.findUnique({
      where: { id: params.id }
    })

    if (!existingAgent) {
      return NextResponse.json({ error: "Agent not found" }, { status: 404 })
    }

    // Delete related records first (due to foreign key constraints)
    await prisma.agentStatistics.deleteMany({
      where: { agentId: params.id }
    })

    await prisma.emailAction.deleteMany({
      where: { agentId: params.id }
    })

    // Delete the agent
    await prisma.agent.delete({
      where: { id: params.id }
    })

    console.log("Agent deleted:", existingAgent.username)

    return NextResponse.json({
      success: true,
      message: "Agent deleted successfully"
    })

  } catch (error) {
    console.error("Delete agent error:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}
