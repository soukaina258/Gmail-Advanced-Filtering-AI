import { NextRequest } from "next/server"
import { verify } from "jsonwebtoken"
import { cookies } from "next/headers"
import { prisma } from "@/lib/prisma"

export interface AdminAuthResult {
  success: boolean
  admin?: {
    id: string
    email: string
    name: string
  }
  error?: string
}

export async function verifyAdminToken(req: NextRequest): Promise<AdminAuthResult> {
  try {
    const cookieStore = await cookies()
    const token = cookieStore.get("admin-token")?.value

    if (!token) {
      return {
        success: false,
        error: "No admin token provided"
      }
    }

    // Verify JWT token
    const decoded = verify(token, process.env.NEXTAUTH_SECRET!) as {
      adminId: string
      email: string
      role: string
    }

    if (decoded.role !== "admin") {
      return {
        success: false,
        error: "Invalid token role"
      }
    }

    // Verify admin still exists and is active
    const admin = await prisma.admin.findUnique({
      where: { id: decoded.adminId },
      select: {
        id: true,
        email: true,
        name: true
      }
    })

    if (!admin) {
      return {
        success: false,
        error: "Admin not found"
      }
    }

    return {
      success: true,
      admin
    }

  } catch (error) {
    console.error("Admin token verification error:", error)
    return {
      success: false,
      error: "Invalid or expired token"
    }
  }
}

export async function requireAdminAuth(req: NextRequest) {
  const authResult = await verifyAdminToken(req)
  
  if (!authResult.success) {
    throw new Error(authResult.error || "Authentication required")
  }
  
  return authResult.admin!
}
