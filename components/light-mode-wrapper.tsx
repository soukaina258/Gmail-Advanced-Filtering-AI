"use client"

import { useEffect } from "react"

interface LightModeWrapperProps {
  children: React.ReactNode
}

export function LightModeWrapper({ children }: LightModeWrapperProps) {
  useEffect(() => {
    // Force light mode by removing dark class and adding light class
    document.documentElement.classList.remove('dark')
    document.documentElement.classList.add('light')

    // Store original theme
    const originalTheme = localStorage.getItem('theme')

    // Set theme to light temporarily
    localStorage.setItem('theme', 'light')

    // Also set data attribute for additional theme control
    document.documentElement.setAttribute('data-theme', 'light')

    // Cleanup function to restore original theme when component unmounts
    return () => {
      if (originalTheme) {
        localStorage.setItem('theme', originalTheme)
        document.documentElement.setAttribute('data-theme', originalTheme)
        if (originalTheme === 'dark') {
          document.documentElement.classList.add('dark')
          document.documentElement.classList.remove('light')
        }
      } else {
        localStorage.removeItem('theme')
        document.documentElement.removeAttribute('data-theme')
        document.documentElement.classList.remove('light')
      }
    }
  }, [])

  return (
    <div className="light-mode-forced" style={{ colorScheme: 'light' }}>
      {children}
    </div>
  )
}
