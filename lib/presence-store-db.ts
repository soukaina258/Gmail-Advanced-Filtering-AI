// Database-based presence store that persists across server restarts
import { prisma } from '@/lib/prisma'

export interface EmailViewer {
  agentId: string
  name: string
  initials: string
  joinedAt: Date
  lastSeen: Date
}

class DatabasePresenceStore {
  // Add a viewer to an email with heartbeat
  async addViewer(emailId: string, agentId: string, name: string, initials: string): Promise<void> {
    try {
      console.log(`👤 Adding viewer ${name} (${agentId}) to email ${emailId} in database`)

      // Upsert the presence record
      await prisma.emailPresence.upsert({
        where: {
          emailId_agentId: {
            emailId,
            agentId
          }
        },
        update: {
          agentName: name,
          initials,
          lastSeen: new Date()
        },
        create: {
          emailId,
          agentId,
          agentName: name,
          initials,
          joinedAt: new Date(),
          lastSeen: new Date()
        }
      })

      const viewers = await this.getViewers(emailId)
      console.log(`✅ Added viewer ${name} to email ${emailId}. Total viewers: ${viewers.length}. All viewers:`, viewers.map(v => `${v.name} (${v.agentId})`))
    } catch (error) {
      console.error('❌ Error adding viewer to database:', error)
      throw error
    }
  }

  // Update last seen timestamp (heartbeat)
  async updateHeartbeat(emailId: string, agentId: string): Promise<void> {
    try {
      const result = await prisma.emailPresence.updateMany({
        where: {
          emailId,
          agentId
        },
        data: {
          lastSeen: new Date()
        }
      })

      if (result.count > 0) {
        console.log(`💓 Heartbeat updated for agent ${agentId} on email ${emailId}`)
      } else {
        console.log(`⚠️ No presence record found for agent ${agentId} on email ${emailId}`)
      }
    } catch (error) {
      console.error('❌ Error updating heartbeat:', error)
    }
  }

  // Remove a viewer from an email
  async removeViewer(emailId: string, agentId: string): Promise<void> {
    try {
      console.log(`👤 Removing viewer ${agentId} from email ${emailId} in database`)

      const result = await prisma.emailPresence.deleteMany({
        where: {
          emailId,
          agentId
        }
      })

      if (result.count > 0) {
        const remainingViewers = await this.getViewers(emailId)
        console.log(`✅ Removed viewer from email ${emailId}. Remaining viewers: ${remainingViewers.length}. Remaining:`, remainingViewers.map(v => `${v.name} (${v.agentId})`))
      } else {
        console.log(`⚠️ No viewer with agentId ${agentId} found in email ${emailId}`)
      }
    } catch (error) {
      console.error('❌ Error removing viewer from database:', error)
      throw error
    }
  }

  // Get all viewers for an email (with automatic cleanup of stale viewers)
  async getViewers(emailId: string): Promise<EmailViewer[]> {
    try {
      // Clean up stale viewers first (older than 5 minutes)
      const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000)
      await prisma.emailPresence.deleteMany({
        where: {
          emailId,
          lastSeen: {
            lt: fiveMinutesAgo
          }
        }
      })

      // Get active viewers
      const presenceRecords = await prisma.emailPresence.findMany({
        where: {
          emailId
        },
        orderBy: {
          joinedAt: 'asc'
        }
      })

      return presenceRecords.map(record => ({
        agentId: record.agentId,
        name: record.agentName,
        initials: record.initials,
        joinedAt: record.joinedAt,
        lastSeen: record.lastSeen
      }))
    } catch (error) {
      console.error('❌ Error getting viewers from database:', error)
      return []
    }
  }

  // Clean up old viewers (more aggressive cleanup)
  async cleanup(): Promise<void> {
    try {
      const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000)
      
      const result = await prisma.emailPresence.deleteMany({
        where: {
          lastSeen: {
            lt: tenMinutesAgo
          }
        }
      })

      if (result.count > 0) {
        console.log(`🧹 Database cleanup completed. Removed ${result.count} inactive viewers.`)
      }
    } catch (error) {
      console.error('❌ Error during database cleanup:', error)
    }
  }
}

// Global instance
export const dbPresenceStore = new DatabasePresenceStore()
