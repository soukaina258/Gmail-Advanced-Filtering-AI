import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { verifyAdminToken } from "@/lib/admin-auth"

// GET /api/admin/email-addresses/[id]/teams - Get teams assigned to email address
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const adminAuth = await verifyAdminToken(req)
    if (!adminAuth.success) {
      return NextResponse.json({ error: adminAuth.error }, { status: 401 })
    }

    const { id } = await params
    const emailAddressId = id

    // Check if email address exists
    const emailAddress = await prisma.emailAddress.findUnique({
      where: { id: emailAddressId },
      select: {
        id: true,
        email: true,
        name: true
      }
    })

    if (!emailAddress) {
      return NextResponse.json(
        { error: "Email address not found" },
        { status: 404 }
      )
    }

    // Get teams assigned to this email address
    const teamAccess = await prisma.teamEmailAccess.findMany({
      where: { emailAddressId },
      select: {
        id: true,
        canRead: true,
        canWrite: true,
        canManage: true,
        createdAt: true,
        team: {
          select: {
            id: true,
            name: true,
            description: true,
            color: true,
            isActive: true,
            createdAt: true,
            _count: {
              select: {
                members: true
              }
            }
          }
        }
      },
      orderBy: { createdAt: "desc" }
    })

    return NextResponse.json({ 
      emailAddress,
      teamAccess 
    })

  } catch (error) {
    console.error("Error fetching email address teams:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}
