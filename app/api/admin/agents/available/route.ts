import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { verifyAdminToken } from "@/lib/admin-auth"

// GET /api/admin/agents/available - Get agents available for email address assignment
export async function GET(req: NextRequest) {
  console.log("🚀 AVAILABLE AGENTS ROUTE HIT - START")
  console.log("🚀 Request URL:", req.url)

  try {
    console.log("🔍 Available agents API called")
    const adminAuth = await verifyAdminToken(req)
    if (!adminAuth.success) {
      return NextResponse.json({ error: adminAuth.error }, { status: 401 })
    }

    const { searchParams } = new URL(req.url)
    const emailAddressId = searchParams.get('emailAddressId')
    const excludeAssigned = searchParams.get('excludeAssigned') === 'true'

    let whereClause: any = {
      isActive: true
    }

    // If we want to exclude already assigned agents for a specific email address
    if (emailAddressId && excludeAssigned) {
      whereClause.emailAccess = {
        none: {
          emailAddressId
        }
      }
    }

    const agents = await prisma.agent.findMany({
      where: whereClause,
      select: {
        id: true,
        username: true,
        name: true,
        email: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
        _count: {
          select: {
            emailAccess: true,
            emailActions: true
          }
        },
        // Include email access info if we're not excluding assigned agents
        ...(!(emailAddressId && excludeAssigned) && {
          emailAccess: {
            where: emailAddressId ? { emailAddressId } : undefined,
            select: {
              id: true,
              emailAddressId: true,
              canRead: true,
              canWrite: true,
              canManage: true,
              emailAddress: {
                select: {
                  id: true,
                  email: true,
                  name: true
                }
              }
            }
          }
        })
      },
      orderBy: { name: "asc" }
    })

    return NextResponse.json({ agents })

  } catch (error) {
    console.error("Error fetching available agents:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}
