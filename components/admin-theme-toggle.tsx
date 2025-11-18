"use client"

import * as React from "react"
import { Moon, Sun } from "lucide-react"
import { useTheme } from "next-themes"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

export function AdminThemeToggle() {
  const { setTheme, theme } = useTheme()

  React.useEffect(() => {
    // Apply custom admin dark theme
    if (theme === "dark") {
      document.documentElement.style.setProperty("--background", "222.2 84% 4.9%") // Dark blue background
      document.documentElement.style.setProperty("--foreground", "210 40% 98%") // Light text
      document.documentElement.style.setProperty("--card", "222.2 84% 4.9%") // Dark blue cards
      document.documentElement.style.setProperty("--card-foreground", "210 40% 98%")
      document.documentElement.style.setProperty("--popover", "222.2 84% 4.9%")
      document.documentElement.style.setProperty("--popover-foreground", "210 40% 98%")
      document.documentElement.style.setProperty("--primary", "217.2 91.2% 59.8%") // Blue accent
      document.documentElement.style.setProperty("--primary-foreground", "222.2 84% 4.9%")
      document.documentElement.style.setProperty("--secondary", "217.2 32.6% 17.5%") // Darker blue
      document.documentElement.style.setProperty("--secondary-foreground", "210 40% 98%")
      document.documentElement.style.setProperty("--muted", "217.2 32.6% 17.5%")
      document.documentElement.style.setProperty("--muted-foreground", "215 20.2% 65.1%")
      document.documentElement.style.setProperty("--accent", "217.2 32.6% 17.5%")
      document.documentElement.style.setProperty("--accent-foreground", "210 40% 98%")
      document.documentElement.style.setProperty("--destructive", "0 62.8% 30.6%")
      document.documentElement.style.setProperty("--destructive-foreground", "210 40% 98%")
      document.documentElement.style.setProperty("--border", "217.2 32.6% 17.5%")
      document.documentElement.style.setProperty("--input", "217.2 32.6% 17.5%")
      document.documentElement.style.setProperty("--ring", "217.2 91.2% 59.8%")
    } else {
      // Reset to default light theme
      document.documentElement.style.removeProperty("--background")
      document.documentElement.style.removeProperty("--foreground")
      document.documentElement.style.removeProperty("--card")
      document.documentElement.style.removeProperty("--card-foreground")
      document.documentElement.style.removeProperty("--popover")
      document.documentElement.style.removeProperty("--popover-foreground")
      document.documentElement.style.removeProperty("--primary")
      document.documentElement.style.removeProperty("--primary-foreground")
      document.documentElement.style.removeProperty("--secondary")
      document.documentElement.style.removeProperty("--secondary-foreground")
      document.documentElement.style.removeProperty("--muted")
      document.documentElement.style.removeProperty("--muted-foreground")
      document.documentElement.style.removeProperty("--accent")
      document.documentElement.style.removeProperty("--accent-foreground")
      document.documentElement.style.removeProperty("--destructive")
      document.documentElement.style.removeProperty("--destructive-foreground")
      document.documentElement.style.removeProperty("--border")
      document.documentElement.style.removeProperty("--input")
      document.documentElement.style.removeProperty("--ring")
    }
  }, [theme])

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="icon">
          <Sun className="h-[1.2rem] w-[1.2rem] rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
          <Moon className="absolute h-[1.2rem] w-[1.2rem] rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
          <span className="sr-only">Toggle theme</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => setTheme("light")}>
          Light
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => setTheme("dark")}>
          Dark
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => setTheme("system")}>
          System
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
