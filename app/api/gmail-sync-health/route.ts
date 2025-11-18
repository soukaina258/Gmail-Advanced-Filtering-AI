import { NextRequest, NextResponse } from "next/server"
import { checkSyncHealth, getSyncStatistics } from "@/lib/gmail-sync-monitor"

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url)
    const userEmail = url.searchParams.get('userEmail')
    const hours = parseInt(url.searchParams.get('hours') || '24')

    // Get overall health status
    const health = await checkSyncHealth()

    // Get sync statistics
    const stats = await getSyncStatistics(userEmail || undefined, hours)

    const response = {
      timestamp: new Date().toISOString(),
      health,
      statistics: stats,
      message: "Gmail sync monitoring data"
    }

    return NextResponse.json(response)
  } catch (error) {
    console.error("❌ Failed to get Gmail sync health:", error)
    return NextResponse.json(
      {
        error: "Failed to get sync health",
        details: error instanceof Error ? error.message : String(error),
        timestamp: new Date().toISOString()
      },
      { status: 500 }
    )
  }
}

// POST method for manual health checks or alerts
export async function POST(req: NextRequest) {
  try {
    const { action } = await req.json()

    if (action === 'health-check') {
      return GET(req)
    }

    if (action === 'test-alert') {
      const { createSyncAlert } = await import("@/lib/gmail-sync-monitor")
      
      await createSyncAlert({
        type: 'sync_failed',
        message: 'Test alert from health endpoint',
        severity: 'low'
      })

      return NextResponse.json({
        success: true,
        message: 'Test alert created'
      })
    }

    return NextResponse.json(
      { error: 'Invalid action' },
      { status: 400 }
    )
  } catch (error) {
    return NextResponse.json(
      {
        error: "Failed to process request",
        details: error instanceof Error ? error.message : String(error)
      },
      { status: 500 }
    )
  }
}