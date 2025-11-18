// Persistent presence store that survives refreshes
interface EmailViewer {
  agentId: string
  name: string
  initials: string
  joinedAt: Date
  lastSeen: Date
}

class PresenceStore {
  private viewers: Map<string, EmailViewer[]> = new Map()
  private initialized = false

  // Initialize store from any persistent data
  private init(): void {
    if (this.initialized) return
    this.initialized = true

    // In a real app, you might load from database here
    // For now, we'll rely on the longer timeout and heartbeat system
    console.log('📦 Presence store initialized')
  }

  // Add a viewer to an email with heartbeat
  addViewer(emailId: string, agentId: string, name: string, initials: string): void {
    this.init()
    const emailViewers = this.viewers.get(emailId) || []

    console.log(`👤 Adding viewer ${name} (${agentId}) to email ${emailId}. Current viewers:`, emailViewers.map(v => `${v.name} (${v.agentId})`))

    // Remove existing viewer if already present
    const filteredViewers = emailViewers.filter(v => v.agentId !== agentId)

    // Add the viewer with current timestamp
    const now = new Date()
    filteredViewers.push({
      agentId,
      name,
      initials,
      joinedAt: now,
      lastSeen: now
    })

    this.viewers.set(emailId, filteredViewers)
    console.log(`✅ Added viewer ${name} to email ${emailId}. Total viewers: ${filteredViewers.length}. All viewers:`, filteredViewers.map(v => `${v.name} (${v.agentId})`))
  }

  // Update last seen timestamp (heartbeat)
  updateHeartbeat(emailId: string, agentId: string): void {
    this.init()
    const emailViewers = this.viewers.get(emailId) || []
    const viewer = emailViewers.find(v => v.agentId === agentId)

    if (viewer) {
      viewer.lastSeen = new Date()
      console.log(`💓 Heartbeat updated for ${viewer.name} on email ${emailId}`)
    }
  }

  // Remove a viewer from an email
  removeViewer(emailId: string, agentId: string): void {
    this.init()
    const emailViewers = this.viewers.get(emailId) || []

    console.log(`👤 Removing viewer ${agentId} from email ${emailId}. Current viewers:`, emailViewers.map(v => `${v.name} (${v.agentId})`))

    const filteredViewers = emailViewers.filter(v => v.agentId !== agentId)

    if (filteredViewers.length === 0) {
      this.viewers.delete(emailId)
      console.log(`🗑️ No more viewers for email ${emailId}, removing from store`)
    } else {
      this.viewers.set(emailId, filteredViewers)
    }

    const removedCount = emailViewers.length - filteredViewers.length
    if (removedCount > 0) {
      console.log(`✅ Removed viewer from email ${emailId}. Remaining viewers: ${filteredViewers.length}. Remaining:`, filteredViewers.map(v => `${v.name} (${v.agentId})`))
    } else {
      console.log(`⚠️ No viewer with agentId ${agentId} found in email ${emailId}`)
    }
  }

  // Get all viewers for an email (with automatic cleanup of stale viewers)
  getViewers(emailId: string): EmailViewer[] {
    this.init()
    const emailViewers = this.viewers.get(emailId) || []
    const now = new Date()
    const maxAge = 10 * 1000 // 10 seconds timeout (much longer than 2s polling interval)

    // Filter out stale viewers
    const activeViewers = emailViewers.filter(v =>
      now.getTime() - v.lastSeen.getTime() < maxAge
    )

    // Update the store if we removed stale viewers
    if (activeViewers.length !== emailViewers.length) {
      if (activeViewers.length === 0) {
        this.viewers.delete(emailId)
      } else {
        this.viewers.set(emailId, activeViewers)
      }
      console.log(`🧹 Cleaned up stale viewers for email ${emailId}. Active: ${activeViewers.length}`)
    }

    return activeViewers
  }

  // Clean up old viewers (less aggressive cleanup)
  cleanup(): void {
    this.init()
    const now = new Date()
    const maxAge = 10 * 60 * 1000 // 10 minutes for full cleanup (increased from 2 minutes)

    let removedViewers = 0
    for (const [emailId, viewers] of this.viewers.entries()) {
      const activeViewers = viewers.filter(v => {
        const isActive = now.getTime() - v.lastSeen.getTime() < maxAge
        if (!isActive) removedViewers++
        return isActive
      })

      if (activeViewers.length === 0) {
        this.viewers.delete(emailId)
      } else {
        this.viewers.set(emailId, activeViewers)
      }
    }

    if (removedViewers > 0) {
      console.log(`🧹 Cleanup completed. Removed ${removedViewers} inactive viewers. Active emails: ${this.viewers.size}`)
    }
  }
}

// Global instance
export const presenceStore = new PresenceStore()

// Remove automatic cleanup interval to prevent conflicts
// Cleanup will be handled by the API routes when needed
