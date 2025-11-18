import { useEffect, useRef, useCallback, useState } from 'react'
import { useToast } from '@/components/ui/use-toast'

interface EmailPollingOptions {
  enabled?: boolean
  interval?: number // in milliseconds
  onNewEmails?: (count: number) => void
  onError?: (error: Error) => void
}

interface EmailPollingState {
  isPolling: boolean
  lastChecked: Date | null
  newEmailCount: number
  hasNewEmails: boolean
}

export function useEmailPolling({
  enabled = true,
  interval = 300000, // 5 minutes default (reduced from 30s)
  onNewEmails,
  onError
}: EmailPollingOptions = {}) {
  const { toast } = useToast()
  const intervalRef = useRef<NodeJS.Timeout | null>(null)
  const isCheckingRef = useRef(false)
  
  const [state, setState] = useState<EmailPollingState>({
    isPolling: false,
    lastChecked: null,
    newEmailCount: 0,
    hasNewEmails: false
  })

  const checkForNewEmails = useCallback(async () => {
    // Prevent multiple simultaneous checks
    if (isCheckingRef.current) {
      return
    }

    isCheckingRef.current = true

    try {
      // Removed verbose logging
      
      const response = await fetch('/api/emails/check-new-only', {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      })

      if (!response.ok) {
        throw new Error(`Failed to check for new emails: ${response.statusText}`)
      }

      const data = await response.json()
      
      setState(prev => ({
        ...prev,
        lastChecked: new Date(),
        newEmailCount: data.newEmailCount || 0,
        hasNewEmails: data.hasNewEmails || false
      }))

      // If we found new emails, notify the parent component
      if (data.hasNewEmails && data.newEmailCount > 0) {
        // Only log when emails are actually found
        
        // Show toast notification
        toast({
          title: "New emails received",
          description: `${data.newEmailCount} new email${data.newEmailCount > 1 ? 's' : ''} received`,
          duration: 5000,
        })

        // Call the callback if provided
        if (onNewEmails) {
          onNewEmails(data.newEmailCount)
        }

        // Dispatch a custom event for other components to listen to
        window.dispatchEvent(new CustomEvent('new-emails-detected', {
          detail: { count: data.newEmailCount }
        }))
      }

    } catch (error) {
      console.error('Error checking for new emails:', error)
      
      if (onError) {
        onError(error as Error)
      }
    } finally {
      isCheckingRef.current = false
    }
  }, [onNewEmails, onError, toast])

  const startPolling = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current)
    }

    setState(prev => ({ ...prev, isPolling: true }))
    
    // Check immediately
    checkForNewEmails()
    
    // Then check at regular intervals
    intervalRef.current = setInterval(checkForNewEmails, interval)
    
    // Removed verbose logging
  }, [checkForNewEmails, interval])

  const stopPolling = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current)
      intervalRef.current = null
    }
    
    setState(prev => ({ ...prev, isPolling: false }))
    // Removed verbose logging
  }, [])

  const resetNewEmailCount = useCallback(() => {
    setState(prev => ({ 
      ...prev, 
      newEmailCount: 0, 
      hasNewEmails: false 
    }))
  }, [])

  // Auto-start/stop polling based on enabled flag
  useEffect(() => {
    if (enabled) {
      startPolling()
    } else {
      stopPolling()
    }

    return () => {
      stopPolling()
    }
  }, [enabled, startPolling, stopPolling])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current)
      }
    }
  }, [])

  return {
    ...state,
    startPolling,
    stopPolling,
    checkForNewEmails,
    resetNewEmailCount
  }
}
