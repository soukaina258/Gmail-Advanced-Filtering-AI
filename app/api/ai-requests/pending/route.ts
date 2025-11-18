import { NextRequest, NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { prisma } from "@/lib/prisma"

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const userEmail = session.user.email

    // Get all pending email categorization requests for this user
    const pendingRequests = await prisma.aIRequest.findMany({
      where: {
        type: 'email_categorization',
        status: {
          in: ['queued', 'processing']
        }
      },
      select: {
        id: true,
        payload: true,
        status: true,
        createdAt: true
      }
    })

    // Extract email IDs from the payload
    const emailIds = pendingRequests
      .map(request => {
        try {
          const payload = request.payload
          return payload?.email?.id || null
        } catch {
          return null
        }
      })
      .filter(Boolean)

    // Also get emails that belong to this user and are in the pending list
    const userEmails = await prisma.email.findMany({
      where: {
        id: { in: emailIds },
        userEmail: userEmail
      },
      select: {
        id: true
      }
    })

    const userEmailIds = userEmails.map(email => email.id)

    return NextResponse.json({
      pendingEmailIds: userEmailIds,
      totalPending: userEmailIds.length
    })
  } catch (error) {
    console.error('Error fetching pending AI requests:', error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}