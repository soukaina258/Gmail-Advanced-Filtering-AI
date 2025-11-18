import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { verifyAdminToken } from "@/lib/admin-auth"

// GET /api/admin/statistics/email-addresses - Get statistics per email address
export async function GET(req: NextRequest) {
  try {
    const adminAuth = await verifyAdminToken(req)
    if (!adminAuth.success) {
      return NextResponse.json({ error: adminAuth.error }, { status: 401 })
    }

    const { searchParams } = new URL(req.url)
    const startDate = searchParams.get('startDate')
    const endDate = searchParams.get('endDate')
    const includeInactive = searchParams.get('includeInactive') === 'true'

    // Build date filter
    const dateFilter: any = {}
    if (startDate || endDate) {
      if (startDate) {
        dateFilter.gte = new Date(startDate)
      }
      if (endDate) {
        dateFilter.lte = new Date(endDate)
      }
    }

    // Get all email addresses with their statistics
    const emailAddresses = await prisma.emailAddress.findMany({
      where: {
        ...(includeInactive ? {} : { isActive: true })
      },
      select: {
        id: true,
        email: true,
        name: true,
        description: true,
        isActive: true,
        createdAt: true,
        _count: {
          select: {
            agents: true,
          }
        }
      }
    })

    // Get statistics for each email address
    const statisticsPromises = emailAddresses.map(async (emailAddress) => {
      // Get aggregated statistics for this email address
      const stats = await prisma.agentStatistics.aggregate({
        where: {
          emailAddressId: emailAddress.id,
          ...(Object.keys(dateFilter).length > 0 && { date: dateFilter })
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
        }
      })

      // Get agent count for this email address
      const agentCount = await prisma.agentEmailAccess.count({
        where: {
          emailAddressId: emailAddress.id,
          agent: {
            isActive: true
          }
        }
      })

      // Get recent activity (last 7 days)
      const sevenDaysAgo = new Date()
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)

      const recentStats = await prisma.agentStatistics.aggregate({
        where: {
          emailAddressId: emailAddress.id,
          date: {
            gte: sevenDaysAgo
          }
        },
        _sum: {
          emailsHandled: true,
          emailsReplied: true,
        }
      })

      // Get top agents for this email address
      const topAgents = await prisma.agentStatistics.groupBy({
        by: ['agentId'],
        where: {
          emailAddressId: emailAddress.id,
          ...(Object.keys(dateFilter).length > 0 && { date: dateFilter })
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
        take: 3
      })

      // Get agent details for top agents
      const topAgentIds = topAgents.map(stat => stat.agentId)
      const agentDetails = await prisma.agent.findMany({
        where: { id: { in: topAgentIds } },
        select: {
          id: true,
          username: true,
          name: true,
        }
      })

      const enrichedTopAgents = topAgents.map(stat => ({
        ...stat,
        agent: agentDetails.find(agent => agent.id === stat.agentId)
      }))

      // Calculate email count according to user's requirements:
      // Total emails should be the emails in the inbox, the handled, and the en attente client, excluding the sent ones
      const inboxCount = await prisma.email.count({
        where: {
          userEmail: emailAddress.email,
          trash: false,
          NOT: {
            sender: emailAddress.email, // Exclude sent emails
          },
          AND: [
            {
              OR: [
                { status: "à traiter" },
                { status: null }, // Include emails without status (default to à traiter)
              ],
            },
          ],
        }
      })

      const handledCount = await prisma.email.count({
        where: {
          userEmail: emailAddress.email,
          trash: false,
          NOT: {
            sender: emailAddress.email, // Exclude sent emails
          },
          status: "terminé",
        }
      })

      const enAttenteClientCount = await prisma.email.count({
        where: {
          userEmail: emailAddress.email,
          trash: false,
          NOT: {
            sender: emailAddress.email, // Exclude sent emails
          },
          status: "en attente client",
        }
      })

      // Total count is sum of inbox, handled, and en attente client emails (excluding sent)
      const totalCount = inboxCount + handledCount + enAttenteClientCount

      return {
        emailAddress,
        statistics: {
          totalHandled: stats._sum.emailsHandled || 0,
          totalReplied: stats._sum.emailsReplied || 0,
          totalCategorized: stats._sum.emailsCategorized || 0,
          totalTransferred: stats._sum.emailsTransferred || 0,
          averageResponseTime: stats._avg.averageResponseTime || 0,
          recordCount: stats._count._all || 0,
        },
        recentActivity: {
          handledLast7Days: recentStats._sum.emailsHandled || 0,
          repliedLast7Days: recentStats._sum.emailsReplied || 0,
        },
        agentCount,
        topAgents: enrichedTopAgents,
        emailCount: totalCount, // Use the calculated total count
      }
    })

    const emailAddressStats = await Promise.all(statisticsPromises)

    // Sort by total handled emails (descending)
    emailAddressStats.sort((a, b) => b.statistics.totalHandled - a.statistics.totalHandled)

    // Calculate overall summary
    const overallSummary = emailAddressStats.reduce((acc, curr) => ({
      totalEmailAddresses: acc.totalEmailAddresses + 1,
      totalHandled: acc.totalHandled + curr.statistics.totalHandled,
      totalReplied: acc.totalReplied + curr.statistics.totalReplied,
      totalCategorized: acc.totalCategorized + curr.statistics.totalCategorized,
      totalTransferred: acc.totalTransferred + curr.statistics.totalTransferred,
      totalEmails: acc.totalEmails + curr.emailCount,
      totalAgents: acc.totalAgents + curr.agentCount,
    }), {
      totalEmailAddresses: 0,
      totalHandled: 0,
      totalReplied: 0,
      totalCategorized: 0,
      totalTransferred: 0,
      totalEmails: 0,
      totalAgents: 0,
    })

    // Calculate average response time across all email addresses
    const totalResponseTime = emailAddressStats.reduce((acc, curr) => 
      acc + (curr.statistics.averageResponseTime * curr.statistics.recordCount), 0)
    const totalRecords = emailAddressStats.reduce((acc, curr) => 
      acc + curr.statistics.recordCount, 0)
    const overallAverageResponseTime = totalRecords > 0 ? totalResponseTime / totalRecords : 0

    return NextResponse.json({
      emailAddressStats,
      summary: {
        ...overallSummary,
        averageResponseTime: overallAverageResponseTime,
      },
      filters: {
        startDate,
        endDate,
        includeInactive
      }
    })

  } catch (error) {
    console.error("Error fetching email address statistics:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}
