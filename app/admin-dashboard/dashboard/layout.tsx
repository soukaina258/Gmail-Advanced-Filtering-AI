"use client"

import type React from "react"
import { Suspense } from "react"
import { AppSidebar } from "@/components/app-sidebar"
import { SidebarTrigger } from "@/components/ui/sidebar"
import { Toaster } from "@/components/ui/toaster"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet"
import { Menu, Search } from 'lucide-react'
import { Input } from "@/components/ui/input"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import Image from "next/image"
import Link from "next/link"
import { Package2, LayoutDashboard, Users, BarChart3, Inbox, SettingsIcon } from 'lucide-react' // Renamed Settings to SettingsIcon to avoid conflict if needed, or ensure it's distinct
import { AdminThemeToggle } from "@/components/admin-theme-toggle"
import { EmailFilterProvider } from "@/contexts/EmailFilterContext"
import { EmailFilterDropdown } from "@/components/EmailFilterDropdown"

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const handleAdminLogout = async () => {
    try {
      // Call admin logout API to clear admin-token cookie
      await fetch("/api/admin/login", {
        method: "DELETE",
      })

      // Redirect to admin login page
      window.location.href = "/admin-login"
    } catch (error) {
      console.error("Admin logout error:", error)
      // Fallback: redirect anyway
      window.location.href = "/admin-login"
    }
  }
  return (
    <Suspense fallback={
      <div className="flex items-center justify-center min-h-screen bg-background">
        <div className="text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-primary/10 mb-4">
            <Package2 className="h-8 w-8 text-primary animate-pulse" />
          </div>
          <p className="text-sm text-muted-foreground">Loading admin dashboard...</p>
          <p className="text-xs text-muted-foreground mt-1">Please wait while we prepare your workspace</p>
        </div>
      </div>
    }>
      <EmailFilterProvider>
        <div className="flex min-h-screen w-full bg-muted/40">
          <AppSidebar />
          <div className="flex flex-col sm:gap-4 sm:py-4 sm:pl-14 flex-1">
            <header className="sticky top-0 z-30 flex h-14 items-center gap-4 border-b bg-background px-4 sm:static sm:h-auto sm:border-0 sm:bg-transparent sm:px-6">
              <div className="md:hidden">
                <SidebarTrigger />
              </div>
              
            <Sheet>
              <SheetTrigger asChild>
                <Button size="icon" variant="outline" className="sm:hidden">
                  <Menu className="h-5 w-5" />
                  <span className="sr-only">Toggle Menu</span>
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="sm:max-w-xs">
                <nav className="grid gap-6 text-lg font-medium p-4">
                  <Link
                    href="/admin-dashboard/dashboard"
                    className="group flex h-10 w-10 shrink-0 items-center justify-center gap-2 rounded-full bg-primary text-lg font-semibold text-primary-foreground md:text-base"
                  >
                    <Package2 className="h-5 w-5 transition-all group-hover:scale-110" />
                    <span className="sr-only">Email Admin</span>
                  </Link>
                  <Link
                    href="/admin-dashboard/dashboard"
                    className="flex items-center gap-4 px-2.5 text-muted-foreground hover:text-foreground"
                  >
                    <LayoutDashboard className="h-5 w-5" />
                    Dashboard
                  </Link>
                  <Link
                    href="/admin-dashboard/dashboard/manage-agents"
                    className="flex items-center gap-4 px-2.5 text-muted-foreground hover:text-foreground"
                  >
                    <Users className="h-5 w-5" />
                    Manage Agents
                  </Link>
                  <Link
                    href="/admin-dashboard/dashboard/email-addresses"
                    className="flex items-center gap-4 px-2.5 text-muted-foreground hover:text-foreground"
                  >
                    <BarChart3 className="h-5 w-5" />
                    Email Addresses
                  </Link>
                  <Link
                    href="/admin-dashboard/dashboard/email-performance"
                    className="flex items-center gap-4 px-2.5 text-muted-foreground hover:text-foreground"
                  >
                    <BarChart3 className="h-5 w-5" />
                    Email Performance
                  </Link>
                  <Link
                    href="/admin-dashboard/dashboard/inbox-overview"
                    className="flex items-center gap-4 px-2.5 text-muted-foreground hover:text-foreground"
                  >
                    <Inbox className="h-5 w-5" />
                    Inbox Overview
                  </Link>
                  <Link
                    href="/admin-dashboard/dashboard/settings"
                    className="flex items-center gap-4 px-2.5 text-muted-foreground hover:text-foreground"
                  >
                    <SettingsIcon className="h-5 w-5" />
                    Settings
                  </Link>
                </nav>
              </SheetContent>
            </Sheet>
            <div className="ml-auto flex items-center gap-4">
                <EmailFilterDropdown />
              <AdminThemeToggle />
              <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon" className="overflow-hidden rounded-full">
                  <Image
                    src="/profile.png"
                    width={36}
                    height={36}
                    alt="Avatar"
                    className="overflow-hidden rounded-full"
                  />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>My Account</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem>Settings</DropdownMenuItem>
                <DropdownMenuItem>Support</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={handleAdminLogout}>Logout</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            
            </div>
            
          </header>
          
          <main className="flex-1 p-4 sm:px-6 sm:py-0 md:gap-8">{children}</main>
          <Toaster />
        </div>
      </div>
      
      </EmailFilterProvider>
    </Suspense>
  )
}
