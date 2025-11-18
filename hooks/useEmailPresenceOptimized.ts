import { useEffect, useMemo, useRef, useState } from 'react'
import { presenceManager, type EmailViewer } from '@/stores/presenceStore'

interface UseEmailPresenceOptions {
  emailId: string
  enabled?: boolean
}

export function useEmailPresenceOptimized(
  emailIdOrOptions: string | UseEmailPresenceOptions,
  enabled: boolean = true
) {
  // Handle both old and new API for backward compatibility
  const options = useMemo(() => {
    if (typeof emailIdOrOptions === 'string') {
      return { emailId: emailIdOrOptions, enabled }
    }
    return { enabled: true, ...emailIdOrOptions }
  }, [emailIdOrOptions, enabled])

  const { emailId, enabled: isEnabled } = options

  // Track if we're currently viewing this email
  const isViewingRef = useRef(false)
  const hasJoinedRef = useRef(false)
  const [error, setError] = useState<string | null>(null)

  // Local state for this email's viewers - updated by singleton
  const [viewers, setViewers] = useState<EmailViewer[]>([])
  const [isPolling, setIsPolling] = useState(false)

  useEffect(() => {
    if (!isEnabled || !emailId) {
      console.log('🚫 Presence disabled or no emailId')
      return
    }

    console.log('🔍 Setting up presence for email:', emailId)

    // Register with the singleton presence manager
    const updateCallback = (emailViewers: EmailViewer[], polling: boolean) => {
      setViewers(emailViewers)
      setIsPolling(polling)
    }

    // Subscribe to updates for this email
    presenceManager.subscribe(emailId, updateCallback)

    // Join presence
    const joinPresence = async () => {
      if (hasJoinedRef.current) return

      try {
        hasJoinedRef.current = true
        isViewingRef.current = true

        await presenceManager.joinEmail(emailId)
        console.log('✅ Successfully joined presence for email:', emailId)
        setError(null)
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to join presence'
        console.error('❌ Failed to join presence:', error)
        hasJoinedRef.current = false
        isViewingRef.current = false
        setError(errorMessage)
      }
    }

    joinPresence()

    // Cleanup on unmount or dependency change
    return () => {
      console.log('🧹 Cleaning up presence for email:', emailId)

      hasJoinedRef.current = false
      isViewingRef.current = false

      // Unsubscribe from updates
      presenceManager.unsubscribe(emailId, updateCallback)

      // Leave presence
      presenceManager.leaveEmail(emailId).catch(console.error)
    }
  }, [emailId, isEnabled])

  // Memoize return value to prevent unnecessary re-renders
  return useMemo(() => {
    return {
      viewers,
      isViewing: isViewingRef.current,
      error,
      hasOtherViewers: viewers.length > 1,
      viewerCount: viewers.length,
      isPolling
    }
  }, [viewers, isPolling, error])
}

// Export the interface for backward compatibility
export type { EmailViewer } from '@/stores/presenceStore'
