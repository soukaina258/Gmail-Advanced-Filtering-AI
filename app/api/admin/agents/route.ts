import { NextRequest, NextResponse } from "next/server"
import { hash } from "bcryptjs"
import { prisma } from "@/lib/prisma"
import { verifyAdminToken } from "@/lib/admin-auth"
import { sendWelcomeEmail } from "@/lib/email-service"

// GET /api/admin/agents - Get all agents
export async function GET(req: NextRequest) {
  try {
    const adminAuth = await verifyAdminToken(req)
    if (!adminAuth.success) {
      return NextResponse.json({ error: adminAuth.error }, { status: 401 })
    }

    const agents = await prisma.agent.findMany({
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
            emailAddress: {
              select: {
                id: true,
                email: true,
                name: true,
                isActive: true
              }
            }
          }
        }
      },
      orderBy: { createdAt: "desc" }
    })

    // Get additional statistics for each agent
    const agentsWithStats = await Promise.all(
      agents.map(async (agent) => {
        // Get recent statistics
        const recentStats = await prisma.agentStatistics.findFirst({
          where: { agentId: agent.id },
          orderBy: { date: "desc" }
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

        const { teamMembers, ...agentData } = agent

        return {
          ...agentData,
          teamId: teamMembers[0]?.team?.id || null,
          teamName: teamMembers[0]?.team?.name || null,
          teamColor: teamMembers[0]?.team?.color || null,
          emailsHandled: recentStats?.emailsHandled || 0,
          avgResponseTime: recentStats?.averageResponseTime
            ? `${Math.floor(recentStats.averageResponseTime / 60)}h ${Math.floor(recentStats.averageResponseTime % 60)}m`
            : "N/A",
          weeklyActions
        }
      })
    )

    return NextResponse.json({ agents: agentsWithStats })

  } catch (error) {
    console.error("Get agents error:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}

// POST /api/admin/agents - Create new agent
export async function POST(req: NextRequest) {
  try {
    const adminAuth = await verifyAdminToken(req)
    if (!adminAuth.success) {
      return NextResponse.json({ error: adminAuth.error }, { status: 401 })
    }

    const {
      username,
      name,
      email,
      password,
      team,
      canCreateTemplates = false,
      canAddCategories = false,
      canAddSignature = false
    } = await req.json()

    if (!username || !name || !password) {
      return NextResponse.json(
        { error: "Username, name, and password are required" },
        { status: 400 }
      )
    }

    // Check if username already exists
    const existingAgent = await prisma.agent.findUnique({
      where: { username }
    })

    if (existingAgent) {
      return NextResponse.json(
        { error: "Username already exists" },
        { status: 400 }
      )
    }

    // Hash password
    const hashedPassword = await hash(password, 12)

    // Create agent
    const agent = await prisma.agent.create({
      data: {
        username,
        name,
        email: email || null,
        password: hashedPassword,
        isActive: true,
        canCreateTemplates,
        canAddCategories,
        canAddSignature
      },
      select: {
        id: true,
        username: true,
        name: true,
        email: true,
        isActive: true,
        createdAt: true,
        canCreateTemplates: true,
        canAddCategories: true,
        canAddSignature: true
      }
    })

    // Add agent to team (team is now required)
    if (team && team.trim() !== "") {
      try {
        // Check if team exists
        const teamExists = await prisma.team.findUnique({
          where: { id: team }
        })

        if (teamExists) {
          await prisma.teamMember.create({
            data: {
              teamId: team,
              agentId: agent.id,
              role: "member"
            }
          })
          console.log(`Agent ${agent.username} added to team ${teamExists.name}`)
        } else {
          console.warn(`Team with ID ${team} not found, skipping team assignment`)
        }
      } catch (teamError) {
        console.error("Error adding agent to team:", teamError)
        // Don't fail the entire operation if team assignment fails
      }
    }

    console.log("Agent created:", agent.username)

    // Send welcome email if agent has email address
    let emailSent = false
    let emailError = null

    if (agent.email) {
      try {
        const emailResult = await sendWelcomeEmail(
          agent.email,
          agent.name,
          agent.username,
          password // Use the original password before hashing
        )

        if (emailResult.success) {
          emailSent = true
          console.log(`✅ Welcome email sent to ${agent.email}`)
        } else {
          emailError = emailResult.error
          console.error(`❌ Failed to send welcome email: ${emailResult.error}`)
        }
      } catch (error) {
        emailError = error instanceof Error ? error.message : 'Unknown error'
        console.error("❌ Welcome email error:", error)
      }
    }

    return NextResponse.json({
      success: true,
      agent,
      message: "Agent created successfully",
      emailSent,
      emailError: emailError || undefined
    })

  } catch (error) {
    console.error("Create agent error:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}
