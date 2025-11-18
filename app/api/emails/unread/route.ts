import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"

// GET: Check if there are any unread emails
export async function GET(req: NextRequest) {
  const userEmail = req.nextUrl.searchParams.get("userEmail") || ""
  
  try {
    // Count unread emails
    const sevenDaysAgo = new Date()
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)
    
    const unreadCount = await prisma.email.count({
      where: {
        read: false,
        trash: false, // Don't count emails in trash
        date: {
          gte: sevenDaysAgo // Only count unread emails from last 7 days
        }
      },
    })
    
    return NextResponse.json({
      hasUnread: unreadCount > 0,
      count: unreadCount,
    })
  } catch (error) {
    console.error("Error checking for unread emails:", error)
    return NextResponse.json(
      { error: "Failed to check for unread emails" },
      { status: 500 }
    )
  }
}