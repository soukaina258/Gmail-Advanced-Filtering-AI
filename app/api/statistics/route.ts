import { NextRequest, NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { verifyAgentToken } from "@/lib/agent-auth"
import { differenceInHours, differenceInDays } from "date-fns"

// GET /api/statistics - Get agent-specific email statistics
export async function GET(req: NextRequest) {
  try {
    // Check for agent authentication first
    const agentAuth = await verifyAgentToken(req)
    if (!agentAuth.success) {
      return NextResponse.json({ error: "Agent authentication required" }, { status: 401 })
    }

    const agent = agentAuth.agent!
    const agentId = agent.id

    console.log(`📊 Fetching agent-specific statistics for agent: ${agent.username} (${agent.name})`)

    // Get email addresses that this agent has access to
    const agentEmailAccess = await prisma.agentEmailAccess.findMany({
      where: {
        agentId,
        canRead: true,
        emailAddress: {
          isActive: true
        }
      },
      select: {
        emailAddress: {
          select: {
            email: true
          }
        }
      }
    })

    const accessibleEmails = agentEmailAccess.map(access => access.emailAddress.email)

    if (accessibleEmails.length === 0) {
      return NextResponse.json({
        summary: { totalEmails: 0, unreadEmails: 0, avgResponseTime: 0, urgentEmails: 0 },
        responseTimeData: [],
        topCategoriesData: [],
        statusData: [],
        categoryColors: {}
      })
    }

    // Fetch emails that this agent has worked on or has access to
    const emails = await prisma.email.findMany({
      where: {
        userEmail: { in: accessibleEmails },
        trash: false, // Exclude trash emails from statistics
        OR: [
          // Emails the agent has taken action on
          {
            actions: {
              some: {
                agentId
              }
            }
          },
          // Or emails in their accessible email addresses (for broader context)
          {
            userEmail: { in: accessibleEmails }
          }
        ]
      },
      select: {
        id: true,
        date: true,
        status: true,
        priority: true,
        read: true,
        handledAt: true,
        categoryId: true,
        userEmail: true,
        category: {
          select: {
            name: true,
            color: true,
            bgColor: true,
            borderColor: true,
          },
        },
        actions: {
          where: {
            agentId
          },
          select: {
            action: true,
            createdAt: true
          }
        }
      },
      orderBy: {
        date: 'desc',
      },
    })

    // Get categories for the accessible email addresses
    const categories = await prisma.category.findMany({
      where: {
        userEmail: { in: accessibleEmails }
      },
      select: {
        id: true,
        name: true,
        color: true,
        bgColor: true,
        borderColor: true,
      },
    })

    const now = new Date()

    // Get agent statistics from the AgentStatistics table
    const agentStats = await prisma.agentStatistics.findMany({
      where: {
        agentId,
        date: {
          gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) // Last 30 days
        }
      },
      orderBy: {
        date: 'desc'
      }
    })

    // Calculate totals from agent statistics
    const totalHandled = agentStats.reduce((sum, stat) => sum + stat.emailsHandled, 0)
    const totalReplied = agentStats.reduce((sum, stat) => sum + stat.emailsReplied, 0)
    const totalCategorized = agentStats.reduce((sum, stat) => sum + stat.emailsCategorized, 0)
    const totalTransferred = agentStats.reduce((sum, stat) => sum + stat.emailsTransferred, 0)

    // Calculate average response time from agent statistics
    const statsWithResponseTime = agentStats.filter(stat => stat.averageResponseTime !== null)
    const avgResponseTimeFromStats = statsWithResponseTime.length > 0
      ? statsWithResponseTime.reduce((sum, stat) => sum + (stat.averageResponseTime || 0), 0) / statsWithResponseTime.length
      : 0

    // Filter emails to only those the agent has actually worked on for more accurate statistics
    const agentWorkedEmails = emails.filter(email => email.actions.length > 0)

    // Calculate response time data based on agent's work
    const responseTimeData = [
      { name: "< 6h", count: 0, color: "#4ade80" },
      { name: "6-12h", count: 0, color: "#a3e635" },
      { name: "12-24h", count: 0, color: "#facc15" },
      { name: "1-2d", count: 0, color: "#fb923c" },
      { name: "> 2d", count: 0, color: "#f87171" },
    ]

    // Calculate status distribution for agent's work
    const statusCounts = {
      "à traiter": 0,
      "en attente client": 0,
      "terminé": 0,
    }

    // Calculate category distribution for agent's work
    const categoryCounts: Record<string, { count: number; color: string; bgColor: string }> = {}

    // Summary statistics
    let totalEmails = agentWorkedEmails.length
    let unreadEmails = 0
    let urgentEmails = 0
    let totalResponseTime = 0
    let respondedEmails = 0

    // Process emails that the agent has worked on
    agentWorkedEmails.forEach((email) => {
      // Count unread emails (from agent's perspective)
      if (!email.read) {
        unreadEmails++
      }

      // Count urgent emails the agent has worked on
      if (email.priority?.toLowerCase() === "urgent") {
        urgentEmails++
      }

      // Calculate response time groups based on when agent first acted
      const emailDate = new Date(email.date)
      const firstAction = email.actions.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())[0]

      if (firstAction) {
        const actionDate = new Date(firstAction.createdAt)
        const hoursDiff = differenceInHours(actionDate, emailDate)
        const daysDiff = differenceInDays(actionDate, emailDate)

        if (hoursDiff < 6) {
          responseTimeData[0].count++
        } else if (hoursDiff < 12) {
          responseTimeData[1].count++
        } else if (hoursDiff < 24) {
          responseTimeData[2].count++
        } else if (daysDiff < 2) {
          responseTimeData[3].count++
        } else {
          responseTimeData[4].count++
        }
      }

      // Count status distribution for emails agent worked on
      const status = (email.status as keyof typeof statusCounts) || "à traiter"
      if (status in statusCounts) {
        statusCounts[status]++
      }

      // Calculate average response time for emails the agent completed
      if (email.status === "terminé" && email.handledAt && firstAction) {
        const respondedDate = new Date(email.handledAt)
        const responseHours = differenceInHours(respondedDate, emailDate)
        totalResponseTime += responseHours
        respondedEmails++
      }

      // Count category distribution for emails agent worked on
      const categoryName = email.category?.name || "Autre"
      if (!categoryCounts[categoryName]) {
        // Convert Tailwind classes to hex colors
        const convertTailwindToHex = (tailwindClass: string): string => {
          // Common Tailwind color mappings
          const colorMap: Record<string, string> = {
            'text-red-500': '#ef4444',
            'text-blue-500': '#3b82f6',
            'text-green-500': '#22c55e',
            'text-yellow-500': '#eab308',
            'text-purple-500': '#a855f7',
            'text-pink-500': '#ec4899',
            'text-indigo-500': '#6366f1',
            'text-orange-500': '#f97316',
            'text-teal-500': '#14b8a6',
            'text-cyan-500': '#06b6d4',
            'text-lime-500': '#84cc16',
            'text-emerald-500': '#10b981',
            'text-violet-500': '#8b5cf6',
            'text-fuchsia-500': '#d946ef',
            'text-rose-500': '#f43f5e',
            'text-sky-500': '#0ea5e9',
            'text-amber-500': '#f59e0b',
            'text-gray-500': '#6b7280',
          }

          return colorMap[tailwindClass] || tailwindClass.startsWith('#') ? tailwindClass : '#6b7280'
        }

        categoryCounts[categoryName] = {
          count: 0,
          color: convertTailwindToHex(email.category?.color || "#6b7280"),
          bgColor: convertTailwindToHex(email.category?.bgColor || "#374151"),
        }
      }
      categoryCounts[categoryName].count++
    })

    // Calculate average response time (prefer agent statistics, fallback to calculated)
    const avgResponseTime = avgResponseTimeFromStats > 0
      ? Math.round(avgResponseTimeFromStats)
      : (respondedEmails > 0 ? Math.round(totalResponseTime / respondedEmails) : 0)

    // Format category data for charts with fallback colors
    const fallbackColors = [
      '#3b82f6', '#22c55e', '#f97316', '#a855f7', '#ec4899',
      '#14b8a6', '#eab308', '#ef4444', '#06b6d4', '#84cc16'
    ]

    const topCategoriesData = Object.entries(categoryCounts)
      .map(([name, data], index) => ({
        name,
        count: data.count,
        color: data.color === '#6b7280' ? fallbackColors[index % fallbackColors.length] : data.color,
        bgColor: data.bgColor,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8) // Top 8 categories

    // Format status data for charts
    const statusData = [
      {
        name: "À traiter",
        value: statusCounts["à traiter"],
        color: "#60a5fa",
      },
      {
        name: "En attente client",
        value: statusCounts["en attente client"],
        color: "#fb923c",
      },
      {
        name: "Terminé",
        value: statusCounts["terminé"],
        color: "#4ade80",
      },
    ]

    const statistics = {
      summary: {
        totalEmails: totalHandled || totalEmails, // Prefer agent statistics
        unreadEmails,
        avgResponseTime,
        urgentEmails,
        // Add agent-specific metrics
        emailsHandled: totalHandled,
        emailsReplied: totalReplied,
        emailsCategorized: totalCategorized,
        emailsTransferred: totalTransferred,
      },
      responseTimeData,
      topCategoriesData,
      statusData,
      categoryColors: Object.fromEntries(
        categories.map((cat) => [
          cat.name,
          {
            text: cat.color,
            bg: cat.bgColor,
            border: cat.borderColor,
          },
        ])
      ),
      // Add agent performance data
      agentPerformance: {
        totalHandled,
        totalReplied,
        totalCategorized,
        totalTransferred,
        avgResponseTime: Math.round(avgResponseTimeFromStats),
        last30Days: agentStats.length
      }
    }

    console.log(`✅ Agent-specific statistics calculated for agent ${agent.username}: ${totalHandled} handled, ${totalReplied} replied`)

    return NextResponse.json(statistics)
  } catch (error) {
    console.error("Error fetching statistics:", error)
    return NextResponse.json(
      { error: "Failed to fetch statistics" },
      { status: 500 }
    )
  }
}
