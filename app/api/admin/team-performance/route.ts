import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { verifyAdminToken } from "@/lib/admin-auth"

// GET /api/admin/team-performance - Get team and agent performance data
export async function GET(req: NextRequest) {
  try {
    const adminAuth = await verifyAdminToken(req)
    if (!adminAuth.success) {
      return NextResponse.json({ error: adminAuth.error }, { status: 401 })
    }

    const { searchParams } = new URL(req.url)
    const teamId = searchParams.get('teamId')
    const agentId = searchParams.get('agentId')
    const emailAddressId = searchParams.get('emailAddressId')
    const startDate = searchParams.get('startDate')
    const endDate = searchParams.get('endDate')

    // Build date filter
    const dateFilter: any = {}
    if (startDate) {
      dateFilter.gte = new Date(startDate)
    }
    if (endDate) {
      dateFilter.lte = new Date(endDate)
    }

    // Get teams with their members
    console.log('🔍 Team Performance API - Params:', { teamId, agentId, emailAddressId })

    const teams = await prisma.team.findMany({
      where: {
        isActive: true,
        ...(teamId && teamId !== "all" ? { id: teamId } : {})
      },
      select: {
        id: true,
        name: true,
        description: true,
        color: true,
        members: {
          where: {
            agent: {
              isActive: true
            }
          },
          select: {
            id: true,
            role: true,
            agent: {
              select: {
                id: true,
                username: true,
                name: true,
                email: true,
                isActive: true
              }
            }
          }
        }
      },
      orderBy: { name: "asc" }
    })

    console.log(`📊 Found ${teams.length} teams`)
    if (teamId && teamId !== "all") {
      console.log(`🎯 Looking for specific team: ${teamId}`)
    }

    // Build performance data query
    let performanceData: any[] = []

    if (agentId && agentId !== "all") {
      // Get specific agent performance
      const agentStats = await prisma.agentStatistics.findMany({
        where: {
          agentId,
          ...(emailAddressId ? { emailAddressId } : {}),
          ...(Object.keys(dateFilter).length > 0 ? { date: dateFilter } : {})
        },
        include: {
          agent: {
            select: {
              id: true,
              name: true,
              username: true
            }
          },
          emailAddress: {
            select: {
              id: true,
              name: true,
              email: true
            }
          }
        }
      })

      // Aggregate agent stats
      const agentPerformance = agentStats.reduce((acc, stat) => {
        const key = stat.agentId
        if (!acc[key]) {
          acc[key] = {
            id: stat.agent.id,
            agentName: stat.agent.name,
            username: stat.agent.username,
            emailsHandled: 0,
            emailsReplied: 0,
            emailsCategorized: 0,
            emailsTransferred: 0,
            totalWorkingTime: 0,
            responseTimeSum: 0,
            responseTimeCount: 0
          }
        }
        
        acc[key].emailsHandled += stat.emailsHandled
        acc[key].emailsReplied += stat.emailsReplied
        acc[key].emailsCategorized += stat.emailsCategorized
        acc[key].emailsTransferred += stat.emailsTransferred
        acc[key].totalWorkingTime += stat.totalWorkingTime || 0
        
        if (stat.averageResponseTime) {
          acc[key].responseTimeSum += stat.averageResponseTime
          acc[key].responseTimeCount += 1
        }
        
        return acc
      }, {} as any)

      performanceData = Object.values(agentPerformance).map((agent: any) => ({
        ...agent,
        avgFirstReplyTime: agent.responseTimeCount > 0 
          ? `${Math.round(agent.responseTimeSum / agent.responseTimeCount)}m`
          : 'N/A',
        resolutionRate: agent.emailsHandled > 0 
          ? Math.round((agent.emailsReplied / agent.emailsHandled) * 100)
          : 0,
        productivityScore: Math.min(100, Math.round((agent.emailsHandled / 50) * 100)),
        activityScore: Math.min(100, Math.round((agent.totalWorkingTime / 480) * 100))
      }))

    } else if (teamId && teamId !== "all") {
      // Get specific team performance (aggregate all team members)
      const team = teams.find(t => t.id === teamId)
      if (team) {
        const teamMemberIds = team.members.map(m => m.agent.id)
        console.log(`📊 Getting performance for team: ${team.name} with ${teamMemberIds.length} members`)
        
        const teamStats = await prisma.agentStatistics.findMany({
          where: {
            agentId: { in: teamMemberIds },
            ...(emailAddressId ? { emailAddressId } : {}),
            ...(Object.keys(dateFilter).length > 0 ? { date: dateFilter } : {})
          },
          include: {
            agent: {
              select: {
                id: true,
                name: true,
                username: true
              }
            }
          }
        })

        // Aggregate team stats into a single team performance entry
        const aggregated = teamStats.reduce((acc, stat) => {
          acc.emailsHandled += stat.emailsHandled
          acc.emailsReplied += stat.emailsReplied
          acc.emailsCategorized += stat.emailsCategorized
          acc.emailsTransferred += stat.emailsTransferred
          acc.totalWorkingTime += stat.totalWorkingTime || 0

          if (stat.averageResponseTime) {
            acc.responseTimeSum += stat.averageResponseTime
            acc.responseTimeCount += 1
          }

          return acc
        }, {
          emailsHandled: 0,
          emailsReplied: 0,
          emailsCategorized: 0,
          emailsTransferred: 0,
          totalWorkingTime: 0,
          responseTimeSum: 0,
          responseTimeCount: 0
        })

        performanceData = [{
          id: team.id,
          agentName: team.name,
          teamName: team.name,
          teamColor: team.color,
          emailsHandled: aggregated.emailsHandled,
          emailsReplied: aggregated.emailsReplied,
          emailsCategorized: aggregated.emailsCategorized,
          emailsTransferred: aggregated.emailsTransferred,
          avgFirstReplyTime: aggregated.responseTimeCount > 0
            ? `${Math.round(aggregated.responseTimeSum / aggregated.responseTimeCount)}m`
            : 'N/A',
          resolutionRate: aggregated.emailsHandled > 0
            ? Math.round((aggregated.emailsReplied / aggregated.emailsHandled) * 100)
            : 0,
          productivityScore: Math.min(100, Math.round((aggregated.emailsHandled / 50) * 100)),
          activityScore: Math.min(100, Math.round((aggregated.totalWorkingTime / 480) * 100))
        }]

        console.log(`📈 Team ${team.name} aggregated stats:`, {
          emailsHandled: aggregated.emailsHandled,
          emailsReplied: aggregated.emailsReplied,
          members: teamMemberIds.length,
          statsFound: teamStats.length
        })
      } else {
        console.log(`❌ Team not found with ID: ${teamId}`)
        performanceData = []
      }

    } else {
      // Get all teams performance (aggregate by team)
      const allTeamStats = await Promise.all(
        teams.map(async (team) => {
          const teamMemberIds = team.members.map(m => m.agent.id)
          
          if (teamMemberIds.length === 0) {
            return {
              id: team.id,
              agentName: team.name,
              teamName: team.name,
              teamColor: team.color,
              emailsHandled: 0,
              emailsReplied: 0,
              emailsCategorized: 0,
              emailsTransferred: 0,
              avgFirstReplyTime: 'N/A',
              resolutionRate: 0,
              productivityScore: 0,
              activityScore: 0
            }
          }

          const teamStats = await prisma.agentStatistics.findMany({
            where: {
              agentId: { in: teamMemberIds },
              ...(emailAddressId ? { emailAddressId } : {}),
              ...(Object.keys(dateFilter).length > 0 ? { date: dateFilter } : {})
            }
          })

          const aggregated = teamStats.reduce((acc, stat) => {
            acc.emailsHandled += stat.emailsHandled
            acc.emailsReplied += stat.emailsReplied
            acc.emailsCategorized += stat.emailsCategorized
            acc.emailsTransferred += stat.emailsTransferred
            acc.totalWorkingTime += stat.totalWorkingTime || 0
            
            if (stat.averageResponseTime) {
              acc.responseTimeSum += stat.averageResponseTime
              acc.responseTimeCount += 1
            }
            
            return acc
          }, {
            emailsHandled: 0,
            emailsReplied: 0,
            emailsCategorized: 0,
            emailsTransferred: 0,
            totalWorkingTime: 0,
            responseTimeSum: 0,
            responseTimeCount: 0
          })

          return {
            id: team.id,
            agentName: team.name,
            teamName: team.name,
            teamColor: team.color,
            emailsHandled: aggregated.emailsHandled,
            emailsReplied: aggregated.emailsReplied,
            emailsCategorized: aggregated.emailsCategorized,
            emailsTransferred: aggregated.emailsTransferred,
            avgFirstReplyTime: aggregated.responseTimeCount > 0 
              ? `${Math.round(aggregated.responseTimeSum / aggregated.responseTimeCount)}m`
              : 'N/A',
            resolutionRate: aggregated.emailsHandled > 0 
              ? Math.round((aggregated.emailsReplied / aggregated.emailsHandled) * 100)
              : 0,
            productivityScore: Math.min(100, Math.round((aggregated.emailsHandled / 50) * 100)),
            activityScore: Math.min(100, Math.round((aggregated.totalWorkingTime / 480) * 100))
          }
        })
      )

      performanceData = allTeamStats
    }

    return NextResponse.json({
      performanceData,
      teams
    })

  } catch (error) {
    console.error("Error fetching team performance data:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}
