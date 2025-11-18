import { NextRequest, NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { google } from "googleapis"

// CORS headers
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
}

export async function OPTIONS() {
  return new Response(null, { status: 200, headers: corsHeaders })
}

// GET: Check for new emails in Gmail without processing them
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

    // Create Gmail API client
    const auth = new google.auth.OAuth2()
    auth.setCredentials({ access_token: accessToken })
    const gmail = google.gmail({ version: "v1", auth })

    const lastEmailTimestamp = Math.floor(new Date(mostRecentEmail.date).getTime() / 1000)
    
    // Check Gmail for emails newer than our most recent email - ONLY CHECK, DON'T FETCH
    // Removed verbose logging
    
    // Use Gmail API to list messages with a query for newer emails
    const response = await gmail.users.messages.list({
      userId: "me",
      maxResults: 50, // Just check first 50 to see if there are any new ones
      q: `in:inbox after:${lastEmailTimestamp}`, // Only check inbox for new emails
    })

    const messages = response.data.messages || []
    
    // Count how many of these are actually new (not in our database)
    if (messages.length === 0) {
      // Only log when there are actually new emails to avoid spam
      return NextResponse.json({
        hasNewEmails: false,
        newEmailCount: 0,
        lastChecked: new Date().toISOString()
      }, { headers: corsHeaders })
    }

    // Check which of these message IDs we don't have in our database
    const messageIds = messages.map(msg => msg.id).filter(Boolean) as string[]
    
    const existingEmailIds = await prisma.email.findMany({
      where: {
        userEmail,
        trash: false,
        date: {
          gte: sevenDaysAgo
        },
        id: {
          in: messageIds
        }
      },
      select: { id: true }
    })

    const existingIds = new Set(existingEmailIds.map(e => e.id))
    const newEmailCount = messageIds.filter(id => !existingIds.has(id)).length

    // Only log when emails are actually found
    if (newEmailCount > 0) {
      console.log(`📧 Found ${newEmailCount} new emails in Gmail`)
    }

    return NextResponse.json({
      hasNewEmails: newEmailCount > 0,
      newEmailCount: newEmailCount,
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
