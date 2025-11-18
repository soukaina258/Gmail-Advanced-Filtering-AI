import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { verifyAdminToken } from "@/lib/admin-auth"

// GET /api/admin/statistics - Get statistics with various filters
export async function GET(req: NextRequest) {
  try {
    const adminAuth = await verifyAdminToken(req)
    if (!adminAuth.success) {
      return NextResponse.json({ error: adminAuth.error }, { status: 401 })
    }

    const { searchParams } = new URL(req.url)
    const agentId = searchParams.get('agentId')
    const teamId = searchParams.get('teamId')
    const emailAddressId = searchParams.get('emailAddressId')
    const startDate = searchParams.get('startDate')
    const endDate = searchParams.get('endDate')
    const groupBy = searchParams.get('groupBy') || 'team' // 'team', 'agent', 'emailAddress', 'date'

    // Build where clause
    const whereClause: any = {}

    if (agentId) {
      whereClause.agentId = agentId
    }

    if (teamId) {
      // Get team member IDs
      const teamMembers = await prisma.teamMember.findMany({
        where: { teamId },
        select: { agentId: true }
      })
      const memberIds = teamMembers.map(m => m.agentId)
      whereClause.agentId = { in: memberIds }
    }

    if (emailAddressId) {
      whereClause.emailAddressId = emailAddressId
    }
    
    if (startDate || endDate) {
      whereClause.date = {}
      if (startDate) {
        whereClause.date.gte = new Date(startDate)
      }
      if (endDate) {
        whereClause.date.lte = new Date(endDate)
      }
    }

    // Get statistics based on grouping
    let statistics: any[] = []

    if (groupBy === 'team') {
      // Group by team
      const teams = await prisma.team.findMany({
        where: { isActive: true },
        include: {
          members: {
            where: {
              agent: { isActive: true }
            },
            include: {
              agent: {
                select: {
                  id: true,
                  username: true,
                  name: true
                }
              }
            }
          }
        }
      })

      statistics = await Promise.all(
        teams.map(async (team) => {
          const memberIds = team.members.map(m => m.agent.id)

          if (memberIds.length === 0) {
            return {
              teamId: team.id,
              teamName: team.name,
              teamColor: team.color,
              _sum: {
                emailsHandled: 0,
                emailsReplied: 0,
                emailsCategorized: 0,
                emailsTransferred: 0,
              },
              _avg: {
                averageResponseTime: 0,
              },
              _count: {
                _all: 0,
              },
            }
          }

          const teamStats = await prisma.agentStatistics.aggregate({
            where: {
              ...whereClause,
              agentId: { in: memberIds }
            },
            _sum: {
              emailsHandled: true,
              emailsReplied: true,
              emailsCategorized: true,
              emailsTransferred: true,
            },
            _avg: {
              averageResponseTime: true,
            },
            _count: {
              _all: true,
            },
          })

          return {
            teamId: team.id,
            teamName: team.name,
            teamColor: team.color,
            _sum: teamStats._sum,
            _avg: teamStats._avg,
            _count: teamStats._count,
          }
        })
      )

    } else if (groupBy === 'agent') {
      // Group by agent
      statistics = await prisma.agentStatistics.groupBy({
        by: ['agentId'],
        where: whereClause,
        _sum: {
          emailsHandled: true,
          emailsReplied: true,
          emailsCategorized: true,
          emailsTransferred: true,
        },
        _avg: {
          averageResponseTime: true,
        },
        _count: {
          _all: true,
        },
      })

      // Enrich with agent information
      const agentIds = statistics.map(stat => stat.agentId)
      const agents = await prisma.agent.findMany({
        where: { id: { in: agentIds } },
        select: {
          id: true,
          username: true,
          name: true,
          email: true,
          isActive: true,
        }
      })

      statistics = statistics.map(stat => ({
        ...stat,
        agent: agents.find(agent => agent.id === stat.agentId)
      }))

    } else if (groupBy === 'emailAddress') {
      // Group by email address
      statistics = await prisma.agentStatistics.groupBy({
        by: ['emailAddressId'],
        where: {
          ...whereClause,
          emailAddressId: { not: null } // Only include per-email-address stats
        },
        _sum: {
          emailsHandled: true,
          emailsReplied: true,
          emailsCategorized: true,
          emailsTransferred: true,
        },
        _avg: {
          averageResponseTime: true,
        },
        _count: {
          _all: true,
        },
      })

      // Enrich with email address information
      const emailAddressIds = statistics.map(stat => stat.emailAddressId).filter(Boolean)
      const emailAddresses = await prisma.emailAddress.findMany({
        where: { id: { in: emailAddressIds } },
        select: {
          id: true,
          email: true,
          name: true,
          description: true,
          isActive: true,
        }
      })

      statistics = statistics.map(stat => ({
        ...stat,
        emailAddress: emailAddresses.find(ea => ea.id === stat.emailAddressId)
      }))

    } else if (groupBy === 'date') {
      // Group by date
      statistics = await prisma.agentStatistics.groupBy({
        by: ['date'],
        where: whereClause,
        _sum: {
          emailsHandled: true,
          emailsReplied: true,
          emailsCategorized: true,
          emailsTransferred: true,
        },
        _avg: {
          averageResponseTime: true,
        },
        _count: {
          _all: true,
        },
        orderBy: {
          date: 'desc'
        }
      })
    } else {
      // Raw statistics without grouping
      statistics = await prisma.agentStatistics.findMany({
        where: whereClause,
        include: {
          agent: {
            select: {
              id: true,
              username: true,
              name: true,
              email: true,
              isActive: true,
            }
          },
          emailAddress: {
            select: {
              id: true,
              email: true,
              name: true,
              description: true,
              isActive: true,
            }
          }
        },
        orderBy: [
          { date: 'desc' },
          { agentId: 'asc' }
        ]
      })
    }

    // Get summary statistics
    const summaryStats = await prisma.agentStatistics.aggregate({
      where: whereClause,
      _sum: {
        emailsHandled: true,
        emailsReplied: true,
        emailsCategorized: true,
        emailsTransferred: true,
      },
      _avg: {
        averageResponseTime: true,
      },
      _count: {
        _all: true,
      }
    })

    // Get top performing agents
    const topAgents = await prisma.agentStatistics.groupBy({
      by: ['agentId'],
      where: {
        ...whereClause,
        emailAddressId: null // Only global stats for top agents
      },
      _sum: {
        emailsHandled: true,
        emailsReplied: true,
      },
      _avg: {
        averageResponseTime: true,
      },
      orderBy: {
        _sum: {
          emailsHandled: 'desc'
        }
      },
      take: 5
    })

    // Enrich top agents with agent information
    const topAgentIds = topAgents.map(stat => stat.agentId)
    const topAgentDetails = await prisma.agent.findMany({
      where: { id: { in: topAgentIds } },
      select: {
        id: true,
        username: true,
        name: true,
        isActive: true,
      }
    })

    const enrichedTopAgents = topAgents.map(stat => ({
      ...stat,
      agent: topAgentDetails.find(agent => agent.id === stat.agentId)
    }))

    return NextResponse.json({
      statistics,
      summary: summaryStats,
      topAgents: enrichedTopAgents,
      filters: {
        agentId,
        emailAddressId,
        startDate,
        endDate,
        groupBy
      }
    })

  } catch (error) {
    console.error("Error fetching statistics:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}
