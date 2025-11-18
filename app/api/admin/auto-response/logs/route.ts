import { NextRequest, NextResponse } from "next/server"
import { verifyAdminToken } from "@/lib/admin-auth"
import { prisma } from "@/lib/prisma"

export async function GET(req: NextRequest) {
  try {
    const adminUser = await verifyAdminToken(req)
    if (!adminUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const url = new URL(req.url)
    const page = parseInt(url.searchParams.get("page") || "1")
    const limit = parseInt(url.searchParams.get("limit") || "50")
    const status = url.searchParams.get("status")
    const ruleId = url.searchParams.get("ruleId")
    const startDate = url.searchParams.get("startDate")
    const endDate = url.searchParams.get("endDate")

    const offset = (page - 1) * limit

    // Build where clause
    const where: any = {}

    // Filter by status
    if (status) {
      where.status = status
    }

    // Filter by rule
    if (ruleId) {
      where.ruleId = ruleId
    }

    // Filter by date range
    if (startDate || endDate) {
      where.createdAt = {}
      if (startDate) {
        where.createdAt.gte = new Date(startDate)
      }
      if (endDate) {
        where.createdAt.lte = new Date(endDate)
      }
    }

    // Get logs with pagination
    const [logs, total] = await Promise.all([
      prisma.autoResponseLog.findMany({
        where,
        include: {
          email: {
            select: {
              id: true,
              subject: true,
              sender: true,
              date: true,
            },
          },
          rule: {
            select: {
              id: true,
              name: true,
              ruleType: true,
            },
          },
          template: {
            select: {
              id: true,
              title: true,
              tone: true,
            },
          },
        },
        orderBy: {
          createdAt: 'desc',
        },
        skip: offset,
        take: limit,
      }),
      prisma.autoResponseLog.count({ where }),
    ])

    // Get summary statistics
    const stats = await prisma.autoResponseLog.groupBy({
      by: ['status'],
      where,
      _count: {
        id: true,
      },
    })

    const statusStats = stats.reduce((acc, stat) => {
      acc[stat.status] = stat._count.id
      return acc
    }, {} as Record<string, number>)

    return NextResponse.json({
      logs,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
      stats: statusStats,
    })
  } catch (error) {
    console.error("Error fetching auto-response logs:", error)
    return NextResponse.json(
      { error: "Failed to fetch auto-response logs" },
      { status: 500 }
    )
  }
}