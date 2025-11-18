import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { verifyAdminToken } from "@/lib/admin-auth"

// GET /api/admin/emails - Get all emails
export async function GET(req: NextRequest) {
  try {
    const adminAuth = await verifyAdminToken(req)
    if (!adminAuth.success) {
      return NextResponse.json({ error: adminAuth.error }, { status: 401 })
    }

    const emails = await prisma.email.findMany({
      select: {
        id: true,
        subject: true,
        sender: true,
        userEmail: true,
        originalRecipient: true,
        deliveredToParent: true,
        date: true,
        parentId: true,
      },
      orderBy: { date: "desc" }
    })

    return NextResponse.json({ emails })

  } catch (error) {
    console.error("Error fetching emails:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}