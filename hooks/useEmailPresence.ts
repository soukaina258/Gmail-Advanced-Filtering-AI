import { useState, useEffect, useRef, useCallback, useMemo } from 'react'

export interface EmailViewer {
  agentId: string
  initials: string
  name: string
}

interface EmailPresenceState {
  viewers: EmailViewer[]
  isViewing: boolean
  error: string | null
}

// Global registry to prevent multiple instances for the same email
const globalPresenceRegistry = new Map<string, {
  isActive: boolean
  pollInterval: NodeJS.Timeout | null
  componentCount: number
  lastViewers: EmailViewer[]
  stateUpdateCallbacks: Set<(state: Partial<EmailPresenceState>) => void>
}>()

const POLL_INTERVAL = 3000 // 3 seconds
const MAX_RETRY_ATTEMPTS = 3
const RETRY_DELAY = 1000

export function useEmailPresence(emailId: string, enabled: boolean = true) {
  const [state, setState] = useState<EmailPresenceState>({
    viewers: [],
    isViewing: false,
    error: null
  })

  const hasJoinedRef = useRef(false)
  const isActiveRef = useRef(true)
  const retryCountRef = useRef(0)

  // Memoized state update callback to prevent unnecessary re-renders
  const updateState = useCallback((updates: Partial<EmailPresenceState>) => {
    if (!isActiveRef.current) return
    
    setState(prev => {
      // Only update if there are actual changes
      const hasChanges = Object.keys(updates).some(key => {
        const typedKey = key as keyof EmailPresenceState
        if (typedKey === 'viewers') {
          return JSON.stringify(prev.viewers) !== JSON.stringify(updates.viewers)
        }
        return prev[typedKey] !== updates[typedKey]
      })
      
      if (!hasChanges) return prev
      
      return { ...prev, ...updates }
    })
  }, [])

  // Memoized join presence function
  const joinPresence = useCallback(async (): Promise<void> => {
    if (!emailId || hasJoinedRef.current) return

    let attempt = 0
    while (attempt < MAX_RETRY_ATTEMPTS) {
      try {
        console.log('🟢 Joining presence for email:', emailId, attempt > 0 ? `(attempt ${attempt + 1})` : '')
        
        updateState({ isViewing: true, error: null })

        const response = await fetch(`/api/presence/${encodeURIComponent(emailId)}`, {
          method: 'POST',
          credentials: 'include'
        })

        if (response.ok) {
          const data = await response.json()
          const viewers = data.viewers || []
          console.log('✅ Joined presence, viewers:', viewers)
          
          hasJoinedRef.current = true
          retryCountRef.current = 0
          updateState({ viewers, error: null })
          return
        } else {
          throw new Error(`Failed to join presence: ${response.status}`)
        }
      } catch (error) {
        attempt++
        const errorMessage = error instanceof Error ? error.message : 'Failed to join presence'
        console.error(`❌ Failed to join presence (attempt ${attempt}):`, errorMessage)
        
        if (attempt >= MAX_RETRY_ATTEMPTS) {
          updateState({ error: errorMessage })
          return
        }
        
        // Wait before retrying
        await new Promise(resolve => setTimeout(resolve, RETRY_DELAY * attempt))
      }
    }
  }, [emailId, updateState])

  // Memoized leave presence function
  const leavePresence = useCallback(async (): Promise<void> => {
    if (!emailId || !hasJoinedRef.current) return

    try {
      console.log('🔴 Leaving presence for email:', emailId)
      
      await fetch(`/api/presence/${encodeURIComponent(emailId)}`, {
        method: 'DELETE',
        credentials: 'include'
      })
      
      hasJoinedRef.current = false
    } catch (error) {
      console.error('❌ Error leaving presence:', error)
    }
  }, [emailId])

  // Memoized polling function
  const pollPresence = useCallback(async (): Promise<void> => {
    if (!emailId || !isActiveRef.current) return

    try {
      const response = await fetch(`/api/presence/${encodeURIComponent(emailId)}`, {
        credentials: 'include'
      })

      if (response.ok) {
        const data = await response.json()
        const viewers = data.viewers || []
        
        // Get registry entry to check if viewers changed globally
        const registryEntry = globalPresenceRegistry.get(emailId)
        if (registryEntry) {
          const viewersChanged = JSON.stringify(registryEntry.lastViewers) !== JSON.stringify(viewers)
          if (viewersChanged) {
            console.log('👥 Viewers updated for email:', emailId, 'New viewers:', viewers)
            registryEntry.lastViewers = viewers
            
            // Update all registered components
            registryEntry.stateUpdateCallbacks.forEach(callback => {
              callback({ viewers, error: null })
            })
          }
        }
        
        retryCountRef.current = 0
      } else {
        console.warn('⚠️ Polling failed for email:', emailId, 'Status:', response.status)
        retryCountRef.current++
        
        // If too many failures, show error
        if (retryCountRef.current >= MAX_RETRY_ATTEMPTS) {
          updateState({ error: `Polling failed: ${response.status}` })
        }
      }
    } catch (error) {
      console.error('❌ Polling error for email:', emailId, error)
      retryCountRef.current++
      
      // If too many failures, show error
      if (retryCountRef.current >= MAX_RETRY_ATTEMPTS) {
        updateState({ error: 'Connection lost' })
      }
    }
  }, [emailId, updateState])

  useEffect(() => {
    if (!enabled || !emailId || typeof emailId !== 'string' || emailId.trim() === '') {
      console.log('🚫 useEmailPresence disabled:', { enabled, emailId, type: typeof emailId })
      return
    }

    console.log('🔍 useEmailPresence effect triggered for:', emailId)
    isActiveRef.current = true

    // Get or create global registry entry
    let registryEntry = globalPresenceRegistry.get(emailId)
    if (!registryEntry) {
      registryEntry = {
        isActive: false,
        pollInterval: null,
        componentCount: 0,
        lastViewers: [],
        stateUpdateCallbacks: new Set()
      }
      globalPresenceRegistry.set(emailId, registryEntry)
    }

    // Add this component's update callback to the registry
    registryEntry.stateUpdateCallbacks.add(updateState)
    registryEntry.componentCount++
    console.log(`📊 Component count for ${emailId}: ${registryEntry.componentCount}`)

    // Join presence for this component
    joinPresence()

    // Start global polling if not already started
    if (!registryEntry.pollInterval) {
      console.log('🟢 Starting global polling for email:', emailId)
      registryEntry.pollInterval = setInterval(pollPresence, POLL_INTERVAL)
    } else {
      console.log('🔄 Already polling globally for email:', emailId)
      // If we have cached viewers, update immediately
      if (registryEntry.lastViewers.length > 0) {
        updateState({ viewers: registryEntry.lastViewers })
      }
    }

    // Cleanup function
    return () => {
      console.log('🧹 Cleanup triggered for email:', emailId)
      isActiveRef.current = false

      const registryEntry = globalPresenceRegistry.get(emailId)
      if (!registryEntry) return

      // Remove this component's callback and decrement count
      registryEntry.stateUpdateCallbacks.delete(updateState)
      registryEntry.componentCount--
      console.log(`📊 Component count for ${emailId} after cleanup: ${registryEntry.componentCount}`)

      // Leave presence for this component
      leavePresence()

      // Only cleanup global resources if this is the last component
      if (registryEntry.componentCount <= 0) {
        console.log('🧹 Last component - performing full cleanup for email:', emailId)

        // Stop polling
        if (registryEntry.pollInterval) {
          console.log('⏹️ Stopping global polling for email:', emailId)
          clearInterval(registryEntry.pollInterval)
          registryEntry.pollInterval = null
        }

        // Remove from registry
        globalPresenceRegistry.delete(emailId)
      } else {
        console.log('🔄 Other components still active - keeping global resources for email:', emailId)
      }
    }
  }, [emailId, enabled, updateState, joinPresence, leavePresence, pollPresence])

  // Memoized return value to prevent unnecessary re-renders
  const returnValue = useMemo(() => {
    const hasOtherViewers = state.viewers.length > 1
    const viewerCount = state.viewers.length

    console.log(`🔍 useEmailPresence returning for ${emailId}:`, {
      viewers: state.viewers,
      viewerCount,
      isViewing: state.isViewing,
      hasOtherViewers,
      error: state.error
    })

    return {
      viewers: state.viewers,
      isViewing: state.isViewing,
      error: state.error,
      hasOtherViewers,
      viewerCount
    }
  }, [emailId, state.viewers, state.isViewing, state.error])

  return returnValue
}

// Utility function to clear presence data for a specific email
export function clearEmailPresenceCache(emailId: string): void {
  const registryEntry = globalPresenceRegistry.get(emailId)
  if (registryEntry) {
    registryEntry.lastViewers = []
    // Notify all components to clear their viewers
    registryEntry.stateUpdateCallbacks.forEach(callback => {
      callback({ viewers: [], error: null })
    })
  }
}

// Utility function to force refresh presence data
export function refreshEmailPresence(emailId: string): void {
  const registryEntry = globalPresenceRegistry.get(emailId)
  if (registryEntry && registryEntry.pollInterval) {
    // Clear cached viewers to force fresh fetch
    registryEntry.lastViewers = []
  }
}

// Utility function to get current presence state without subscribing
export function getEmailPresenceState(emailId: string): { viewers: EmailViewer[]; componentCount: number } | null {
  const registryEntry = globalPresenceRegistry.get(emailId)
  if (!registryEntry) return null
  
  return {
    viewers: registryEntry.lastViewers,
    componentCount: registryEntry.componentCount
  }
}