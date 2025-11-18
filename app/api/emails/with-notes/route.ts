import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"

// GET: Get emails with notes
export async function GET(req: NextRequest) {
  try {
    // Get user from session or query parameter
    const session = await getServerSession(authOptions)
    const userEmailFromQuery = req.nextUrl.searchParams.get("userEmail") || ""
    const userEmail = session?.user?.email || userEmailFromQuery
    
    if (!userEmail) {
      return NextResponse.json({ emailIds: [] })
    }

    // Find emails with notes for this user
    const emailsWithNotes = await prisma.email.findMany({
      where: {
        userEmail,
        notes: { isEmpty: false } // Filter for emails that have notes
      },
      select: {
        id: true
      }
    })

    return NextResponse.json({
      emailIds: emailsWithNotes.map(email => email.id)
    })
  } catch (error) {
    console.error("Error fetching emails with notes:", error)
    return NextResponse.json(
      { error: "Failed to fetch emails with notes" },
      { status: 500 }
    )
  }
}