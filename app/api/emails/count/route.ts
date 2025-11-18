import { getServerSession } from "next-auth"
import { NextResponse } from "next/server"
import { authOptions } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { verifyAgentToken } from "@/lib/agent-auth"

export async function GET(req: Request) {
  const agentAuth = await verifyAgentToken(req as any)
  const session = await getServerSession(authOptions)
  if (!agentAuth.success && !session?.user?.email) {
    return new NextResponse("Unauthorized", { status: 401 })
  }

  try {
    const url = new URL(req.url)
    const filter = url.searchParams.get("filter") || "total"

    // Determine accessible email scope
    let accessibleEmails: string[] | null = null
    if (agentAuth.success) {
      const { getAgentAccessibleEmailAddresses } = await import("@/lib/agent-auth")
      accessibleEmails = await getAgentAccessibleEmailAddresses(agentAuth.agent!.id, 'canRead')
      if (!accessibleEmails || accessibleEmails.length === 0) {
        return NextResponse.json({ count: 0, filter })
      }
    }

    const sevenDaysAgo = new Date()
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)
    
    const whereClause: any = {
      trash: false,
      date: {
        gte: sevenDaysAgo // Only count emails from last 7 days
      }
    }

    if (accessibleEmails) {
      whereClause.userEmail = { in: accessibleEmails }
    } else {
      whereClause.userEmail = session!.user!.email!
    }

    // Apply filter-specific conditions
    if (filter === "inbox") {
      // ✅ NEW: Enhanced inbox filter to exclude completed/waiting emails
      // For inbox: exclude emails sent by the user AND exclude completed/waiting emails
      whereClause.NOT = {
        sender: session!.user!.email!,
      }
      // ✅ NEW: Only show emails that are actively in inbox (not completed or waiting)
      whereClause.AND = [
        {
          OR: [
            { status: "à traiter" },
            { status: null }, // Include emails without status (default to à traiter)
          ],
        },
      ]
    } else if (filter === "sent") {
      // For sent: only emails sent by the user
      whereClause.sender = session!.user!.email!
    } else if (filter === "handled") {
      // For handled emails: exclude sent emails AND only show completed emails
      whereClause.NOT = {
        sender: session!.user!.email!,
      }
      // Only show emails with status "terminé"
      whereClause.status = "terminé"
    } else if (filter === "en_attente_client") {
      // NEW: For en attente client emails: exclude sent emails AND only show en attente client status
      whereClause.NOT = {
        sender: session!.user!.email!,
      }
      // Only show emails with status "en attente client"
      whereClause.status = "en attente client"

    } else if (filter === "replies") {
      // ✅ FIXED: Count threads that have replies (not individual reply emails)
      // A "reply" thread is one that has multiple emails in the same thread
      // We count distinct threads where threadId appears more than once
      
      // First, get emails that are NOT sent by user and are "à traiter"
      whereClause.NOT = {
        sender: session!.user!.email!,
      }
      whereClause.AND = [
        {
          OR: [{ status: "à traiter" }, { status: null }],
        },
      ]
      
      // Now we need to count only threads that have replies
      // This is complex with Prisma, so we'll use a different approach:
      // Count emails where subject starts with "Re:" (these are reply emails in threads)
      // But get the count of distinct threadIds instead
      const replyCounts = await prisma.email.groupBy({
        by: ['threadId'],
        where: {
          ...whereClause,
          subject: {
            startsWith: "Re:",
          },
        },
        _count: {
          id: true,
        },
      })
      
      // Return the count of threads that have replies
      return NextResponse.json({ count: replyCounts.length, filter })

    } else if (filter === "total") {
      // For total: count all emails except sent emails
      // This should include inbox, handled, and en attente client emails
      whereClause.NOT = {
        sender: session!.user!.email!,
      }
    } else if (filter.startsWith("category:")) {
      // For category filters: filter by specific category
      const categoryName = filter.replace("category:", "")

      // Find the category by name
      const category = await prisma.category.findFirst({
        where: {
          name: categoryName,
          userEmail: accessibleEmails ? { in: accessibleEmails } : session!.user!.email!,
        },
      })

      if (category) {
        whereClause.categoryId = category.id
      } else {
        // If category doesn't exist, return 0 count
        whereClause.id = "non-existent-id"
      }
    }

    const count = await prisma.email.count({
      where: whereClause,
    })

    return NextResponse.json({ count, filter })
  } catch (error) {
    console.error("Error getting email count:", error)
    return new NextResponse("Internal Server Error", { status: 500 })
  }
}
