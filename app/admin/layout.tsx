import type React from "react"
import { redirect } from "next/navigation"
import { ThemeProvider } from "@/components/theme-provider"
import { TooltipProvider } from "@/components/ui/tooltip"
import { cookies } from "next/headers"
import { verify } from "jsonwebtoken"

// Admin authentication check
async function checkAdminAuth() {
  // Check for admin token
  const cookieStore = await cookies()
  const adminToken = cookieStore.get("admin-token")?.value

  if (!adminToken) {
    redirect("/admin-login")
  }

  try {
    // Verify the admin token
    const decoded = verify(adminToken, process.env.NEXTAUTH_SECRET!) as {
      adminId: string
      email: string
      role: string
    }

    if (decoded.role !== "admin") {
      redirect("/admin-login")
    }

    return decoded
  } catch (error) {
    // Invalid token, clear it and redirect to login
    const cookieStore = await cookies()
    cookieStore.delete("admin-token")
    redirect("/admin-login")
  }
}

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode
}) {
  await checkAdminAuth()

  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <TooltipProvider>
        {children}
      </TooltipProvider>
    </ThemeProvider>
  )
}