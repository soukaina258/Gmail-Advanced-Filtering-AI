import { prisma } from "@/lib/prisma"

// Add this table to your Prisma schema:
/*
model GmailSyncLog {
  id            String   @id @default(cuid())
  userEmail     String
  syncType      String   // 'history_poll', 'history_reset', 'token_refresh'
  status        String   // 'success', 'error', 'warning'
  messagesProcessed Int  @default(0)
  messagesUpdated   Int  @default(0)
  historyId     String?
  error         String?
  details       Json?
  duration      Int?     // Duration in milliseconds
  createdAt     DateTime @default(now())

  @@index([userEmail, createdAt])
  @@index([status, createdAt])
  @@index([syncType, createdAt])
}
*/

export interface SyncMetrics {
  userEmail: string
  syncType: 'history_poll' | 'history_reset' | 'token_refresh' | 'initial_setup'
  status: 'success' | 'error' | 'warning'
  messagesProcessed?: number
  messagesUpdated?: number
  historyId?: string
  error?: string
  details?: any
  duration?: number
}

/**
 * Log Gmail sync operation
 */
export async function logSyncOperation(metrics: SyncMetrics): Promise<void> {
  try {
    // For now, just log to console since we'd need to add the table to schema
    console.log(`📊 Gmail Sync Log:`, {
      timestamp: new Date().toISOString(),
      ...metrics
    })

    // TODO: Uncomment when GmailSyncLog table is added to schema
    /*
    await prisma.gmailSyncLog.create({
      data: {
        userEmail: metrics.userEmail,
        syncType: metrics.syncType,
        status: metrics.status,
        messagesProcessed: metrics.messagesProcessed || 0,
        messagesUpdated: metrics.messagesUpdated || 0,
        historyId: metrics.historyId,
        error: metrics.error,
        details: metrics.details,
        duration: metrics.duration
      }
    })
    */
  } catch (error) {
    console.error("❌ Failed to log sync operation:", error)
  }
}

/**
 * Get sync statistics for monitoring dashboard
 */
export async function getSyncStatistics(userEmail?: string, hours: number = 24) {
  try {
    const since = new Date(Date.now() - hours * 60 * 60 * 1000)

    // TODO: Implement when GmailSyncLog table exists
    /*
    const logs = await prisma.gmailSyncLog.findMany({
      where: {
        ...(userEmail && { userEmail }),
        createdAt: { gte: since }
      },
      orderBy: { createdAt: 'desc' }
    })

    const stats = {
      totalOperations: logs.length,
      successful: logs.filter(l => l.status === 'success').length,
      errors: logs.filter(l => l.status === 'error').length,
      warnings: logs.filter(l => l.status === 'warning').length,
      totalMessagesProcessed: logs.reduce((sum, l) => sum + l.messagesProcessed, 0),
      totalMessagesUpdated: logs.reduce((sum, l) => sum + l.messagesUpdated, 0),
      averageDuration: logs.filter(l => l.duration).reduce((sum, l, _, arr) => sum + (l.duration! / arr.length), 0),
      lastSync: logs[0]?.createdAt,
      userStats: userEmail ? undefined : groupBy(logs, 'userEmail')
    }

    return stats
    */

    // Mock stats for now
    return {
      totalOperations: 0,
      successful: 0,
      errors: 0,
      warnings: 0,
      totalMessagesProcessed: 0,
      totalMessagesUpdated: 0,
      averageDuration: 0,
      lastSync: null,
      message: "Sync statistics will be available once GmailSyncLog table is added"
    }
  } catch (error) {
    console.error("❌ Failed to get sync statistics:", error)
    throw error
  }
}

/**
 * Monitor Gmail sync health
 */
export async function checkSyncHealth() {
  try {
    const now = new Date()
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000)

    // Check users with tokens
    const usersWithTokens = await prisma.user.count({
      where: {
        AND: [
          { historyId: { not: null } },
          { refreshToken: { not: null } }
        ]
      }
    })

    // Check for users with expired tokens (mock for now)
    const usersWithExpiredTokens = await prisma.user.count({
      where: {
        AND: [
          { tokenExpiresAt: { not: null } },
          { tokenExpiresAt: { lt: now } }
        ]
      }
    })

    // TODO: Check recent sync errors when logging table exists
    /*
    const recentErrors = await prisma.gmailSyncLog.count({
      where: {
        status: 'error',
        createdAt: { gte: oneHourAgo }
      }
    })
    */

    const health = {
      status: 'healthy' as 'healthy' | 'warning' | 'error',
      usersWithTokens,
      usersWithExpiredTokens,
      recentErrors: 0, // Will be real count when logging table exists
      lastChecked: now,
      issues: [] as string[]
    }

    // Determine health status
    if (usersWithExpiredTokens > 0) {
      health.issues.push(`${usersWithExpiredTokens} users have expired tokens`)
      health.status = 'warning'
    }

    if (health.recentErrors > 5) {
      health.issues.push(`${health.recentErrors} recent sync errors`)
      health.status = 'error'
    }

    return health
  } catch (error) {
    console.error("❌ Failed to check sync health:", error)
    return {
      status: 'error' as const,
      error: error instanceof Error ? error.message : String(error),
      lastChecked: new Date()
    }
  }
}

/**
 * Create alerts for sync issues
 */
export async function createSyncAlert(alert: {
  type: 'token_expired' | 'sync_failed' | 'high_error_rate'
  userEmail?: string
  message: string
  severity: 'low' | 'medium' | 'high'
}) {
  try {
    console.log(`🚨 Gmail Sync Alert [${alert.severity.toUpperCase()}]:`, {
      timestamp: new Date().toISOString(),
      ...alert
    })

    // TODO: Implement alert storage and notification system
    // Could integrate with external monitoring services like:
    // - Slack notifications
    // - Email alerts
    // - PagerDuty
    // - Datadog/New Relic

    // For now, just log to console
  } catch (error) {
    console.error("❌ Failed to create sync alert:", error)
  }
}

/**
 * Performance monitoring wrapper
 */
export async function withSyncMonitoring<T>(
  operation: () => Promise<T>,
  metrics: Omit<SyncMetrics, 'status' | 'duration'>
): Promise<T> {
  const startTime = Date.now()
  
  try {
    const result = await operation()
    const duration = Date.now() - startTime
    
    await logSyncOperation({
      ...metrics,
      status: 'success',
      duration
    })
    
    return result
  } catch (error) {
    const duration = Date.now() - startTime
    
    await logSyncOperation({
      ...metrics,
      status: 'error',
      error: error instanceof Error ? error.message : String(error),
      duration
    })
    
    // Create alert for critical errors
    await createSyncAlert({
      type: 'sync_failed',
      userEmail: metrics.userEmail,
      message: `Gmail sync failed: ${error}`,
      severity: 'medium'
    })
    
    throw error
  }
}

// Utility function for grouping (for when we implement logging table)
function groupBy<T>(array: T[], key: keyof T): Record<string, T[]> {
  return array.reduce((groups, item) => {
    const group = String(item[key])
    groups[group] = groups[group] || []
    groups[group].push(item)
    return groups
  }, {} as Record<string, T[]>)
}