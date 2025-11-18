import { prisma } from "@/lib/prisma"

export interface TrackActionParams {
  emailId: string
  agentId: string
  action: 'HANDLED' | 'REPLIED' | 'CATEGORIZED' | 'TRANSFERRED' | 'STATUS_CHANGED'
  details?: any
  emailAddressId?: string // Optional email address ID for per-address statistics
}

/**
 * Track an agent action and update statistics
 */
export async function trackAgentAction(params: TrackActionParams) {
  const { emailId, agentId, action, details, emailAddressId } = params

  try {
    console.log(`📊 Tracking agent action: ${action} by agent ${agentId} on email ${emailId}`)

    // Check if this exact action was already tracked recently (within the last minute)
    // This prevents duplicate tracking from multiple API calls
    const recentAction = await prisma.emailAction.findFirst({
      where: {
        emailId,
        agentId,
        action,
        createdAt: {
          gte: new Date(Date.now() - 60 * 1000) // Within last minute
        }
      },
      orderBy: {
        createdAt: 'desc'
      }
    })

    if (recentAction) {
      console.log(`⏭️ Skipping duplicate action: ${action} by agent ${agentId} on email ${emailId} (already tracked ${Math.round((Date.now() - recentAction.createdAt.getTime()) / 1000)}s ago)`)
      return
    }

    // Get email address information if not provided
    let resolvedEmailAddressId = emailAddressId
    if (!resolvedEmailAddressId) {
      const email = await prisma.email.findUnique({
        where: { id: emailId },
        select: { emailAddressId: true }
      })
      resolvedEmailAddressId = email?.emailAddressId || null
    }

    // Create EmailAction record
    await prisma.emailAction.create({
      data: {
        emailId,
        agentId,
        action,
        details: details || null,
      }
    })

    // Update agent statistics for today
    const today = new Date()
    today.setHours(0, 0, 0, 0) // Start of day

    // Prepare statistics update based on action type
    const statsUpdate: any = {}
    
    switch (action) {
      case 'HANDLED':
        statsUpdate.emailsHandled = { increment: 1 }
        break
      case 'REPLIED':
        statsUpdate.emailsReplied = { increment: 1 }
        break
      case 'CATEGORIZED':
        statsUpdate.emailsCategorized = { increment: 1 }
        break
      case 'TRANSFERRED':
        statsUpdate.emailsTransferred = { increment: 1 }
        break
      case 'STATUS_CHANGED':
        // For status changes, we might want to track as handled if status is 'terminé'
        if (details?.status === 'terminé') {
          statsUpdate.emailsHandled = { increment: 1 }
        }
        break
    }

    // Update or create agent statistics for today
    if (Object.keys(statsUpdate).length > 0) {
      // Create a single statistics record per agent per day
      // Use the primary email address if available, otherwise null for global stats
      await prisma.agentStatistics.upsert({
        where: {
          agentId_date: {
            agentId,
            date: today
          }
        },
        update: statsUpdate,
        create: {
          agentId,
          emailAddressId: resolvedEmailAddressId || null,
          date: today,
          emailsHandled: action === 'HANDLED' || (action === 'STATUS_CHANGED' && details?.status === 'terminé') ? 1 : 0,
          emailsReplied: action === 'REPLIED' ? 1 : 0,
          emailsCategorized: action === 'CATEGORIZED' ? 1 : 0,
          emailsTransferred: action === 'TRANSFERRED' ? 1 : 0,
        }
      })
    }

    console.log(`✅ Tracked agent action: ${action} by agent ${agentId} on email ${emailId}`)
    
  } catch (error) {
    console.error('❌ Error tracking agent action:', error)
    // Don't throw error to avoid breaking the main operation
  }
}

/**
 * Calculate and update average response time for an agent
 */
export async function updateAgentResponseTime(agentId: string, responseTimeMinutes: number, emailAddressId?: string | null) {
  try {
    const today = new Date()
    today.setHours(0, 0, 0, 0)

    // Get current statistics for today
    const currentStats = await prisma.agentStatistics.findUnique({
      where: {
        agentId_date: {
          agentId,
          date: today
        }
      }
    })

    let newAverageResponseTime: number

    if (currentStats && currentStats.averageResponseTime) {
      // Calculate new average (simple moving average)
      const currentAvg = currentStats.averageResponseTime
      const repliesCount = currentStats.emailsReplied || 1
      newAverageResponseTime = ((currentAvg * (repliesCount - 1)) + responseTimeMinutes) / repliesCount
    } else {
      // First response time for today
      newAverageResponseTime = responseTimeMinutes
    }

    // Update the statistics
    await prisma.agentStatistics.upsert({
      where: {
        agentId_date: {
          agentId,
          date: today
        }
      },
      update: {
        averageResponseTime: newAverageResponseTime
      },
      create: {
        agentId,
        emailAddressId: emailAddressId || null,
        date: today,
        averageResponseTime: newAverageResponseTime,
        emailsHandled: 0,
        emailsReplied: 0,
        emailsCategorized: 0,
        emailsTransferred: 0,
      }
    })

    console.log(`✅ Updated response time for agent ${agentId}: ${responseTimeMinutes} minutes`)

  } catch (error) {
    console.error('❌ Error updating agent response time:', error)
  }
}
