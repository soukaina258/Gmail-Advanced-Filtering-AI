import { useEffect, useRef, useCallback } from 'react'
import { useEmailModal } from '@/contexts/EmailModalContext'

/**
 * Custom hook that creates an interval that can be paused when email modal is open
 * @param callback - Function to execute on interval
 * @param delay - Delay in milliseconds
 * @param pauseWhenModalOpen - Whether to pause when email modal is open (default: true)
 */
export function useConditionalInterval(
  callback: () => void,
  delay: number | null,
  pauseWhenModalOpen: boolean = true
) {
  const { isEmailModalOpen } = useEmailModal()
  const savedCallback = useRef<() => void>()
  const intervalRef = useRef<NodeJS.Timeout | null>(null)
  const isModalOpenRef = useRef<boolean>(false)

  // Remember the latest callback
  useEffect(() => {
    savedCallback.current = callback
  }, [callback])

  // Track modal state changes to avoid unnecessary interval restarts
  useEffect(() => {
    isModalOpenRef.current = isEmailModalOpen
  }, [isEmailModalOpen])

  // Memoized tick function to prevent recreation on every render
  const tick = useCallback(() => {
    if (savedCallback.current) {
      // Only execute if modal is closed or if we don't want to pause
      if (!pauseWhenModalOpen || !isModalOpenRef.current) {
        savedCallback.current()
      } else {
        console.log('⏸️ Skipping background call - email modal is open')
      }
    }
  }, [pauseWhenModalOpen])

  // Set up the interval - only restart when delay changes, not when modal state changes
  useEffect(() => {
    if (delay !== null) {
      intervalRef.current = setInterval(tick, delay)
      return () => {
        if (intervalRef.current) {
          clearInterval(intervalRef.current)
          intervalRef.current = null
        }
      }
    }
  }, [delay, tick])

  // Return a function to manually clear the interval
  return useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current)
      intervalRef.current = null
    }
  }, [])
}
