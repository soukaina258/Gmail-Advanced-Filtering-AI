import { useConditionalInterval } from './useConditionalInterval'
import { presenceStore } from '@/lib/presence-store'

/**
 * Hook to manage presence store cleanup with conditional pausing
 */
export function usePresenceCleanup() {
  // Clean up presence store every 60 seconds, but pause when email modal is open
  useConditionalInterval(
    () => {
      presenceStore.cleanup()
    },
    60000, // 60 seconds
    true   // Pause when modal is open
  )
}
