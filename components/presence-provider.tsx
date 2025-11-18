'use client'

import { useEffect } from 'react'
import { presenceManager } from '@/stores/presenceStore'

interface PresenceProviderProps {
  children: React.ReactNode
}

export function PresenceProvider({ children }: PresenceProviderProps) {
  useEffect(() => {
    // Initialize the presence manager when the app starts
    console.log('🚀 Initializing presence manager')
    presenceManager.initialize()

    // Cleanup on unmount (app shutdown)
    return () => {
      console.log('🧹 Cleaning up presence manager')
      presenceManager.cleanup()
    }
  }, [])

  return <>{children}</>
}
