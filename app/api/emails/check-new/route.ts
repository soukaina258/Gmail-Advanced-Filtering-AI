import { NextRequest, NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { fetchEmails } from "@/lib/gmail-actions"

// CORS headers
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
}

export async function OPTIONS() {
  return new Response(null, { status: 200, headers: corsHeaders })
}

// GET: Check for new emails and return count of new emails found
export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)

    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: corsHeaders })
    }

    const userEmail = session.user.email
    const accessToken = session.accessToken as string

    if (!accessToken) {
      return NextResponse.json({ error: "No access token available" }, { status: 401, headers: corsHeaders })
    }

    // Get the timestamp of the most recent email we have
    const sevenDaysAgo = new Date()
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)
    
    const mostRecentEmail = await prisma.email.findFirst({
      where: { 
        userEmail,
        trash: false,
        date: {
          gte: sevenDaysAgo // Only check emails from last 7 days
        }
      },
      orderBy: { date: "desc" },
      select: { date: true, id: true },
    })

    // If we have no emails, don't check for new ones to avoid fetching everything
    if (!mostRecentEmail) {
      return NextResponse.json({ 
        hasNewEmails: false, 
        newEmailCount: 0,
        message: "No existing emails found"
      }, { headers: corsHeaders })
    }

    const lastEmailTimestamp = Math.floor(new Date(mostRecentEmail.date).getTime() / 1000)
    
    // Check Gmail for emails newer than our most recent email
    console.log(`🔍 Checking for emails newer than ${new Date(mostRecentEmail.date).toISOString()}`)
    
    // Fetch only a small number of pages to check for new emails efficiently
    const newEmails = await fetchEmails(accessToken, 2, false) // Only check 2 pages (100 emails max)
    
    // Count how many emails are actually new (not in our database)
    const existingEmailIds = await prisma.email.findMany({
      where: {
        userEmail,
        trash: false,
        date: {
          gt: mostRecentEmail.date
        }
      },
      select: { id: true }
    })

    const existingIds = new Set(existingEmailIds.map(e => e.id))
    const actuallyNewEmails = newEmails.filter(email => !existingIds.has(email.id))

    console.log(`📧 Found ${actuallyNewEmails.length} new emails`)

    return NextResponse.json({
      hasNewEmails: actuallyNewEmails.length > 0,
      newEmailCount: actuallyNewEmails.length,
      lastChecked: new Date().toISOString()
    }, { headers: corsHeaders })

  } catch (error) {
    console.error("Error checking for new emails:", error)
    return NextResponse.json(
      { error: "Failed to check for new emails" },
      { status: 500, headers: corsHeaders }
    )
  }
}
