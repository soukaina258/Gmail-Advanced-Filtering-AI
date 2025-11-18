import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { verifyAdminToken } from "@/lib/admin-auth"

// GET /api/admin/email-performance - Get email performance data
export async function GET(req: NextRequest) {
  try {
    const adminAuth = await verifyAdminToken(req)
    if (!adminAuth.success) {
      return NextResponse.json({ error: adminAuth.error }, { status: 401 })
    }

    const { searchParams } = new URL(req.url)
    const agentId = searchParams.get('agentId')
    const emailAddressId = searchParams.get('emailAddressId')
    const startDate = searchParams.get('startDate')
    const endDate = searchParams.get('endDate')

    // Get the actual email address if filtering by specific email address
    let selectedEmailAddress = null
    if (emailAddressId) {
      selectedEmailAddress = await prisma.emailAddress.findUnique({
        where: { id: emailAddressId },
        select: { email: true }
      })

      if (!selectedEmailAddress) {
        return NextResponse.json({ error: "Email address not found" }, { status: 404 })
      }
    }

    // Build where clause for filtering
    const whereClause: any = {}

    if (agentId && agentId !== 'all') {
      whereClause.agentId = agentId
    }

    if (emailAddressId) {
      whereClause.emailAddressId = emailAddressId
    }

    if (startDate && endDate) {
      whereClause.date = {
        gte: new Date(startDate),
        lte: new Date(endDate)
      }
    }

    // Build agent filter based on email address access
    const agentFilter: any = {}
    if (agentId && agentId !== 'all') {
      agentFilter.id = agentId
    }

    if (emailAddressId) {
      agentFilter.agentEmailAccess = {
        some: {
          emailAddressId: emailAddressId
        }
      }
    }

    // Get agents with their performance statistics
    const agents = await prisma.agent.findMany({
      where: agentFilter,
      select: {
        id: true,
        name: true,
        username: true,
        agentStatistics: {
          where: whereClause,
          orderBy: { date: 'desc' },
          take: 1 // Get most recent stats
        },
        emailActions: {
          where: {
            ...(startDate && endDate ? {
              createdAt: {
                gte: new Date(startDate),
                lte: new Date(endDate)
              }
            } : {
              // If no date range specified, get recent actions (last 30 days)
              createdAt: {
                gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
              }
            }),
            ...(selectedEmailAddress && {
              email: {
                userEmail: selectedEmailAddress.email
              }
            })
          },
          select: {
            id: true,
            action: true,
            details: true,
            createdAt: true
          }
        }
      }
    })

    console.log(`📊 Found ${agents.length} agents`)
    console.log(`📊 Total email actions across all agents:`, agents.reduce((sum, a) => sum + a.emailActions.length, 0))

    // Process the data for the frontend
    const performanceData = agents.map(agent => {
      const recentStats = agent.agentStatistics[0]
      const emailActions = agent.emailActions

      // Calculate emails treated (similar to original logic)
      const emailsTreated = emailActions.filter(action =>
        action.action === 'REPLIED' || action.action === 'HANDLED' || action.action === 'STATUS_CHANGED'
      ).length

      // Individual action breakdowns
      const emailsHandled = emailActions.filter(action =>
        action.action === 'HANDLED' || action.action === 'STATUS_CHANGED'
      ).length

      const emailsReplied = emailActions.filter(action =>
        action.action === 'REPLIED'
      ).length

      const emailsCategorized = emailActions.filter(action =>
        action.action === 'CATEGORIZED'
      ).length

      const emailsTransferred = emailActions.filter(action =>
        action.action === 'TRANSFERRED'
      ).length

      // Calculate workload distribution (percentage of total actions)
      const totalActions = emailActions.length
      const allAgentActions = agents.reduce((sum, a) => sum + a.emailActions.length, 0)
      const workloadPercentage = allAgentActions > 0 ?
        Math.round((totalActions / allAgentActions) * 100) : 0

      // Format average response time
      const avgResponseTimeMinutes = recentStats?.averageResponseTime || 0
      const avgFirstReplyTime = avgResponseTimeMinutes > 0
        ? `${Math.floor(avgResponseTimeMinutes / 60)}h ${Math.floor(avgResponseTimeMinutes % 60)}m`
        : "N/A"

      // Calculate efficiency metrics
      const resolutionRate = totalActions > 0 ? Math.round((emailsTreated / totalActions) * 100) : 0
      const responseRate = totalActions > 0 ? Math.round((emailsReplied / totalActions) * 100) : 0

      // Calculate activity score based on recent actions (more sophisticated scoring)
      const maxExpectedActions = 20 // Expected max actions per period for 100% score
      const recentActivityScore = Math.min(100, Math.round((totalActions / maxExpectedActions) * 100))

      // Calculate productivity score (combination of treated actions)
      const productivityScore = totalActions > 0 ? Math.round((emailsTreated / totalActions) * 100) : 0

      return {
        id: agent.id,
        agentName: agent.name,
        username: agent.username,
        emailsTreated, // Keep this for backward compatibility
        emailsHandled,
        emailsReplied,
        emailsCategorized,
        emailsTransferred,
        totalActions,
        workloadPercentage,
        resolutionRate,
        responseRate,
        productivityScore,
        avgFirstReplyTime,
        activityScore: recentActivityScore
      }
    })

    // Prepare chart data
    const chartData = performanceData.map(agent => ({
      agentName: agent.agentName,
      emailsTreated: agent.emailsTreated, // Keep for backward compatibility
      emailsHandled: agent.emailsHandled,
      emailsReplied: agent.emailsReplied,
      emailsCategorized: agent.emailsCategorized,
      emailsTransferred: agent.emailsTransferred,
      totalActions: agent.totalActions,
      workloadPercentage: agent.workloadPercentage,
      resolutionRate: agent.resolutionRate,
      responseRate: agent.responseRate,
      productivityScore: agent.productivityScore,
      activityScore: agent.activityScore
    }))

    return NextResponse.json({
      performanceData,
      chartData,
      agents: agents.map(agent => ({
        id: agent.id,
        name: agent.name,
        username: agent.username
      }))
    })

  } catch (error) {
    console.error("Email performance error:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}
