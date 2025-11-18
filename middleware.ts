import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  console.log("Middleware checking path:", pathname)

  // Allow access to admin login page
  if (pathname === "/admin-login") {
    console.log("Allowing access to admin login page")
    return NextResponse.next()
  }
  
  // Protect admin routes
  if (pathname.startsWith("/admin") || pathname.startsWith("/admin-dashboard")) {
    // Check for admin token (simple presence check)
    const adminToken = request.cookies.get("admin-token")?.value
    console.log("Admin token present:", !!adminToken)

    if (!adminToken) {
      console.log("No admin token, redirecting to admin login")
      return NextResponse.redirect(new URL("/admin-login", request.url))
    }

    // Token exists, allow access (full validation in layout)
    console.log("Admin token present, allowing access to:", pathname)
    return NextResponse.next()
  }

  // Protect agent login route (requires Gmail auth first)
  if (pathname === "/agent/login") {
    // This route requires Gmail authentication but not agent token
    console.log("Allowing access to agent login page")
    return NextResponse.next()
  }

  // Protect agent change password route (requires agent token)
  if (pathname === "/agent/change-password") {
    // Check for agent token
    const agentToken = request.cookies.get("agent-token")?.value
    console.log("Agent token present for password change:", !!agentToken)

    if (!agentToken) {
      console.log("No agent token, redirecting to agent login")
      return NextResponse.redirect(new URL("/agent/login", request.url))
    }

    // Token exists, allow access to change password
    console.log("Agent token present, allowing access to change password")
    return NextResponse.next()
  }

  // Protect dashboard routes (requires both Gmail auth and agent token)
  if (pathname.startsWith("/dashboard")) {
    // Check for agent token
    const agentToken = request.cookies.get("agent-token")?.value
    console.log("Agent token present:", !!agentToken)

    if (!agentToken) {
      console.log("No agent token, redirecting to agent login")
      return NextResponse.redirect(new URL("/agent/login", request.url))
    }

    // Token exists, allow access (full validation in layout)
    console.log("Agent token present, allowing access to:", pathname)
    return NextResponse.next()
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    "/admin/:path*",
    "/admin-dashboard/:path*",
    "/admin-login",
    "/agent/login",
    "/agent/change-password",
    "/dashboard/:path*"
  ]
}
