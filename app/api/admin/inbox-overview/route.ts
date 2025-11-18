import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { verifyAdminToken } from "@/lib/admin-auth"

// GET /api/admin/inbox-overview - Get inbox overview statistics
export async function GET(req: NextRequest) {
  try {
    const adminAuth = await verifyAdminToken(req)
    if (!adminAuth.success) {
      return NextResponse.json({ error: adminAuth.error }, { status: 401 })
    }

    const { searchParams } = new URL(req.url)
    const emailAddressId = searchParams.get('emailAddressId')

    const now = new Date()
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const thirtyMinutesAgo = new Date(now.getTime() - 30 * 60 * 1000)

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

    // Build email filter based on selected email address
    const emailFilter: any = {
      trash: false
    }

    if (selectedEmailAddress) {
      emailFilter.userEmail = selectedEmailAddress.email
    }

    // Get total emails in system (excluding trash)
    const totalEmailsInQueue = await prisma.email.count({
      where: emailFilter
    })

    // Get unread emails count
    const unreadEmails = await prisma.email.count({
      where: {
        ...emailFilter,
        read: false
      }
    })

    // Get emails in progress (emails with status 'en attente client' or being processed)
    const inProgressEmails = await prisma.email.count({
      where: {
        ...emailFilter,
        status: { in: ['en attente client', 'à traiter'] },
        isHandled: false
      }
    })

    // Build action filter for email actions
    const actionFilter: any = {
      createdAt: { gte: todayStart },
      action: { in: ['REPLIED', 'HANDLED', 'STATUS_CHANGED'] }
    }

    if (selectedEmailAddress) {
      actionFilter.email = {
        userEmail: selectedEmailAddress.email
      }
    }

    // Get emails treated today (handled, replied, or marked as terminé)
    const treatedTodayFromActions = await prisma.emailAction.count({
      where: actionFilter
    })

    // Also count emails marked as 'terminé' today
    const treatedTodayFromStatus = await prisma.email.count({
      where: {
        ...emailFilter,
        updatedAt: { gte: todayStart },
        status: 'terminé'
      }
    })

    // Get unique count (avoid double counting)
    const treatedToday = Math.max(treatedTodayFromActions, treatedTodayFromStatus)

    // Get agents currently working (active in last 30 minutes)
    let agentsWorking: number
    if (emailAddressId) {
      agentsWorking = await prisma.agentEmailAccess.count({
        where: {
          emailAddressId,
          agent: {
            isActive: true,
            lastLoginAt: { gte: thirtyMinutesAgo }
          }
        }
      })
    } else {
      agentsWorking = await prisma.agent.count({
        where: {
          isActive: true,
          lastLoginAt: { gte: thirtyMinutesAgo }
        }
      })
    }

    // Build recent activities filter
    const recentActivitiesFilter: any = {}
    if (selectedEmailAddress) {
      recentActivitiesFilter.email = {
        userEmail: selectedEmailAddress.email
      }
    }

    // Get recent email activities for live feed
    const recentActivities = await prisma.emailAction.findMany({
      take: 10,
      orderBy: { createdAt: 'desc' },
      where: recentActivitiesFilter,
      include: {
        agent: {
          select: {
            name: true,
            username: true
          }
        }
      }
    })

    const liveFeed = recentActivities.map(activity => {
      let description = ""
      switch (activity.action) {
        case 'REPLIED':
          description = `${activity.agent.name} replied to an email`
          break
        case 'HANDLED':
          description = `${activity.agent.name} handled an email`
          break
        case 'STATUS_CHANGED':
          const status = activity.details?.status
          if (status === 'terminé') {
            description = `${activity.agent.name} marked an email as completed`
          } else if (status === 'en attente client') {
            description = `${activity.agent.name} marked an email as waiting for client`
          } else {
            description = `${activity.agent.name} changed email status`
          }
          break
        case 'CATEGORIZED':
          description = `${activity.agent.name} categorized an email`
          break
        case 'TRANSFERRED':
          description = `${activity.agent.name} transferred an email`
          break
        default:
          description = `${activity.agent.name} performed an action on an email`
      }

      return {
        id: activity.id,
        agentName: activity.agent.name,
        action: activity.action,
        timestamp: activity.createdAt,
        description
      }
    })

    const inboxStats = [
      {
        title: "Total Emails in Queue",
        value: totalEmailsInQueue.toLocaleString(),
        bgColor: "bg-blue-50",
        textColor: "text-blue-600"
      },
      {
        title: "Unread Emails",
        value: unreadEmails.toLocaleString(),
        bgColor: "bg-yellow-50",
        textColor: "text-yellow-600"
      },
      {
        title: "In Progress",
        value: inProgressEmails.toLocaleString(),
        bgColor: "bg-orange-50",
        textColor: "text-orange-600"
      },
      {
        title: "Treated Today",
        value: treatedToday.toLocaleString(),
        bgColor: "bg-green-50",
        textColor: "text-green-600"
      },
      {
        title: "Agents Currently Working",
        value: agentsWorking.toLocaleString(),
        bgColor: "bg-purple-50",
        textColor: "text-purple-600"
      },
    ]

    return NextResponse.json({
      inboxStats,
      liveFeed
    })

  } catch (error) {
    console.error("Inbox overview error:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}
