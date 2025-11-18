"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"
import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarFooter,
} from "@/components/ui/sidebar"
import {
  LayoutDashboard,
  Users,
  UsersRound,
  BarChart3,
  Inbox,
  Settings,
  LogOut,
  Shield,
  Mail,
  FileText,
  Bot,
  Filter,
  MessageSquare,
  Zap,
  ScrollText,
  GitBranch,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { signOut } from "next-auth/react"

const adminMenuItems = [
  {
    title: "Dashboard",
    href: "/admin-dashboard/dashboard",
    icon: LayoutDashboard,
    description: "Overview & Analytics"
  },
  {
    title: "Manage Agents",
    href: "/admin-dashboard/dashboard/manage-agents",
    icon: Users,
    description: "Add & Edit Agents"
  },
  {
    title: "Teams",
    href: "/admin-dashboard/dashboard/teams",
    icon: UsersRound,
    description: "Manage Agent Teams"
  },
  {
    title: "Email Addresses",
    href: "/admin-dashboard/dashboard/email-addresses",
    icon: Mail,
    description: "Manage Email Accounts"
  },
  {
    title: "Email Hierarchy",
    href: "/admin-dashboard/dashboard/email-hierarchy",
    icon: GitBranch,
    description: "Parent-Child Email Relationships"
  },
  {
    title: "Reply Templates",
    href: "/admin-dashboard/dashboard/reply-templates",
    icon: FileText,
    description: "AI Reply Templates"
  },
]

const autoResponseMenuItems = [
  {
    title: "AI Dashboard",
    href: "/admin-dashboard/dashboard/auto-response",
    icon: Bot,
    description: "Auto Response Overview"
  },
  {
    title: "Rules & Filters",
    href: "/admin-dashboard/dashboard/auto-response/rules",
    icon: Filter,
    description: "Email Response Rules"
  },
  {
    title: "Templates",
    href: "/admin-dashboard/dashboard/auto-response/templates",
    icon: MessageSquare,
    description: "Response Templates"
  },
  {
    title: "AI Settings",
    href: "/admin-dashboard/dashboard/auto-response/settings",
    icon: Zap,
    description: "AI Configuration"
  },
  {
    title: "Logs",
    href: "/admin-dashboard/dashboard/auto-response/logs",
    icon: ScrollText,
    description: "Activity Logs"
  },
]

const systemMenuItems = [
  {
    title: "Email Performance",
    href: "/admin-dashboard/dashboard/email-performance",
    icon: BarChart3,
    description: "Performance Metrics"
  },
  {
    title: "Inbox Overview",
    href: "/admin-dashboard/dashboard/inbox-overview",
    icon: Inbox,
    description: "Email Monitoring"
  },
  {
    title: "Settings",
    href: "/admin-dashboard/dashboard/settings",
    icon: Settings,
    description: "System Configuration"
  },
]

export function AppSidebar() {
  const pathname = usePathname()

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
    <Sidebar className="border-r bg-card">
      <SidebarHeader className="border-b bg-muted/30 p-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary">
            <Shield className="h-6 w-6 text-primary-foreground" />
          </div>
          <div>
            <h2 className="font-bold text-lg">Admin Panel</h2>
            <p className="text-xs text-muted-foreground">Email Management System</p>
          </div>
        </div>
      </SidebarHeader>

      <SidebarContent className="p-4">
        {/* User Management Section */}
        <div className="mb-6">
          <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-3 px-3">
            User Management
          </h3>
          <SidebarMenu className="space-y-1">
            {adminMenuItems.map((item) => {
              const isActive = pathname === item.href
              return (
                <SidebarMenuItem key={item.href}>
                  <SidebarMenuButton
                    asChild
                    className={cn(
                      "w-full justify-start h-auto p-3 rounded-lg transition-all duration-200",
                      "hover:bg-accent hover:text-accent-foreground",
                      isActive && "bg-primary text-primary-foreground shadow-sm"
                    )}
                  >
                    <Link href={item.href} className="flex items-center gap-3">
                      <item.icon className={cn(
                        "h-5 w-5 shrink-0",
                        isActive ? "text-primary-foreground" : "text-muted-foreground"
                      )} />
                      <div className="flex flex-col items-start">
                        <span className="font-medium text-sm">{item.title}</span>
                        <span className={cn(
                          "text-xs",
                          isActive ? "text-primary-foreground/80" : "text-muted-foreground"
                        )}>
                          {item.description}
                        </span>
                      </div>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              )
            })}
          </SidebarMenu>
        </div>

        {/* AI Auto Response Section */}
        <div className="mb-6">
          <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-3 px-3">
            AI Auto Response
          </h3>
          <SidebarMenu className="space-y-1">
            {autoResponseMenuItems.map((item) => {
              const isActive = pathname === item.href
              return (
                <SidebarMenuItem key={item.href}>
                  <SidebarMenuButton
                    asChild
                    className={cn(
                      "w-full justify-start h-auto p-3 rounded-lg transition-all duration-200",
                      "hover:bg-accent hover:text-accent-foreground",
                      isActive && "bg-primary text-primary-foreground shadow-sm"
                    )}
                  >
                    <Link href={item.href} className="flex items-center gap-3">
                      <item.icon className={cn(
                        "h-5 w-5 shrink-0",
                        isActive ? "text-primary-foreground" : "text-muted-foreground"
                      )} />
                      <div className="flex flex-col items-start">
                        <span className="font-medium text-sm">{item.title}</span>
                        <span className={cn(
                          "text-xs",
                          isActive ? "text-primary-foreground/80" : "text-muted-foreground"
                        )}>
                          {item.description}
                        </span>
                      </div>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              )
            })}
          </SidebarMenu>
        </div>

        {/* System Monitoring Section */}
        <div>
          <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-3 px-3">
            System Monitoring
          </h3>
          <SidebarMenu className="space-y-1">
            {systemMenuItems.map((item) => {
              const isActive = pathname === item.href
              return (
                <SidebarMenuItem key={item.href}>
                  <SidebarMenuButton
                    asChild
                    className={cn(
                      "w-full justify-start h-auto p-3 rounded-lg transition-all duration-200",
                      "hover:bg-accent hover:text-accent-foreground",
                      isActive && "bg-primary text-primary-foreground shadow-sm"
                    )}
                  >
                    <Link href={item.href} className="flex items-center gap-3">
                      <item.icon className={cn(
                        "h-5 w-5 shrink-0",
                        isActive ? "text-primary-foreground" : "text-muted-foreground"
                      )} />
                      <div className="flex flex-col items-start">
                        <span className="font-medium text-sm">{item.title}</span>
                        <span className={cn(
                          "text-xs",
                          isActive ? "text-primary-foreground/80" : "text-muted-foreground"
                        )}>
                          {item.description}
                        </span>
                      </div>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              )
            })}
          </SidebarMenu>
        </div>
      </SidebarContent>

      <SidebarFooter className="border-t bg-muted/30 p-4">
        <Button
          variant="outline"
          className="w-full justify-start h-auto p-3 rounded-lg hover:bg-destructive hover:text-destructive-foreground transition-colors"
          onClick={handleAdminLogout}
        >
          <LogOut className="h-4 w-4 mr-3" />
          <div className="flex flex-col items-start">
            <span className="font-medium text-sm">Sign Out</span>
            <span className="text-xs text-muted-foreground">Exit Admin Panel</span>
          </div>
        </Button>
      </SidebarFooter>
    </Sidebar>
  )
}
