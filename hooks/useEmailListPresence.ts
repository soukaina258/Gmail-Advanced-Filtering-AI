import { useState, useEffect, useRef } from 'react'

// Track which emails have active viewers (for email list indicators)
export function useEmailListPresence(emailIds: string[], enabled: boolean = true) {
  const [emailsWithViewers, setEmailsWithViewers] = useState<Set<string>>(new Set())
  const [isLoading, setIsLoading] = useState(false)
  const pollIntervalRef = useRef<NodeJS.Timeout | null>(null)
  const isActiveRef = useRef(true)

  useEffect(() => {
    if (!enabled || !emailIds.length) {
      return
    }

    console.log('🔍 useEmailListPresence effect triggered for:', emailIds.length, 'emails')
    isActiveRef.current = true

    // Function to check presence for multiple emails using batch API
    const checkEmailsPresence = async () => {
      if (!isActiveRef.current || emailIds.length === 0) return

      try {
        setIsLoading(true)

        // Use batch API for better performance
        const response = await fetch('/api/presence/batch', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          credentials: 'include',
          body: JSON.stringify({ emailIds })
        })

        if (response.ok) {
          const data = await response.json()
          const presenceData = data.presenceData || {}

          if (isActiveRef.current) {
            const newEmailsWithViewers = new Set<string>()

            // Add emails that have viewers
            Object.entries(presenceData).forEach(([emailId, presence]: [string, any]) => {
              if (presence.hasViewers) {
                newEmailsWithViewers.add(emailId)
              }
            })

            // Only update state if there are changes
            setEmailsWithViewers(prev => {
              const hasChanges = prev.size !== newEmailsWithViewers.size ||
                [...prev].some(id => !newEmailsWithViewers.has(id)) ||
                [...newEmailsWithViewers].some(id => !prev.has(id))

              if (hasChanges) {
                console.log('👥 Email list presence updated:', {
                  previous: [...prev],
                  current: [...newEmailsWithViewers],
                  totalChecked: data.totalChecked
                })
                return newEmailsWithViewers
              }
              return prev
            })
          }
        } else {
          console.error('❌ Batch presence check failed:', response.status)
        }
      } catch (error) {
        console.error('❌ Error checking emails presence:', error)
      } finally {
        if (isActiveRef.current) {
          setIsLoading(false)
        }
      }
    }

    // Initial check
    checkEmailsPresence()

    // Start polling every 5 seconds (less frequent than individual email presence)
    pollIntervalRef.current = setInterval(checkEmailsPresence, 5000)

    // Cleanup function
    return () => {
      console.log('🧹 Cleaning up email list presence')
      isActiveRef.current = false

      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current)
        pollIntervalRef.current = null
      }
    }
  }, [emailIds.join(','), enabled]) // Use join to create stable dependency

  return {
    emailsWithViewers,
    isLoading,
    hasViewers: (emailId: string) => emailsWithViewers.has(emailId)
  }
}
