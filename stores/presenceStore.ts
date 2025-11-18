import { create } from 'zustand'
import { subscribeWithSelector } from 'zustand/middleware'

export interface EmailViewer {
  agentId: string
  initials: string
  name: string
}

interface PresenceState {
  // Store agents by email ID
  agentsByEmail: Record<string, EmailViewer[]>

  // Track which emails are being actively monitored (using array instead of Set for Zustand compatibility)
  activeEmails: string[]

  // Track polling state
  isPolling: boolean
  lastPollTime: number

  // Actions
  setAgents: (emailId: string, agents: EmailViewer[]) => void
  addActiveEmail: (emailId: string) => void
  removeActiveEmail: (emailId: string) => void
  setPolling: (isPolling: boolean) => void
  updateLastPollTime: () => void

  // Getters
  getAgents: (emailId: string) => EmailViewer[]
  hasActiveEmails: () => boolean
}

export const usePresenceStore = create<PresenceState>()(
  subscribeWithSelector((set, get) => ({
    agentsByEmail: {},
    activeEmails: [],
    isPolling: false,
    lastPollTime: 0,

    setAgents: (emailId: string, agents: EmailViewer[]) => {
      set((state) => {
        // Only update if agents actually changed to prevent unnecessary re-renders
        const currentAgents = state.agentsByEmail[emailId] || []
        const agentsChanged = JSON.stringify(currentAgents) !== JSON.stringify(agents)

        if (!agentsChanged) {
          return state // No change, prevent re-render
        }

        return {
          agentsByEmail: {
            ...state.agentsByEmail,
            [emailId]: agents,
          },
        }
      })
    },

    addActiveEmail: (emailId: string) => {
      set((state) => {
        // Only add if not already present
        if (state.activeEmails.includes(emailId)) {
          return state
        }
        return {
          activeEmails: [...state.activeEmails, emailId]
        }
      })
    },

    removeActiveEmail: (emailId: string) => {
      set((state) => {
        const newActiveEmails = state.activeEmails.filter(id => id !== emailId)

        // Clean up agents for inactive emails
        const newAgentsByEmail = { ...state.agentsByEmail }
        if (newActiveEmails.length === 0 || !newActiveEmails.includes(emailId)) {
          delete newAgentsByEmail[emailId]
        }

        return {
          activeEmails: newActiveEmails,
          agentsByEmail: newAgentsByEmail
        }
      })
    },

    setPolling: (isPolling: boolean) => {
      set({ isPolling })
    },

    updateLastPollTime: () => {
      set({ lastPollTime: Date.now() })
    },

    getAgents: (emailId: string) => {
      return get().agentsByEmail[emailId] || []
    },

    hasActiveEmails: () => {
      return get().activeEmails.length > 0
    }
  }))
)

// Simplified presence manager class - disabled to prevent conflicts
class PresenceManager {
  private isInitialized = false

  initialize() {
    if (this.isInitialized) return
    this.isInitialized = true
    console.log('🔄 Presence manager initialized (simplified mode)')
  }

  // Simplified methods - just return empty data to prevent conflicts
  subscribe(emailId: string, callback: (viewers: EmailViewer[], isPolling: boolean) => void) {
    console.log(`📺 Presence manager disabled - no subscription for ${emailId}`)
    callback([], false)
  }

  unsubscribe(emailId: string, callback: (viewers: EmailViewer[], isPolling: boolean) => void) {
    console.log(`📺 Presence manager disabled - no unsubscription for ${emailId}`)
  }

  async joinEmail(emailId: string) {
    console.log(`🟢 Presence manager disabled - no join for ${emailId}`)
    return []
  }

  async leaveEmail(emailId: string) {
    console.log(`🔴 Presence manager disabled - no leave for ${emailId}`)
  }

  getViewers(emailId: string): EmailViewer[] {
    return []
  }

  isPollingActive(): boolean {
    return false
  }

  cleanup() {
    console.log('🧹 Presence manager disabled - no cleanup needed')
  }
}

// Global singleton instance
export const presenceManager = new PresenceManager()

// Remove auto-initialization to prevent double initialization
// The PresenceProvider will handle initialization
