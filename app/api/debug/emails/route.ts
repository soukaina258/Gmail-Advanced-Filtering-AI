import { type NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 })
    }

    const userEmail = session.user.email

    // Get all emails for the user with thread information
    const emails = await prisma.email.findMany({
      where: {
        userEmail,
      },
      select: {
        id: true,
        threadId: true,
        subject: true,
        sender: true,
        date: true,
        gmailMessageId: true,
      },
      orderBy: {
        date: 'desc'
      },
      take: 20 // Limit to last 20 emails
    })

    // Group emails by threadId to see thread structure
    const threads = new Map<string, any[]>()
    emails.forEach(email => {
      if (!threads.has(email.threadId)) {
        threads.set(email.threadId, [])
      }
      threads.get(email.threadId)!.push(email)
    })

    // Convert to array for easier viewing
    const threadArray = Array.from(threads.entries()).map(([threadId, emails]) => ({
      threadId,
      emailCount: emails.length,
      emails: emails.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
    }))

    return NextResponse.json({
      userEmail,
      totalEmails: emails.length,
      uniqueThreads: threads.size,
      threads: threadArray,
      recentEmails: emails.slice(0, 10)
    })

  } catch (error) {
    console.error("❌ Error in debug endpoint:", error)
    return NextResponse.json({ error: "Failed to fetch debug info" }, { status: 500 })
  }
}
