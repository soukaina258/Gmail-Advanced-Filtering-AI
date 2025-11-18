import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"

export async function GET() {
  try {
    // Check database connectivity
    const dbCheck = await prisma.aIRequest.count()
    
    // Get queue statistics
    const queueStats = await prisma.aIRequest.groupBy({
      by: ['status'],
      _count: {
        status: true
      }
    })

    const stats = queueStats.reduce((acc, stat) => {
      acc[stat.status] = stat._count.status
      return acc
    }, {} as Record<string, number>)

    return NextResponse.json({
      status: 'healthy',
      timestamp: new Date().toISOString(),
      database: 'connected',
      queueStats: {
        queued: stats.queued || 0,
        processing: stats.processing || 0,
        completed: stats.completed || 0,
        failed: stats.failed || 0,
        total: dbCheck
      }
    })

  } catch (error) {
    console.error("❌ Health check failed:", error)
    
    return NextResponse.json(
      {
        status: 'unhealthy',
        timestamp: new Date().toISOString(),
        error: 'Database connection failed'
      },
      { status: 500 }
    )
  }
}