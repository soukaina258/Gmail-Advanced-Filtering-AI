import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { verifyAdminToken } from "@/lib/admin-auth"

// GET /api/admin/dashboard/stats - Get dashboard statistics
export async function GET(req: NextRequest) {
  try {
    const adminAuth = await verifyAdminToken(req)
    if (!adminAuth.success) {
      return NextResponse.json({ error: adminAuth.error }, { status: 401 })
    }

    const { searchParams } = new URL(req.url)
    const emailAddressId = searchParams.get('emailAddressId')
    const agentId = searchParams.get('agentId')
    const teamId = searchParams.get('teamId')

    console.log('📊 Dashboard Stats API - Params:', { emailAddressId, agentId, teamId })

    // Get current date ranges
    const now = new Date()
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const weekStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)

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

    // Get the actual agent if filtering by specific agent
    let selectedAgent = null
    if (agentId) {
      selectedAgent = await prisma.agent.findUnique({
        where: { id: agentId },
        select: { id: true, name: true, username: true }
      })

      if (!selectedAgent) {
        return NextResponse.json({ error: "Agent not found" }, { status: 404 })
      }
    }

    // Get team members if filtering by team
    let teamMemberIds: string[] = []
    let selectedTeam = null
    if (teamId) {
      selectedTeam = await prisma.team.findUnique({
        where: { id: teamId },
        select: {
          id: true,
          name: true,
          members: {
            select: {
              agent: {
                select: { id: true }
              }
            }
          }
        }
      })

      if (selectedTeam) {
        teamMemberIds = selectedTeam.members.map(m => m.agent.id)
        console.log(`🏢 Team filter: ${selectedTeam.name} with ${teamMemberIds.length} members`)
      } else {
        return NextResponse.json({ error: "Team not found" }, { status: 404 })
      }
    }

    // Build email filter based on selected email address
    const emailFilter: any = {
      trash: false
    }

    if (selectedEmailAddress) {
      emailFilter.userEmail = selectedEmailAddress.email
    }

    // Build statistics filter for agent statistics
    const statsFilter: any = {}
    if (emailAddressId) {
      statsFilter.emailAddressId = emailAddressId
    }
    if (agentId) {
      statsFilter.agentId = agentId
    } else if (teamMemberIds.length > 0) {
      statsFilter.agentId = { in: teamMemberIds }
      console.log('🏢 Stats filter using team members:', teamMemberIds.length)
    }

    // Note: Removed totalAgents calculation as it's no longer used in KPI cards

    // Get active agents (logged in within last 30 minutes)
    const thirtyMinutesAgo = new Date(now.getTime() - 30 * 60 * 1000)
    let activeAgents: number

    if (agentId) {
      // If filtering by specific agent, check if that agent is active
      activeAgents = await prisma.agent.count({
        where: {
          id: agentId,
          isActive: true,
          lastLoginAt: {
            gte: thirtyMinutesAgo
          }
        }
      })
    } else if (emailAddressId) {
      activeAgents = await prisma.agentEmailAccess.count({
        where: {
          emailAddressId,
          agent: {
            isActive: true,
            lastLoginAt: {
              gte: thirtyMinutesAgo
            }
          }
        }
      })
    } else {
      activeAgents = await prisma.agent.count({
        where: {
          isActive: true,
          lastLoginAt: {
            gte: thirtyMinutesAgo
          }
        }
      })
    }

    // Get statistics based on filter type
    let totalEmailsInSystem: number
    let totalResolvedEmails: number
    let todayResolvedEmails: number

    if (agentId) {
      // For agent filtering, use agent statistics
      const agentStats = await prisma.agentStatistics.aggregate({
        where: {
          agentId,
          ...(emailAddressId && { emailAddressId })
        },
        _sum: {
          emailsHandled: true,
          emailsReplied: true,
          emailsCategorized: true,
          emailsTransferred: true,
        }
      })

      const todayAgentStats = await prisma.agentStatistics.aggregate({
        where: {
          agentId,
          date: { gte: todayStart },
          ...(emailAddressId && { emailAddressId })
        },
        _sum: {
          emailsHandled: true,
          emailsReplied: true,
        }
      })

      totalEmailsInSystem = agentStats._sum.emailsHandled || 0
      totalResolvedEmails = agentStats._sum.emailsHandled || 0
      todayResolvedEmails = todayAgentStats._sum.emailsHandled || 0
    } else if (teamMemberIds.length > 0) {
      // For team filtering, aggregate all team members' statistics
      const teamStats = await prisma.agentStatistics.aggregate({
        where: {
          agentId: { in: teamMemberIds },
          ...(emailAddressId && { emailAddressId })
        },
        _sum: {
          emailsHandled: true,
          emailsReplied: true,
          emailsCategorized: true,
          emailsTransferred: true,
        }
      })

      const todayTeamStats = await prisma.agentStatistics.aggregate({
        where: {
          agentId: { in: teamMemberIds },
          date: { gte: todayStart },
          ...(emailAddressId && { emailAddressId })
        },
        _sum: {
          emailsHandled: true,
          emailsReplied: true,
        }
      })

      totalEmailsInSystem = teamStats._sum.emailsHandled || 0
      totalResolvedEmails = teamStats._sum.emailsHandled || 0
      todayResolvedEmails = todayTeamStats._sum.emailsHandled || 0

      console.log(`🏢 Team stats - Total: ${totalEmailsInSystem}, Today: ${todayResolvedEmails}`)
    } else {
      // For email address or global filtering, use email counts
      // Calculate total emails according to user's requirements:
      // Total emails should be the emails in the inbox, the handled, and the en attente client, excluding the sent ones
      
      // Get inbox emails (excluding sent emails)
      const inboxEmailFilter = {
        ...emailFilter,
        NOT: {
          sender: selectedEmailAddress?.email || undefined, // Exclude sent emails if filtering by email address
        },
        AND: [
          {
            OR: [
              { status: "à traiter" },
              { status: null }, // Include emails without status (default to à traiter)
            ],
          },
        ],
      };
      
      // For global filtering, we need to exclude sent emails for all email addresses
      if (!selectedEmailAddress) {
        // Remove the NOT clause for global filtering as we don't have a specific sender to exclude
        delete inboxEmailFilter.NOT;
      }
      
      const inboxCount = await prisma.email.count({
        where: inboxEmailFilter
      });

      // Get handled emails (excluding sent emails)
      const handledEmailFilter = {
        ...emailFilter,
        NOT: {
          sender: selectedEmailAddress?.email || undefined, // Exclude sent emails if filtering by email address
        },
        status: "terminé",
      };
      
      // For global filtering, we need to exclude sent emails for all email addresses
      if (!selectedEmailAddress) {
        // Remove the NOT clause for global filtering as we don't have a specific sender to exclude
        delete handledEmailFilter.NOT;
      }
      
      const handledCount = await prisma.email.count({
        where: handledEmailFilter
      });

      // Get en attente client emails (excluding sent emails)
      const enAttenteClientEmailFilter = {
        ...emailFilter,
        NOT: {
          sender: selectedEmailAddress?.email || undefined, // Exclude sent emails if filtering by email address
        },
        status: "en attente client",
      };
      
      // For global filtering, we need to exclude sent emails for all email addresses
      if (!selectedEmailAddress) {
        // Remove the NOT clause for global filtering as we don't have a specific sender to exclude
        delete enAttenteClientEmailFilter.NOT;
      }
      
      const enAttenteClientCount = await prisma.email.count({
        where: enAttenteClientEmailFilter
      });

      // Total count is sum of inbox, handled, and en attente client emails (excluding sent)
      totalEmailsInSystem = inboxCount + handledCount + enAttenteClientCount;

      // Get emails that have been resolved (all time)
      // Resolved = emails with status 'terminé' only
      totalResolvedEmails = await prisma.email.count({
        where: {
          ...emailFilter,
          status: 'terminé'
        }
      })

      // Get emails resolved today (for additional context)
      todayResolvedEmails = await prisma.email.count({
        where: {
          ...emailFilter,
          updatedAt: { gte: todayStart },
          status: 'terminé'
        }
      })
    }

    // Get pending emails (emails that still need action)
    let pendingEmails: number
    if (agentId) {
      // For agent filtering, we can't easily get pending emails per agent
      // So we'll show 0 or calculate based on agent's assigned emails
      pendingEmails = 0 // Could be enhanced to show agent's pending emails
    } else {
      // Pending emails are emails in inbox with status "à traiter"
      // (neither handled nor en attente client)
      const pendingEmailFilter = {
        ...emailFilter,
        NOT: {
          sender: selectedEmailAddress?.email || undefined, // Exclude sent emails if filtering by email address
        },
        status: "à traiter",
      };
      
      // For global filtering, we need to exclude sent emails for all email addresses
      if (!selectedEmailAddress) {
        // Remove the NOT clause for global filtering as we don't have a specific sender to exclude
        delete pendingEmailFilter.NOT;
      }
      
      pendingEmails = await prisma.email.count({
        where: pendingEmailFilter
      })
    }

    // Debug logging
    if (emailAddressId || agentId) {
      console.log(`📊 Dashboard Stats for ${agentId ? `Agent ID: ${agentId}` : `Email Address ID: ${emailAddressId}`}`)
      if (!agentId) {
        console.log(`📧 Email Filter:`, emailFilter)
      }
      console.log(`📈 Total Emails: ${totalEmailsInSystem}`)
      console.log(`✅ Total Resolved: ${totalResolvedEmails}`)
      console.log(`📅 Today Resolved: ${todayResolvedEmails}`)
      console.log(`⏳ Pending: ${pendingEmails}`)
    }

    // Get average response time from recent statistics
    const avgResponseTimeResult = await prisma.agentStatistics.aggregate({
      _avg: {
        averageResponseTime: true
      },
      where: {
        date: { gte: weekStart },
        ...statsFilter
      }
    })

    const avgResponseTimeMinutes = avgResponseTimeResult._avg.averageResponseTime || 0
    const avgResponseTimeFormatted = `${Math.floor(avgResponseTimeMinutes / 60)}h ${Math.floor(avgResponseTimeMinutes % 60)}m`

    // Get response time trends (last 7 days)
    const responseTimeTrends = await prisma.agentStatistics.groupBy({
      by: ['date'],
      _avg: {
        averageResponseTime: true
      },
      where: {
        date: { gte: weekStart },
        ...statsFilter
      },
      orderBy: {
        date: 'asc'
      }
    })

    const responseTimeData = responseTimeTrends.map(trend => ({
      date: trend.date.toLocaleDateString('en-US', { weekday: 'short' }),
      time: Math.round(trend._avg.averageResponseTime || 0)
    }))

    // Get agent resolution rates (dynamic data based on actual performance)
    const agentPerformanceFilter: any = {
      date: { gte: weekStart }
    }

    if (emailAddressId) {
      agentPerformanceFilter.emailAddressId = emailAddressId
    }
    if (agentId) {
      agentPerformanceFilter.agentId = agentId
    }

    const agentPerformance = await prisma.agentStatistics.groupBy({
      by: ['agentId'],
      where: agentPerformanceFilter,
      _sum: {
        emailsHandled: true,
        emailsReplied: true,
      },
      _count: {
        _all: true
      },
      orderBy: {
        _sum: {
          emailsHandled: 'desc'
        }
      },
      take: 4 // Top 4 agents
    })

    // Get agent details for the performance data
    const agentIds = agentPerformance.map(perf => perf.agentId)
    const agents = await prisma.agent.findMany({
      where: { id: { in: agentIds } },
      select: { id: true, name: true }
    })

    const resolutionRateData = agentPerformance.map(perf => {
      const agent = agents.find(a => a.id === perf.agentId)
      const totalHandled = perf._sum.emailsHandled || 0
      const totalReplied = perf._sum.emailsReplied || 0
      const totalActions = totalHandled + totalReplied

      // Calculate resolution rate as percentage of handled emails
      const resolutionRate = totalActions > 0 ? Math.round((totalHandled / totalActions) * 100) : 0

      return {
        team: agent?.name || 'Unknown Agent',
        rate: Math.min(resolutionRate, 100) // Cap at 100%
      }
    })

    // Choose chart data based on filter type
    let chartData: Array<{ name: string; value: number }> = []
    let chartTitle = ""
    let chartType = ""

    if (agentId) {
      // For specific agent: show agent performance breakdown
      chartTitle = "Agent Performance Breakdown"
      chartType = "agentPerformance"

      const agentStats = await prisma.agentStatistics.aggregate({
        where: {
          agentId,
          date: { gte: weekStart }
        },
        _sum: {
          emailsHandled: true,
          emailsReplied: true,
          emailsCategorized: true,
          emailsTransferred: true,
        }
      })

      chartData = [
        { name: 'Handled', value: agentStats._sum.emailsHandled || 0 },
        { name: 'Replied', value: agentStats._sum.emailsReplied || 0 },
        { name: 'Categorized', value: agentStats._sum.emailsCategorized || 0 },
        { name: 'Transferred', value: agentStats._sum.emailsTransferred || 0 },
      ].filter(item => item.value > 0) // Only show non-zero values

      console.log(`📊 Agent Performance for Agent ID: ${agentId}`)
    } else if (emailAddressId) {
      // For specific email address: show email categories
      chartTitle = "Email Categories Distribution"
      chartType = "categories"

      const emailsWithCategories = await prisma.email.findMany({
        where: {
          ...emailFilter,
          categoryId: { not: null }
        },
        select: {
          id: true,
          category: {
            select: {
              name: true
            }
          }
        }
      })

      const emailsWithoutCategory = await prisma.email.count({
        where: {
          ...emailFilter,
          categoryId: null
        }
      })

      // Group emails by category name
      const categoryGroups = emailsWithCategories.reduce((acc, email) => {
        const categoryName = email.category?.name || 'Unknown'
        acc[categoryName] = (acc[categoryName] || 0) + 1
        return acc
      }, {} as Record<string, number>)

      chartData = Object.entries(categoryGroups).map(([name, count]) => ({
        name,
        value: count
      }))

      if (emailsWithoutCategory > 0) {
        chartData.push({
          name: 'Autre',
          value: emailsWithoutCategory
        })
      }

      console.log(`📊 Email Categories for Email Address ID: ${emailAddressId}`)
      console.log(`📧 Total emails with categories: ${emailsWithCategories.length}`)
      console.log(`📧 Emails without category: ${emailsWithoutCategory}`)
      console.log(`📊 Category distribution:`, chartData)

    } else {
      // For global statistics: show email addresses distribution
      chartTitle = "Email Volume by Address"
      chartType = "emailAddresses"

      const emailAddresses = await prisma.emailAddress.findMany({
        where: { isActive: true },
        select: {
          id: true,
          email: true,
          name: true
        }
      })

      const emailAddressData = await Promise.all(
        emailAddresses.map(async (emailAddress) => {
          // Calculate email count according to user's requirements:
          // Total emails should be the emails in the inbox, the handled, and the en attente client, excluding the sent ones
          
          // Get inbox emails (excluding sent emails)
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
          });

          // Get handled emails (excluding sent emails)
          const handledCount = await prisma.email.count({
            where: {
              userEmail: emailAddress.email,
              trash: false,
              NOT: {
                sender: emailAddress.email, // Exclude sent emails
              },
              status: "terminé",
            }
          });

          // Get en attente client emails (excluding sent emails)
          const enAttenteClientCount = await prisma.email.count({
            where: {
              userEmail: emailAddress.email,
              trash: false,
              NOT: {
                sender: emailAddress.email, // Exclude sent emails
              },
              status: "en attente client",
            }
          });

          // Total count is sum of inbox, handled, and en attente client emails (excluding sent)
          const count = inboxCount + handledCount + enAttenteClientCount;

          return {
            name: emailAddress.name,
            value: count,
            email: emailAddress.email
          }
        })
      )

      // Filter out email addresses with no emails and sort by count
      chartData = emailAddressData
        .filter(item => item.value > 0)
        .sort((a, b) => b.value - a.value)
        .slice(0, 8) // Show top 8 email addresses

      console.log(`📊 Global Email Distribution:`, chartData)
    }

    // Sort chart data by count descending
    chartData.sort((a, b) => b.value - a.value)

    // Get team statistics
    const totalTeams = await prisma.team.count({
      where: { isActive: true }
    })

    const activeTeams = await prisma.team.count({
      where: {
        isActive: true,
        members: {
          some: {
            agent: {
              isActive: true
            }
          }
        }
      }
    })

    return NextResponse.json({
      kpiData: [
        {
          title: "Total Emails",
          value: totalEmailsInSystem.toString(),
          description: agentId ? "Emails handled by this agent" : emailAddressId ? "Emails for this address (inbox, handled, en attente client)" : "All emails in system (inbox, handled, en attente client)",
        },
        {
          title: "Emails Resolved",
          value: `${totalResolvedEmails} (${Math.round((totalResolvedEmails / Math.max(totalEmailsInSystem, 1)) * 100)}%)`,
          description: agentId ? "Emails resolved by this agent" : "Completed emails",
        },
        {
          title: "Pending Emails",
          value: pendingEmails.toString(),
          description: agentId ? "Emails pending for this agent" : "Emails needing action",
        },
        {
          title: "Today's Activity",
          value: todayResolvedEmails.toString(),
          description: agentId ? "Emails resolved today by this agent" : "Emails resolved today",
        },
        {
          title: "Active Agents",
          value: activeAgents.toString(),
          description: agentId ? "Agent status (1 = online, 0 = offline)" : emailAddressId ? "Active agents with access" : "Agents currently online",
        },
        {
          title: "Active Teams",
          value: `${activeTeams}/${totalTeams}`,
          description: "Teams with active members",
        },
        {
          title: "Avg. Response Time",
          value: avgResponseTimeFormatted,
          description: agentId ? "Avg. response time for this agent" : emailAddressId ? "Avg. response for this email" : "Average first reply time",
        },
      ],
      responseTimeData,
      resolutionRateData,
      chartData: {
        data: chartData,
        title: chartTitle,
        type: chartType
      },
      filterInfo: {
        emailAddressId,
        emailAddress: selectedEmailAddress,
        agentId,
        agent: selectedAgent,
        teamId,
        team: selectedTeam,
        isFiltered: !!(emailAddressId || agentId || teamId)
      }
    })

  } catch (error) {
    console.error("Dashboard stats error:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}
