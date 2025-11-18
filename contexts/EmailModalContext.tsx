'use client'

import { createContext, useContext, useState, ReactNode, useCallback, useMemo } from 'react'

interface EmailModalContextType {
  isEmailModalOpen: boolean
  setEmailModalOpen: (open: boolean) => void
}

const EmailModalContext = createContext<EmailModalContextType | undefined>(undefined)

export function EmailModalProvider({ children }: { children: ReactNode }) {
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false)

  // Memoize the setEmailModalOpen function to prevent unnecessary re-renders
  const setEmailModalOpen = useCallback((open: boolean) => {
    console.log(open ? '📧 Email modal opened - pausing background calls' : '📧 Email modal closed - resuming background calls')
    setIsEmailModalOpen(open)
  }, [])

  // Memoize the context value to prevent unnecessary re-renders of consumers
  const contextValue = useMemo(() => ({
    isEmailModalOpen,
    setEmailModalOpen
  }), [isEmailModalOpen, setEmailModalOpen])

  return (
    <EmailModalContext.Provider value={contextValue}>
      {children}
    </EmailModalContext.Provider>
  )
}

export function useEmailModal() {
  const context = useContext(EmailModalContext)
  if (context === undefined) {
    throw new Error('useEmailModal must be used within an EmailModalProvider')
  }
  return context
}
