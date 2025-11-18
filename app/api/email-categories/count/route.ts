import { type NextRequest, NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { verifyAgentToken } from "@/lib/agent-auth"

// GET /api/email-categories/count - Count emails by category
export async function GET(req: NextRequest) {
  try {
    // Determine identity: agent (parent/child) or regular user
    const agentAuth = await verifyAgentToken(req)
    const session = await getServerSession(authOptions)
    if (!agentAuth.success && !session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Resolve accessible email addresses
    let accessibleEmails: string[]
    if (agentAuth.success) {
      // Agents: use recorded access rights
      const { getAgentAccessibleEmailAddresses } = await import("@/lib/agent-auth")
      accessibleEmails = await getAgentAccessibleEmailAddresses(agentAuth.agent!.id, 'canRead')
      if (accessibleEmails.length === 0) {
        return NextResponse.json({ counts: {} })
      }
    } else {
      accessibleEmails = [session!.user!.email!]
    }

    // Get all categories for these email addresses
    const categories = await prisma.category.findMany({
      where: {
        userEmail: { in: accessibleEmails },
      },
      select: {
        id: true,
        name: true,
        userEmail: true,
      },
    })

    // Build aggregate counts by category name across accessible emails
    const counts: Record<string, number> = {}

    // Count emails for each category id, aggregate by category name (only last 7 days)
    const sevenDaysAgo = new Date()
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)
    
    for (const category of categories) {
      const count = await prisma.email.count({
        where: {
          userEmail: category.userEmail,
          categoryId: category.id,
          trash: false,
          date: {
            gte: sevenDaysAgo // Only count emails from last 7 days
          },
          AND: {
            OR: [{ status: "à traiter" }, { status: null }],
          },
        },
      })
      counts[category.name] = (counts[category.name] || 0) + count
    }

    // Add uncategorized count aggregated across accessible emails (only last 7 days)
    const uncategorizedCounts = await prisma.email.groupBy({
      by: ['userEmail'],
      where: {
        userEmail: { in: accessibleEmails },
        categoryId: null,
        trash: false,
        date: {
          gte: sevenDaysAgo // Only count emails from last 7 days
        }
      },
      _count: { _all: true },
    })
    const totalUncategorized = uncategorizedCounts.reduce((sum, r) => sum + r._count._all, 0)
    counts["Uncategorized"] = (counts["Uncategorized"] || 0) + totalUncategorized

    return NextResponse.json({ counts })
  } catch (error) {
    console.error("Error counting emails by category:", error)
    return NextResponse.json({ error: "Failed to count emails by category" }, { status: 500 })
  }
}
