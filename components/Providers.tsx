// components/Providers.tsx
"use client"

import type React from "react"

import { SessionProvider } from "@/components/session-provider"
import { ThemeProvider } from "@/components/theme-provider"
import { Toaster } from "@/components/ui/toaster"
import { EmailModalProvider } from "@/contexts/EmailModalContext"

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
        <EmailModalProvider>
          {children}
          <Toaster />
        </EmailModalProvider>
      </ThemeProvider>
    </SessionProvider>
  )
}
